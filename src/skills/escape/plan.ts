import type { Holiday } from "../holidays/data";
import { fromDay, toDay, weekday, type ISODate } from "../lib/days";
import type { Category } from "./leave";

/**
 * The calendar the Strategic Disappearance Plan reads: what every day is,
 * and every break that could be made out of it. Pure functions, no clock,
 * no randomness. The strategies that choose among the breaks are in
 * optimize.ts.
 *
 * Dates are day numbers (days since 1970-01-01), so there is no time of day
 * and no time zone anywhere in the arithmetic.
 *
 * A *break* is a maximal run of consecutive days off, where a day is off if
 * it is a rest day, a non-working holiday, the employer's own day off, or a
 * day of leave. A *window* is a break that could be made by filing leave on
 * every working day inside it: it can't get any longer without more leave,
 * because the day before and the day after are unfilled working days.
 */

type DayKind = "work" | "rest" | "holiday" | "company-off" | "company-work";

export interface DayInfo {
  day: number;
  off: boolean;
  kind: DayKind;
  /** The holiday on this date, if any, including special working days. */
  holiday?: Holiday;
  /** Every holiday proclaimed for this date (two can share one). */
  holidays: Holiday[];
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
  const byDay = new Map<number, Holiday[]>();
  for (const holiday of rules.holidays) {
    if (!holiday.date || holiday.status === "pending") continue;
    if (holiday.status === "tentative" && !rules.includeTentative) continue;
    const day = toDay(holiday.date);
    byDay.set(day, [...(byDay.get(day) ?? []), holiday]);
  }
  const blocked = new Set(rules.blocked ?? []);
  const workdays = new Set(rules.workdays);
  const days: DayInfo[] = [];
  for (let day = from; day <= to; day++) {
    const all = byDay.get(day) ?? [];
    // a day off beats a working-day label if a date somehow carries both
    const holiday = all.find((h) => h.type !== "special-working") ?? all[0];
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
      holidays: all,
      tentative: kind === "holiday" && holiday?.status === "tentative",
      blocked: blocked.has(day),
    });
  }
  return days;
}

export interface Window {
  /** First day counted: never before the plan starts. */
  start: number;
  end: number;
  /** When the run of days off really began, if before `start` (a break already under way). */
  begun: number;
  /** Days counted: `start` to `end`. */
  length: number;
  /** The whole run, including any part before the plan: what makes it a long weekend or not. */
  full: number;
  /** The working days to file as leave, in order. */
  leave: number[];
  /** Holidays inside the break that are days off. */
  holidays: Holiday[];
  /** The break depends on a holiday that is not proclaimed yet. */
  tentative: boolean;
}

/** The shortest run of days off that counts as a break of its own: a long weekend. */
export const LONG = 3;

export interface WindowOptions {
  /** Most leave days a single window may need. */
  maxCost: number;
  /** Longest break considered, in days. */
  maxLength?: number;
}

/**
 * Every window that starts in [from, to], filing leave only on working days
 * in [from, to] that aren't blocked. `days` must reach some way either side
 * of the plan so a break that crosses its edges is seen whole. A run of days
 * off that is already under way on `from` is a window too, counted from
 * `from`.
 */
export function windows(days: readonly DayInfo[], from: number, to: number, options: WindowOptions): Window[] {
  const maxLength = options.maxLength ?? 400;
  const found: Window[] = [];
  const n = days.length;
  const filable = (d: DayInfo) => d.day >= from && d.day <= to && !d.blocked;
  for (let s = 0; s < n; s++) {
    const first = days[s];
    if (first.day > to) break;
    // not maximal: the break would already reach back further
    if (s > 0 && days[s - 1].off) continue;
    // before the plan only a run of days off may lead into it
    if (first.day < from && !first.off) continue;
    const leave: number[] = [];
    for (let e = s; e < n && e - s < maxLength; e++) {
      const d = days[e];
      if (!d.off) {
        if (!filable(d)) break;
        leave.push(d.day);
        if (leave.length > options.maxCost) break;
      }
      // maximal at the end too: the next day is an unfilled working day
      const closes = e === n - 1 || !days[e + 1].off;
      if (!closes || d.day < from) continue;
      const start = Math.max(first.day, from);
      const inside = days.slice(s + (start - first.day), e + 1);
      found.push({
        start,
        end: d.day,
        begun: first.day,
        length: d.day - start + 1,
        full: e - s + 1,
        leave: [...leave],
        holidays: inside.filter((x) => x.kind === "holiday" && x.holiday).map((x) => x.holiday!),
        tentative: inside.some((x) => x.tentative),
      });
    }
  }
  return found;
}

