import raw from "./ph.json";
import { toDay, type ISODate } from "../lib/days";

/**
 * The Philippine holiday dataset (ph.json), typed. Only official
 * proclamations go into it; see the file's `notes`. A holiday is
 *   - confirmed: proclaimed, with a date;
 *   - tentative: expected but not yet proclaimed (counted as a day off only
 *     if the visitor says so, and always marked);
 *   - pending: declared "by separate proclamation" with no date yet. These
 *     are listed, never counted.
 */

export type HolidayType = "regular" | "special-non-working" | "special-working";
type HolidayStatus = "confirmed" | "tentative" | "pending";

export interface Holiday {
  date?: ISODate;
  /** Set for pending holidays, which have no date. */
  year?: number;
  name: string;
  type: HolidayType;
  status: HolidayStatus;
  source: string;
  url?: string;
  note?: string;
  /** A local day off (local.ts): the workplace it applies to, as said in a sentence. */
  local?: string;
  /** The local entry it came from, so a visitor can leave it out. */
  localId?: string;
}

export interface YearInfo {
  proclamation: string;
  signed: ISODate;
  url: string;
  verified: ISODate;
  /** False while some holidays are still awaiting their own proclamation. */
  complete: boolean;
}

export const DATASET = raw as { dataset: string; version: string; notes: string; years: Record<string, YearInfo>; holidays: Holiday[] };

export const HOLIDAYS: Holiday[] = DATASET.holidays;

export const TYPE_LABEL: Record<HolidayType, string> = {
  regular: "regular holiday",
  "special-non-working": "special non-working day",
  "special-working": "special working day",
};

/** Whether a holiday type is a day off at all. Special working days are not. */
export function isDayOff(holiday: Holiday): boolean {
  return holiday.type !== "special-working";
}

export function yearInfo(year: number): YearInfo | undefined {
  return DATASET.years[String(year)];
}

export function coveredYears(): number[] {
  return Object.keys(DATASET.years).map(Number).sort();
}

export function holidaysIn(year: number): Holiday[] {
  return HOLIDAYS.filter((h) => (h.date ? h.date.startsWith(`${year}-`) : h.year === year));
}

export function datedHolidays(holidays: readonly Holiday[] = HOLIDAYS): (Holiday & { date: ISODate; day: number })[] {
  return holidays
    .filter((h): h is Holiday & { date: ISODate } => typeof h.date === "string")
    .map((h) => ({ ...h, day: toDay(h.date) }))
    .sort((a, b) => a.day - b.day);
}
