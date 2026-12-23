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
 *   capped  pins that were the plan's own (a date the optimizer chose, fixed
 *           where it stands, or an accepted suggestion): they count against
 *           what the preset lets the plan place, so saving a suggestion never
 *           unlocks credits kept back for the next one.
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

/**
 * The fixed dates still ahead of `today`. A date fixed for a break that has
 * already happened is history, not a conflict: it can't be planned around
 * and nothing can be done about it, so it stays stored but out of the plan.
 * The same map comes back when nothing has passed, so memos keep.
 */
export function ahead<T>(pins: ReadonlyMap<number, T>, today: number): ReadonlyMap<number, T> {
  for (const day of pins.keys()) if (day < today) return new Map([...pins].filter(([d]) => d >= today));
  return pins;
}

/** The kind whose credits a pin uses: sick or emergency leave that shares vacation leave's balance draws on vacation leave. */
const sourceOf = (category: Category, shared: readonly Category[]) => (shared.includes(category) ? "vacation" : category);

/**
 * Which grant each saved date draws on: the one that lapses soonest, and of
 * two that lapse together the one that began later, so credits that also
 * cover earlier dates are kept for those. When a grant is full, dates already
 * in it move to another that can take them, so every date that can be covered
 * at all is (a matching, not a guess), the earliest dates first.
 *
 * A capped pin prefers a grant the plan may still place, but it is never
 * refused for the lack of one: a date once saved stays saved whatever the
 * visitor later lets suggestions use. Dates no credit can cover are returned
 * as conflicts, never silently dropped.
 */
export function allocate(
  pins: readonly LeaveDay[],
  pools: readonly Pool[],
  shared: readonly Category[],
  capped: ReadonlySet<number> = new Set(),
): { placed: LeaveDay[]; used: Map<Pool, number>; usedCapped: Map<Pool, number>; short: Conflict[] } {
  const held = new Map<Pool, LeaveDay[]>(pools.map((p) => [p, []]));
  const cappedIn = (p: Pool) => held.get(p)!.filter((l) => capped.has(l.day)).length;
  const choices = (pin: LeaveDay) => {
    const source = sourceOf(pin.category, shared);
    const roomy = (p: Pool) => !capped.has(pin.day) || p.count > cappedIn(p);
    return pools
      .filter((p) => p.category === source && p.first <= pin.day && pin.day <= p.last)
      .sort((a, b) => Number(roomy(b)) - Number(roomy(a)) || a.last - b.last || b.first - a.first);
  };
  const seat = (pin: LeaveDay, seen: Set<Pool>): boolean => {
    const open = choices(pin).filter((p) => !seen.has(p));
    const free = open.find((p) => held.get(p)!.length < totalOf(p));
    if (free) {
      held.get(free)!.push(pin);
      return true;
    }
    for (const p of open) {
      if (seen.has(p)) continue;
      seen.add(p);
      for (const other of [...held.get(p)!]) {
        if (!seat(other, seen)) continue;
        held.set(p, [...held.get(p)!.filter((l) => l !== other), pin]);
        return true;
      }
    }
    return false;
  };
  const placed: LeaveDay[] = [];
  const short: Conflict[] = [];
  for (const pin of [...pins].sort((a, b) => a.day - b.day)) {
    if (seat(pin, new Set())) placed.push(pin);
    else short.push({ day: pin.day, category: pin.category, why: choices(pin).length === 0 ? "window" : "balance" });
  }
  const used = new Map<Pool, number>();
  const usedCapped = new Map<Pool, number>();
  for (const [p, list] of held) {
    if (list.length > 0) used.set(p, list.length);
    if (cappedIn(p) > 0) usedCapped.set(p, cappedIn(p));
  }
  return { placed, used, usedCapped, short };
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
  /** The fixed dates that count against the cap. */
  capped: ReadonlySet<number>;
}

