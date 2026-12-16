import { weekday } from "../lib/days";
import { deadlineOf, placeable, spareKinds, type Ground } from "./around";
import { PRIORITY, type Category, type Preset } from "./leave";
import type { LeaveDay, Setup } from "./optimize";
import { gainOf, lossOf, stateOf, type Run } from "./playground";
import { awayOf } from "./tally";
import { TRUST, type Tier } from "./weather/forecast";
import { forecastKnown, type DayView } from "./weather/model";
import { judgeRun, RANK, type Activity, type Level } from "./weather/suitability";

/**
 * Weather opportunities: a few dates in the next two weeks worth taking off
 * because the forecast suits what the visitor wants to do with them, and how
 * to pay for each. Pure and deterministic: the same calendar, credits and
 * forecast always give the same list, in the same order.
 *
 * KINDS
 *
 *   extend      one or two working days that join days off (a weekend, a
 *               holiday, leave already planned) into three days or more.
 *   standalone  one day on its own, for staying in (Bed Rot) or getting out
 *               briefly (Touch Grass), placed where it interrupts a long
 *               stretch of work rather than right after a break.
 *   rescue      a planned break in the forecast's reach that the forecast
 *               turned against (or that has a hazard), moved to nearby dates
 *               with better weather, the same leave or less.
 *   already     a planned break the forecast already likes: nothing to do.
 *
 * HARD CONSTRAINTS (checked before anything is ranked)
 *
 *   - Only a fresh forecast: a stale copy suggests nothing.
 *   - Every date to take is a working day the visitor can still file
 *     (tomorrow or later, not blocked, not kept free, inside the plan),
 *     judged by the forecast itself (never an average standing in for a
 *     missing figure), and of a tier the preset allows.
 *   - No day of the resulting break has a hazard in the forecast, whatever
 *     the break's overall word; at least half of its days are known to the
 *     forecast (the rest are said to be averages).
 *   - Paid for legally: a credit the plan may still place (never one kept
 *     back, never emergency leave, sick leave only for a recovery day when
 *     the visitor allowed it and the preset leaves room), or one of the
 *     optimizer's own dates moved, keeping its exact kind. Dates the visitor
 *     fixed are never moved.
 *
 * FUNDING, in order: a spare credit (an expiring one first), else a date the
 * optimizer placed: the one whose removal costs the fewest days away (exact:
 * `lossOf` sees a break split in two), nearby (three weeks) before distant at
 * the same cost, a worse-weather source first, then the earlier one.
 *
 * RANKING (lexicographic, then stable): rescue first; weather level, then
 * the worst day's (a fine week with one washout loses to a fine week); how
 * persuasive the evidence (3-day forecast, then 7-day, then the outlook);
 * days away gained per credit spent, then in all; how long a stretch of work it interrupts; spare before
 * moved, then fewer days away lost; fewer credits; the earlier date. No two
 * suggestions share a date, a break or a source. The preset decides how
 * bold the list may be (APPETITE): how good the weather must be, whether a
 * single day or an outlook day may be suggested, and how many days away a
 * better forecast may cost.
 */

export type ChanceKind = "extend" | "standalone" | "rescue" | "already";
export type Funding = "spare" | "expiring" | "nearby" | "distant";
export type Reason = "weekend" | "holiday" | "local" | "leave" | "birthday" | "expiring" | "payday";

export interface RestContext {
  /** Working days since the last break (three days off or more, or any leave). */
  since: number;
  /** Working days until the next one. */
  until: number;
  /** Calendar days since the last break ended. */
  sinceDays: number;
}

export interface Chance {
  /** Stable: the kind and the dates, so a dismissal or a remark sticks to it. */
  id: string;
  kind: ChanceKind;
  /** Dates to fix, with exactly the kind of leave shown. */
  take: LeaveDay[];
  /** The optimizer's dates that stop being leave to pay for it. */
  release: LeaveDay[];
  /** The days off in a row the dates make (or, for "already", are). */
  run: Run;
  /** For a rescue: the break as it is now, and how the forecast sees it. */
  before?: Run;
  beforeLevel?: Level;
  beforeHazard?: string;
  /** The plan the forecast would make, offered after the plan was made without it. */
  replan?: boolean;
  /** The plan's days away after, less before: the same count as everywhere on the page. */
  away: number;
  /** Credits used (positive) or given back (negative). */
  credits: number;
  funding: Funding[];
  /** Days away lost where credits come from, for each released date. */
  losses: number[];
  level: Level;
  worst: Level;
  /** The least persuasive evidence among the dates to take. */
  tier: Tier;
  /** The run's days, as the weather sees them. */
  days: DayView[];
  /** Days of the run the forecast itself judged. */
  known: number;
  reasons: Reason[];
  context?: RestContext;
  /** When a move gives up days away for better weather: how many, for how many steps of weather. */
  tradeoff?: { lost: number; steps: number };
}

