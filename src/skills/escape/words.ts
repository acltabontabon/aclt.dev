import type { DayWeather } from "./weather/suitability";
import { dateOf, MONTHS, monthOf, WEEKDAYS, weekday, yearOf } from "../lib/days";
import type { StrategyId } from "./optimize";

/**
 * The few sentences and labels the escape view writes, kept apart from the
 * components so they can be tested and so they never drift from the numbers
 * they describe.
 */

/** "Sat 19 Dec – Sun 3 Jan 2027"; both years when it crosses one. */
export function spanLabel(start: number, end: number): string {
  const part = (day: number, withYear: boolean) => `${WEEKDAYS[weekday(day)]} ${dateOf(day)} ${MONTHS[monthOf(day) - 1]}${withYear ? ` ${yearOf(day)}` : ""}`;
  return start === end ? part(start, true) : `${part(start, yearOf(start) !== yearOf(end))} – ${part(end, true)}`;
}

/** "Mon 21 – Wed 23 Dec", "Wed 30 Dec – Fri 1 Jan" */
export function runLabel([a, b]: [number, number]): string {
  const day = (d: number) => `${WEEKDAYS[weekday(d)]} ${dateOf(d)}`;
  if (a === b) return `${day(a)} ${MONTHS[monthOf(a) - 1]}`;
  if (monthOf(a) === monthOf(b)) return `${day(a)} – ${day(b)} ${MONTHS[monthOf(b) - 1]}`;
  return `${day(a)} ${MONTHS[monthOf(a) - 1]} – ${day(b)} ${MONTHS[monthOf(b) - 1]}`;
}

/** Weekdays Monday first, 0 = Sunday. */
export const ORDER = [1, 2, 3, 4, 5, 6, 0];

/** "Mon–Fri", "Mon–Sat", "Sun Tue Thu" */
export function workweekLabel(workdays: readonly number[]): string {
  const set = new Set(workdays);
  const monday = ORDER.filter((d) => set.has(d));
  const contiguous = monday.length > 1 && monday.every((d, i) => i === 0 || ORDER.indexOf(d) === ORDER.indexOf(monday[i - 1]) + 1);
  return contiguous ? `${WEEKDAYS[monday[0]]}–${WEEKDAYS[monday[monday.length - 1]]}` : monday.map((d) => WEEKDAYS[d]).join(" ");
}

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const WORDS = ["", "One", "Two", "Three", "Four"];

/**
 * What the ruler draws about the next credit, read off the same points as
 * `insight`: how many of the budget's credits buy nothing, and the nearest
 * jump (within four more credits) worth at least two days a credit.
 */
export function leap(points: readonly { days: number; spent: number }[], budget: number): { spare: number; to: number | null; gain: number } {
  const here = points[budget];
  if (!here) return { spare: 0, to: null, gain: 0 };
  const spare = budget > 0 && here.spent < budget ? budget - here.spent : 0;
  for (let k = 1; k <= 4 && budget + k < points.length; k++) {
    const gain = points[budget + k].days - here.days;
    if (gain >= 2 * k + 1) return { spare, to: budget + k, gain };
  }
  return { spare, to: null, gain: 0 };
}

/**
 * The one thing worth knowing about the next credit, or the last one. Never
 * more than two short sentences, and only facts read off the ruler. More
 * days away are never passed off as more days not worked: a credit turns
 * one working day into leave, and the rest of the gain is days that were
 * already off, now joined into a break.
 */
export function insight(points: readonly { days: number; spent: number }[], budget: number): string[] {
  const lines: string[] = [];
  const here = points[budget];
  if (!here) return lines;
  const workdays = (k: number, gain: number) => (gain > k ? ` (${WORDS[k].toLowerCase()} of them ${k === 1 ? "a working day" : "working days"}; the rest were already off)` : "");
  if (budget > 0 && here.spent < budget) {
    const spare = budget - here.spent;
    lines.push(`${here.spent === 0 ? "None" : `Only ${here.spent}`} of your ${plural(budget, "vacation day")} ${here.spent === 1 ? "is" : "are"} needed; ${spare === 1 ? "the other one buys" : `the other ${spare} buy`} nothing more here.`);
  } else if (budget > 1 && points[budget - 1].days === here.days) {
    const keep = budget > 2 && points[budget - 2].days === here.days ? 2 : 1;
    lines.push(keep === 2 ? `Keeping two vacation days back gets the same ${here.days} days.` : `One vacation day fewer gets the same ${here.days} days.`);
  }
  for (let k = 1; k <= 4 && budget + k < points.length; k++) {
    const gain = points[budget + k].days - here.days;
    if (gain >= 2 * k + 1) {
      lines.push(`${WORDS[k]} more vacation day${k > 1 ? "s" : ""} would get you ${gain} more days away${workdays(k, gain)}.`);
      return lines;
    }
  }
  const next = points[budget + 1];
  if (next && lines.length === 0) {
    const gain = next.days - here.days;
    lines.push(gain === 0 ? "One more vacation day gets you nothing more here. Keep it." : `One more vacation day gets you ${plural(gain, "more day")} away${workdays(1, gain)}.`);
  }
  return lines;
}

/** What each strategy is for, as a choice a person would make. */
export const WANTS: Record<StrategyId, string> = {
  annual: "the most days off",
  witness: "one long break",
  return: "the most days per leave day",
  intermittent: "a break every month",
  fourday: "shorter work weeks",
  government: "no leave at all",
  fugitive: "the best weather",
};


