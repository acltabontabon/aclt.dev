import { dateOf, daysInMonth, dayOf, MONTH_NAMES, monthOf, weekday, yearOf } from "../lib/days";
import { PRIORITY, type Category, type Pool } from "./leave";
import type { LeaveDay, Setup, StrategyId } from "./optimize";
import { windows, type DayInfo } from "./plan";
import { look, lookRange, type Run } from "./playground";
import { RANK, SCORE, type Level } from "./weather/suitability";

/**
 * One break at a time. The page asks "find me a break in February using up
 * to 1 leave day", and this answers it: every break the calendar can make in
 * that stretch with that many leave days, paid for with credits the plan may
 * really place, ranked for the goal. Pure and deterministic.
 *
 * The saved plan (dates the visitor added) is never touched here. It is the
 * ground the search stands on: saved leave counts as days off, so a break
 * that joins one is seen whole, and what a candidate is worth is only what
 * it *adds* to the days away (`gain`), counted the way the rest of the page
 * counts (playground.ts). That is what stops a Friday before a long weekend
 * that was free anyway from looking like four days for one credit.
 *
 * RANKING (lexicographic, by goal)
 *
 *   The headline of a break is how many days off it is in a row, so that is
 *   what a break is ranked by: the number a person reads is the number that
 *   won. A break of its own always comes before one that only lengthens a
 *   break already saved (the saved break offers that itself).
 *
 *   annual, witness,       longest run of days off; fewer leave days; most
 *   intermittent           days that are new to the plan; then the ties
 *   return, fourday        most days off per leave day; longest run; ties
 *   fugitive               most days in favorable weather; weather; longest
 *   government             free long weekends only (see `freeBreaks`)
 *
 *   ties: more occasions inside the break, better weather, the earlier date.
 *
 *   The goals differ more over a whole stretch (optimize.ts), which is what
 *   the preview of several months uses; for one break most of them ask the
 *   same thing.
 *
 * A break with a forecast hazard on any of its days is never recommended.
 * Weather only ever breaks ties, except for the goal that asks for it.
 */

type Calendar = Pick<Setup, "days" | "from" | "to">;

export interface Candidate {
  /** The whole run of days off, wherever it starts and ends: it may reach outside the stretch searched. */
  start: number;
  end: number;
  length: number;
  /** The working days to file, with the kind that pays for each. Always inside the stretch searched. */
  leave: LeaveDay[];
  /** Days away it adds to the saved plan. */
  gain: number;
  /** Saved leave already inside the run: it lengthens a break that is there. */
  joins: number[];
  /** Days off inside the run that are holidays. */
  holidays: { day: number; name: string }[];
  /** Occasions inside the run, by date. */
  occasions: { day: number; name: string }[];
  /** How the run looks for the weather preference, when there is one. */
  weather?: { level: Level; fair: number; score: number };
}

export interface Search {
  /** The real calendar, from today to as far as the holidays are known. */
  st: Calendar;
  /** The same days with saved leave as days off and avoided dates blocked. */
  ground: readonly DayInfo[];
  /** Saved leave. */
  leave: ReadonlySet<number>;
  /** The stretch searched: leave is only ever proposed inside it. */
  from: number;
  to: number;
  /** Leave days this search may still spend. */
  budget: number;
  /** Credits the plan may place, as they are now (saved dates already taken out). */
  pools: readonly Pool[];
  today: number;
  goal: StrategyId;
  occasions?: ReadonlyMap<number, string>;
  levelOf?: (day: number) => Level;
  hazards?: ReadonlySet<number>;
}

/**
 * Which credit pays for each day: the grant that lapses soonest first, then
 * the kind people least mind spending (`PRIORITY`: vacation leave last,
 * because it is the most flexible). Only what the plan may place (`count`),
 * so credits kept back, and sick or emergency leave nobody offered, are
 * never reached. Null when the days can't all be covered.
 */
export function fund(days: readonly number[], pools: readonly Pool[]): LeaveDay[] | null {
  const left = new Map(pools.map((p) => [p, p.count]));
  const out: LeaveDay[] = [];
  for (const day of [...days].sort((a, b) => a - b)) {
    let best: Pool | undefined;
    for (const p of pools) {
      if ((left.get(p) ?? 0) <= 0 || day < p.first || day > p.last) continue;
      if (!best || p.last < best.last || (p.last === best.last && PRIORITY.indexOf(p.category) < PRIORITY.indexOf(best.category))) best = p;
    }
    if (!best) return null;
    left.set(best, left.get(best)! - 1);
    out.push({ day, category: best.category });
  }
  return out;
}