export function groundFor(
  base: Setup,
  pools: readonly Pool[],
  shared: readonly Category[],
  k: number,
  pins: ReadonlyMap<number, Category>,
  guards: ReadonlySet<number>,
  weather?: WeatherInput,
  cappedPins: ReadonlySet<number> = new Set(),
): Ground {
  const conflicts: Conflict[] = [];
  const valid: LeaveDay[] = [];
  for (const [day, category] of pins) {
    const conflict = check(base, day, category);
    if (conflict) conflicts.push(conflict);
    else valid.push({ day, category });
  }
  const capped = new Set([...cappedPins].filter((d) => pins.has(d)));
  // the primary pool's count is the ruler's k: that is the cap capped pins are held to
  const limited = pools.map((p) => (p.primary ? { ...p, count: Math.min(k, totalOf(p)) } : p));
  const { placed: placedL, used: usedL, usedCapped, short } = allocate(valid, limited, shared, capped);
  const back = new Map(limited.map((p, i) => [p, pools[i]]));
  const used = new Map([...usedL].map(([p, n]) => [back.get(p)!, n]));
  const placed = placedL;
  conflicts.push(...short);
  conflicts.sort((a, b) => a.day - b.day);
  const left = limited.map((p, i) => {
    const rest = totalOf(p) - (usedL.get(p) ?? 0);
    return { ...pools[i], total: rest, count: Math.max(0, Math.min(p.count - (usedCapped.get(p) ?? 0), rest)) };
  });
  const k2 = left.find((p) => p.primary)?.count ?? 0;
  const liveGuards = [...guards].filter((d) => d >= base.from && d <= base.to && !pins.has(d));
  if (placed.length === 0 && liveGuards.length === 0) return { st: base, k, fixed: [], conflicts, used, pools: left, capped };
  const overrides: Record<string, "off" | "work"> = { ...(base.rules.overrides ?? {}) };
  for (const p of placed) overrides[fromDay(p.day)] = "off";
  const rules = { ...base.rules, overrides, blocked: [...(base.rules.blocked ?? []), ...liveGuards] };
  const st = setup(rules, base.from, base.to, left, k2, weather);
  return { st, k: k2, fixed: placed, conflicts, used, pools: left, capped };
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

export function balances(
  pools: readonly Pool[],
  shared: readonly Category[],
  k: number,
  fixed: readonly LeaveDay[],
  auto: readonly LeaveDay[],
  capped: ReadonlySet<number> = new Set(),
): Partial<Record<Category, Balance>> {
  const out: Partial<Record<Category, Balance>> = {};
  const count = (list: readonly LeaveDay[], c: Category) => list.filter((l) => l.category === c).length;
  const cappedFixed = fixed.filter((l) => capped.has(l.day));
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
    const cappedHere = count(cappedFixed, category) + (category === "vacation" ? shared.reduce((n, c) => n + count(cappedFixed, c), 0) : 0);
    // what the plan may still place: the cap less the capped pins, and never more than is left at all
    const room = Math.max(0, Math.min(b.cap - cappedHere, b.total - b.fixed));
    b.unallocated = Math.max(0, room - b.auto);
    b.kept = Math.max(0, b.total - b.fixed - b.auto - b.unallocated);
  }
  return out;
}

/* ------------------------------------------------- what is still spare */

/**
 * Whether the plan's own dates (`auto`, less `release`) plus `extra` fit the
 * credits the optimizer may place (`pools` as `groundFor` left them: pins
 * already taken out, counts capped by the preset, so kept-back credits are
 * never reached). Each kind separately, points into intervals by earliest
 * deadline, which is exact. Pure and cheap: called for every candidate date.
 */
export function placeable(pools: readonly Pool[], auto: readonly LeaveDay[], extra: readonly LeaveDay[] = [], release: ReadonlySet<number> = new Set()): boolean {
  const items = [...auto.filter((l) => !release.has(l.day)), ...extra];
  const kinds = new Set(items.map((l) => l.category));
  for (const c of kinds) {
    const own = pools.filter((p) => p.category === c);
    const left = new Map(own.map((p) => [p, p.count]));
    for (const l of items.filter((x) => x.category === c).sort((a, b) => a.day - b.day)) {
      let best: Pool | undefined;
      for (const p of own) if ((left.get(p) ?? 0) > 0 && p.first <= l.day && l.day <= p.last && (!best || p.last < best.last)) best = p;
      if (!best) return false;
      left.set(best, left.get(best)! - 1);
    }
  }
  return true;
}

/** The kinds with a credit the plan may still place on `day`, as things stand (less `release`): never a kept-back one. */
export function spareKinds(day: number, pools: readonly Pool[], auto: readonly LeaveDay[], release: ReadonlySet<number> = new Set()): Category[] {
  const kinds = [...new Set(pools.filter((p) => p.count > 0 && p.first <= day && day <= p.last).map((p) => p.category))];
  return kinds.filter((category) => placeable(pools, auto, [{ day, category }], release));
}

/** The last day a credit of this kind usable on `day` may be used: how soon it would lapse. */
export function deadlineOf(day: number, category: Category, pools: readonly Pool[]): number | undefined {
  const own = pools.filter((p) => p.category === category && p.count > 0 && p.first <= day && day <= p.last);
  return own.length ? Math.min(...own.map((p) => p.last)) : undefined;
}