export interface Appetite {
  limit: number;
  extend: Level;
  /** Weakest weather a single day needs, or null: never. */
  standalone: Level | null;
  /** Working days a stretch must reach for a single day to interrupt it. */
  stretch: number;
  /** Whether the extended outlook (days 8–16) may back an extend. */
  outlook: boolean;
  /** Days away a move may give up, and the steps of weather each needs. */
  trade: { lost: number; steps: number }[];
}

/** How bold each preset is. Leave caps are the preset's own business (leave.ts): this only shapes the suggestions. */
export const APPETITE: Record<Preset, Appetite> = {
  // only moves that cost no days away, only the best weather, never a day on its own
  model: { limit: 2, extend: "excellent", standalone: null, stretch: Infinity, outlook: false, trade: [] },
  // a day or so for a clearly better sky, up to three for a much better one
  strategic: { limit: 3, extend: "favorable", standalone: "excellent", stretch: 8, outlook: true, trade: [{ lost: 1, steps: 1 }, { lost: 3, steps: 2 }] },
  custom: { limit: 3, extend: "favorable", standalone: "excellent", stretch: 8, outlook: true, trade: [{ lost: 1, steps: 1 }, { lost: 3, steps: 2 }] },
  // villain arc: experience over arithmetic, within reason, and always said
  boss: { limit: 3, extend: "favorable", standalone: "favorable", stretch: 6, outlook: true, trade: [{ lost: 2, steps: 1 }, { lost: 5, steps: 2 }] },
};

/** Suggestions look this far ahead: tomorrow to the forecast's last day. */
export const REACH = 15;
/** "Nearby" for a credit moved from elsewhere: three weeks either way. */
export const NEARBY = 21;

export interface ChanceInput {
  /** The real calendar. */
  st: Setup;
  /** What the optimizer may still place, pins already taken out (`groundFor`). */
  ground: Pick<Ground, "pools">;
  /** Every leave day of the plan, by kind. */
  leave: ReadonlyMap<number, Category>;
  /** The optimizer's own dates: the only ones a suggestion may move. */
  auto: readonly LeaveDay[];
  /** Dates the visitor fixed: never moved, never suggested away. */
  pins: ReadonlySet<number>;
  guards: ReadonlySet<number>;
  today: number;
  /** The evidence for a day (fresh forecast where it knows, averages elsewhere). */
  view: (day: number) => DayView;
  /** The forecast is fresh: without it, nothing is suggested. */
  fresh: boolean;
  activity: Activity;
  preset: Preset;
  /** Sick leave may pay for a recovery day. */
  recovery: boolean;
  birthday?: ReadonlySet<number>;
  paydays?: ReadonlySet<number>;
  /** How many to return: the page asks for a couple more than it shows, so one failing the final check has a stand-in. */
  limit?: number;
}

const ORDER_OF = (c: Category) => PRIORITY.indexOf(c);

/** A day off or leave in the plan. */
const offIn = (st: Setup, leave: ReadonlySet<number>, day: number) => {
  const info = st.days[day - st.days[0].day];
  return !!info && (info.off || leave.has(day));
};

