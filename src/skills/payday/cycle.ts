import { HOLIDAYS, coveredYears, datedHolidays, holidaysIn, isDayOff, yearInfo } from "../holidays/data";
import { classify, natural, windows, type Window } from "../escape/plan";
import { dateOf, monthOf, todayLocal, weekday, yearOf } from "../lib/days";
import { isRecord } from "../lib/storage";
import { DEFAULT_RULE, previous, upcoming, type Adjust, type Payday, type Rule, type Schedule } from "./schedule";

/**
 * Where "now" sits in the pay cycle. Paydays are calendar days (schedule.ts);
 * this file turns them into moments on the visitor's own clock and says
 * which two the present falls between. Pure: the clock is always passed in.
 *
 * A payday *arrives* at the rule's hour on its date, local time: midnight
 * unless the visitor says the money usually lands later. That moment is what
 * the countdown counts to. It is a calculation, never a deposit.
 */

export const HOUR_MS = 3_600_000;
export const DAY_MS = 86_400_000;

/** The moment a payday arrives: its date at the rule's hour, on the visitor's clock. */
export function arrival(day: number, hour: number): number {
  return new Date(yearOf(day), monthOf(day) - 1, dateOf(day), hour).getTime();
}

/** The next midnight after a day starts, on the visitor's clock (DST-safe). */
export function endOfDay(day: number): number {
  return new Date(yearOf(day), monthOf(day) - 1, dateOf(day) + 1).getTime();
}

/**
 * The stages of a cycle, in order. They are one system seen at different
 * hours: payday is sunrise, the first half is day, the second is night,
 * and the last 24 hours before the next payday are the hour before dawn.
 */
export type Stage = "payday" | "fresh" | "steady" | "dusk" | "night" | "eve";

export interface Cycle {
  /** The payday that has most recently arrived. */
  prev: Payday;
  /** The next payday that hasn't. */
  next: Payday;
  prevAt: number;
  nextAt: number;
  /** 0 when the previous payday arrived, 1 when the next one does. */
  progress: number;
  /** Milliseconds until the next payday arrives. */
  left: number;
  stage: Stage;
  /** Calendar days from one payday to the next. */
  length: number;
  /** Which day of the cycle today is: 1 on payday, `length` the day before the next. */
  dayIndex: number;
  /** Today's date, on the visitor's clock. */
  today: number;
  /** The paydays after `next`. */
  later: Payday[];
}

export function stageOf(progress: number, left: number, paydayToday: boolean): Stage {
  if (paydayToday) return "payday";
  if (left <= DAY_MS) return "eve";
  if (progress < 0.2) return "fresh";
  if (progress < 0.5) return "steady";
  if (progress < 0.62) return "dusk";
  return "night";
}

/** The cycle around `now` (epoch ms), with `count` paydays after the next one. */
export function locate(rule: Rule, now: number, count = 8): Cycle {
  const today = todayLocal(new Date(now));
  // from yesterday, so a payday that arrived recently can start the cycle without a second lookup
  const list = upcoming(rule, today - 1, count + 3);
  const i = list.findIndex((p) => arrival(p.day, rule.hour) > now);
  const next = list[i];
  const prev = i > 0 ? list[i - 1] : previous(rule, next.day)!;
  const prevAt = arrival(prev.day, rule.hour);
  const nextAt = arrival(next.day, rule.hour);
  const progress = Math.min(1, Math.max(0, (now - prevAt) / (nextAt - prevAt)));
  const left = Math.max(0, nextAt - now);
  const paydayToday = prev.day === today && now < endOfDay(prev.day);
  const length = next.day - prev.day;
  return {
    prev,
    next,
    prevAt,
    nextAt,
    progress,
    left,
    stage: stageOf(progress, left, paydayToday),
    length,
    dayIndex: Math.min(length, Math.max(1, today - prev.day + 1)),
    today,
    later: list.slice(i + 1, i + 1 + count),
  };
}

// ───────── the coast: the paydays ahead, and what's around them ─────────

export type DayMark = "work" | "rest" | "holiday";

/** What each day from `from` to `to` is under the rule: a business day, a rest day or a holiday. */
export function dayMarks(rule: Pick<Rule, "restDays" | "holidays">, from: number, to: number): { day: number; mark: DayMark; name?: string }[] {
  const byDay = new Map<number, string>();
  if (rule.holidays) for (const h of datedHolidays()) if (h.status === "confirmed" && isDayOff(h) && !byDay.has(h.day)) byDay.set(h.day, h.name);
  const out: { day: number; mark: DayMark; name?: string }[] = [];
  for (let d = from; d <= to; d++) {
    const name = byDay.get(d);
    out.push(name ? { day: d, mark: "holiday", name } : { day: d, mark: rule.restDays.includes(weekday(d)) ? "rest" : "work" });
  }
  return out;
}

/** The middle length of the cycles in view: what "usual" means for this rule. */
export function typicalLength(lengths: readonly number[]): number {
  if (lengths.length === 0) return 0;
  const sorted = [...lengths].sort((a, b) => a - b);
  return sorted[Math.floor((sorted.length - 1) / 2)];
}

