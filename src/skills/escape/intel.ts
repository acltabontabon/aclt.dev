import { daysInMonth, fromDay } from "../lib/days";
import type { Payday } from "../payday/schedule";
import { allocate } from "./around";
import { totalOf, type Category, type Pool } from "./leave";
import { planOf, type Plan, type Setup } from "./optimize";
import { liquidity } from "./payday";
import { breaksOf, LONG, type DayInfo, type Window } from "./plan";

/**
 * What else is true about a plan: facts worked out from the calendar and the
 * plan's own dates, never from anything new the visitor has to type. Pure
 * and deterministic. Each insight is a typed fact with a weight (how much it
 * is worth saying first); the words and the jokes are Insights.tsx and
 * flavor.ts, and they never add to these.
 *
 * Nothing here changes a plan. Where an insight suggests a different plan
 * (a better-spread break, rescuing credits), the suggestion is checked as a
 * whole plan (`planOf`) and only offered; choosing it is the visitor's.
 */

export interface LocalFact {
  id: "local";
  weight: number;
  place: string;
  /** Days away gained and credits saved against the same plan on national holidays only. */
  days: number;
  credits: number;
  /** Local days off in the plan's range, and what each landed on. */
  holidays: { day: number; name: string; onRest: boolean; shared: boolean }[];
  /** Breaks in the plan with a local day off inside. */
  touched: number;
}

export interface OneCreditFact {
  id: "one-credit";
  weight: number;
  w: Window;
  inPlan: boolean;
}

export interface RescueFact {
  id: "rescue";
  weight: number;
  category: Category;
  /** Credits this plan leaves unused before they expire. */
  count: number;
  /** Kept back by the visitor, and expiring too. */
  kept: number;
  /** The last day they can be used. */
  last: number;
  /** A break that would use some of them, checked as a whole plan. */
  suggestion?: { w: Window; plan: Plan };
}

export interface SentenceFact {
  id: "sentence";
  weight: number;
  /** The longest stretch without a break of LONG days or more, and where it is. */
  days: number;
  from: number;
  to: number;
  better?: { days: number; moved: Window; into: Window; plan: Plan; away: number; credits: number };
}

export interface CollisionFact {
  id: "collision";
  weight: number;
  days: { day: number; names: string[]; why: "rest" | "together" }[];
}

export interface ReentryFact {
  id: "reentry";
  weight: number;
  breaks: { w: Window; back: number; workdays: number }[];
}

export interface PaydayFact {
  id: "payday";
  weight: number;
  breaks: { w: Window; payday: Payday; gap: number }[];
}

export interface CrowdFact {
  id: "crowd";
  weight: number;
  breaks: Window[];
}

export interface GovernmentFact {
  id: "government";
  weight: number;
  /** Days away in long weekends that need no leave at all, and how many. */
  days: number;
  breaks: number;
  /** Of the plan's days away, those that aren't leave: what the calendar contributes. */
  given: number;
  total: number;
}

export interface PartTimerFact {
  id: "parttimer";
  weight: number;
  /** Whole weeks with a working day fewer: already, and with this plan. */
  base: number;
  total: number;
}

export interface MonthFact {
  id: "month";
  weight: number;
  year: number;
  month: number;
  leave: number;
}

export interface IncidentFact {
  id: "incident";
  weight: number;
  year: number;
  month: number;
  /** Scheduled working days left in that month after the plan's leave. */
  workdays: number;
  usual: number;
}

export interface SabbaticalFact {
  id: "sabbatical";
  weight: number;
  /** The longest single break the same credits can buy. */
  w: Window;
  /** The plan's own longest break. */
  longest: number;
}

export interface ReserveFact {
  id: "reserve";
  weight: number;
  /** Protective credits the plan never touches, by kind. */
  kinds: [Category, number][];
}

export interface DiminishingFact {
  id: "diminishing";
  weight: number;
  /** The last credits the plan spends, and the days away they add between them. */
  credits: number;
  days: number;
}

export type Insight = LocalFact | OneCreditFact | RescueFact | SentenceFact | CollisionFact | ReentryFact | PaydayFact | CrowdFact | GovernmentFact | PartTimerFact | MonthFact | IncidentFact | SabbaticalFact | ReserveFact | DiminishingFact;