/** How long a stretch of work a date sits in: working days back to the last break and on to the next. Only the calendar, nothing about anyone. */
export function restContext(st: Setup, leave: ReadonlySet<number>, day: number, limit = 120): RestContext {
  const isBreak = (a: number, b: number) => {
    let hasLeave = false;
    for (let x = a; x <= b; x++) if (leave.has(x)) hasLeave = true;
    return hasLeave || b - a + 1 >= 3;
  };
  const walk = (step: 1 | -1) => {
    let work = 0;
    let x = day + step;
    for (let n = 0; n < limit; n++) {
      if (!st.days[x - st.days[0].day]) break;
      if (offIn(st, leave, x)) {
        // the whole run of days off this belongs to
        let a = x;
        let b = x;
        while (offIn(st, leave, a - 1)) a--;
        while (offIn(st, leave, b + 1)) b++;
        if (isBreak(a, b)) return { work, edge: step < 0 ? b : a };
        x = step < 0 ? a - 1 : b + 1;
        continue;
      }
      work++;
      x += step;
    }
    return { work, edge: day - step * limit };
  };
  const back = walk(-1);
  const on = walk(1);
  return { since: back.work, until: on.work, sinceDays: day - back.edge - 1 };
}

const rank = (l: Level) => RANK[l];
const atLeast = (l: Level, floor: Level) => RANK[l] >= RANK[floor];

/** The kinds a date may be paid with, best first, for this purpose. */
function kindOrder(kinds: readonly Category[], day: number, input: ChanceInput, recovery: boolean): Category[] {
  const pools = input.ground.pools;
  const allowed = kinds.filter((c) => c !== "emergency" && (c !== "sick" || (recovery && input.recovery)));
  const purpose = (c: Category) => (recovery ? (c === "wellness" ? 0 : c === "sick" ? 1 : 2) : 0);
  const lapses = (c: Category) => ((deadlineOf(day, c, pools) ?? Infinity) < input.st.to ? 0 : 1);
  return [...allowed].sort((a, b) => purpose(a) - purpose(b) || lapses(a) - lapses(b) || ORDER_OF(a) - ORDER_OF(b));
}

interface Paid {
  take: LeaveDay[];
  release: LeaveDay[];
  funding: Funding[];
  losses: number[];
}

/**
 * Pays for `days`: spare credits first, then the optimizer's dates moved,
 * each keeping its kind. Null when nothing legal pays for them.
 */
/** Credits and dates other suggestions on the list already use: a suggestion is paid for as if they were taken too. */
interface Claimed {
  taken: readonly LeaveDay[];
  freed: ReadonlySet<number>;
  /** Sources already tried and found wanting: the next cheapest is tried instead. */
  avoid?: ReadonlySet<number>;
}

/** How many sources a suggestion may try before giving up: a bounded search, never every date in the plan. */
const TRIES = 6;

const NOTHING: Claimed = { taken: [], freed: new Set() };

function pay(days: readonly number[], around: Run, input: ChanceInput, recovery: boolean, leaveSet: ReadonlySet<number>, claimed: Claimed = NOTHING): Paid | null {
  const take: LeaveDay[] = [];
  const release: LeaveDay[] = [];
  const funding: Funding[] = [];
  const losses: number[] = [];
  const released = new Set<number>(claimed.freed);
  const pools = input.ground.pools;
  const placed = [...input.auto, ...claimed.taken];
  for (const day of days) {
    const spare = kindOrder(spareKinds(day, pools, [...placed, ...take], released), day, input, recovery);
    if (spare.length > 0) {
      const c = spare[0];
      take.push({ day, category: c });
      funding.push((deadlineOf(day, c, pools) ?? Infinity) < input.st.to ? "expiring" : "spare");
      continue;
    }
    // a date the optimizer placed, moved here with its own kind
    const candidates = input.auto
      // never the break being made (that would only shorten it), never a date the visitor fixed, never the past
      .filter((l) => !released.has(l.day) && !claimed.avoid?.has(l.day) && (l.day < around.start - 1 || l.day > around.end + 1) && !input.pins.has(l.day) && l.day > input.today)
      .filter((l) => kindOrder([l.category], day, input, recovery).length > 0)
      .filter((l) => placeable(pools, [...placed, ...take], [{ day, category: l.category }], new Set([...released, l.day])))
      .map((l) => ({ l, loss: lossOf(input.st, leaveSet, l.day).away, near: Math.abs(l.day - day) <= NEARBY, level: rank(input.view(l.day).judgement.level) }))
      .sort((a, b) => a.loss - b.loss || Number(b.near) - Number(a.near) || a.level - b.level || a.l.day - b.l.day);
    const best = candidates[0];
    if (!best) return null;
    take.push({ day, category: best.l.category });
    release.push(best.l);
    released.add(best.l.day);
    funding.push(best.near ? "nearby" : "distant");
    losses.push(best.loss);
  }
  return { take, release, funding, losses };
}