/** How many leave days the plan could still place anywhere in [from, to]. */
export function placeableIn(pools: readonly Pool[], from: number, to: number): number {
  return pools.filter((p) => p.first <= to && p.last >= from).reduce((n, p) => n + p.count, 0);
}

const compare = (a: readonly number[], b: readonly number[]) => {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return b[i] - a[i];
  return 0;
};

function keyOf(c: Candidate, goal: StrategyId): number[] {
  const cost = c.leave.length;
  const own = c.joins.length === 0 ? 1 : 0;
  const ties = [c.occasions.length, c.weather?.score ?? 0, -c.start];
  switch (goal) {
    case "return":
    case "fourday":
      return [own, c.length / cost, c.length, c.gain, ...ties];
    case "fugitive":
      return [own, c.weather?.fair ?? 0, c.weather?.score ?? 0, c.length, -cost, c.occasions.length, -c.start];
    default:
      return [own, c.length, -cost, c.gain, ...ties];
  }
}

function weatherOf(start: number, end: number, levelOf: (day: number) => Level): Candidate["weather"] {
  let fair = 0;
  let sum = 0;
  let worst: Level = "excellent";
  let known = 0;
  for (let d = start; d <= end; d++) {
    const level = levelOf(d);
    if (level === "unknown") continue;
    known++;
    sum += SCORE[level];
    if (RANK[level] >= RANK.favorable) fair++;
    if (RANK[level] < RANK[worst]) worst = level;
  }
  if (known === 0) return { level: "unknown", fair: 0, score: 0 };
  const mean = sum / known;
  const level: Level = mean >= 3.5 ? "excellent" : mean >= 2.5 ? "favorable" : mean >= 1.5 ? "mixed" : mean >= 0.5 ? "unfavorable" : "poor";
  // a run is never called better than its worst day allows by more than one step
  return { level: RANK[level] > RANK[worst] + 1 ? worst : level, fair, score: mean };
}

/** Every break worth offering in the stretch, best first. */
export function candidates(s: Search): Candidate[] {
  if (s.budget <= 0 || s.to < s.from) return [];
  const out: Candidate[] = [];
  for (const w of windows(s.ground, s.from, s.to, { maxCost: s.budget, maxLength: 45 })) {
    if (w.leave.length === 0 || w.leave.length > s.budget) continue;
    const leave = fund(w.leave, s.pools);
    if (!leave) continue;
    const r = lookRange(s.st, s.leave, w.leave[0], w.leave[w.leave.length - 1], s.today);
    // the two calendars must agree on what has to be filed; a day that can't take leave ends it
    if (r.closed.length > 0 || r.work.length !== w.leave.length || r.away <= 0) continue;
    let hazard = false;
    const holidays: Candidate["holidays"] = [];
    const occasions: Candidate["occasions"] = [];
    const joins: number[] = [];
    const base = s.st.days[0].day;
    for (let d = r.run.start; d <= r.run.end; d++) {
      if (s.hazards?.has(d)) hazard = true;
      const info = s.st.days[d - base];
      if (info?.off && info.kind === "holiday" && info.holiday) holidays.push({ day: d, name: info.holiday.name });
      const name = s.occasions?.get(d);
      if (name) occasions.push({ day: d, name });
      if (s.leave.has(d)) joins.push(d);
    }
    if (hazard) continue;
    out.push({
      start: r.run.start,
      end: r.run.end,
      length: r.run.length,
      leave,
      gain: r.away,
      joins,
      holidays,
      occasions,
      weather: s.levelOf ? weatherOf(r.run.start, r.run.end, s.levelOf) : undefined,
    });
  }
  return out.sort((a, b) => compare(keyOf(a, s.goal), keyOf(b, s.goal)));
}

