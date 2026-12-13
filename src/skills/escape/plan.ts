import type { Holiday } from "../holidays/data";
import { fromDay, toDay, weekday, type ISODate } from "../lib/days";

/**
 * The Strategic Disappearance Plan's arithmetic. Pure functions, no clock,
 * no randomness: the same calendar and budget always give the same plan.
 *
 * A *break* is a run of consecutive days off. Some days are already off (rest
 * days and non-working holidays); the rest are working days, and any working
 * day inside a break must be covered by one leave credit. A candidate window
 * is a break that cannot get any longer without filing more leave: the day
 * before it and the day after it are unfilled working days.
 */

export type DayKind = "work" | "rest" | "holiday" | "company-off" | "company-work";

export interface DayInfo {
  day: number;
  off: boolean;
  kind: DayKind;
  /** The holiday on this date, if any, including special working days. */
  holiday?: Holiday;
  /** Off only because of a holiday that is not proclaimed yet. */
  tentative: boolean;
  /** Leave cannot be filed on this day. */
  blocked: boolean;
}

export interface CalendarRules {
  /** Working weekdays, 0 = Sunday. Monday to Friday by default. */
  workdays: readonly number[];
  holidays: readonly Holiday[];
  /** The employer's own calendar wins: a date can be forced off or on. */
  overrides?: Readonly<Record<ISODate, "off" | "work">>;
  /** Count tentative holidays as days off. Pending ones never count. */
  includeTentative?: boolean;
  /** Days on which leave cannot be filed. */
  blocked?: readonly number[];
}

export const MON_TO_FRI = [1, 2, 3, 4, 5] as const;

export function classify(rules: CalendarRules, from: number, to: number): DayInfo[] {
  const byDay = new Map<number, Holiday>();
  for (const holiday of rules.holidays) {
    if (!holiday.date || holiday.status === "pending") continue;
    if (holiday.status === "tentative" && !rules.includeTentative) continue;
    const day = toDay(holiday.date);
    // a day off beats a working-day label if a date somehow carries both
    const existing = byDay.get(day);
    if (!existing || existing.type === "special-working") byDay.set(day, holiday);
  }
  const blocked = new Set(rules.blocked ?? []);
  const workdays = new Set(rules.workdays);
  const days: DayInfo[] = [];
  for (let day = from; day <= to; day++) {
    const holiday = byDay.get(day);
    const override = rules.overrides?.[fromDay(day)];
    let kind: DayKind;
    if (override === "off") kind = "company-off";
    else if (override === "work") kind = "company-work";
    else if (!workdays.has(weekday(day))) kind = "rest";
    else if (holiday && holiday.type !== "special-working") kind = "holiday";
    else kind = "work";
    const off = kind === "rest" || kind === "holiday" || kind === "company-off";
    days.push({
      day,
      off,
      kind,
      holiday,
      tentative: kind === "holiday" && holiday?.status === "tentative",
      blocked: blocked.has(day),
    });
  }
  return days;
}

export interface Window {
  start: number;
  end: number;
  /** Consecutive days off. */
  length: number;
  /** The working days to file as leave, in order. */
  leave: number[];
  /** Holidays inside the break that are days off. */
  holidays: Holiday[];
  /** The break depends on a holiday that is not proclaimed yet. */
  tentative: boolean;
}

export const cost = (w: Window) => w.leave.length;

/** Days off per leave credit, or null when the break is free. Never divides by zero. */
export function efficiency(w: Window): number | null {
  return w.leave.length === 0 ? null : w.length / w.leave.length;
}

export interface WindowOptions {
  /** Most leave credits a single window may use. */
  maxCost: number;
  /** Shortest break worth mentioning. */
  minLength?: number;
  /** Longest break considered. */
  maxLength?: number;
}

/**
 * Every candidate break whose first day falls in [first, last]. `days` must
 * cover some margin either side of that range so a break that crosses it is
 * seen whole; see `plan`.
 */