/** The weather of a run of days: its word, its worst day, how much of it the forecast knows, and whether any day is dangerous. */
function weatherOf(run: Run, input: ChanceInput) {
  const days: DayView[] = [];
  for (let d = run.start; d <= run.end; d++) days.push(input.view(d));
  const judged = judgeRun(days.map((v) => v.judgement.level));
  return { days, level: judged.level, worst: judged.worst, known: days.filter(forecastKnown).length, hazard: days.some((v) => !!v.judgement.hazard) };
}

const tierFloor = (tiers: Tier[]): Tier => tiers.reduce((a, b) => (TRUST[b] < TRUST[a] ? b : a), "now");

function reasonsOf(run: Run, take: readonly LeaveDay[], funding: readonly Funding[], input: ChanceInput, leaveSet: ReadonlySet<number>): Reason[] {
  const out = new Set<Reason>();
  for (let d = run.start; d <= run.end; d++) {
    const info = input.st.days[d - input.st.days[0].day];
    if (!info) continue;
    if (info.off && info.kind === "rest") out.add("weekend");
    if (info.off && info.holiday && info.holiday.type !== "special-working") out.add(info.holiday.local ? "local" : "holiday");
    if (leaveSet.has(d)) out.add("leave");
    if (input.paydays?.has(d) || input.paydays?.has(d - 1)) out.add("payday");
  }
  if (take.some((l) => l.category === "birthday" || input.birthday?.has(l.day))) out.add("birthday");
  if (funding.includes("expiring")) out.add("expiring");
  return [...out];
}

/** The steps of weather a move must gain to give up `lost` days away, or undefined: not allowed. */
const stepsFor = (appetite: Appetite, lost: number) => (lost <= 0 ? 0 : appetite.trade.find((t) => t.lost >= lost)?.steps);

