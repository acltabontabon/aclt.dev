import { fromDay } from "../lib/days";
import { totalOf, type Category, type Pool } from "./leave";
import { fromLeave, planOf, setup, solve, type LeaveDay, type Plan, type Setup, type StrategyId, type WeatherInput } from "./optimize";

/**
 * Planning around what the visitor decided by hand. Pure and deterministic.
 *
 *   pin     a date the visitor fixed, with the kind of leave it uses. Pins
 *           are never moved or dropped by the optimizer; they draw on every
 *           credit of their kind, kept-back ones included (keeping credits
 *           back only stops the *optimizer* from placing them).
 *   guard   a working date the visitor wants no leave on.
 *   held    the optimizer's own dates, frozen when the visitor edits, so an
 *           edit never rearranges unrelated dates. `null` means "optimize
 *           the rest": the optimizer places them again around the pins.
 *
 * The rest of the plan is made by the same optimizer on the same calendar,
 * with every pin turned into a day off (so a break that joins one is valued
 * as the whole break) and every guard blocked, using only the credits the
 * pins left. The result is then measured on the real calendar, pins and all,
 * so every number on the page comes from one set of dates.
 */

export interface Fixed {
  pins: ReadonlyMap<number, Category>;
  guards: ReadonlySet<number>;
  held: readonly number[] | null;
}

export type ConflictWhy = "off" | "outside" | "blocked" | "balance" | "window";

/** A pin that can't count as it is, and why. It stays fixed until the visitor resolves it. */
export interface Conflict {
  day: number;
  category: Category;
  why: ConflictWhy;
}

/** The kind whose credits a pin uses: sick or emergency leave that shares vacation leave's balance draws on vacation leave. */
const sourceOf = (category: Category, shared: readonly Category[]) => (shared.includes(category) ? "vacation" : category);

/**
 * Which grant each pinned date uses: earliest deadline first within each
 * kind, which matches as many dates as can be matched at all. Pins that
 * can't be covered are returned as conflicts, never silently dropped.
 */
export function allocate(pins: readonly LeaveDay[], pools: readonly Pool[], shared: readonly Category[]): { placed: LeaveDay[]; used: Map<Pool, number>; short: Conflict[] } {
  const used = new Map<Pool, number>();
  const placed: LeaveDay[] = [];
  const short: Conflict[] = [];
  for (const pin of [...pins].sort((a, b) => a.day - b.day)) {
    const source = sourceOf(pin.category, shared);
    const eligible = pools.filter((p) => p.category === source && p.first <= pin.day && pin.day <= p.last);
    let best: Pool | undefined;
    for (const p of eligible) {
      if (totalOf(p) - (used.get(p) ?? 0) <= 0) continue;
      if (!best || p.last < best.last || (p.last === best.last && p.first < best.first)) best = p;
    }
    if (!best) {
      short.push({ day: pin.day, category: pin.category, why: eligible.length === 0 ? "window" : "balance" });
      continue;
    }
    used.set(best, (used.get(best) ?? 0) + 1);
    placed.push(pin);
  }
  return { placed, used, short };
}

/** What a pinned date is on this calendar: usable, or a conflict. */
function check(st: Setup, day: number, category: Category): Conflict | null {
  if (day < st.from || day > st.to) return { day, category, why: "outside" };
  const info = st.days[day - st.days[0].day];
  if (!info) return { day, category, why: "outside" };
  if (info.off) return { day, category, why: "off" };
  if (info.blocked) return { day, category, why: "blocked" };
  return null;
}

/** The calendar the rest of the plan is made on: pins off, guards blocked, the credits the pins left. */
export interface Ground {
  st: Setup;
  /** Primary credits the optimizer may still place. */
  k: number;
  fixed: LeaveDay[];
  conflicts: Conflict[];
  used: Map<Pool, number>;
  /** The pools the optimizer may still draw on, counts reduced by the pins. */
  pools: Pool[];
}

