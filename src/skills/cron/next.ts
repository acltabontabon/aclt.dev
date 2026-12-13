import { DAY, dayMapper, HOUR, MINUTE, wallTime, type Transition } from "../timezone/zones";
import { dayRule, isWildcardJob, type Cron, type Item } from "./parse";

/**
 * When a parsed expression runs, in a time zone.
 *
 * Days are walked in the zone's local calendar; each matching wall-clock
 * reading is turned into instants. Daylight saving is where the dialects part:
 *
 *  spring — java.time arithmetic: a reading that doesn't exist (spring-forward
 *           gap) is skipped; a reading that happens twice (fall-back overlap)
 *           runs twice, once per offset. Spring's own tests pin the gap case
 *           ("0 10 2 * * *" in Europe/Amsterdam skips 2013-03-31).
 *  unix   — Vixie cron's rule for clock changes under 3 hours. Jobs with a
 *           fixed minute and hour run right after a forward jump if their time
 *           was skipped, and run only once in a repeated hour. "Wildcard" jobs
 *           (minute or hour field starting with *) simply follow the clock:
 *           skipped readings don't happen, repeated ones happen twice.
 */

export type RunNote = "catch-up" | "first-of-two" | "second-of-two" | "once-of-two";

export interface Run {
  /** The instant it runs. */
  ms: number;
  /** The wall-clock reading that scheduled it, as a local millisecond value. */
  local: number;
  note?: RunNote;
  /** For a catch-up run: how many skipped readings it stands for. */
  covers?: number;
}

export interface DstEvent {
  kind: "gap" | "overlap";
  transition: Transition;
  /** Readings of this expression that the change affected (local ms), first few only. */
  readings: number[];
  total: number;
}

export interface RunResult {
  runs: Run[];
  events: DstEvent[];
  /** No run was found within the search horizon. */
  never: boolean;
}

