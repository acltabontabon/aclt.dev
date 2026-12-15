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

