import { dateOf, MONTH_NAMES, monthOf, weekday, yearOf } from "../lib/days";
import type { Category } from "./leave";
import type { Plan, Setup } from "./optimize";
import { breakdown, breaksOf, LONG, type DayInfo, type Window } from "./plan";

/**
 * What the opening of /escape says, worked out before anyone says it. Pure
 * and tested: the ledger (where every day away comes from, each date once),
 * the discoveries (the next break, the longest, the best return, the
 * one-credit miracle), the headline of a break ("File Monday. Disappear for
 * four days."), how far away it is, and what changes between two plans.
 * The words around these live in the components; these are the facts.
 */

/** The days of a set of breaks by what they are. The parts always add up to `days`. */
export interface Parts {
  days: number;
  breaks: number;
  /** Working days turned into leave: exactly the credits they cost. */
  leave: number;
  /** Rest days of the workweek (weekends, for most). */
  rest: number;
  /** Proclaimed holidays, local ones included. */
  holidays: number;
  /** Of `holidays`, those not proclaimed yet. */
  tentative: number;
  /** The employer's own days off. */
  company: number;
}

export interface Ledger {
  /** Unique dates in every break of the plan. */
  total: number;
  /** Breaks with leave in them. */
  paid: Parts;
  /** Long weekends that cost nothing. */
  free: Parts;
  /** Days away per credit, over the breaks with leave only; null when nothing is spent. */
  ratio: number | null;
  /** Days in long weekends with no leave at all: what the calendar gives anyway. */
  baseline: number;
  /** `total` less `baseline`: what the leave added. Never negative (leave only joins and lengthens breaks). */
  unlocked: number;
  /** `unlocked` per credit: the honest return; null when nothing is spent. */
  perCredit: number | null;
  /** Leave in runs shorter than a long weekend: a lone Wednesday, say. Counted in `total`, kept apart here. */
  single: { days: number; breaks: number };
}

function partsOf(breaks: readonly Window[], days: readonly DayInfo[]): Parts {
  const p: Parts = { days: 0, breaks: breaks.length, leave: 0, rest: 0, holidays: 0, tentative: 0, company: 0 };
  const first = days[0]?.day ?? 0;
  for (const w of breaks) {
    p.days += w.length;
    const inside = days.slice(Math.max(0, w.start - first), w.end - first + 1);
    const b = breakdown(w, inside);
    p.leave += b.leave;
    p.rest += b.rest;
    for (const d of inside) {
      if (w.leave.includes(d.day)) continue;
      if (d.kind === "company-off") p.company++;
      else if (d.kind === "holiday") {
        p.holidays++;
        if (d.tentative) p.tentative++;
      }
    }
  }
  return p;
}

/**
 * Every break a set of leave days makes, whatever the strategy listed: runs
 * with leave in them (any length) and long weekends that need none. The one
 * set of breaks every number on the page is counted from.
 */
export function everyBreak(st: Pick<Setup, "days" | "from" | "to">, leave: ReadonlySet<number>): Window[] {
  return breaksOf(st.days, leave, st.from, st.to, true);
}

/** Days in long weekends that need no leave at all, cached per calendar. */
export function baselineOf(st: Pick<Setup, "days" | "from" | "to" | "cache">): number {
  const cached = st.cache.get("baseline") as number | undefined;
  if (cached !== undefined) return cached;
  const days = everyBreak(st, new Set()).reduce((n, b) => n + b.length, 0);
  st.cache.set("baseline", days);
  return days;
}

/** Days away for a set of leave days: every date in every break, once. */
export const awayOf = (st: Pick<Setup, "days" | "from" | "to">, leave: ReadonlySet<number>) => everyBreak(st, leave).reduce((n, b) => n + b.length, 0);

export function ledger(plan: Pick<Plan, "breaks" | "credits">, days: readonly DayInfo[], baseline = 0): Ledger {
  const paid = partsOf(
    plan.breaks.filter((b) => b.leave.length > 0),
    days,
  );
  const free = partsOf(
    plan.breaks.filter((b) => b.leave.length === 0),
    days,
  );
  const total = paid.days + free.days;
  const short = plan.breaks.filter((b) => b.leave.length > 0 && b.full < LONG);
  const unlocked = Math.max(0, total - baseline);
  return {
    total,
    paid,
    free,
    ratio: plan.credits > 0 ? paid.days / plan.credits : null,
    baseline,
    unlocked,
    perCredit: plan.credits > 0 ? unlocked / plan.credits : null,
    single: { days: short.reduce((n, b) => n + b.length, 0), breaks: short.length },
  };
}

/* ------------------------------------------------------------ discoveries */

export type DiscoveryId = "move" | "next" | "longest" | "best" | "one";

