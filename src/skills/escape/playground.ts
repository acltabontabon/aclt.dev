import { CATEGORIES, PRIORITY, totalOf, type Category, type Pool } from "./leave";
import type { LeaveDay, Setup } from "./optimize";
import { LONG, type DayInfo } from "./plan";

/**
 * The calendar as a playground: what taking or giving back one date does,
 * what a range of dates would cost, and which dates are worth pointing at.
 * Pure and cheap: every answer is worked out from the run of days off around
 * the date alone, so it can follow a pointer. Each is the same number the
 * whole-plan count (`awayOf` in tally.ts) would give; the tests check that.
 *
 * Days away are counted as everywhere else: every date in a run of days off
 * that has leave in it, or that is a long weekend (LONG days or more) on its
 * own, once, from the first day of the plan to wherever the run really ends.
 */

export interface Run {
  start: number;
  end: number;
  /** Days counted: from the first day of the plan. */
  length: number;
}

interface Span {
  /** Index range in `st.days`. */
  a: number;
  b: number;
  leave: number;
}

type Calendar = Pick<Setup, "days" | "from" | "to">;

const indexOf = (st: Calendar, day: number) => day - st.days[0].day;

/** The run of days off (leave included) through index `i`, or null if `i` is a working day. */
function spanAt(st: Calendar, leave: ReadonlySet<number>, i: number): Span | null {
  const off = (j: number) => j >= 0 && j < st.days.length && (st.days[j].off || leave.has(st.days[j].day));
  if (!off(i)) return null;
  let a = i;
  let b = i;
  while (off(a - 1)) a--;
  while (off(b + 1)) b++;
  let n = 0;
  for (let j = a; j <= b; j++) if (leave.has(st.days[j].day)) n++;
  return { a, b, leave: n };
}

/** What a run adds to days away: its days from the first day of the plan, if it is a break at all. */
function worth(st: Calendar, span: Span | null): number {
  if (!span) return 0;
  const start = Math.max(st.days[span.a].day, st.from);
  const end = st.days[span.b].day;
  if (end < start) return 0;
  return span.leave > 0 || span.b - span.a + 1 >= LONG ? end - start + 1 : 0;
}

const runOf = (st: Calendar, span: Span): Run => {
  const start = Math.max(st.days[span.a].day, st.from);
  // to its real end, past where leave can be filed: a break over New Year is as long as it is
  const end = st.days[span.b].day;
  return { start, end, length: Math.max(0, end - start + 1) };
};

/** Days away gained by filing leave on working day `day` (0 if it can't make any difference). */
export function gainOf(st: Calendar, leave: ReadonlySet<number>, day: number): { away: number; run: Run; joins: number } {
  const i = indexOf(st, day);
  const left = spanAt(st, leave, i - 1);
  const right = spanAt(st, leave, i + 1);
  const next = new Set(leave).add(day);
  const joined = spanAt(st, next, i)!;
  return { away: worth(st, joined) - worth(st, left) - worth(st, right), run: runOf(st, joined), joins: (left ? 1 : 0) + (right ? 1 : 0) };
}

/** Days away lost by giving back leave day `day` (a positive number). */
export function lossOf(st: Calendar, leave: ReadonlySet<number>, day: number): { away: number; run: Run } {
  const i = indexOf(st, day);
  const whole = spanAt(st, leave, i)!;
  const without = new Set(leave);
  without.delete(day);
  return { away: worth(st, whole) - worth(st, spanAt(st, without, i - 1)) - worth(st, spanAt(st, without, i + 1)), run: runOf(st, whole) };
}

/* ------------------------------------------------------------- one date */

export type DayState = "past" | "outside" | "off" | "blocked" | "guarded" | "leave" | "work";

export interface Option {
  day: number;
  away: number;
  run: Run;
}

export interface DayLook {
  day: number;
  state: DayState;
  info?: DayInfo;
  /** The run around the date: as it is (a day off or leave), or as it would be once taken (a working day). */
  run?: Run;
  /** Days away gained by taking it; for leave, lost by giving it back. */
  away: number;
  /** Breaks taking it would touch: 2 means it bridges two. */
  joins: number;
  /** Working days at either end of the run that would lengthen it. */
  edges: Option[];
  /** A date within a week that buys more for one credit. */
  better?: Option;
}

/** Can leave go on this date at all, and why not. */
export function stateOf(st: Calendar, leave: ReadonlySet<number>, guards: ReadonlySet<number>, day: number, today: number): DayState {
  const info = st.days[indexOf(st, day)];
  if (!info) return "outside";
  if (leave.has(day)) return day < today ? "past" : "leave";
  if (info.off) return "off";
  if (day < today) return "past";
  if (day < st.from || day > st.to) return "outside";
  if (info.blocked) return "blocked";
  if (guards.has(day)) return "guarded";
  return "work";
}