/** Long weekends in the stretch that need no leave at all, soonest first: what there is with nothing to spend. */
export function freeBreaks(s: Pick<Search, "ground" | "from" | "to">): { start: number; end: number; length: number; holidays: string[] }[] {
  return windows(s.ground, s.from, s.to, { maxCost: 0, maxLength: 45 })
    .filter((w) => w.leave.length === 0 && w.full >= 3)
    .map((w) => ({ start: w.begun, end: w.end, length: w.full, holidays: [...new Set(w.holidays.map((h) => h.name))] }))
    .sort((a, b) => a.start - b.start);
}

/**
 * The one working day at either end of a saved break that would lengthen it
 * most: "one more day gets you through Monday". The day after wins a tie,
 * because staying away longer is easier to arrange than leaving earlier.
 */
export function extension(st: Calendar, leave: ReadonlySet<number>, guards: ReadonlySet<number>, run: Pick<Run, "start" | "end">, today: number): { day: number; away: number; run: Run } | undefined {
  const edges = look(st, leave, guards, run.end, today).edges;
  let best: (typeof edges)[number] | undefined;
  for (const e of edges) if (!best || e.away > best.away || (e.away === best.away && e.day > best.day)) best = e;
  return best;
}

/* ------------------------------------------------------------ months */

export interface MonthRef {
  year: number;
  month: number;
}

export const monthKey = (m: MonthRef) => `${m.year}-${String(m.month).padStart(2, "0")}`;
export const monthOfDay = (day: number): MonthRef => ({ year: yearOf(day), month: monthOf(day) });
export const sameMonth = (a: MonthRef, b: MonthRef) => a.year === b.year && a.month === b.month;
export const monthName = (m: MonthRef) => `${MONTH_NAMES[m.month - 1]} ${m.year}`;
export const addMonths = (m: MonthRef, n: number): MonthRef => {
  const i = m.year * 12 + (m.month - 1) + n;
  return { year: Math.floor(i / 12), month: (i % 12) + 1 };
};

/** A month's first and last day, never before `today` and never past `last` (where the calendar stops). Null when nothing of it is left. */
export function monthSpan(m: MonthRef, today: number, last: number): { from: number; to: number } | null {
  const from = Math.max(today, dayOf(m.year, m.month, 1));
  const to = Math.min(last, dayOf(m.year, m.month, daysInMonth(m.year, m.month)));
  return to >= from ? { from, to } : null;
}

/** The month itself when some of it can be planned, else the nearest one that can: this month, or the last one with proclaimed holidays. */
export function nearestMonth(m: MonthRef, today: number, last: number): MonthRef {
  if (monthSpan(m, today, last)) return m;
  return monthOfDay(dayOf(m.year, m.month, 1) < today ? today : last);
}

/** Every month from this one to the one the calendar stops in. */
export function monthsThrough(today: number, last: number): MonthRef[] {
  const out: MonthRef[] = [];
  for (let m = monthOfDay(today); m.year * 12 + m.month <= yearOf(last) * 12 + monthOf(last); m = addMonths(m, 1)) out.push(m);
  return out;
}

/* ------------------------------------------------------------- words */

const WEEKDAY = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const SHORT_MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const COUNT = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten"];

export const weekdayName = (day: number) => WEEKDAY[weekday(day)];

/** 1st, 2nd, 3rd, 11th, 22nd. */
export function ordinal(n: number): string {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  return `${n}${["th", "st", "nd", "rd"][n % 10] ?? "th"}`;
}

/** "12–14 February 2027", "30 January – 1 February 2027", "30 December 2026 – 3 January 2027". */
export function fullSpan(start: number, end: number): string {
  const month = (d: number) => MONTH_NAMES[monthOf(d) - 1];
  if (start === end) return `${dateOf(start)} ${month(start)} ${yearOf(start)}`;
  if (yearOf(start) !== yearOf(end)) return `${dateOf(start)} ${month(start)} ${yearOf(start)} – ${dateOf(end)} ${month(end)} ${yearOf(end)}`;
  if (monthOf(start) !== monthOf(end)) return `${dateOf(start)} ${month(start)} – ${dateOf(end)} ${month(end)} ${yearOf(end)}`;
  return `${dateOf(start)}–${dateOf(end)} ${month(end)} ${yearOf(end)}`;
}