export interface Discovery {
  id: DiscoveryId;
  w: Window;
}

/**
 * The breaks worth pointing at first, each once: the next one (whatever it
 * costs: a free long weekend counts), the longest, the best return per
 * credit and the best a single credit buys. A break that is already the
 * answer to an earlier question isn't repeated under another name.
 */
export function discoveries(breaks: readonly Window[], today: number): Discovery[] {
  const ahead = breaks.filter((b) => b.end >= today);
  if (ahead.length === 0) return [];
  const out: Discovery[] = [];
  const taken = (w: Window) => out.some((d) => d.w.start === w.start);
  // what to do next: the next break that needs leave filed, ahead of the free one that needs nothing
  const move = ahead.find((b) => b.leave.some((d) => d >= today));
  if (move) out.push({ id: "move", w: move });
  if (!taken(ahead[0])) out.push({ id: "next", w: ahead[0] });
  const longest = ahead.reduce((a, b) => (b.length > a.length ? b : a));
  if (!taken(longest)) out.push({ id: "longest", w: longest });
  const paid = ahead.filter((b) => b.leave.length > 0);
  if (paid.length > 0) {
    const best = paid.reduce((a, b) => (b.length * a.leave.length > a.length * b.leave.length || (b.length * a.leave.length === a.length * b.leave.length && b.length > a.length) ? b : a));
    if (!taken(best)) out.push({ id: "best", w: best });
    const ones = paid.filter((b) => b.leave.length === 1);
    if (ones.length > 0) {
      const one = ones.reduce((a, b) => (b.length > a.length ? b : a));
      if (!taken(one) && one.length >= 4) out.push({ id: "one", w: one });
    }
  }
  return out;
}

/* ------------------------------------------------------------- headlines */

const NUMBER_WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
export const inWords = (n: number) => NUMBER_WORDS[n] ?? String(n);
const WEEKDAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** Consecutive days as runs: [21, 22, 23, 28] → [[21, 23], [28, 28]]. */
export function runsOf(days: readonly number[]): [number, number][] {
  const out: [number, number][] = [];
  for (const day of [...days].sort((a, b) => a - b)) {
    const last = out[out.length - 1];
    if (last && day === last[1] + 1) last[1] = day;
    else out.push([day, day]);
  }
  return out;
}

/**
 * The two-sentence answer to "what do I do?": what to file, then what it
 * buys. "File Monday. Disappear for four days." "File Monday to Wednesday.
 * Disappear for nine days." "Nothing to file. Disappear for three days."
 * A weekday name is only used when the leave is within one week of the
 * break, where it can't be mistaken for another Monday.
 */
export function headline(w: Pick<Window, "leave" | "length">): [string, string] {
  const away = `Disappear for ${inWords(w.length)} day${w.length === 1 ? "" : "s"}.`;
  if (w.leave.length === 0) return ["Nothing to file.", away];
  const runs = runsOf(w.leave);
  if (runs.length === 1 && runs[0][1] - runs[0][0] < 7) {
    const [a, b] = runs[0];
    if (a === b) return [`File ${WEEKDAY_NAMES[weekday(a)]}.`, away];
    if (b - a < 6) return [`File ${WEEKDAY_NAMES[weekday(a)]} to ${WEEKDAY_NAMES[weekday(b)]}.`, away];
  }
  if (runs.length === 2 && runs.every(([a, b]) => a === b) && runs[1][0] - runs[0][0] < 7)
    return [`File ${WEEKDAY_NAMES[weekday(runs[0][0])]} and ${WEEKDAY_NAMES[weekday(runs[1][0])]}.`, away];
  return [`File ${inWords(w.leave.length)} day${w.leave.length === 1 ? "" : "s"}.`, away];
}

/** "Friday 18 – Sunday 20 December 2026", "Saturday 19 December 2026 – Sunday 3 January 2027" */
export function longSpan(start: number, end: number): string {
  const day = (d: number) => `${WEEKDAY_NAMES[weekday(d)]} ${dateOf(d)}`;
  const month = (d: number) => MONTH_NAMES[monthOf(d) - 1];
  if (start === end) return `${day(start)} ${month(start)} ${yearOf(start)}`;
  if (yearOf(start) !== yearOf(end)) return `${day(start)} ${month(start)} ${yearOf(start)} – ${day(end)} ${month(end)} ${yearOf(end)}`;
  if (monthOf(start) !== monthOf(end)) return `${day(start)} ${month(start)} – ${day(end)} ${month(end)} ${yearOf(end)}`;
  return `${day(start)} – ${day(end)} ${month(end)} ${yearOf(end)}`;
}

