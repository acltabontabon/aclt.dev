import { coveredYears, holidaysIn, yearInfo } from "../holidays/data";
import { dayOf, daysInMonth, fromDay, isISODate, MONTH_NAMES, parseMonth, rangeLabel, shortDate, toDay, yearOf } from "../lib/days";

/**
 * Which stretch of the calendar a plan searches, from the command's words
 * and flags and today's date. Pure: today is passed in.
 *
 *   /escape                    the next 12 months, stopping where the proclaimed holidays stop
 *   /escape 2027 | next | this a calendar year
 *   /escape --month december   one month (this year's, or next year's if it has passed)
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
  /** The range has no holiday data at all: weekends only. */
  unproclaimed: boolean;
}

export function rangeFor(words: readonly string[], flags: Readonly<Record<string, string | true>>, today: number): Range {
  const thisYear = yearOf(today);
  const caveats: string[] = [];
  const notes: string[] = [];
  const word = words.find((w) => /^(20\d\d|next|this)$/i.test(w))?.toLowerCase();
  const year = word === "next" ? thisYear + 1 : word === "this" ? thisYear : word ? Number(word) : undefined;
  const month = typeof flags.month === "string" ? parseMonth(flags.month) : undefined;
  if (typeof flags.month === "string" && !month) caveats.push(`"${flags.month}" isn't a month I recognise, so I ignored it.`);

  let from: number;
  let to: number;
  let label: string;
  let wholeYear: number | undefined;
  if (typeof flags.from === "string" && isISODate(flags.from) && typeof flags.to === "string" && isISODate(flags.to) && toDay(flags.to) >= toDay(flags.from)) {
    from = toDay(flags.from);
    to = Math.min(toDay(flags.to), from + 400);
    label = rangeLabel(from, to);
  } else if (month) {
    const y = year ?? (month >= Number(fromDay(today).slice(5, 7)) ? thisYear : thisYear + 1);
    from = dayOf(y, month, 1);
    to = dayOf(y, month, daysInMonth(y, month));
    label = `${MONTH_NAMES[month - 1]} ${y}`;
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
  if (to < today) caveats.push("That's in the past. The plan is still correct; it's just too late to file it.");
  else if (from < today) from = today;

  const covered = coveredYears();
  const last = dayOf(covered[covered.length - 1], 12, 31);
  const first = dayOf(covered[0], 1, 1);
  let unproclaimed = false;
  if (from > last || to < first) {
    unproclaimed = true;
    caveats.push(
      `No holidays have been proclaimed for ${yearOf(from)}${yearOf(to) !== yearOf(from) ? `–${yearOf(to)}` : ""} yet, so this counts weekends only. It gets better once the proclamation is out.`,
    );
  } else if (to > last && !year) {
    to = last;
    label = label === "the next 12 months" ? `now until ${shortDate(last, true)}` : rangeLabel(from, last);
    notes.push(`Holidays for ${yearOf(last) + 1} aren't proclaimed yet, so I stop at the end of ${yearOf(last)} rather than guess.`);
  }
  for (let y = yearOf(from); y <= yearOf(to); y++) {
    const info = yearInfo(y);
    const pending = holidaysIn(y).filter((h) => h.status === "pending");
    if (info && pending.length > 0) {
      notes.push(`${pending.map((h) => h.name).join(" and ")} ${y} still ${pending.length > 1 ? "await" : "awaits"} a separate proclamation, so ${pending.length > 1 ? "they aren't" : "it isn't"} counted yet.`);
    }
  }
  return { from, to, label, caveats, notes, year: wholeYear, unproclaimed };
}

/** The ranges worth offering as one tap: the next 12 months, then each proclaimed year from this one on. */
export function rangeChoices(today: number): { value: string; label: string }[] {
  const thisYear = yearOf(today);
  return [{ value: "", label: "next 12 months" }, ...coveredYears().filter((y) => y >= thisYear).map((y) => ({ value: String(y), label: String(y) }))];
}