export function groundFor(base: Setup, pools: readonly Pool[], shared: readonly Category[], k: number, pins: ReadonlyMap<number, Category>, guards: ReadonlySet<number>, weather?: WeatherInput): Ground {
  const conflicts: Conflict[] = [];
  const valid: LeaveDay[] = [];
  for (const [day, category] of pins) {
    const conflict = check(base, day, category);
    if (conflict) conflicts.push(conflict);
    else valid.push({ day, category });
  }
  const { placed, used, short } = allocate(valid, pools, shared);
  conflicts.push(...short);
  conflicts.sort((a, b) => a.day - b.day);
  const left = pools.map((p) => {
    const rest = totalOf(p) - (used.get(p) ?? 0);
    return { ...p, total: rest, count: Math.max(0, Math.min(p.primary ? k : p.count, rest)) };
  });
  const k2 = left.find((p) => p.primary)?.count ?? 0;
  const liveGuards = [...guards].filter((d) => d >= base.from && d <= base.to && !pins.has(d));
  if (placed.length === 0 && liveGuards.length === 0) return { st: base, k, fixed: [], conflicts, used, pools: left };
  const overrides: Record<string, "off" | "work"> = { ...(base.rules.overrides ?? {}) };
  for (const p of placed) overrides[fromDay(p.day)] = "off";
  const rules = { ...base.rules, overrides, blocked: [...(base.rules.blocked ?? []), ...liveGuards] };
  const st = setup(rules, base.from, base.to, left, k2, weather);
  return { st, k: k2, fixed: placed.sort((a, b) => a.day - b.day), conflicts, used, pools: left };
}

export interface Arranged {
  plan: Plan;
  fixed: LeaveDay[];
  auto: LeaveDay[];
  /** The optimizer's own choice around the pins: what "optimize the rest" gives. */
  ideal: LeaveDay[];
  /** Held dates that had to give way (their credits went to a pin, or the day can't take leave any more). */
  gaveWay: number[];
}

/**
 * The plan: the pins, plus the optimizer's dates (its ideal, or the held
 * ones while the visitor is editing). Held dates that no longer fit are
 * dropped latest first, deterministically, and said.
 */
export function arrange(base: Setup, ground: Ground, strategy: StrategyId, k: number, held: readonly number[] | null): Arranged {
  const ideal = solve(ground.st, strategy, ground.k).leave;
  let auto: LeaveDay[] = ideal;
  const gaveWay: number[] = [];
  if (held !== null) {
    const pinned = new Set(ground.fixed.map((f) => f.day));
    const candidates = [...new Set(held)].filter((d) => !pinned.has(d)).sort((a, b) => a - b);
    const usable = candidates.filter((d) => {
      const info = ground.st.days[d - ground.st.days[0].day];
      const ok = !!info && !info.off && !info.blocked && d >= ground.st.from && d <= ground.st.to;
      if (!ok) gaveWay.push(d);
      return ok;
    });
    let fitted: Plan | null = planOf(ground.st, strategy, ground.k, usable);
    while (!fitted && usable.length > 0) {
      gaveWay.push(usable.pop()!);
      fitted = planOf(ground.st, strategy, ground.k, usable);
    }
    auto = fitted?.leave ?? [];
  }
  const plan = fromLeave(base, strategy, k, [...ground.fixed, ...auto]);
  return { plan, fixed: ground.fixed, auto, ideal, gaveWay: gaveWay.sort((a, b) => a - b) };
}

/** Credits by kind: every one, fixed by hand, placed by the optimizer, room it still has, and kept back. They add up to `total`. */
export interface Balance {
  total: number;
  /** What the optimizer may place under the preset. */
  cap: number;
  fixed: number;
  auto: number;
  /** The optimizer may still place these, but nothing gained from them. */
  unallocated: number;
  /** Never placed automatically. */
  kept: number;
}

export function balances(pools: readonly Pool[], shared: readonly Category[], k: number, fixed: readonly LeaveDay[], auto: readonly LeaveDay[]): Partial<Record<Category, Balance>> {
  const out: Partial<Record<Category, Balance>> = {};
  const count = (list: readonly LeaveDay[], c: Category) => list.filter((l) => l.category === c).length;
  for (const p of pools) {
    const b = (out[p.category] ??= { total: 0, cap: 0, fixed: 0, auto: 0, unallocated: 0, kept: 0 });
    b.total += totalOf(p);
    b.cap += p.primary ? Math.min(k, totalOf(p)) : p.count;
  }
  for (const [category, b] of Object.entries(out) as [Category, Balance][]) {
    // a shared kind's pins are vacation credits too
    const sharedFixed = category === "vacation" ? shared.reduce((n, c) => n + count(fixed, c), 0) : 0;
    b.fixed = count(fixed, category) + sharedFixed;
    b.auto = count(auto, category);
    const room = Math.max(0, Math.min(b.cap, b.total - b.fixed));
    b.unallocated = Math.max(0, room - b.auto);
    b.kept = Math.max(0, b.total - b.fixed - b.auto - b.unallocated);
  }
  return out;
}