export function windows(days: readonly DayInfo[], first: number, last: number, options: WindowOptions): Window[] {
  const minLength = options.minLength ?? 3;
  const maxLength = options.maxLength ?? 45;
  const found: Window[] = [];
  const n = days.length;
  for (let s = 0; s < n; s++) {
    const startDay = days[s];
    if (startDay.day < first || startDay.day > last) continue;
    // not maximal: the break would already reach back further
    if (s > 0 && days[s - 1].off) continue;
    if (!startDay.off && startDay.blocked) continue;
    const leave: number[] = [];
    for (let e = s; e < n && e - s < maxLength; e++) {
      const d = days[e];
      if (!d.off) {
        if (d.blocked) break;
        leave.push(d.day);
        if (leave.length > options.maxCost) break;
      }
      const length = e - s + 1;
      // maximal at the end too: the next day is an unfilled working day
      const closes = e === n - 1 || !days[e + 1].off;
      if (!closes || length < minLength) continue;
      // a break must actually include some time that was already off, or be leave alone on purpose
      const inside = days.slice(s, e + 1);
      const holidays = inside.filter((x) => x.kind === "holiday" && x.holiday).map((x) => x.holiday!);
      found.push({
        start: days[s].day,
        end: d.day,
        length,
        leave: [...leave],
        holidays,
        tentative: inside.some((x) => x.tentative),
      });
    }
  }
  return found;
}

/** Breaks that need no leave at all: long weekends, Holy Week, the lucky ones. */
export function natural(candidates: readonly Window[]): Window[] {
  return candidates.filter((w) => w.leave.length === 0).sort((a, b) => a.start - b.start);
}

/** The single longest break within the budget; ties go to fewer credits, then earlier. */
export function longest(candidates: readonly Window[], budget: number): Window | undefined {
  let best: Window | undefined;
  for (const w of candidates) {
    if (w.leave.length > budget || w.leave.length === 0) continue;
    if (
      !best ||
      w.length > best.length ||
      (w.length === best.length && w.leave.length < best.leave.length) ||
      (w.length === best.length && w.leave.length === best.leave.length && w.start < best.start)
    ) {
      best = w;
    }
  }
  return best;
}

/** Two breaks can both be taken if at least `gap` days lie between them. */
export function compatible(a: Window, b: Window, gap = 1): boolean {
  const [first, second] = a.start <= b.start ? [a, b] : [b, a];
  return second.start - first.end - 1 >= gap;
}

/**
 * The most efficient breaks, best first: most days off per credit, then the
 * longer one. Picked greedily without overlaps and within the budget.
 */
export function efficient(candidates: readonly Window[], budget: number, limit = 6): Window[] {
  const ranked = candidates
    .filter((w) => w.leave.length > 0 && w.leave.length <= budget)
    .sort((a, b) => efficiency(b)! - efficiency(a)! || b.length - a.length || a.leave.length - b.leave.length || a.start - b.start);
  const chosen: Window[] = [];
  let spent = 0;
  for (const w of ranked) {
    if (chosen.length >= limit) break;
    if (spent + w.leave.length > budget) continue;
    if (chosen.some((c) => !compatible(c, w))) continue;
    chosen.push(w);
    spent += w.leave.length;
  }
  return chosen.sort((a, b) => a.start - b.start);
}

export interface Allocation {
  windows: Window[];
  totalDays: number;
  leaveUsed: number;
}

/**
 * The whole-year plan: non-overlapping breaks, at least `gap` days apart,
 * using at most `budget` credits, with the most days spent on breaks. Ties go
 * to fewer, longer breaks, then to spending fewer credits.
 *
 * Weighted interval scheduling with a knapsack on credits: windows sorted by
 * end; best[i][b] is the best plan among the first i windows spending at most b.
 */
export function allocate(candidates: readonly Window[], budget: number, gap = 1): Allocation {
  const items = candidates.filter((w) => w.leave.length > 0 && w.leave.length <= budget).sort((a, b) => a.end - b.end || a.start - b.start);
  const n = items.length;
  const width = budget + 1;
  // three parallel tables: total days, number of breaks, credits spent
  const days = new Float64Array((n + 1) * width);
  const count = new Float64Array((n + 1) * width);
  const spent = new Float64Array((n + 1) * width);
  const took = new Uint8Array((n + 1) * width);

  // prev[i]: how many windows (from the start) end early enough to precede item i
  const prev = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    let lo = 0;
    let hi = i;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (items[i].start - items[mid].end - 1 >= gap) lo = mid + 1;
      else hi = mid;
    }
    prev[i] = lo;
  }

  const better = (d1: number, c1: number, s1: number, d2: number, c2: number, s2: number) =>
    d1 !== d2 ? d1 > d2 : c1 !== c2 ? c1 < c2 : s1 < s2;

  for (let i = 1; i <= n; i++) {
    const w = items[i - 1];
    const k = w.leave.length;
    for (let b = 0; b <= budget; b++) {
      const at = i * width + b;
      const skip = (i - 1) * width + b;
      days[at] = days[skip];
      count[at] = count[skip];
      spent[at] = spent[skip];
      if (k <= b) {
        const from = prev[i - 1] * width + (b - k);
        const d = days[from] + w.length;
        const c = count[from] + 1;
        const s = spent[from] + k;
        if (better(d, c, s, days[at], count[at], spent[at])) {
          days[at] = d;
          count[at] = c;
          spent[at] = s;
          took[at] = 1;
        }
      }
    }
  }

  const chosen: Window[] = [];
  let i = n;
  let b = budget;
  while (i > 0) {
    if (took[i * width + b]) {
      const w = items[i - 1];
      chosen.push(w);
      b -= w.leave.length;
      i = prev[i - 1];
    } else {
      i--;
    }
  }
  chosen.reverse();
  return { windows: chosen, totalDays: days[n * width + budget], leaveUsed: spent[n * width + budget] };
}

