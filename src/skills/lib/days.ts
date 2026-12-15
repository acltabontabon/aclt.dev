/**
 * Calendar dates without time zones. A date is an ISO string ("2027-04-09")
 * or a day number (days since 1970-01-01). The arithmetic is done in UTC so
 * daylight saving and the visitor's offset can never shift a day.
 */

export type ISODate = string;

const MS_PER_DAY = 86_400_000;

export const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
export const WEEKDAYS_SHORT = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"] as const;
export const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;
export const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
] as const;

export function isISODate(text: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  return fromDay(toDay(text)) === text;
}

export function toDay(iso: ISODate): number {
  const [y, m, d] = iso.split("-").map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / MS_PER_DAY);
}

export function fromDay(day: number): ISODate {
  return new Date(day * MS_PER_DAY).toISOString().slice(0, 10);
}

export function dayOf(year: number, month: number, date: number): number {
  return Math.round(Date.UTC(year, month - 1, date) / MS_PER_DAY);
}

/** 0 Sunday … 6 Saturday. 1970-01-01 was a Thursday. */
export function weekday(day: number): number {
  return (((day + 4) % 7) + 7) % 7;
}

export function yearOf(day: number): number {
  return new Date(day * MS_PER_DAY).getUTCFullYear();
}

export function monthOf(day: number): number {
  return new Date(day * MS_PER_DAY).getUTCMonth() + 1;
}

export function dateOf(day: number): number {
  return new Date(day * MS_PER_DAY).getUTCDate();
}

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

/** Today's date where the visitor is. Only call this after mounting. */
export function todayLocal(now: Date = new Date()): number {
  return dayOf(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

/**
 * Today's date in a time zone (Asia/Manila for a Philippine calendar), the
 * same wherever the visitor's own clock is. Numbers only: no month names
 * from Intl, which differ between Node and browsers.
 */
export function todayIn(timeZone: string, now: Date = new Date()): number {
  try {
    const parts = new Intl.DateTimeFormat("en-US", { timeZone, year: "numeric", month: "numeric", day: "numeric" }).formatToParts(now);
    const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
    const [y, m, d] = [get("year"), get("month"), get("day")];
    if (y && m && d) return dayOf(y, m, d);
  } catch {
    // an engine without time zone data: the visitor's own date is the next best thing
  }
  return todayLocal(now);
}

/** "Fri 25 Dec" */
export function shortDate(day: number, withYear = false): string {
  const text = `${WEEKDAYS[weekday(day)]} ${dateOf(day)} ${MONTHS[monthOf(day) - 1]}`;
  return withYear ? `${text} ${yearOf(day)}` : text;
}

/** "21–29 Dec 2027", "29 Dec 2027 – 3 Jan 2028" */
export function rangeLabel(start: number, end: number): string {
  const [ys, ye] = [yearOf(start), yearOf(end)];
  const [ms, me] = [monthOf(start), monthOf(end)];
  if (start === end) return `${dateOf(start)} ${MONTHS[ms - 1]} ${ys}`;
  if (ys !== ye) return `${dateOf(start)} ${MONTHS[ms - 1]} ${ys} – ${dateOf(end)} ${MONTHS[me - 1]} ${ye}`;
  if (ms !== me) return `${dateOf(start)} ${MONTHS[ms - 1]} – ${dateOf(end)} ${MONTHS[me - 1]} ${ys}`;
  return `${dateOf(start)}–${dateOf(end)} ${MONTHS[ms - 1]} ${ys}`;
}

/** "january", "jan", "1" → 1 */
export function parseMonth(text: string): number | undefined {
  const word = text.trim().toLowerCase();
  if (/^\d{1,2}$/.test(word)) {
    const n = Number(word);
    return n >= 1 && n <= 12 ? n : undefined;
  }
  if (word.length < 3) return undefined;
  const index = MONTH_NAMES.findIndex((name) => name.toLowerCase().startsWith(word));
  return index >= 0 ? index + 1 : undefined;
}

/** "mon-fri", "mon,tue,sat", "mon-sat" → working weekdays (0 = Sunday). */
export function parseWeekdays(text: string): number[] | undefined {
  const names = ["sun|sunday", "mon|monday", "tue|tues|tuesday", "wed|wednesday", "thu|thur|thurs|thursday", "fri|friday", "sat|saturday"];
  const index = (word: string) => names.findIndex((n) => n.split("|").includes(word.toLowerCase()));
  const days = new Set<number>();
  for (const part of text.split(",").map((p) => p.trim()).filter(Boolean)) {
    const [a, b, extra] = part.split(/[-–]/).map((p) => p.trim());
    if (extra !== undefined) return undefined;
    const from = index(a);
    if (from < 0) return undefined;
    if (b === undefined) {
      days.add(from);
      continue;
    }
    const to = index(b);
    if (to < 0) return undefined;
    for (let d = from; ; d = (d + 1) % 7) {
      days.add(d);
      if (d === to) break;
    }
  }
  return days.size > 0 ? [...days].sort() : undefined;
}

/** "2027-04-01..2027-04-05, 2027-05-03" → day numbers. Invalid pieces are reported. */
export function parseDateList(text: string): { days: number[]; invalid: string[] } {
  const days = new Set<number>();
  const invalid: string[] = [];
  const ranges = text.replace(/\s*(?:\.\.|–)\s*/g, "..");
  for (const part of ranges.split(/[\s,;]+/).filter(Boolean)) {
    const [a, b, extra] = part.split("..");
    if (extra !== undefined) {
      invalid.push(part);
      continue;
    }
    if (b === undefined) {
      if (isISODate(a)) days.add(toDay(a));
      else invalid.push(part);
      continue;
    }
    const first = isISODate(a) ? toDay(a) : NaN;
    const last = isISODate(b) ? toDay(b) : NaN;
    if (!Number.isFinite(first) || !Number.isFinite(last) || last < first || last - first > 366) {
      invalid.push(part);
      continue;
    }
    for (let d = first; d <= last; d++) days.add(d);
  }
  return { days: [...days].sort((x, y) => x - y), invalid };
}