/* ----------------------------------------------------------- local days */

export function unclaimed(st: Setup, plan: Plan, baseline: Plan, place: string): LocalFact | null {
  const holidays: LocalFact["holidays"] = [];
  for (const d of st.days) {
    if (d.day < st.from || d.day > st.to) continue;
    const local = d.holidays.filter((h) => h.local && h.type !== "special-working");
    if (local.length === 0) continue;
    holidays.push({ day: d.day, name: local[0].name, onRest: d.kind === "rest", shared: d.holidays.some((h) => !h.local && h.type !== "special-working") });
  }
  if (holidays.length === 0) return null;
  const days = plan.days - baseline.days;
  const credits = baseline.credits - plan.credits;
  const touched = plan.breaks.filter((b) => holidays.some((h) => h.day >= b.start && h.day <= b.end)).length;
  // no gain is said quietly, never celebrated
  // a workplace that changes nothing isn't news: said only when it buys days or saves credits
  if (days <= 0 && credits <= 0) return null;
  return { id: "local", weight: 100, place, days, credits, holidays, touched };
}

/* ------------------------------------------------------- one good credit */

/**
 * The longest break one credit can buy (4 days or more), and whether the plan
 * has it. Only breaks that aren't already a free long weekend: a credit that
 * adds one day to a free five-day weekend buys one day, not six.
 */
export function oneCredit(st: Setup, plan: Plan, k: number): OneCreditFact | null {
  const free = breaksOf(st.days, new Set(), st.from, st.to, true).filter((b) => b.full >= LONG);
  const candidates = st.windows
    .filter((w) => w.leave.length === 1 && w.full >= LONG + 1 && !free.some((b) => b.start <= w.end && b.end >= w.start))
    .sort((a, b) => b.length - a.length || a.start - b.start);
  for (const w of candidates.slice(0, 20)) {
    if (!planOf(st, plan.strategy, k, w.leave)) continue;
    const inPlan = plan.breaks.some((b) => b.start <= w.start && b.end >= w.end && b.leave.includes(w.leave[0]));
    return { id: "one-credit", weight: 30 + w.length * 4 + (w.length >= 5 ? 20 : 0), w, inPlan };
  }
  return null;
}

/* ---------------------------------------------------------- expiring leave */

/**
 * Credits that expire inside the plan with this plan leaving them unused,
 * and kept-back credits that expire too. `kept` is by kind, from the arsenal.
 */
export function rescue(st: Setup, plan: Plan, k: number, pools: readonly Pool[], kept: Partial<Record<Category, { count: number; last: number }>>, today: number): RescueFact[] {
  const out: RescueFact[] = [];
  const taken = new Set(plan.leave.map((l) => l.day));
  const busy = plan.breaks;
  // which grant each planned date uses, worked out from the dates themselves: never from object identity,
  // which a plan made before the balance changed would not share with these pools
  const { used } = allocate(plan.leave, pools, []);
  for (const p of pools) {
    if (p.last >= st.to) continue;
    const unused = Math.max(0, totalOf(p) - (used.get(p) ?? 0));
    const cap = p.primary ? Math.min(k, totalOf(p)) : p.count;
    // what the optimizer was allowed to spend and didn't, and what the visitor keeps back
    const keep = Math.min(unused, totalOf(p) - cap);
    const left = unused - keep;
    if (left <= 0 && keep <= 0) continue;
    let suggestion: RescueFact["suggestion"];
    if (left > 0) {
      const options = st.windows
        .filter((w) => w.leave.length > 0 && w.leave.length <= left && w.end <= p.last && w.start >= Math.max(p.first, st.from) && w.full >= LONG && !w.leave.some((d) => taken.has(d)))
        .filter((w) => !busy.some((b) => w.start <= b.end + 1 && w.end >= b.start - 1))
        .sort((a, b) => b.length * a.leave.length - a.length * b.leave.length || b.length - a.length || a.start - b.start);
      for (const w of options.slice(0, 12)) {
        const next = planOf(st, plan.strategy, k, [...taken, ...w.leave]);
        if (next && next.days > plan.days) {
          suggestion = { w, plan: next };
          break;
        }
      }
    }
    const soon = p.last - today <= 92;
    out.push({ id: "rescue", weight: (soon ? 85 : 55) + Math.min(left + keep, 10), category: p.category, count: left, kept: keep, last: p.last, suggestion });
  }
  // kept-back credits that expire, of a kind the plan has no pool for
  for (const [category, k2] of Object.entries(kept) as [Category, { count: number; last: number }][]) {
    if (k2.count <= 0 || k2.last >= st.to || out.some((r) => r.category === category && r.last === k2.last)) continue;
    out.push({ id: "rescue", weight: 40, category, count: 0, kept: k2.count, last: k2.last });
  }
  return out;
}

