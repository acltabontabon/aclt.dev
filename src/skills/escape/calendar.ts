import { datedHolidays, isDayOff, type Holiday } from "../holidays/data";
import { dateOf, MONTHS, monthOf, yearOf } from "../lib/days";
import type { Window } from "./plan";

/** Calendar arithmetic for drawing: weeks, months, the next holiday. Pure. */

export interface Weeks {
  /** Monday of the first week drawn. */
  first: number;
  count: number;
}

/** Days off in breaks, per week: 0 to 7. */
export function weekShape(chosen: readonly Window[], weeks: Weeks): number[] {
  const off = Array<number>(weeks.count).fill(0);
  for (const w of chosen) {
    for (let day = w.start; day <= w.end; day++) {
      const index = Math.floor((day - weeks.first) / 7);
      if (index >= 0 && index < weeks.count) off[index]++;
    }
  }
  return off;
}

/** A month initial under the week each month starts in. */
export function monthAxis(weeks: Weeks): string[] {
  const chars = Array<string>(weeks.count).fill("");
  for (let i = 0; i < weeks.count; i++) {
    for (let d = 0; d < 7; d++) {
      const day = weeks.first + i * 7 + d;
      if (dateOf(day) === 1) chars[i] = MONTHS[monthOf(day) - 1][0];
    }
  }
  return chars;
}

export interface MonthRow {
  year: number;
  month: number;
}

export function monthsBetween(from: number, to: number): MonthRow[] {
  const rows: MonthRow[] = [];
  for (let y = yearOf(from), m = monthOf(from); y < yearOf(to) || (y === yearOf(to) && m <= monthOf(to)); m === 12 ? (y++, (m = 1)) : m++) rows.push({ year: y, month: m });
  return rows;
}

export function nextHoliday(today: number, through = Infinity): (Holiday & { day: number }) | undefined {
  return datedHolidays().find((h) => h.day >= today && h.day <= through && h.status === "confirmed" && isDayOff(h));
}