const usable = (st: Calendar, leave: ReadonlySet<number>, guards: ReadonlySet<number>, day: number, today: number) => stateOf(st, leave, guards, day, today) === "work";

export function look(st: Calendar, leave: ReadonlySet<number>, guards: ReadonlySet<number>, day: number, today: number): DayLook {
  const i = indexOf(st, day);
  const info = st.days[i];
  const state = stateOf(st, leave, guards, day, today);
  const out: DayLook = { day, state, info, away: 0, joins: 0, edges: [] };
  if (state === "work") {
    const g = gainOf(st, leave, day);
    out.run = g.run;
    out.away = g.away;
    out.joins = g.joins;
    let better: Option | undefined;
    for (let d = day - 6; d <= day + 6; d++) {
      if (d === day || !usable(st, leave, guards, d, today)) continue;
      const h = gainOf(st, leave, d);
      if (h.away > g.away && (!better || h.away > better.away || (h.away === better.away && Math.abs(d - day) < Math.abs(better.day - day)))) better = { day: d, away: h.away, run: h.run };
    }
    out.better = better;
    return out;
  }
  if (state === "leave") {
    const l = lossOf(st, leave, day);
    out.run = l.run;
    out.away = -l.away;
  }
  if (state === "off" || state === "leave") {
    const span = spanAt(st, leave, i)!;
    out.run ??= runOf(st, span);
    for (const d of [st.days[span.a].day - 1, st.days[span.b].day + 1]) {
      if (!usable(st, leave, guards, d, today)) continue;
      const g = gainOf(st, leave, d);
      if (g.away > 0) out.edges.push({ day: d, away: g.away, run: g.run });
    }
  }
  return out;
}

/* ------------------------------------------------------------ a range */

export interface RangeLook {
  start: number;
  end: number;
  /** Calendar days chosen. */
  days: number;
  /** Working days that would need leave. */
  work: number[];
  /** Leave already planned inside the range. */
  planned: number[];
  rest: number;
  holidays: { day: number; name: string }[];
  /** Company days off. */
  company: number;
  /** Working days leave can't go on (past, blocked by your employer, outside the plan). */
  closed: number[];
  /** The whole run once the range is taken. */
  run: Run;
  /** Days away gained. */
  away: number;
}

export function lookRange(st: Calendar, leave: ReadonlySet<number>, a: number, b: number, today: number): RangeLook {
  const start = Math.min(a, b);
  const end = Math.max(a, b);
  const out: RangeLook = { start, end, days: end - start + 1, work: [], planned: [], rest: 0, holidays: [], company: 0, closed: [], run: { start, end, length: end - start + 1 }, away: 0 };
  const next = new Set(leave);
  for (let d = start; d <= end; d++) {
    const info = st.days[indexOf(st, d)];
    if (!info) continue;
    if (leave.has(d)) out.planned.push(d);
    else if (info.off) {
      if (info.kind === "rest") out.rest++;
      else if (info.kind === "company-off") out.company++;
      else if (info.holiday) out.holidays.push({ day: d, name: info.holiday.name });
    } else {
      // a guard is the visitor's own: choosing the date again lifts it
      const state = stateOf(st, leave, new Set(), d, today);
      if (state === "work") {
        out.work.push(d);
        next.add(d);
      } else out.closed.push(d);
    }
  }
  let before = 0;
  let after = 0;
  // runs touched by the range, before and after: only they can change
  const seen = new Set<number>();
  for (let d = start - 1; d <= end + 1; d++) {
    const i = indexOf(st, d);
    const s0 = spanAt(st, leave, i);
    if (s0 && !seen.has(s0.a)) {
      seen.add(s0.a);
      before += worth(st, s0);
    }
  }
  const seen2 = new Set<number>();
  let whole: Span | null = null;
  for (let d = start - 1; d <= end + 1; d++) {
    const s1 = spanAt(st, next, indexOf(st, d));
    if (s1 && !seen2.has(s1.a)) {
      seen2.add(s1.a);
      after += worth(st, s1);
      if (!whole || s1.b - s1.a > whole.b - whole.a) whole = s1;
    }
  }
  // an older run that merely touches the range edges is counted on both sides, so the difference is exact
  out.away = after - before;
  if (whole) out.run = runOf(st, whole);
  return out;
}

/* ------------------------------------------------------- which credits */

/**
 * Kinds of leave for dates picked by hand, in the order they are used when
 * the visitor says "allocate automatically": credits that expire or can
 * only be used on some dates first (earliest deadline first), flexible ones
 * next, and protective kinds (sick, emergency) last.
 */