/* --------------------------------------------------------------- reserves */

/** Sick and emergency credits the plan leaves alone: said once, never as advice to spend them. */
export function reserves(balances: Partial<Record<Category, { kept: number; unallocated: number }>>): ReserveFact | null {
  const kinds = (["sick", "emergency"] as Category[]).map((c) => [c, (balances[c]?.kept ?? 0) + (balances[c]?.unallocated ?? 0)] as [Category, number]).filter(([, n]) => n > 0);
  if (kinds.length === 0) return null;
  return { id: "reserve", weight: 18 + Math.min(10, kinds.reduce((n, [, x]) => n + x, 0)), kinds };
}

/**
 * Diminishing returns: what the plan's last two credits add, read off the
 * credit ruler (the same strategy at every budget). Only said when they buy
 * no more than a day each: the leave day itself and nothing around it.
 */
export function diminishing(points: readonly { days: number; spent: number }[], k: number): DiminishingFact | null {
  if (k < 3 || k >= points.length) return null;
  const now = points[k];
  const before = points[k - 2];
  const credits = now.spent - before.spent;
  const days = now.days - before.days;
  if (credits < 2 || days > credits) return null;
  return { id: "diminishing", weight: 42, credits, days };
}

/* ------------------------------------------------------ the longest stretch */

/** The longest stretch of the plan with no break of LONG days or more in it, edges included. */
export function longestStretch(st: Pick<Setup, "days" | "from" | "to">, leave: ReadonlySet<number>): { days: number; from: number; to: number } {
  const long = breaksOf(st.days, leave, st.from, st.to, true).filter((b) => b.full >= LONG);
  if (long.length === 0) return { days: st.to - st.from + 1, from: st.from, to: st.to };
  let best = { days: Math.max(0, long[0].start - st.from), from: st.from, to: long[0].start - 1 };
  for (let i = 1; i < long.length; i++) {
    const days = long[i].start - long[i - 1].end - 1;
    if (days > best.days) best = { days, from: long[i - 1].end + 1, to: long[i].start - 1 };
  }
  const tail = st.to - long[long.length - 1].end;
  if (tail > best.days) best = { days: tail, from: long[long.length - 1].end + 1, to: st.to };
  return best;
}

/**
 * The longest sentence, and whether moving one break's leave into it would
 * shorten it: every candidate is a whole plan checked from scratch, judged by
 * its own longest stretch, then by days away, then by credits. Only a real
 * improvement (two weeks or more) is reported, with what it costs.
 */