export function chances(input: ChanceInput): { list: Chance[]; already?: Chance } {
  if (!input.fresh) return { list: [] };
  const { st, today, activity } = input;
  const appetite = APPETITE[input.preset];
  const leaveSet = new Set(input.leave.keys());
  const recovery = activity === "bedrot";
  const usable = (day: number) => stateOf(st, leaveSet, input.guards, day, today) === "work";
  const tierOk = (v: DayView, single: boolean) => forecastKnown(v) && (v.tier !== "outlook" || (appetite.outlook && !single));
  const before = awayOf(st, leaveSet);
  const found: Chance[] = [];

  const open: number[] = [];
  for (let d = today + 1; d <= Math.min(today + REACH, st.to); d++) if (d >= st.from && usable(d)) open.push(d);

  /* -------------------------------------------- extend and standalone */
  const groups: number[][] = [];
  for (let i = 0; i < open.length; i++) {
    groups.push([open[i]]);
    const next = open[i + 1];
    if (next === undefined || next - open[i] > 4) continue;
    // two dates that only have days off (or leave) between them
    let between = true;
    for (let d = open[i] + 1; d < next; d++) if (!offIn(st, leaveSet, d)) between = false;
    if (between) groups.push([open[i], next]);
  }
  /** One group of dates as a suggestion, paid for around what `claimed` already uses; null when it doesn't qualify. */
  const evaluate = (days: readonly number[], claimed: Claimed = NOTHING): Chance | null => {
    const views = days.map(input.view);
    // the run as it would be if nothing had to move to pay for it: a quick first look
    const first = gainOf(st, new Set([...leaveSet, ...days.slice(1)]), days[0]).run;
    const single = first.length === 1;
    if (!views.every((v) => tierOk(v, single))) return null;
    if (single) {
      if (days.length > 1 || appetite.standalone === null || (activity !== "bedrot" && activity !== "grass")) return null;
    } else if (first.length < 3) return null;
    let context: RestContext | undefined;
    if (single) {
      context = restContext(st, leaveSet, days[0]);
      if (context.since < 3 || context.since + context.until + 1 < appetite.stretch) return null;
    }
    const tried = new Set<number>();
    for (let attempt = 0; attempt < TRIES; attempt++) {
      const paid = pay(days, first, input, recovery, leaveSet, { ...claimed, avoid: new Set([...(claimed.avoid ?? []), ...tried]) });
      if (!paid) return null;
      const c = judge(days, views, single, context, paid);
      if (c !== "trade") return c;
      // the weather wasn't worth that source: try the next one
      for (const r of paid.release) tried.add(r.day);
    }
    return null;
  };
  /** A paid-for group as a suggestion: null if the weather or the arithmetic says no, "trade" if only the source was too dear. */
  const judge = (days: readonly number[], views: DayView[], single: boolean, context: RestContext | undefined, paid: Paid): Chance | null | "trade" => {
    const nextLeave = new Set(leaveSet);
    for (const r of paid.release) nextLeave.delete(r.day);
    for (const t of paid.take) nextLeave.add(t.day);
    // the run as it really will be, with the released dates gone
    const run = gainOf(st, new Set([...nextLeave].filter((d) => d !== days[0])), days[0]).run;
    if (!single && run.length < 3) return null;
    const w = weatherOf(run, input);
    if (w.hazard || w.known * 2 < w.days.length) return null;
    if (!atLeast(w.level, single ? appetite.standalone! : appetite.extend)) return null;
    const away = awayOf(st, nextLeave) - before;
    const lost = -Math.min(0, away);
    let tradeoff: Chance["tradeoff"];
    if (paid.release.length > 0) {
      // what the move gives up, against what the weather gains: each source on whatever evidence it has (far ones: averages)
      const sourceLevel = Math.min(...paid.release.map((r) => rank(input.view(r.day).judgement.level)));
      const steps = rank(w.level) - sourceLevel;
      const need = stepsFor(appetite, lost);
      if (need === undefined || steps < need) return "trade";
      // a move that buys neither days nor weather isn't a suggestion
      if (away <= 0 && steps <= 0) return "trade";
      if (lost > 0) tradeoff = { lost, steps };
    } else if (away <= 0) return null;
    return {
      id: `${single ? "standalone" : "extend"}:${paid.take.map((t) => `${t.day}${t.category[0]}`).join(",")}:${paid.release.map((r) => r.day).join(",")}`,
      kind: single ? "standalone" : "extend",
      take: paid.take,
      release: paid.release,
      run,
      away,
      credits: paid.take.length - paid.release.length,
      funding: paid.funding,
      losses: paid.losses,
      level: w.level,
      worst: w.worst,
      tier: tierFloor(views.map((v) => v.tier)),
      days: w.days,
      known: w.known,
      reasons: reasonsOf(run, paid.take, paid.funding, input, leaveSet),
      context: context ?? restContext(st, leaveSet, days[0]),
      tradeoff,
    };
  };
  const groupOf = new Map<Chance, readonly number[]>();
  for (const days of groups) {
    const c = evaluate(days);
    if (c) {
      found.push(c);
      groupOf.set(c, days);
    }
  }

  /* -------------------------------------------- rescue and already */
  let already: Chance | undefined;
  const autoSet = new Set(input.auto.map((l) => l.day));
  const seen = new Set<number>();
  for (let d = today + 1; d <= today + REACH; d++) {
    if (!leaveSet.has(d) || seen.has(d)) continue;
    const start = (() => {
      let a = d;
      while (offIn(st, leaveSet, a - 1)) a--;
      return Math.max(a, st.from);
    })();
    let end = d;
    while (offIn(st, leaveSet, end + 1)) end++;
    end = Math.min(end, st.to);
    const own: LeaveDay[] = [];
    for (let x = start; x <= end; x++) {
      seen.add(x);
      if (leaveSet.has(x)) own.push({ day: x, category: input.leave.get(x)! });
    }
    const run: Run = { start, end, length: end - start + 1 };
    const w = weatherOf(run, input);
    if (w.known * 2 < w.days.length) continue;
    const views = own.map((l) => input.view(l.day));
    if (!w.hazard && atLeast(w.level, "favorable")) {
      // nothing to do but say so, once, the best of them; only for the optimizer's own breaks: a date chosen on purpose isn't luck
      if (own.some((l) => input.pins.has(l.day))) continue;
      const c: Chance = { id: `already:${start}`, kind: "already", take: [], release: [], run, away: 0, credits: 0, funding: [], losses: [], level: w.level, worst: w.worst, tier: tierFloor(views.map((v) => v.tier)), days: w.days, known: w.known, reasons: [] };
      if (!already || rank(c.level) > rank(already.level)) already = c;
      continue;
    }
    if (!w.hazard && atLeast(w.level, "mixed")) continue;
    // the break the forecast turned on: only the optimizer's own dates may move
    if (own.some((l) => !autoSet.has(l.day))) continue;
    const rescue = rescueOf(run, own, w, input, leaveSet, before, appetite);
    if (rescue) found.push(rescue);
  }

  /* -------------------------------------------- rank and choose */
  const kindRank = (c: Chance) => (c.kind === "rescue" ? 0 : 1);
  const fundRank = (c: Chance) => Math.max(0, ...c.funding.map((f) => (f === "spare" || f === "expiring" ? 0 : f === "nearby" ? 1 : 2)));
  const relief = (c: Chance) => (c.context ? Math.min(c.context.since, c.context.until) : 0);
  found.sort(
    (a, b) =>
      kindRank(a) - kindRank(b) ||
      rank(b.level) - rank(a.level) ||
      rank(b.worst) - rank(a.worst) ||
      TRUST[b.tier] - TRUST[a.tier] ||
      b.away / Math.max(1, b.credits) - a.away / Math.max(1, a.credits) ||
      b.away - a.away ||
      relief(b) - relief(a) ||
      fundRank(a) - fundRank(b) ||
      a.losses.reduce((n, x) => n + x, 0) - b.losses.reduce((n, x) => n + x, 0) ||
      a.credits - b.credits ||
      a.take[0].day - b.take[0].day ||
      (a.id < b.id ? -1 : 1),
  );
  // greedily, best first: each one must still be payable with what the ones before it use, or be paid for again from the next source
  const list: Chance[] = [];
  const used = new Set<number>();
  const runs: Run[] = [];
  const taken: LeaveDay[] = [];
  const freed = new Set<number>();
  const fits = (c: Chance) =>
    ![...c.take.map((t) => t.day), ...c.release.map((r) => r.day)].some((d) => used.has(d)) &&
    placeable(input.ground.pools, [...input.auto, ...taken], c.take.filter((t) => !leaveSet.has(t.day)), new Set([...freed, ...c.release.map((r) => r.day)]));
  for (const first of found) {
    if (list.length >= (input.limit ?? appetite.limit)) break;
    if (runs.some((r) => r.start <= first.run.end + 1 && r.end >= first.run.start - 1)) continue;
    let c: Chance | null = first;
    if (!fits(c)) {
      const days = groupOf.get(first);
      c = days ? evaluate(days, { taken, freed, avoid: used }) : null;
      if (!c || !fits(c) || runs.some((r) => r.start <= c!.run.end + 1 && r.end >= c!.run.start - 1)) continue;
    }
    for (const d of [...c.take.map((t) => t.day), ...c.release.map((r) => r.day)]) used.add(d);
    for (const t of c.take) if (!leaveSet.has(t.day)) taken.push(t);
    for (const r of c.release) freed.add(r.day);
    runs.push(c.run);
    list.push(c);
  }
  return { list, already: already && !list.some((c) => c.before && c.before.start === already!.run.start) ? already : undefined };
}