/** "Wednesday, 1 December" (with the year only when it isn't the break's own) */
export function backLabel(day: number, sameYearAs?: number): string {
  return `${WEEKDAY_NAMES[weekday(day)]}, ${dateOf(day)} ${MONTH_NAMES[monthOf(day) - 1]}${sameYearAs !== undefined && yearOf(sameYearAs) === yearOf(day) ? "" : ` ${yearOf(day)}`}`;
}

/** How far away a break is, said the way a person would: "starts today", "in 3 days", "in 5 weeks", "in 11 months". */
export function distance(today: number, w: Pick<Window, "start" | "end" | "begun">): string {
  if (w.end < today) return "behind you";
  // a break is under way only once its first day (wherever the plan starts counting it) has come
  const first = Math.min(w.begun, w.start);
  if (first === today) return "starts today";
  if (first < today) return "under way";
  const n = w.start - today;
  if (n === 1) return "starts tomorrow";
  if (n < 14) return `in ${n} days`;
  if (n < 63) return `in ${Math.round(n / 7)} weeks`;
  return `in ${Math.max(2, Math.round(n / 30.44))} months`;
}

/* ------------------------------------------------------------ comparisons */

const leaveKey = (plan: Pick<Plan, "leave">) => plan.leave.map((l) => l.day).join();

/** Two plans with the very same leave dates (and so the very same breaks). */
export const samePlan = (a: Pick<Plan, "leave" | "breaks">, b: Pick<Plan, "leave" | "breaks">) =>
  leaveKey(a) === leaveKey(b) && a.breaks.length === b.breaks.length && a.breaks.every((w, i) => w.start === b.breaks[i].start && w.end === b.breaks[i].end);

export interface Shift {
  /** Days away, new minus old. */
  days: number;
  /** Credits spent, new minus old. */
  credits: number;
  breaks: number;
  /** Longest single break, new minus old. */
  longest: number;
  /** Shortened weeks, new minus old. */
  weeks: number;
  same: boolean;
}

const longestOf = (plan: Pick<Plan, "breaks">) => plan.breaks.reduce((m, b) => Math.max(m, b.length), 0);

/** What changed between two plans for the same budget: only ever differences of real numbers. */
export function shift(from: Plan, to: Plan): Shift {
  return {
    days: to.days - from.days,
    credits: to.credits - from.credits,
    breaks: to.breaks.length - from.breaks.length,
    longest: longestOf(to) - longestOf(from),
    weeks: to.weeks.total - from.weeks.total,
    same: samePlan(from, to),
  };
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/**
 * The trade, in one or two short sentences, biggest change first: "You gain
 * 25 consecutive days away, but give up 20 separate breaks." Never a change
 * that isn't there; identical plans are said to be identical.
 */
export function shiftText(sh: Shift, fromName: string): string {
  if (sh.same) return `Same dates as ${fromName}. The calendar only had one good answer.`;
  const gains: string[] = [];
  const losses: string[] = [];
  const say = (n: number, more: string, fewer: string) => {
    if (n > 0) gains.push(more.replace("#", String(n)));
    else if (n < 0) losses.push(fewer.replace("#", String(-n)));
  };
  const s = (n: number) => (Math.abs(n) === 1 ? "" : "s");
  say(sh.longest, `a break # day${s(sh.longest)} longer`, `# day${s(sh.longest)} off your longest break`);
  say(sh.breaks, `# more break${s(sh.breaks)}`, `# separate break${s(sh.breaks)}`);
  say(sh.days, `# more day${s(sh.days)} away`, `# day${s(sh.days)} away`);
  say(sh.weeks, `# more short week${s(sh.weeks)}`, `# short week${s(sh.weeks)}`);
  const kept = sh.credits < 0 ? `, and you keep ${plural(-sh.credits, "credit")}` : sh.credits > 0 ? `, for ${plural(sh.credits, "more credit")}` : "";
  const list = (xs: string[]) => (xs.length <= 1 ? (xs[0] ?? "") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);
  if (gains.length && losses.length) return `Against ${fromName}: you gain ${list(gains.slice(0, 2))}, but give up ${list(losses.slice(0, 2))}${kept}.`;
  if (gains.length) return `Against ${fromName}: ${list(gains.slice(0, 3))}${kept}.`;
  if (losses.length) return `Against ${fromName}: you give up ${list(losses.slice(0, 3))}${kept}.`;
  return `Against ${fromName}: the same numbers on different dates${kept}.`;
}

/* --------------------------------------------------------------- a month */

/** Leave days per calendar month, "2027-04" → n. */
export function leaveByMonth(leave: readonly { day: number; category: Category }[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const l of leave) {
    const key = `${yearOf(l.day)}-${String(monthOf(l.day)).padStart(2, "0")}`;
    out.set(key, (out.get(key) ?? 0) + 1);
  }
  return out;
}