export function sentence(st: Setup, plan: Plan, k: number): SentenceFact | null {
  const taken = new Set(plan.leave.map((l) => l.day));
  const now = longestStretch(st, taken);
  if (now.days < 45) return null;
  const fact: SentenceFact = { id: "sentence", weight: 20 + Math.min(40, now.days / 3), ...now };
  if (plan.strategy === "witness" || plan.strategy === "government" || plan.credits === 0) return fact;
  const mid = (now.from + now.to) / 2;
  const into = st.windows
    .filter((w) => w.leave.length > 0 && w.leave.length <= 2 && w.full >= LONG && w.start > now.from + 7 && w.end < now.to - 7)
    .sort((a, b) => Math.abs((a.start + a.end) / 2 - mid) - Math.abs((b.start + b.end) / 2 - mid) || b.length / b.leave.length - a.length / a.leave.length)
    .slice(0, 12);
  const movable = plan.breaks
    .filter((b) => b.leave.length > 0)
    .sort((a, b) => a.length / a.leave.length - b.length / b.leave.length || a.start - b.start)
    .slice(0, 6);
  let best: SentenceFact["better"];
  for (const w of into) {
    for (const b of movable) {
      if (b.leave.length < w.leave.length) continue;
      const out = new Set(b.leave);
      const next = planOf(st, plan.strategy, k, [...[...taken].filter((d) => !out.has(d)), ...w.leave]);
      if (!next) continue;
      const days = longestStretch(st, new Set(next.leave.map((l) => l.day))).days;
      const candidate = { days, moved: b, into: w, plan: next, away: next.days - plan.days, credits: next.credits - plan.credits };
      if (!best || days < best.days || (days === best.days && (candidate.away > best.away || (candidate.away === best.away && candidate.credits < best.credits)))) best = candidate;
    }
  }
  if (best && best.days <= now.days - 14) {
    fact.better = best;
    fact.weight += 25;
  }
  return fact;
}

/* ---------------------------------------------------------- the calendar */

/** Holidays that fell on a rest day, or on the same date as another: days off this calendar never gets back. */
export function collisions(st: Pick<Setup, "days" | "from" | "to">): CollisionFact | null {
  const days: CollisionFact["days"] = [];
  for (const d of st.days) {
    if (d.day < st.from || d.day > st.to) continue;
    const off = d.holidays.filter((h) => h.type !== "special-working" && h.status !== "pending" && (h.status !== "tentative" || d.tentative));
    if (off.length === 0) continue;
    const names = [...new Set(off.map((h) => h.name))];
    if (d.kind === "rest") days.push({ day: d.day, names, why: "rest" });
    else if (names.length > 1 && d.kind === "holiday") days.push({ day: d.day, names, why: "together" });
  }
  return days.length === 0 ? null : { id: "collision", weight: 10 + Math.min(20, days.length * 5), days };
}

/** Scheduled working days between coming back and the next day off (a rest day, a holiday, or more leave). */
export function reentry(w: Pick<Window, "end">, days: readonly DayInfo[], leave: ReadonlySet<number>): { back: number; workdays: number } | undefined {
  const first = days[0]?.day;
  if (first === undefined) return undefined;
  let i = w.end + 1 - first;
  if (i < 0 || i >= days.length) return undefined;
  const back = days[i].day;
  let workdays = 0;
  for (; i < days.length; i++) {
    const d = days[i];
    if (d.off || leave.has(d.day)) return { back, workdays };
    workdays++;
  }
  return undefined;
}

export function softReentries(st: Setup, plan: Plan): ReentryFact | null {
  const leave = new Set(plan.leave.map((l) => l.day));
  const breaks = plan.breaks
    .filter((b) => b.leave.length > 0)
    .map((w) => ({ w, ...reentry(w, st.days, leave)! }))
    .filter((b) => b.back !== undefined && b.workdays > 0 && b.workdays <= 2);
  if (breaks.length === 0) return null;
  return { id: "reentry", weight: 8 + breaks.filter((b) => b.workdays === 1).length * 4, breaks };
}

export function paydayAligned(plan: Plan, paydays: readonly Payday[]): PaydayFact | null {
  const breaks = plan.breaks.flatMap((w) => {
    const hit = liquidity(w.start, paydays);
    return hit ? [{ w, ...hit }] : [];
  });
  return breaks.length === 0 ? null : { id: "payday", weight: 26 + breaks.length * 3, breaks };
}

/** Breaks that overlap a long weekend most Monday–Friday workers in the country get too. */
export function crowded(plan: Plan, common: readonly Window[]): CrowdFact | null {
  const breaks = plan.breaks.filter((b) => common.some((c) => c.full >= LONG + 1 && b.start <= c.end && b.end >= c.start));
  return breaks.length === 0 ? null : { id: "crowd", weight: 6, breaks };
}

/* ------------------------------------------------- more of what HR won't say */

