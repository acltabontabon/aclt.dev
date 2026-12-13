import { datedHolidays, isDayOff, type Holiday } from "../holidays/data";
import { dayOf, daysInMonth, monthOf, shortDate, weekday, yearOf } from "../lib/days";

/**
 * Pay schedules as rules, and the paydays they produce. Dates are day
 * numbers (see lib/days.ts), so time zones never move a payday.
 *
 * A nominal payday that lands on a rest day or a holiday is moved by the
 * rule's adjustment: to the business day before, the business day after, or
 * not at all. Which is right depends on the employer; the rule says it.
 */

export type Schedule =
  /** Two paydays a month. A day past the month's end means its last day. */
  | { kind: "semi-monthly"; first: number; second: number | "last" }
  | { kind: "monthly"; day: number | "last" }
  /** Every 14 days from a known payday. */
  | { kind: "biweekly"; anchor: number }
  | { kind: "weekly"; weekday: number };

export type Adjust = "previous" | "next" | "none";

export interface Rule {
  schedule: Schedule;
  adjust: Adjust;
  /** Weekdays that are not business days (0 Sunday … 6 Saturday). */
  restDays: number[];
  /** Philippine regular holidays and special non-working days are not business days. */
  holidays: boolean;
  /** Hour of the day the money usually shows up, for the countdown. */
  hour: number;
}

export interface Payday {
  /** The day the schedule names. */
  nominal: number;
  /** The day it is actually paid. */
  day: number;
  /** Why it moved: "Saturday", "Christmas Day", … */
  reason?: string;
}

export const DEFAULT_RULE: Rule = {
  schedule: { kind: "semi-monthly", first: 15, second: "last" },
  adjust: "previous",
  restDays: [0, 6],
  holidays: true,
  hour: 0,
};

export const WEEKDAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const HOLIDAY_LIST = datedHolidays();

export function ordinal(n: number): string {
  const s = n % 100 >= 11 && n % 100 <= 13 ? "th" : n % 10 === 1 ? "st" : n % 10 === 2 ? "nd" : n % 10 === 3 ? "rd" : "th";
  return `${n}${s}`;
}

/** Day `n` of a month, or its last day if the month is shorter (30 in February → 28 or 29). */
export function clampedDay(year: number, month: number, n: number | "last"): number {
  const dim = daysInMonth(year, month);
  return dayOf(year, month, n === "last" ? dim : Math.min(n, dim));
}

/** Nominal paydays from `from` to `to`, inclusive, sorted. */
export function nominalDays(schedule: Schedule, from: number, to: number): number[] {
  const out = new Set<number>();
  if (schedule.kind === "weekly") {
    for (let d = from; d <= to; d++) if (weekday(d) === schedule.weekday) out.add(d);
  } else if (schedule.kind === "biweekly") {
    const first = schedule.anchor + Math.ceil((from - schedule.anchor) / 14) * 14;
    for (let d = first; d <= to; d += 14) out.add(d);
  } else {
    for (let y = yearOf(from), m = monthOf(from); dayOf(y, m, 1) <= to; m === 12 ? (y++, (m = 1)) : m++) {
      const days = schedule.kind === "monthly" ? [clampedDay(y, m, schedule.day)] : [clampedDay(y, m, schedule.first), clampedDay(y, m, schedule.second)];
      for (const d of days) if (d >= from && d <= to) out.add(d);
    }
  }
  return [...out].sort((a, b) => a - b);
}

export type DayOffLookup = (day: number) => string | undefined;

/** What makes a day not a business day under this rule, if anything. */
export function dayOffReason(rule: Pick<Rule, "restDays" | "holidays">, holidays: readonly Holiday[] = HOLIDAY_LIST): DayOffLookup {
  const byDay = new Map<number, string>();
  if (rule.holidays) {
    for (const h of datedHolidays(holidays)) {
      // special working days are working days; tentative dates aren't proclaimed yet
      if (isDayOff(h) && h.status === "confirmed" && !byDay.has(h.day)) byDay.set(h.day, h.name);
    }
  }
  return (day) => byDay.get(day) ?? (rule.restDays.includes(weekday(day)) ? WEEKDAY_NAMES[weekday(day)] : undefined);
}

/** Moves a nominal payday off rest days and holidays, as the rule says. */
export function adjustDay(day: number, rule: Rule, off: DayOffLookup = dayOffReason(rule)): Payday {
  const reason = off(day);
  if (!reason || rule.adjust === "none") return { nominal: day, day };
  if (rule.restDays.length >= 7) return { nominal: day, day, reason };
  const step = rule.adjust === "previous" ? -1 : 1;
  let d = day;
  for (let i = 0; i < 60 && off(d); i++) d += step;
  return { nominal: day, day: d, reason };
}

/** Actual paydays on or after `from`, the next `count` of them. */
export function upcoming(rule: Rule, from: number, count: number): Payday[] {
  const off = dayOffReason(rule);
  const out: Payday[] = [];
  // look back a little: a payday early next month can move into this one, and vice versa
  for (let start = from - 20; out.length < count && start < from + 3700; start += 120) {
    for (const nominal of nominalDays(rule.schedule, start, start + 119)) {
      const p = adjustDay(nominal, rule, off);
      if (p.day >= from && !out.some((x) => x.day === p.day)) out.push(p);
    }
    out.sort((a, b) => a.day - b.day);
  }
  return out.slice(0, count);
}

/** The latest actual payday before `day`. */
export function previous(rule: Rule, day: number): Payday | undefined {
  const off = dayOffReason(rule);
  const list = nominalDays(rule.schedule, day - 60, day + 20)
    .map((n) => adjustDay(n, rule, off))
    .filter((p) => p.day < day)
    .sort((a, b) => a.day - b.day);
  return list[list.length - 1];
}

/** The rule in one or two plain sentences. */
export function describeRule(rule: Rule): string {
  const s = rule.schedule;
  const nth = (n: number | "last") => (n === "last" ? "last day" : ordinal(n));
  const when =
    s.kind === "semi-monthly"
      ? `the ${nth(s.first)} and the ${nth(s.second)} of every month`
      : s.kind === "monthly"
        ? `the ${nth(s.day)} of every month`
        : s.kind === "weekly"
          ? `every ${WEEKDAY_NAMES[s.weekday]}`
          : `every other week, counting from ${shortDate(s.anchor, true)}`;
  const long = (n: number | "last") => n !== "last" && n > 28;
  const clamp = (s.kind === "semi-monthly" && (long(s.first) || long(s.second))) || (s.kind === "monthly" && long(s.day)) ? " (or the last day, in months too short for it)" : "";
  const off = [...[...rule.restDays].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map((d) => WEEKDAY_NAMES[d]), ...(rule.holidays ? ["Philippine holiday"] : [])];
  const list = off.length <= 1 ? off.join("") : `${off.slice(0, -1).join(", ")} or ${off[off.length - 1]}`;
  const adjust =
    rule.adjust === "none" || off.length === 0
      ? "Paid on that day even when it is a rest day or a holiday."
      : `If that is a ${list}, paid on the business day ${rule.adjust === "previous" ? "before" : "after"}.`;
  return `Paid ${when}${clamp}. ${adjust}`;
}

export interface Countdown {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
}

export function split(ms: number): Countdown {
  const total = Math.max(0, Math.floor(ms / 1000));
  return { days: Math.floor(total / 86400), hours: Math.floor((total % 86400) / 3600), minutes: Math.floor((total % 3600) / 60), seconds: total % 60 };
}