/** "12–14 Feb", "30 Jan – 1 Feb". */
export function briefSpan(start: number, end: number): string {
  const month = (d: number) => SHORT_MONTH[monthOf(d) - 1];
  if (start === end) return `${dateOf(start)} ${month(start)}`;
  if (monthOf(start) !== monthOf(end) || yearOf(start) !== yearOf(end)) return `${dateOf(start)} ${month(start)} – ${dateOf(end)} ${month(end)}`;
  return `${dateOf(start)}–${dateOf(end)} ${month(end)}`;
}

/** "Monday, 15 Feb". */
export const dayBrief = (day: number) => `${weekdayName(day)}, ${dateOf(day)} ${SHORT_MONTH[monthOf(day) - 1]}`;

/** "Friday the 12th", "Thursday the 11th and Friday the 12th", "3 days: Wed 10, Thu 11 and Fri 12 Feb". */
export function takeWords(days: readonly number[]): string {
  const the = (d: number) => `${weekdayName(d)} the ${ordinal(dateOf(d))}`;
  if (days.length === 1) return the(days[0]);
  if (days.length === 2) return `${the(days[0])} and ${the(days[1])}`;
  // each month named once, after its last date: "Wed 30 Dec, Mon 4 and Tue 5 Jan"
  const short = days.map((d, i) => `${WEEKDAY[weekday(d)].slice(0, 3)} ${dateOf(d)}${i === days.length - 1 || monthOf(days[i + 1]) !== monthOf(d) ? ` ${SHORT_MONTH[monthOf(d) - 1]}` : ""}`);
  return `${days.length} days: ${short.slice(0, -1).join(", ")} and ${short[short.length - 1]}`;
}

/** "One vacation day", "Two leave days" (when the kinds differ). */
export function costWords(leave: readonly LeaveDay[], short: (c: Category) => string): string {
  const kinds = new Set(leave.map((l) => l.category));
  const n = COUNT[leave.length] ?? String(leave.length);
  return `${n} ${kinds.size === 1 ? short(leave[0].category) : "leave"} day${leave.length === 1 ? "" : "s"}`;
}

/**
 * Why this break, in one short sentence after "Take Friday the 12th.":
 * what it joins, what it holds, or what the calendar already gives.
 */
export function because(c: Pick<Candidate, "joins" | "occasions" | "holidays" | "leave" | "length">, restWord: string): string {
  if (c.joins.length > 0) return "It joins the leave you already saved.";
  const occasion = c.occasions[0];
  if (occasion) return c.leave.some((l) => l.day === occasion.day) ? `It's ${occasion.name}.` : `${occasion.name} falls on ${weekdayName(occasion.day)}.`;
  if (c.holidays.length === 1) return `${weekdayName(c.holidays[0].day)} is ${c.holidays[0].name}.`;
  if (c.holidays.length > 1) return `${c.holidays.length} holidays do most of the work.`;
  if (c.length === c.leave.length) return "No day off beside it, so it stands alone.";
  return restWord === "weekend" ? "The weekend does the rest." : "Your rest days do the rest.";
}

/** What another candidate offers against the recommended one, in a few words; null when it isn't a real trade-off. */
export function tradeOff(best: Candidate, other: Candidate): string | null {
  const parts: string[] = [];
  const days = other.length - best.length;
  const cost = other.leave.length - best.leave.length;
  if (days > 0) parts.push(`${days} more day${days === 1 ? "" : "s"} off`);
  else if (days < 0) parts.push(`${-days} fewer day${days === -1 ? "" : "s"} off`);
  if (cost > 0) parts.push(`${cost} more leave day${cost === 1 ? "" : "s"}`);
  else if (cost < 0) parts.push(`${-cost} leave day${cost === -1 ? "" : "s"} kept`);
  if (best.weather && other.weather && RANK[other.weather.level] !== RANK[best.weather.level]) parts.push(RANK[other.weather.level] > RANK[best.weather.level] ? "better weather" : "worse weather");
  if (parts.length === 0) {
    if (other.start === best.start && other.end === best.end) return null;
    if (other.start >= best.start && other.start <= best.end) return "the same weekend, the other way round";
    const weeks = Math.round(Math.abs(other.start - best.start) / 7);
    return weeks > 0 ? `the same deal, ${weeks === 1 ? "a week" : `${weeks} weeks`} ${other.start > best.start ? "later" : "earlier"}` : null;
  }
  return parts.join(", ");
}