/** What the calendar gives for free: long weekends with no leave, and the share of the plan that isn't leave. */
export function government(free: Pick<Plan, "days" | "breaks">, plan: Pick<Plan, "days" | "credits">): GovernmentFact | null {
  if (free.days === 0) return null;
  return { id: "government", weight: 18, days: free.days, breaks: free.breaks.length, given: plan.days - plan.credits, total: plan.days };
}

/** Weeks with a working day fewer, told apart: the ones holidays made and the ones the plan made. */
export function partTimer(plan: Pick<Plan, "weeks">): PartTimerFact | null {
  const made = plan.weeks.total - plan.weeks.base;
  if (plan.weeks.total < 3 || made <= 0) return null;
  return { id: "parttimer", weight: 14 + Math.min(10, made), base: plan.weeks.base, total: plan.weeks.total };
}

/** The calendar month with the most leave in it, when that is three days or more. Ties go to the earlier month. */
export function managementMonth(plan: Pick<Plan, "leave">): MonthFact | null {
  const counts = new Map<string, number>();
  for (const l of plan.leave) {
    const k = fromDay(l.day).slice(0, 7);
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  let best: [string, number] | undefined;
  for (const entry of [...counts].sort()) if (!best || entry[1] > best[1]) best = entry;
  if (!best || best[1] < 3) return null;
  return { id: "month", weight: 12 + best[1], year: Number(best[0].slice(0, 4)), month: Number(best[0].slice(5, 7)), leave: best[1] };
}

/**
 * The whole calendar month, inside the plan, with the fewest scheduled
 * working days once the plan's leave is taken. Partial months at the edges
 * of the range are left out: they'd win by being short, not by being good.
 */
export function incident(st: Pick<Setup, "days" | "from" | "to">, plan: Pick<Plan, "leave">): IncidentFact | null {
  const leave = new Set(plan.leave.map((l) => l.day));
  const months = new Map<string, { work: number; usual: number; days: number }>();
  for (const d of st.days) {
    if (d.day < st.from || d.day > st.to) continue;
    const k = fromDay(d.day).slice(0, 7);
    const m = months.get(k) ?? { work: 0, usual: 0, days: 0 };
    m.days++;
    if (!d.off) {
      m.usual++;
      if (!leave.has(d.day)) m.work++;
    }
    months.set(k, m);
  }
  let best: { key: string; work: number; usual: number } | undefined;
  for (const [key, m] of [...months].sort()) {
    const year = Number(key.slice(0, 4));
    const month = Number(key.slice(5, 7));
    if (m.days !== daysInMonth(year, month)) continue;
    if (!best || m.work < best.work) best = { key, work: m.work, usual: m.usual };
  }
  if (!best || best.usual - best.work < 2) return null;
  return { id: "incident", weight: 10 + (best.usual - best.work), year: Number(best.key.slice(0, 4)), month: Number(best.key.slice(5, 7)), workdays: best.work, usual: best.usual };
}

/** The longest single break the same credits could buy, when it is well beyond the plan's own longest. */
export function sabbatical(witness: Pick<Plan, "breaks">, plan: Pick<Plan, "breaks" | "strategy">): SabbaticalFact | null {
  if (plan.strategy === "witness") return null;
  const w = witness.breaks.reduce<Window | undefined>((a, b) => (!a || b.length > a.length ? b : a), undefined);
  const longest = plan.breaks.reduce((m, b) => Math.max(m, b.length), 0);
  if (!w || w.length < longest + 5) return null;
  return { id: "sabbatical", weight: 22 + Math.min(10, w.length - longest), w, longest };
}

/**
 * The order to say them in: the heaviest first. At most two are said up
 * front, and only ones worth saying (weight 25 or more); the rest wait
 * behind one disclosure. An insight that says nothing new is never padded in.
 */
export function rank<T extends { weight: number }>(insights: readonly (T | null | undefined)[]): { lead: T[]; more: T[] } {
  const all = insights.filter((i): i is T => !!i).sort((a, b) => b.weight - a.weight);
  const lead = all.filter((i) => i.weight >= 25).slice(0, 2);
  return { lead, more: all.filter((i) => !lead.includes(i)) };
}