/**
 * Better dates for a break the forecast turned on: windows starting in the
 * forecast's reach, needing no more leave than the break had, about as long
 * (the preset decides how much shorter), each date paid for with one of the
 * break's own credits of the same kind, and better weather by at least a
 * step (or no hazard instead of one).
 */
function rescueOf(run: Run, own: readonly LeaveDay[], w: ReturnType<typeof weatherOf>, input: ChanceInput, leaveSet: ReadonlySet<number>, before: number, appetite: Appetite): Chance | null {
  const { st, today } = input;
  const releasing = new Set(own.map((l) => l.day));
  const rest = new Set([...leaveSet].filter((d) => !releasing.has(d)));
  const usable = (day: number) => stateOf(st, rest, input.guards, day, today) === "work";
  const shortest = run.length - Math.max(0, ...appetite.trade.map((t) => t.lost));
  let best: Chance | null = null;
  for (let start = today + 1; start <= today + REACH; start++) {
    for (let cost = 1; cost <= own.length; cost++) {
      // the working days from `start`, `cost` of them, with only days off between
      const days: number[] = [];
      let x = start;
      while (days.length < cost && x <= today + REACH + 7) {
        if (usable(x)) days.push(x);
        else if (!offIn(st, rest, x)) break;
        x++;
      }
      if (days.length < cost || days[0] !== start) continue;
      if (days.every((d) => releasing.has(d))) continue;
      const after = new Set([...rest, ...days]);
      const r = gainOf(st, new Set([...rest, ...days.slice(1)]), days[0]).run;
      if (r.length < Math.max(3, shortest)) continue;
      const views = days.map(input.view);
      if (!views.every((v) => forecastKnown(v) && (v.tier !== "outlook" || appetite.outlook))) continue;
      const nw = weatherOf(r, input);
      if (nw.hazard || nw.known * 2 < nw.days.length) continue;
      const steps = rank(nw.level) - rank(w.level);
      if (steps < 1 && !w.hazard) continue;
      // each date uses one of the break's own credits: a date it keeps keeps its kind, a new one takes a kind it gave up
      const kinds = own.filter((l) => !days.includes(l.day));
      const take: LeaveDay[] = own.filter((l) => days.includes(l.day));
      for (const d of days) {
        if (releasing.has(d)) continue;
        const i = kinds.findIndex((l) => placeable(input.ground.pools, input.auto, [...take, { day: d, category: l.category }], releasing));
        if (i < 0) break;
        take.push({ day: d, category: kinds[i].category });
        kinds.splice(i, 1);
      }
      take.sort((a, b) => a.day - b.day);
      if (take.length < days.length) continue;
      const away = awayOf(st, after) - before;
      const lost = -Math.min(0, away);
      const need = stepsFor(appetite, lost);
      if (need === undefined || (steps < need && !w.hazard)) continue;
      const release = own.filter((l) => !days.includes(l.day));
      const c: Chance = {
        id: `rescue:${run.start}:${take.map((t) => t.day).join(",")}`,
        kind: "rescue",
        // the whole new break is fixed, dates it keeps included, so a reload can't move any of it
        take,
        release,
        run: r,
        before: run,
        beforeLevel: w.level,
        beforeHazard: w.days.find((v) => v.judgement.hazard)?.judgement.hazard,
        away,
        credits: take.length - own.length,
        funding: take.map(() => "nearby" as const),
        losses: [],
        level: nw.level,
        worst: nw.worst,
        tier: tierFloor(views.map((v) => v.tier)),
        days: nw.days,
        known: nw.known,
        reasons: reasonsOf(r, take, [], input, rest),
        tradeoff: lost > 0 ? { lost, steps } : undefined,
      };
      if (
        !best ||
        rank(c.level) > rank(best.level) ||
        (rank(c.level) === rank(best.level) && (c.away > best.away || (c.away === best.away && (c.credits < best.credits || (c.credits === best.credits && Math.abs(c.run.start - run.start) < Math.abs(best.run.start - run.start))))))
      )
        best = c;
    }
  }
  return best;
}