/**
 * Whether a cycle is noticeably longer or shorter than usual. Calendar
 * months make 13 to 17 days normal for twice-a-month pay, so only a gap of
 * three days or more from the usual one counts.
 */
export function unusual(length: number, typical: number): "long" | "short" | undefined {
  if (typical === 0) return undefined;
  if (length - typical >= 3) return "long";
  if (typical - length >= 3) return "short";
  return undefined;
}

/** Long weekends that need no leave at all, between two days: places /escape would send you. */
export function longWeekends(rule: Pick<Rule, "restDays" | "holidays">, from: number, to: number): Window[] {
  if (!rule.holidays) return [];
  const workdays = [0, 1, 2, 3, 4, 5, 6].filter((d) => !rule.restDays.includes(d));
  // a margin either side so a break crossing the edge is seen whole
  const days = classify({ workdays, holidays: HOLIDAYS }, from - 10, to + 10);
  return natural(windows(days, from, to, { maxCost: 0, minLength: 3 })).filter((w) => w.holidays.length > 0 && w.end >= from && w.start <= to);
}

/** What the holiday data can't vouch for yet, for the paydays in view. */
export interface Uncertainty {
  /** Years past the proclamations: only rest days are accounted for. */
  beyond: number | null;
  /** Holidays declared for a year in view but still waiting for a date. */
  pending: { year: number; names: string[] }[];
}

export function uncertainty(rule: Pick<Rule, "holidays" | "adjust">, from: number, to: number): Uncertainty {
  if (!rule.holidays || rule.adjust === "none") return { beyond: null, pending: [] };
  const last = Math.max(...coveredYears());
  const pending: { year: number; names: string[] }[] = [];
  for (let y = yearOf(from); y <= Math.min(yearOf(to), last); y++) {
    if (yearInfo(y)?.complete !== false) continue;
    const names = holidaysIn(y)
      .filter((h) => h.status === "pending")
      .map((h) => h.name);
    if (names.length > 0) pending.push({ year: y, names });
  }
  return { beyond: yearOf(to) > last ? last : null, pending };
}

/** Whether a payday falls in a year the holiday data doesn't cover yet. */
export const unproclaimed = (rule: Pick<Rule, "holidays" | "adjust">, day: number) =>
  rule.holidays && rule.adjust !== "none" && yearOf(day) > Math.max(...coveredYears());

// ───────── the stored rule ─────────

const isInt = (v: unknown, min: number, max: number): v is number => typeof v === "number" && Number.isInteger(v) && v >= min && v <= max;

function cleanSchedule(raw: unknown): Schedule | undefined {
  if (!isRecord(raw)) return undefined;
  const day = (v: unknown) => (v === "last" ? "last" : isInt(v, 1, 31) ? v : undefined);
  switch (raw.kind) {
    case "semi-monthly": {
      const first = isInt(raw.first, 1, 30) ? raw.first : undefined;
      const second = day(raw.second);
      if (first === undefined || second === undefined) return undefined;
      return second === "last" || second > first ? { kind: "semi-monthly", first, second } : undefined;
    }
    case "monthly": {
      const d = day(raw.day);
      return d !== undefined ? { kind: "monthly", day: d } : undefined;
    }
    case "biweekly":
      return isInt(raw.anchor, 0, 200_000) ? { kind: "biweekly", anchor: raw.anchor } : undefined;
    case "weekly":
      return isInt(raw.weekday, 0, 6) ? { kind: "weekly", weekday: raw.weekday } : undefined;
    default:
      return undefined;
  }
}

/** The stored rule, checked. Only the rule is ever stored: no amounts, no employer. */
export function cleanRule(raw: unknown): Rule | undefined {
  if (!isRecord(raw)) return undefined;
  const schedule = cleanSchedule(raw.schedule) ?? DEFAULT_RULE.schedule;
  const adjust: Adjust = raw.adjust === "previous" || raw.adjust === "next" || raw.adjust === "none" ? raw.adjust : DEFAULT_RULE.adjust;
  const restDays = Array.isArray(raw.restDays) ? [...new Set(raw.restDays.filter((d): d is number => isInt(d, 0, 6)))].sort() : DEFAULT_RULE.restDays;
  return {
    schedule,
    adjust,
    restDays: restDays.length < 7 ? restDays : DEFAULT_RULE.restDays,
    holidays: typeof raw.holidays === "boolean" ? raw.holidays : DEFAULT_RULE.holidays,
    hour: isInt(raw.hour, 0, 23) ? raw.hour : DEFAULT_RULE.hour,
  };
}

// ───────── the moon, for the night half of the cycle ─────────

/** The real moon's phase at a moment: 0 new, 0.5 full, back to 1. */
export function moonPhase(at: number): number {
  const SYNODIC = 29.530588853;
  const NEW_MOON = Date.UTC(2000, 0, 6, 18, 14); // a known new moon
  const days = (at - NEW_MOON) / DAY_MS;
  return (((days / SYNODIC) % 1) + 1) % 1;
}