export function autoSplit(days: readonly number[], pools: readonly Pool[], taken: ReadonlyMap<Pool, number>, protect: ReadonlySet<Category>): { leave: LeaveDay[]; missing: number[] } {
  const left = new Map(pools.map((p) => [p, totalOf(p) - (taken.get(p) ?? 0)]));
  const leave: LeaveDay[] = [];
  const missing: number[] = [];
  const rank = (p: Pool) => (protect.has(p.category) ? 1 : 0);
  for (const day of [...days].sort((x, y) => x - y)) {
    let best: Pool | undefined;
    for (const p of pools) {
      if ((left.get(p) ?? 0) <= 0 || day < p.first || day > p.last) continue;
      if (
        !best ||
        rank(p) < rank(best) ||
        (rank(p) === rank(best) && (p.last < best.last || (p.last === best.last && PRIORITY.indexOf(p.category) < PRIORITY.indexOf(best.category))))
      )
        best = p;
    }
    if (!best) {
      missing.push(day);
      continue;
    }
    left.set(best, left.get(best)! - 1);
    leave.push({ day, category: best.category });
  }
  return { leave, missing };
}

/** Credits by kind that dates picked by hand may still use: every credit less what is already fixed. */
export function freeByKind(pools: readonly Pool[], shared: readonly Category[], taken: ReadonlyMap<Pool, number>): Partial<Record<Category, number>> {
  const out: Partial<Record<Category, number>> = {};
  for (const p of pools) out[p.category] = (out[p.category] ?? 0) + totalOf(p) - (taken.get(p) ?? 0);
  for (const c of shared) out[c] = out.vacation ?? 0;
  for (const c of CATEGORIES) if (out[c] === 0) delete out[c];
  return out;
}

/** The longest stretch from `start` the credits can cover, and the latest start that still reaches `end`. */
export function fits(range: RangeLook, can: (days: number[]) => boolean): { shorter?: [number, number]; later?: [number, number] } {
  const out: { shorter?: [number, number]; later?: [number, number] } = {};
  for (let n = range.work.length - 1; n >= 1; n--) {
    if (can(range.work.slice(0, n))) {
      out.shorter = [range.start, range.work[n] - 1];
      break;
    }
  }
  for (let n = 1; n < range.work.length; n++) {
    if (can(range.work.slice(n))) {
      out.later = [range.work[n - 1] + 1, range.end];
      break;
    }
  }
  return out;
}

/* ------------------------------------------------------- opportunities */

export interface Opportunity extends Option {
  /** The dates to take together, and what they cost. */
  days: number[];
  cost: number;
  joins: number;
}

/**
 * The dates worth pointing at: one, two or three working days that, taken
 * together, add the most days away to the plan as it stands: four days or
 * more per credit, or two and a half or more when the break they make leans
 * on a holiday (a plain Friday before a plain weekend is three days for one
 * credit, but there are fifty of those, and they are no secret). Only the best
 * `limit`, never two that share a date, so the calendar never turns into a
 * heatmap; ties go to the bigger gain, then the earlier date. Keyed by every
 * date of each, so pointing at any of them finds it.
 */
export function opportunities(st: Calendar, leave: ReadonlySet<number>, guards: ReadonlySet<number>, today: number, limit = 8): Map<number, Opportunity> {
  const open: number[] = [];
  for (let d = Math.max(st.from, today); d <= st.to; d++) if (usable(st, leave, guards, d, today)) open.push(d);
  const found: Opportunity[] = [];
  for (let i = 0; i < open.length; i++) {
    for (let cost = 1; cost <= 3 && i + cost - 1 < open.length; cost++) {
      const days = open.slice(i, i + cost);
      // only dates that sit together: nothing but days off (or leave already planned) between them
      if (days[cost - 1] - days[0] > 7) break;
      let between = true;
      for (let d = days[0]; d <= days[cost - 1] && between; d++) {
        const info = st.days[indexOf(st, d)];
        if (!days.includes(d) && !(info?.off || leave.has(d))) between = false;
      }
      if (!between) break;
      const range = lookRange(st, leave, days[0], days[cost - 1], today);
      let gift = false;
      for (let d = range.run.start; d <= range.run.end && !gift; d++) {
        const info = st.days[indexOf(st, d)];
        gift = !!info && (info.kind === "holiday" || info.kind === "company-off");
      }
      const enough = range.away >= 4 * cost || (gift && range.away >= 2.5 * cost);
      if (enough) found.push({ day: days[0], days, cost, away: range.away, run: range.run, joins: 0 });
    }
  }
  found.sort((a, b) => b.away / b.cost - a.away / a.cost || b.away - a.away || a.day - b.day);
  const out = new Map<number, Opportunity>();
  let taken = 0;
  for (const o of found) {
    if (taken >= limit) break;
    if (o.days.some((d) => out.has(d)) || [...out.values()].some((x) => x.run.start <= o.run.end && x.run.end >= o.run.start)) continue;
    for (const d of o.days) out.set(d, o);
    taken++;
  }
  return out;
}