/* ------------------------------------------------------------ checking */

export interface Committed {
  leave: readonly LeaveDay[];
  gaveWay: readonly number[];
  conflicts: number;
}

/**
 * A suggestion checked against the whole plan it would make, by the same
 * functions a real edit is committed with (`simulate`: apply → groundFor →
 * arrange). Valid only if nothing gave way, nothing conflicts, every date to
 * take is leave of exactly the kind shown, every other leave day keeps its
 * kind, and nothing else appeared. Returns the exact days-away change.
 */
export function verify(chance: Chance, st: Setup, before: readonly LeaveDay[], simulate: (take: readonly LeaveDay[], release: readonly number[]) => Committed): { away: number } | null {
  const after = simulate(chance.take, chance.release.map((r) => r.day));
  if (after.gaveWay.length > 0 || after.conflicts > 0) return null;
  const releasing = new Set(chance.release.map((r) => r.day));
  const expected = new Map<number, Category>(before.filter((l) => !releasing.has(l.day)).map((l) => [l.day, l.category]));
  for (const t of chance.take) expected.set(t.day, t.category);
  if (after.leave.length !== expected.size) return null;
  for (const l of after.leave) if (expected.get(l.day) !== l.category) return null;
  const away = awayOf(st, new Set(after.leave.map((l) => l.day))) - awayOf(st, new Set(before.map((l) => l.day)));
  return away === chance.away ? { away } : null;
}

/** "Wednesday", for buttons. */
export const weekdayName = (day: number) => ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][weekday(day)];
