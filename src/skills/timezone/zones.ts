/**
 * Wall clocks in IANA time zones, using nothing but Intl.DateTimeFormat.
 * Shared by /timezone, /meeting and /cron.
 *
 * A "local" millisecond value below is a wall-clock reading written as if it
 * were UTC (Date.UTC(y, m - 1, d, h, mi, s)); an "instant" is a real moment.
 * Converting a local reading to instants gives zero answers in a
 * spring-forward gap, two in a fall-back overlap, and one otherwise.
 */

export const MINUTE = 60_000;
export const HOUR = 3_600_000;
export const DAY = 86_400_000;

export interface Wall {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  /** 0 Sunday … 6 Saturday */
  weekday: number;
}

const WEEKDAY_INDEX: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

const formatters = new Map<string, Intl.DateTimeFormat>();
const namers = new Map<string, Intl.DateTimeFormat>();

function formatter(zone: string): Intl.DateTimeFormat {
  let f = formatters.get(zone);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", {
      timeZone: zone,
      hourCycle: "h23",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      second: "numeric",
      weekday: "short",
    });
    formatters.set(zone, f);
  }
  return f;
}

/** Whether Intl knows this zone. */
function isValidZone(zone: string): boolean {
  if (!zone || zone.length > 64) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

/** The zone's canonical spelling ("asia/manila" → "Asia/Manila"), or undefined. */
const canonical = new Map<string, string | undefined>();

export function canonicalZone(zone: string): string | undefined {
  if (canonical.has(zone)) return canonical.get(zone);
  let name: string | undefined;
  if (isValidZone(zone)) name = new Intl.DateTimeFormat("en-US", { timeZone: zone }).resolvedOptions().timeZone;
  // typed names are unbounded: keep the cache from growing without limit
  if (canonical.size > 500) canonical.clear();
  canonical.set(zone, name);
  return name;
}

/**
 * Whether two names are the same zone. Browsers report the visitor's zone by
 * an old alias ("Asia/Calcutta", "Asia/Saigon") where the list of cities
 * has the current one ("Asia/Kolkata"), so names are compared as Intl
 * resolves them.
 */
export function sameZone(a: string, b: string): boolean {
  if (a === b) return true;
  const ca = canonicalZone(a);
  return ca !== undefined && ca === canonicalZone(b);
}

/** The visitor's own zone. Only call after mounting. */
export function localZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

/** What the clock on the wall says in `zone` at instant `ms`. */
export function wallTime(zone: string, ms: number): Wall {
  const parts = formatter(zone).formatToParts(new Date(ms));
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "0";
  const hour = Number(get("hour"));
  return {
    year: Number(get("year")),
    month: Number(get("month")),
    day: Number(get("day")),
    hour: hour === 24 ? 0 : hour,
    minute: Number(get("minute")),
    second: Number(get("second")),
    weekday: WEEKDAY_INDEX[get("weekday")] ?? 0,
  };
}

/** The wall reading as a "local" millisecond value. */
function wallMs(w: Pick<Wall, "year" | "month" | "day" | "hour" | "minute" | "second">): number {
  const d = new Date(0);
  d.setUTCFullYear(w.year, w.month - 1, w.day);
  d.setUTCHours(w.hour, w.minute, w.second, 0);
  return d.getTime();
}

/** UTC offset in minutes at an instant (Manila: +480, New York in winter: −300). */
export function offsetMinutes(zone: string, ms: number): number {
  const whole = Math.floor(ms / 1000) * 1000;
  return Math.round((wallMs(wallTime(zone, whole)) - whole) / MINUTE);
}

export interface Transition {
  /** The first instant with the new offset. */
  at: number;
  /** Offsets in minutes before and after. */
  before: number;
  after: number;
}

export interface DayMap {
  /** A clock change whose effect touches this local day, if there is one. */
  transition?: Transition;
  /** Instants for a local reading on this day: none (gap), one, or two (overlap), in order. */
  map: (local: number) => number[];
}

/**
 * How one local calendar day (a day number, days since 1970-01-01) maps to
 * instants. Offsets lie within −12h…+14h, so every reading on the day falls
 * within the window searched below.
 */
export function dayMapper(zone: string, day: number): DayMap {
  const start = day * DAY;
  const a = start - 15 * HOUR;
  const b = start + DAY + 15 * HOUR;
  const before = offsetMinutes(zone, a);
  const after = offsetMinutes(zone, b);
  if (before === after) return { map: (local) => [local - before * MINUTE] };
  let lo = a;
  let hi = b;
  while (hi - lo > 1000) {
    const mid = lo + Math.floor((hi - lo) / 2000) * 1000;
    if (offsetMinutes(zone, mid) === before) lo = mid;
    else hi = mid;
  }
  const at = hi;
  return {
    transition: { at, before, after },
    map: (local) => {
      const out: number[] = [];
      const early = local - before * MINUTE;
      const late = local - after * MINUTE;
      if (early < at) out.push(early);
      if (late >= at) out.push(late);
      return out.sort((x, y) => x - y);
    },
  };
}

export type Resolution =
  | { kind: "exact"; ms: number }
  /** The reading doesn't exist. `ms` moves it forward by the gap, as java.time and Temporal do. */
  | { kind: "gap"; ms: number; transition: Transition }
  /** The reading happens twice. `ms` is the earlier one. */
  | { kind: "overlap"; ms: number; later: number; transition: Transition };

/** A wall-clock reading in a zone, as an instant, with what happened on the way. */
export function resolveWall(zone: string, year: number, month: number, day: number, hour: number, minute: number, second = 0): Resolution {
  const local = wallMs({ year, month, day, hour, minute, second });
  const dm = dayMapper(zone, Math.floor(local / DAY));
  const found = dm.map(local);
  if (found.length === 1) return { kind: "exact", ms: found[0] };
  const t = dm.transition!;
  if (found.length === 0) return { kind: "gap", ms: local - t.before * MINUTE, transition: t };
  return { kind: "overlap", ms: found[0], later: found[1], transition: t };
}

/** The wall readings either side of a transition: "02:00" → "03:00". */
export function transitionWalls(t: Transition): { from: string; to: string } {
  return { from: hhmm(fromLocal(t.at + t.before * MINUTE)), to: hhmm(fromLocal(t.at + t.after * MINUTE)) };
}

function fromLocal(local: number): Wall {
  const d = new Date(local);
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
    day: d.getUTCDate(),
    hour: d.getUTCHours(),
    minute: d.getUTCMinutes(),
    second: d.getUTCSeconds(),
    weekday: d.getUTCDay(),
  };
}

const pad = (n: number) => String(n).padStart(2, "0");

export function hhmm(w: Pick<Wall, "hour" | "minute">): string {
  return `${pad(w.hour)}:${pad(w.minute)}`;
}

export function hhmmss(w: Pick<Wall, "hour" | "minute" | "second">): string {
  return `${pad(w.hour)}:${pad(w.minute)}:${pad(w.second)}`;
}

/** Day number of a wall reading's calendar date. */
export function wallDay(w: Pick<Wall, "year" | "month" | "day">): number {
  return Math.floor(wallMs({ ...w, hour: 0, minute: 0, second: 0 }) / DAY);
}

/** "UTC+08:00", "UTC−04:00", "UTC+05:45" */
export function formatOffset(minutes: number): string {
  const sign = minutes < 0 ? "−" : "+";
  const abs = Math.abs(minutes);
  return `UTC${sign}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`;
}

/** The zone's short name at an instant, as the browser knows it: "EST", "GMT+8". */
export function zoneAbbrev(zone: string, ms: number): string {
  let f = namers.get(zone);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", { timeZone: zone, timeZoneName: "short" });
    namers.set(zone, f);
  }
  return f.formatToParts(new Date(ms)).find((p) => p.type === "timeZoneName")?.value ?? "";
}
