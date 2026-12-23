import { coveredYears, holidaysIn, yearInfo } from "../holidays/data";
import { dayOf, daysInMonth, fromDay, isISODate, MONTH_NAMES, monthOf, parseMonth, rangeLabel, shortDate, toDay, yearOf } from "../lib/days";

/**
 * Which stretch of the calendar a plan searches, from the command's words
 * and flags and today's date. Pure: today is passed in.
 *
 *   /escape                    the next 12 months, stopping where the proclaimed holidays stop
 *   /escape 2027 | next | this a calendar year
 *   /escape --month december   one month (this year's, or next year's if it has passed)
 *   /escape march | next month the same, said plainly; "march 2028" and "2028-03" name the year
 *   /escape --from A --to B    any range up to about 13 months
 */

export interface Range {
  from: number;
  to: number;
  label: string;
  /** What qualifies the numbers themselves: shown right under them. */
  caveats: string[];
  /** Things worth knowing about the range: never alarming, always true. */
  notes: string[];
  /** A year to draw whole, when the range is one calendar year. */
  year?: number;
  /** The one month planned, when it is one: its year and month (1–12). */
  month?: { year: number; month: number };
  /** The range has no holiday data at all: weekends only. */
  unproclaimed: boolean;
}

export function rangeFor(words: readonly string[], flags: Readonly<Record<string, string | true>>, today: number): Range {
  const thisYear = yearOf(today);
  const caveats: string[] = [];
  const notes: string[] = [];
  // "2027-03" is one month, chosen on the page; "next month" and "march" say one too
  const relative = /\b(next|this) month\b/i.exec(words.join(" "))?.[1].toLowerCase();
  const near = relative ? thisYear * 12 + monthOf(today) - 1 + (relative === "next" ? 1 : 0) : undefined;
  const ym = words.map((w) => /^(20\d\d)-(0[1-9]|1[0-2])$/.exec(w)).find(Boolean) ?? (near !== undefined ? ["", String(Math.floor(near / 12)), String((near % 12) + 1)] : undefined);
  const word = ym ? ym[1] : words.find((w) => /^(20\d\d|next|this)$/i.test(w))?.toLowerCase();
  const year = word === "next" ? thisYear + 1 : word === "this" ? thisYear : word ? Number(word) : undefined;
  const named = words.map((w) => (/^[a-z]{3,9}$/i.test(w) ? parseMonth(w) : undefined)).find(Boolean);
  const month = ym ? Number(ym[2]) : typeof flags.month === "string" ? parseMonth(flags.month) : named;
  if (typeof flags.month === "string" && !month) caveats.push(`"${flags.month}" isn't a month I recognise, so I ignored it.`);

  let from: number;
  let to: number;
  let label: string;
  let wholeYear: number | undefined;
  let oneMonth: Range["month"];
  const start = typeof flags.from === "string" && isISODate(flags.from) ? toDay(flags.from) : undefined;
  const end = typeof flags.to === "string" && isISODate(flags.to) ? toDay(flags.to) : undefined;
  const custom = start !== undefined && end !== undefined && end >= start;
  if (!custom && (flags.from !== undefined || flags.to !== undefined))
    caveats.push("I ignored the custom dates. Give both --from and --to as YYYY-MM-DD, with the earlier date first.");
  if (custom) {
    from = start;
    to = Math.min(end, from + 400);
    if (to < end) caveats.push("The planner covers up to 401 days. I shortened the range.");
    label = rangeLabel(from, to);
  } else if (month) {
    const y = year ?? (month >= Number(fromDay(today).slice(5, 7)) ? thisYear : thisYear + 1);
    from = dayOf(y, month, 1);
    to = dayOf(y, month, daysInMonth(y, month));
    label = `${MONTH_NAMES[month - 1]} ${y}`;
    oneMonth = { year: y, month };
  } else if (year) {
    from = dayOf(year, 1, 1);
    to = dayOf(year, 12, 31);
    label = String(year);
    wholeYear = year;
  } else {
    from = today;
    to = today + 364;
    label = "the next 12 months";
  }
  if (to < today) caveats.push("That's in the past. It's too late to file it.");
  else if (from < today) {
    from = today;
    if (custom) label = rangeLabel(from, to);
  }

  const covered = coveredYears();
  const last = dayOf(covered[covered.length - 1], 12, 31);
  const first = dayOf(covered[0], 1, 1);
  let unproclaimed = false;
  if (from > last || to < first) {
    unproclaimed = true;
    const span = yearOf(from) === yearOf(to) ? yearOf(from) : `${yearOf(from)}–${yearOf(to)}`;
    caveats.push(`I have no national holiday data for ${span}. The plan uses your regular days off and calendar exceptions.`);
  } else if (to > last) {
    to = last;
    label = label === "the next 12 months" ? `now until ${shortDate(last, true)}` : rangeLabel(from, last);
    notes.push(`My national holiday data ends in ${yearOf(last)}, so the plan stops there.`);
  }
  if (from < first && to >= first) caveats.push(`I have no national holiday data before ${yearOf(first)}. Earlier dates use your regular days off and calendar exceptions.`);
  for (let y = yearOf(from); y <= yearOf(to); y++) {
    const info = yearInfo(y);
    const pending = holidaysIn(y).filter((h) => h.status === "pending");
    if (info && pending.length > 0) {
      notes.push(`${pending.map((h) => h.name).join(" and ")} ${y} still ${pending.length > 1 ? "await" : "awaits"} a separate proclamation, so ${pending.length > 1 ? "they aren't" : "it isn't"} counted yet.`);
    }
  }
  return { from, to, label, caveats, notes, year: wholeYear, month: oneMonth, unproclaimed };
}

/** The ranges worth offering as one tap: the next 12 months, then each proclaimed year from this one on. */
export function rangeChoices(today: number): { value: string; label: string }[] {
  const thisYear = yearOf(today);
  return [{ value: "", label: "next 12 months" }, ...coveredYears().filter((y) => y >= thisYear).map((y) => ({ value: String(y), label: String(y) }))];
}

/** The next twelve months, this one first, as "2027-03": what "just one month" offers. */
export function monthChoices(today: number): { value: string; year: number; month: number }[] {
  const [y, m] = fromDay(today).split("-").map(Number);
  return Array.from({ length: 12 }, (_, i) => {
    const month = ((m - 1 + i) % 12) + 1;
    const year = y + Math.floor((m - 1 + i) / 12);
    return { value: `${year}-${String(month).padStart(2, "0")}`, year, month };
  });
}

/**
 * How much of the balance one month's plan spends unless told otherwise:
 * while a credit still brings a free day with it. The largest number of
 * credits whose last one added two days away or more (itself and a free
 * one), at most `max`; one when no credit does.
 */
export function monthSpend(points: readonly { days: number }[], max: number): number {
  let best = 0;
  for (let n = 1; n < points.length && n <= max; n++) if (points[n].days - points[n - 1].days >= 2) best = n;
  return Math.min(max, Math.max(best, 1));
}

/** One month's share of a kind nobody spends in one go: a twelfth, rounded up. */
export const monthShare = (count: number) => (count > 0 ? Math.ceil(count / 12) : 0);
