import { workdaysPerYear, type Workweek } from "./pay";

/**
 * Money as working time. A working day laid out in the order a payslip
 * takes from it (the deductions first, then what's yours), and the working
 * year as a wall of days that a price fills. Pure; no lunch break, no
 * commute, no opinions.
 */

export interface Shift {
  id: string;
  /** Minutes since midnight. */
  from: number;
  to: number;
}

/** The working day, from `start` (minutes since midnight), split by the parts' shares of the whole. */
export function shifts(parts: readonly { id: string; value: number }[], hours: number, start = 9 * 60): Shift[] {
  const total = parts.reduce((s, p) => s + Math.max(0, p.value), 0);
  if (!(total > 0) || !(hours > 0)) return [];
  const length = hours * 60;
  const out: Shift[] = [];
  let at = start;
  for (const p of parts) {
    const v = Math.max(0, p.value);
    if (v <= 0) continue;
    const to = at + (v / total) * length;
    out.push({ id: p.id, from: at, to });
    at = to;
  }
  // the last shift ends exactly when the day does, whatever the floating point thinks
  if (out.length) out[out.length - 1].to = start + length;
  return out;
}

/** "9:38", "17:00", "0:15": a clock time from minutes since midnight, wrapping past midnight. */
export function clock(minutes: number): string {
  const m = ((Math.round(minutes) % 1440) + 1440) % 1440;
  return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`;
}

/** "38 minutes", "1 h 12 min": a stretch of the day, said briefly. */
export function stretch(minutes: number): string {
  const m = Math.round(minutes);
  if (m < 1) return "under a minute";
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r ? `${h} h ${r} min` : `${h} h`;
}

export interface Wall {
  /** Days in a working year, and the days in each column (a week). */
  days: number;
  rows: 5 | 6;
  /** Full working years the amount takes, before the wall shown. */
  years: number;
  /** Of the year shown: the working days filled, fractional for the last one. */
  filled: number;
  /** And a second, further stretch (saving it, rather than earning it), counted from the start of the wall. */
  further: number | null;
  /** Whether that further stretch runs on past the wall. */
  beyond: boolean;
}

/**
 * A working year as a wall of days, a column per week, and how much of it
 * `days` of work fills. Past a year the wall shows what's left over after
 * the full years, and counts those.
 */
export function wall(days: number, week: Workweek, furtherDays: number | null = null): Wall {
  const perYear = workdaysPerYear(week);
  const d = Math.max(0, days);
  let years = Math.floor(d / perYear);
  let filled = d - years * perYear;
  // exactly two years is two full walls' worth: one counted, one shown full
  if (years > 0 && filled < 1e-9) {
    years -= 1;
    filled = perYear;
  }
  const rest = furtherDays !== null && furtherDays > d ? furtherDays - years * perYear : null;
  return { days: perYear, rows: week.days, years, filled, further: rest === null ? null : Math.min(perYear, rest), beyond: rest !== null && rest > perYear };
}