export type Strategy = "ghost" | "fiscal" | "frequent" | "zero" | "annual";

/**
 * The ways to spend a budget. `label` says plainly what each optimises; `name`
 * is the joke, kept for the places where a joke fits.
 */
export const STRATEGIES: { id: Strategy; label: string; name: string; objective: string }[] = [
  { id: "ghost", label: "One long disappearance", name: "Corporate Ghost Protocol", objective: "The longest single break your credits can buy." },
  { id: "fiscal", label: "Most days per credit", name: "Fiscal Responsibility", objective: "Only the breaks where each credit buys the most days." },
  { id: "annual", label: "The most days, all year", name: "The Annual Vanishing", objective: "Every credit spent, on the most days away across the year." },
  { id: "frequent", label: "Little and often", name: "Frequent Escapes", objective: "Short breaks of up to three credits, at least three weeks apart." },
  { id: "zero", label: "Free days only", name: "Zero-Cost Escape", objective: "Long weekends that cost no leave at all." },
];

export function parseStrategy(text: string): Strategy | undefined {
  const word = text.toLowerCase().replace(/[^a-z]/g, "");
  const aliases: Record<string, Strategy> = {
    ghost: "ghost", longest: "ghost", long: "ghost", max: "ghost", maximum: "ghost", disappearance: "ghost",
    fiscal: "fiscal", efficient: "fiscal", ratio: "fiscal", cheap: "fiscal",
    frequent: "frequent", spread: "frequent", often: "frequent",
    zero: "zero", free: "zero", none: "zero",
    annual: "annual", year: "annual", all: "annual", plan: "annual",
  };
  return aliases[word];
}

/** The playful name for a break. Facts first, names second. */
export function operation(w: Window, isLongest = false): string {
  if (w.leave.length === 0) return "Zero-Cost Escape";
  if (isLongest && w.length >= 9) return "The Annual Vanishing";
  if (w.length >= 10) return "Executive Disappearance";
  if (w.length >= 6) return "Corporate Ghost Protocol";
  if (w.length >= 4) return "Strategic Withdrawal";
  return "Tactical Absence";
}

export function verdict(w: Window): string {
  const ratio = efficiency(w);
  if (ratio === null) return "Free. Legally.";
  if (ratio >= 4) return "Suspiciously efficient.";
  if (ratio >= 3) return "Efficient.";
  if (ratio >= 2) return "Reasonable.";
  return "Expensive, but you have earned it.";
}

const MARGIN = 50;

/**
 * The calendar and every candidate break, once, for budgets up to
 * `maxBudget`. Candidates for a smaller budget are exactly the ones here that
 * cost no more than it, so one preparation serves the whole credit ruler and
 * every strategy.
 */
export interface Prepared {
  days: DayInfo[];
  candidates: Window[];
  natural: Window[];
  maxBudget: number;
}

export function prepare(rules: CalendarRules, from: number, to: number, maxBudget: number): Prepared {
  const days = classify(rules, from - MARGIN, to + MARGIN);
  const candidates = windows(days, from, to, { maxCost: Math.max(maxBudget, 0) });
  return { days, candidates, natural: natural(candidates), maxBudget };
}

export interface Choice {
  /** The headline recommendation. */
  pick?: Window;
  /** The recommendations, in date order, never overlapping. */
  chosen: Window[];
  /** The longest break achievable at all within the budget. */
  longest?: Window;
  totalDays: number;
  leaveUsed: number;
}