/* ------------------------------------------------------------ the playground */

const WEEKDAY_FULL = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTH_FULL = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const COUNTED = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
const counted = (n: number) => COUNTED[n] ?? String(n);

/** "Monday, 22 March", with the year when it isn't `today`'s. */
export function dayTitle(day: number, today: number): string {
  return `${WEEKDAY_FULL[weekday(day)]}, ${dateOf(day)} ${MONTH_FULL[monthOf(day) - 1]}${yearOf(day) === yearOf(today) ? "" : ` ${yearOf(day)}`}`;
}

/** "Saturday, 20 March – Tuesday, 23 March" */
export function daySpan(start: number, end: number, today: number): string {
  return start === end ? dayTitle(start, today) : `${dayTitle(start, today)} – ${dayTitle(end, today)}`;
}

/**
 * What taking one working day does, as the inspector's first line. `run` is
 * the run of days off it would sit in; `gain` what it adds to days away.
 */
export function takeLine(day: number, run: number, gain: number): [string, string] {
  if (run >= 3) return [`Take this day and disappear for ${counted(run)}.`, gain < run ? `+${plural(gain, "day")} away: it lengthens a break you already have.` : `+${plural(gain, "day")} away.`];
  if (run === 2) return ["Take this day: two days away.", "Not a long weekend, but nobody's counting. Except this page."];
  return ["One credit, one day away.", `A perfectly valid rejection of ${WEEKDAY_FULL[weekday(day)]}.`];
}

/** A chosen range, named by how long the whole break would be. */
export function rangeName(days: number): string {
  if (days >= 14) return "The Great Disappearance";
  if (days >= 9) return "An Extended Absence";
  if (days >= 5) return "A Strategic Withdrawal";
  if (days >= 3) return "A Long Weekend, Engineered";
  return "A Brief Absence";
}

/**
 * What changed after an edit, as short facts: "+4 days away", "1 more sick
 * used", "1 emergency back", "−1 break". `up` is whether it's good news for
 * the visitor (more days away, credits back). Never a change that isn't there.
 */
export function deltaParts(
  before: { away: number; credits: Partial<Record<string, number>>; breaks: number },
  after: { away: number; credits: Partial<Record<string, number>>; breaks: number },
  short: (kind: string) => string,
): { text: string; up: boolean }[] {
  const out: { text: string; up: boolean }[] = [];
  const away = after.away - before.away;
  if (away) out.push({ text: `${away > 0 ? "+" : "−"}${Math.abs(away)} ${Math.abs(away) === 1 ? "day" : "days"} away`, up: away > 0 });
  const kinds = new Set([...Object.keys(before.credits), ...Object.keys(after.credits)]);
  for (const k of kinds) {
    const used = (after.credits[k] ?? 0) - (before.credits[k] ?? 0);
    if (used > 0) out.push({ text: `${used} more ${short(k)} used`, up: false });
    else if (used < 0) out.push({ text: `${-used} ${short(k)} back`, up: true });
  }
  const breaks = after.breaks - before.breaks;
  if (breaks) out.push({ text: `${breaks > 0 ? "+" : "−"}${Math.abs(breaks)} ${Math.abs(breaks) === 1 ? "break" : "breaks"}`, up: breaks > 0 });
  return out;
}

/* ------------------------------------------------------------ the weather, briefly */

const WEEKDAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "Wed 10 Mar", with the year when it isn't `today`'s. Spelled by hand: never Intl in anything prerendered. */
export function shortDay(day: number, today: number): string {
  return `${WEEKDAY_SHORT[weekday(day)]} ${dateOf(day)} ${MONTH_SHORT[monthOf(day) - 1]}${yearOf(day) === yearOf(today) ? "" : ` ${yearOf(day)}`}`;
}

/** "Wed 10–Fri 12 Mar" */
export function shortSpan(start: number, end: number, today: number): string {
  if (start === end) return shortDay(start, today);
  const same = monthOf(start) === monthOf(end) && yearOf(start) === yearOf(end);
  return `${same ? `${WEEKDAY_SHORT[weekday(start)]} ${dateOf(start)}` : shortDay(start, today)}–${shortDay(end, today)}`;
}

const num = (v: number | null | undefined): v is number => typeof v === "number" && Number.isFinite(v);

/**
 * A day of forecast in a few plain words: "23 °C, gentle rain most of the
 * day". Only what the figures say; a hazard is named first, plainly.
 */
export function skyWords(w: DayWeather | undefined, hazard?: string): string | undefined {
  if (!w) return undefined;
  const parts: string[] = [];
  if (num(w.tmax)) parts.push(`${Math.round(w.tmax)} °C`);
  if (hazard) parts.push(hazard);
  else {
    const hours = num(w.rainHours) ? w.rainHours : null;
    const mm = num(w.rain) ? w.rain : null;
    if (mm !== null && mm >= 20) parts.push("heavy rain");
    else if (hours !== null && hours >= 6) parts.push("gentle rain most of the day");
    else if (hours !== null && hours >= 2) parts.push("some rain");
    else if ((mm ?? 0) > 0.2 || (hours ?? 0) > 0) parts.push("a little rain");
    else if (num(w.sun) && w.sun >= 7) parts.push("sunny");
    else if (num(w.sun) && w.sun >= 3) parts.push("some sun");
    else if (num(w.sun)) parts.push("grey");
    else if (mm !== null || hours !== null) parts.push("dry");
  }
  return parts.length ? parts.join(", ") : undefined;
}