/** Day number → proleptic Gregorian date (Hinnant's algorithm, no Date objects). */
export function civil(day: number): { y: number; m: number; d: number } {
  const z = day + 719468;
  const era = Math.floor(z / 146097);
  const doe = z - era * 146097;
  const yoe = Math.floor((doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365);
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
  const mp = Math.floor((5 * doy + 2) / 153);
  const d = doy - Math.floor((153 * mp + 2) / 5) + 1;
  const m = mp < 10 ? mp + 3 : mp - 9;
  return { y: yoe + era * 400 + (m <= 2 ? 1 : 0), m, d };
}

const leap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
export const monthLength = (y: number, m: number) => (m === 2 ? (leap(y) ? 29 : 28) : [4, 6, 9, 11].includes(m) ? 30 : 31);
const weekdayOf = (day: number) => (((day + 4) % 7) + 7) % 7;
const isWeekday = (wd: number) => wd !== 0 && wd !== 6;

/** Quartz's "nearest weekday" to day n, never leaving the month. */
export function nearestWeekday(n: number, y: number, m: number, firstDay: number): number | undefined {
  const dim = monthLength(y, m);
  if (n > dim) return undefined;
  const wd = weekdayOf(firstDay + n - 1);
  if (wd === 6) return n === 1 ? 3 : n - 1;
  if (wd === 0) return n === dim ? n - 2 : n + 1;
  return n;
}

function specialMatches(item: Item, y: number, m: number, d: number, day: number): boolean {
  const dim = monthLength(y, m);
  const wd = weekdayOf(day);
  switch (item.kind) {
    case "last":
      return d === dim + item.offset;
    case "lastWeekday": {
      let last = dim;
      while (!isWeekday(weekdayOf(day - d + last))) last--;
      return d === last;
    }
    case "nearestWeekday":
      return nearestWeekday(item.day, y, m, day - d + 1) === d;
    case "lastOf":
      return wd === item.weekday && d + 7 > dim;
    case "nth":
      return wd === item.weekday && Math.ceil(d / 7) === item.n;
    default:
      return false;
  }
}

export interface Compiled {
  cron: Cron;
  seconds: number[];
  minutes: number[];
  hours: number[];
  matchesDay: (day: number) => boolean;
}

export function compile(cron: Cron): Compiled {
  const { fields } = cron;
  const months = new Set(fields.month.values);
  const doms = new Set(fields.dom.values);
  const dows = new Set(fields.dow.values);
  const domSpecial = fields.dom.items.filter((i) => !["all", "value", "range", "step"].includes(i.kind));
  const dowSpecial = fields.dow.items.filter((i) => !["all", "value", "range", "step"].includes(i.kind));
  const rule = dayRule(cron);
  const matchesDay = (day: number) => {
    const { y, m, d } = civil(day);
    if (!months.has(m)) return false;
    const domOk = doms.has(d) || domSpecial.some((i) => specialMatches(i, y, m, d, day));
    const dowOk = dows.has(weekdayOf(day)) || dowSpecial.some((i) => specialMatches(i, y, m, d, day));
    return rule === "and" ? domOk && dowOk : domOk || dowOk;
  };
  return { cron, seconds: fields.second.values, minutes: fields.minute.values, hours: fields.hour.values, matchesDay };
}

/** The local calendar day (day number) of an instant in a zone. */
export function localDay(zone: string, ms: number): number {
  const w = wallTime(zone, ms);
  return Math.floor(Date.UTC(w.year, w.month - 1, w.day) / DAY);
}

const HORIZON_DAYS = 366 * 100;

/** The next `count` runs strictly after `fromMs`. */
export function nextRuns(cron: Cron, zone: string, fromMs: number, count: number, horizonDays = HORIZON_DAYS): RunResult {
  const c = compile(cron);
  const runs: Run[] = [];
  const events: DstEvent[] = [];
  const unixFixed = cron.dialect === "unix" && !isWildcardJob(cron);
  const first = localDay(zone, fromMs) - 1;

  for (let day = first; day < first + horizonDays && runs.length < count; day++) {
    if (!c.matchesDay(day)) continue;
    const dm = dayMapper(zone, day);
    const t = dm.transition;
    const dayRuns: Run[] = [];
    const gap: number[] = [];
    const overlap: number[] = [];

    outer: for (const h of c.hours) {
      for (const mi of c.minutes) {
        for (const s of c.seconds) {
          const local = day * DAY + h * HOUR + mi * MINUTE + s * 1000;
          const at = dm.map(local);
          if (at.length === 1) {
            if (at[0] > fromMs) dayRuns.push({ ms: at[0], local });
          } else if (at.length === 0) {
            gap.push(local);
          } else {
            overlap.push(local);
            if (unixFixed) {
              if (at[0] > fromMs) dayRuns.push({ ms: at[0], local, note: "once-of-two" });
            } else {
              if (at[0] > fromMs) dayRuns.push({ ms: at[0], local, note: "first-of-two" });
              if (at[1] > fromMs) dayRuns.push({ ms: at[1], local, note: "second-of-two" });
            }
          }
          // without a clock change the readings come out in order, so stop early
          if (!t && runs.length + dayRuns.length >= count) break outer;
        }
      }
    }

    if (t && t.at > fromMs) {
      if (gap.length > 0) {
        events.push({ kind: "gap", transition: t, readings: gap.slice(0, 4), total: gap.length });
        if (unixFixed) dayRuns.push({ ms: t.at, local: gap[0], note: "catch-up", covers: gap.length });
      }
      if (overlap.length > 0) events.push({ kind: "overlap", transition: t, readings: overlap.slice(0, 4), total: overlap.length });
    }
    dayRuns.sort((a, b) => a.ms - b.ms || a.local - b.local);
    for (const r of dayRuns) if (runs.length < count) runs.push(r);
  }
  return { runs, events, never: runs.length === 0 };
}

export interface GridRow {
  day: number;
  /** Runs per local hour; −1 where the hour doesn't exist (spring forward). */
  cells: number[];
}

/** Runs per wall-clock hour for `days` local days, for the timeline strip. */
export function hourGrid(cron: Cron, zone: string, firstDay: number, days: number): GridRow[] {
  const c = compile(cron);
  const hours = new Set(c.hours);
  const perHour = c.minutes.length * c.seconds.length;
  const rows: GridRow[] = [];
  for (let day = firstDay; day < firstDay + days; day++) {
    const matches = c.matchesDay(day);
    const dm = dayMapper(zone, day);
    const cells: number[] = [];
    for (let h = 0; h < 24; h++) {
      const base = day * DAY + h * HOUR;
      const missing = dm.transition && dm.map(base).length === 0 && dm.map(base + 59 * MINUTE).length === 0;
      cells.push(missing ? -1 : matches && hours.has(h) ? perHour : 0);
    }
    rows.push({ day, cells });
  }
  return rows;
}