export function choose(prepared: Prepared, budget: number, strategy: Strategy): Choice {
  if (budget > prepared.maxBudget) throw new RangeError(`prepared for ${prepared.maxBudget} credits, asked for ${budget}`);
  const { candidates, natural: free } = prepared;
  const best = longest(candidates, budget);
  let chosen: Window[] = [];
  let pick: Window | undefined;
  switch (strategy) {
    case "ghost":
      chosen = best ? [best] : [];
      pick = best;
      break;
    case "fiscal":
      chosen = efficient(candidates, budget);
      pick = [...chosen].sort((a, b) => efficiency(b)! - efficiency(a)! || b.length - a.length)[0];
      break;
    case "annual":
    case "frequent": {
      const allocation = allocate(
        strategy === "frequent" ? candidates.filter((w) => w.leave.length <= 3) : candidates,
        budget,
        strategy === "frequent" ? 21 : 1,
      );
      chosen = allocation.windows;
      pick = [...chosen].sort((a, b) => b.length - a.length || a.start - b.start)[0];
      break;
    }
    case "zero":
      chosen = free;
      pick = [...free].sort((a, b) => b.length - a.length || a.start - b.start)[0];
      break;
  }
  const leaveUsed = chosen.reduce((sum, w) => sum + w.leave.length, 0);
  const totalDays = chosen.reduce((sum, w) => sum + w.length, 0);
  return { pick, chosen, longest: best, totalDays, leaveUsed };
}

export interface PlanInput {
  rules: CalendarRules;
  /** First and last day a break may start on. */
  from: number;
  to: number;
  budget: number;
  strategy: Strategy;
}

export interface PlanResult extends Choice {
  days: DayInfo[];
  candidates: Window[];
  natural: Window[];
}

export function plan(input: PlanInput): PlanResult {
  const prepared = prepare(input.rules, input.from, input.to, input.budget);
  return { days: prepared.days, candidates: prepared.candidates, natural: prepared.natural, ...choose(prepared, Math.max(input.budget, 0), input.strategy) };
}

/**
 * What each budget from 0 to `upTo` buys under one strategy: total days off
 * and credits actually spent. This is the credit ruler: the steps in it are
 * where one more credit unlocks a much longer break.
 */
export function curve(prepared: Prepared, strategy: Strategy, upTo = prepared.maxBudget): { days: number; spent: number }[] {
  const points: { days: number; spent: number }[] = [];
  for (let b = 0; b <= Math.min(upTo, prepared.maxBudget); b++) {
    const choice = choose(prepared, b, strategy);
    points.push({ days: choice.totalDays, spent: choice.leaveUsed });
  }
  return points;
}

/**
 * The best break around one date, for someone pointing at the calendar and
 * asking "what about here?": free breaks first, then the most days per
 * credit, then the longer one, then the earlier one. Undefined when no break
 * within the budget includes that date (it is blocked, or too expensive).
 */
export function explore(candidates: readonly Window[], day: number, budget: number): Window | undefined {
  let best: Window | undefined;
  const score = (w: Window) => (w.leave.length === 0 ? Infinity : w.length / w.leave.length);
  for (const w of candidates) {
    if (w.start > day || w.end < day || w.leave.length > budget) continue;
    if (
      !best ||
      score(w) > score(best) ||
      (score(w) === score(best) && (w.length > best.length || (w.length === best.length && w.start < best.start)))
    ) {
      best = w;
    }
  }
  return best;
}

/**
 * For every working day, the most days off one credit spent on it can be part
 * of: the best days-per-credit of any break within the budget that files
 * leave on it. Working days next to holidays score high; that is the terrain
 * the year view draws.
 */
export function opportunity(candidates: readonly Window[], budget: number): Map<number, number> {
  const value = new Map<number, number>();
  for (const w of candidates) {
    if (w.leave.length === 0 || w.leave.length > budget) continue;
    const ratio = w.length / w.leave.length;
    for (const day of w.leave) if ((value.get(day) ?? 0) < ratio) value.set(day, ratio);
  }
  return value;
}

/** Where a break's days come from. The parts always add up to its length. */
export interface Breakdown {
  leave: number;
  /** Rest days of the workweek: weekends, for most people. */
  rest: number;
  /** Proclaimed holidays and the employer's own days off. */
  holidays: number;
  /** Of `holidays`, the ones not proclaimed yet. */
  tentative: number;
  /** The holidays by name, in date order, each once. */
  names: string[];
}

export function breakdown(w: Window, days: readonly DayInfo[]): Breakdown {
  const result: Breakdown = { leave: 0, rest: 0, holidays: 0, tentative: 0, names: [] };
  const leave = new Set(w.leave);
  for (const d of days) {
    if (d.day < w.start || d.day > w.end) continue;
    if (leave.has(d.day)) result.leave++;
    else if (d.kind === "rest") result.rest++;
    else if (d.kind === "holiday" || d.kind === "company-off") {
      result.holidays++;
      if (d.tentative) result.tentative++;
      const name = d.kind === "holiday" && d.holiday ? d.holiday.name : "Company day off";
      if (!result.names.includes(name)) result.names.push(name);
    }
  }
  return result;
}