/** Days off per leave day, or null when the break is free. Never divides by zero. */
export function efficiency(w: Pick<Window, "length" | "leave">): number | null {
  return w.leave.length === 0 ? null : w.length / w.leave.length;
}

/**
 * The breaks a set of leave days actually makes on this calendar: maximal
 * runs of days off that contain leave, and, with `free`, the runs of at
 * least `LONG` days that need none. Recomputed from the dates themselves, so
 * whatever the optimizer meant, this is what the calendar says.
 */
export function breaksOf(days: readonly DayInfo[], leave: ReadonlySet<number>, from: number, to: number, free: boolean): Window[] {
  const result: Window[] = [];
  const n = days.length;
  let s = 0;
  while (s < n) {
    const isOff = (i: number) => days[i].off || leave.has(days[i].day);
    if (!isOff(s)) {
      s++;
      continue;
    }
    let e = s;
    while (e + 1 < n && isOff(e + 1)) e++;
    const end = days[e].day;
    const start = Math.max(days[s].day, from);
    if (end >= from && start <= to) {
      const inside = days.slice(s + (start - days[s].day), e + 1);
      const paid = inside.filter((d) => leave.has(d.day)).map((d) => d.day);
      const full = e - s + 1;
      if (paid.length > 0 || (free && full >= LONG)) {
        result.push({
          start,
          end,
          begun: days[s].day,
          length: end - start + 1,
          full,
          leave: paid,
          holidays: inside.filter((x) => x.kind === "holiday" && x.holiday && !leave.has(x.day)).map((x) => x.holiday!),
          tentative: inside.some((x) => x.tentative),
        });
      }
    }
    s = e + 1;
  }
  return result;
}

/** Where a break's days come from. The parts always add up to its length. */
export interface Breakdown {
  leave: number;
  /** The leave days by kind. */
  byCategory: Partial<Record<Category, number>>;
  /** Rest days of the workweek: weekends, for most people. */
  rest: number;
  /** Proclaimed holidays and the employer's own days off. */
  holidays: number;
  /** Of `holidays`, the ones not proclaimed yet. */
  tentative: number;
  /** The holidays by name, in date order, each once. */
  names: string[];
}

export function breakdown(w: Pick<Window, "start" | "end" | "leave">, days: readonly DayInfo[], categoryOf?: (day: number) => Category | undefined): Breakdown {
  const result: Breakdown = { leave: 0, byCategory: {}, rest: 0, holidays: 0, tentative: 0, names: [] };
  const leave = new Set(w.leave);
  for (const d of days) {
    if (d.day < w.start || d.day > w.end) continue;
    if (leave.has(d.day)) {
      result.leave++;
      const category = categoryOf?.(d.day) ?? "vacation";
      result.byCategory[category] = (result.byCategory[category] ?? 0) + 1;
    } else if (d.kind === "rest") result.rest++;
    else if (d.kind === "holiday" || d.kind === "company-off") {
      result.holidays++;
      if (d.tentative) result.tentative++;
      const name = d.kind === "holiday" && d.holiday ? d.holiday.name : "Company day off";
      if (!result.names.includes(name)) result.names.push(name);
    }
  }
  return result;
}

/**
 * The day the visitor is expected back: the first working day after the
 * break that isn't itself off. `known` is false when that day lies beyond the
 * holidays in the data, so it could still turn out to be one.
 */
export function returnDay(w: Pick<Window, "end">, days: readonly DayInfo[], leave: ReadonlySet<number>, covered: number): { day: number; known: boolean } | undefined {
  const index = days.findIndex((d) => d.day === w.end + 1);
  if (index < 0) return undefined;
  for (let i = index; i < days.length; i++) {
    const d = days[i];
    if (!d.off && !leave.has(d.day)) return { day: d.day, known: d.day <= covered };
  }
  return undefined;
}
