/**
 * Unix timestamps and dates, without guessing silently. A number's unit is
 * decided by an explicit suffix, then by its digit count (10 → seconds,
 * 13 → milliseconds), and otherwise every plausible reading is returned.
 */

export type Unit = "s" | "ms" | "us" | "ns";

export const UNIT_NAME: Record<Unit, string> = { s: "seconds", ms: "milliseconds", us: "microseconds", ns: "nanoseconds" };
/** Divides, never multiplies by 1/1000 or 1/1e6: those are inexact, and 1750028617698000000 ns would read as …697.9998 ms. */
const MS_PER: Record<Unit, (value: number) => number> = { s: (v) => v * 1000, ms: (v) => v, us: (v) => v / 1000, ns: (v) => v / 1e6 };

/** Within a microsecond of a whole millisecond is that millisecond: a Date truncates, so …697.9998 would lose one. */
function snapMs(ms: number): number {
  const whole = Math.round(ms);
  return Math.abs(ms - whole) < 0.0005 ? whole : ms;
}

/** The largest instant a JavaScript Date can hold: ±100,000,000 days. */
const MAX_MS = 8.64e15;

export interface Reading {
  unit: Unit;
  ms: number;
}

export type Parsed =
  | { kind: "empty" }
  | { kind: "number"; raw: string; readings: Reading[]; certain: boolean; why: string }
  | { kind: "date"; raw: string; ms: number; zone: "explicit" | "utc" | "local"; dateOnly: boolean }
  /** Not a number and not ISO 8601: only the browser's lenient parser might read it. */
  | { kind: "other"; raw: string }
  | { kind: "error"; raw: string; message: string };

const NUMBER = /^([+-]?)(\d+)(?:\.(\d+))?\s*(s|sec|secs|seconds?|ms|millis|milliseconds?|us|µs|μs|micros|microseconds?|ns|nanos|nanoseconds?)?$/i;

function unitOf(suffix: string): Unit {
  const s = suffix.toLowerCase();
  if (s === "ms" || s.startsWith("milli")) return "ms";
  if (s === "us" || s === "µs" || s === "μs" || s.startsWith("micro")) return "us";
  if (s === "ns" || s.startsWith("nano")) return "ns";
  return "s";
}

function inRange(ms: number): boolean {
  return Number.isFinite(ms) && Math.abs(ms) <= MAX_MS;
}

export type NoOffset = "utc" | "local";

/**
 * Reads what was typed. `noOffset` says how to read a date-time without a
 * zone: as UTC (deterministic, the default) or in the runtime's local zone.
 */
export function parseInput(input: string, noOffset: NoOffset = "utc"): Parsed {
  const raw = input.trim();
  if (raw === "") return { kind: "empty" };
  // 1_767_225_600 and 1,767,225,600 are the same number
  const compact = raw.replace(/(?<=\d)[_,](?=\d{3})/g, "");
  const n = NUMBER.exec(compact);
  if (n) return parseNumber(raw, n);
  if (/^[+-]?\d/.test(raw) && /^[+-]?\d+$/.test(raw.replace(/\s/g, ""))) {
    return { kind: "error", raw, message: "That has spaces in the middle of a number. Remove them, or use _ between groups of three." };
  }
  const iso = parseIso(raw, noOffset);
  if (iso) return iso;
  return { kind: "other", raw };
}

function parseNumber(raw: string, m: RegExpExecArray): Parsed {
  const [, sign, int, frac, suffix] = m;
  const value = Number(`${sign}${int}${frac ? `.${frac}` : ""}`);
  const digits = int.replace(/^0+(?=\d)/, "").length;
  let units: Unit[];
  let certain = true;
  let why: string;
  if (suffix) {
    units = [unitOf(suffix)];
    why = `You said ${UNIT_NAME[units[0]]}.`;
  } else if (digits === 10) {
    units = ["s"];
    why = "10 digits: seconds.";
  } else if (digits === 13) {
    units = ["ms"];
    why = "13 digits: milliseconds.";
  } else {
    certain = false;
    units = digits >= 15 ? ["s", "ms", "us", "ns"] : ["s", "ms"];
    why = `${digits} digit${digits === 1 ? "" : "s"}: could be more than one unit. 10 digits would be seconds, 13 milliseconds. Add s or ms to say which.`;
  }
  const readings = units.map((unit) => ({ unit, ms: snapMs(MS_PER[unit](value)) })).filter((r) => inRange(r.ms));
  if (readings.length === 0) {
    return { kind: "error", raw, message: `Out of range in every unit I know. A date can be at most ±${MAX_MS.toExponential(2)} ms from 1970.` };
  }
  return { kind: "number", raw, readings, certain: certain || readings.length === 1, why: readings.length === 1 && !certain ? `${why.split(":")[0]}: only ${UNIT_NAME[readings[0].unit]} gives a real date.` : why };
}

const ISO =
  /^([+-]\d{6}|\d{4})-(\d{2})-(\d{2})(?:[T\s](\d{2}):(\d{2})(?::(\d{2})(?:[.,](\d{1,9}))?)?)?\s*(Z|z|UTC|GMT|[+-]\d{2}(?::?\d{2})?)?$/;

function parseIso(raw: string, noOffset: NoOffset): Parsed | null {
  const m = ISO.exec(raw);
  if (!m) return null;
  const [, ys, mos, ds, hs, mis, ss, fs, zs] = m;
  const year = Number(ys);
  const month = Number(mos);
  const day = Number(ds);
  const hour = hs === undefined ? 0 : Number(hs);
  const minute = mis === undefined ? 0 : Number(mis);
  const second = ss === undefined ? 0 : Number(ss);
  const millis = fs === undefined ? 0 : Number(fs.padEnd(3, "0").slice(0, 3));
  const dateOnly = hs === undefined;

  if (month < 1 || month > 12) return { kind: "error", raw, message: `There is no month ${month}.` };
  const dim = new Date(Date.UTC(2000, month, 0)).getUTCDate();
  // arithmetic, not Date.UTC: that maps the years 0–99 to 1900–1999, and year 0 is a leap year
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  const maxDay = month === 2 ? (leap ? 29 : 28) : dim;
  if (day < 1 || day > maxDay) return { kind: "error", raw, message: `${ys}-${mos} has ${maxDay} days, not ${day}.` };
  if (hour > 24 || (hour === 24 && (minute > 0 || second > 0 || millis > 0))) return { kind: "error", raw, message: `${hs}:${mis} isn't a time of day.` };
  if (minute > 59) return { kind: "error", raw, message: `There is no minute ${minute}.` };
  if (second > 59) return { kind: "error", raw, message: second === 60 ? "Leap seconds exist, but Unix time pretends they don't. Use :59." : `There is no second ${second}.` };

  let offsetMin: number | null = null;
  if (zs) {
    if (/^(z|utc|gmt)$/i.test(zs)) offsetMin = 0;
    else {
      const sign = zs[0] === "-" ? -1 : 1;
      const digits = zs.slice(1).replace(":", "");
      const oh = Number(digits.slice(0, 2));
      const om = digits.length > 2 ? Number(digits.slice(2, 4)) : 0;
      if (oh > 23 || om > 59) return { kind: "error", raw, message: `${zs} isn't a valid UTC offset.` };
      offsetMin = sign * (oh * 60 + om);
    }
  }

  const utc = utcMs(year, month, day, hour, minute, second, millis);
  let ms: number;
  let zone: "explicit" | "utc" | "local";
  if (offsetMin !== null) {
    ms = utc - offsetMin * 60_000;
    zone = "explicit";
  } else if (noOffset === "local") {
    const d = new Date(utc);
    // same wall-clock fields, read in the runtime's zone
    const local = new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds(), d.getUTCMilliseconds());
    local.setFullYear(d.getUTCFullYear()); // years 0–99 are not 1900–1999
    ms = local.getTime();
    zone = "local";
  } else {
    ms = utc;
    zone = "utc";
  }
  if (!inRange(ms)) return { kind: "error", raw, message: "That date is outside what a JavaScript Date can hold." };
  return { kind: "date", raw, ms, zone, dateOnly };
}

function utcMs(year: number, month: number, day: number, hour: number, minute: number, second: number, millis: number): number {
  const d = new Date(0);
  d.setUTCFullYear(year, month - 1, day);
  d.setUTCHours(hour, minute, second, millis);
  return d.getTime();
}

/* ───────── formatting ───────── */

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const pad = (n: number, width = 2) => String(n).padStart(width, "0");

function isoYear(year: number): string {
  if (year >= 0 && year <= 9999) return pad(year, 4);
  return `${year < 0 ? "-" : "+"}${pad(Math.abs(year), 6)}`;
}

/** Wall-clock fields of an instant in a zone, plus the zone's offset at that instant. */
export interface Wall {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  millis: number;
  weekday: number;
  offsetMin: number;
}

export function wallUtc(ms: number): Wall {
  const d = new Date(ms);
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
    day: d.getUTCDate(),
    hour: d.getUTCHours(),
    minute: d.getUTCMinutes(),
    second: d.getUTCSeconds(),
    millis: d.getUTCMilliseconds(),
    weekday: d.getUTCDay(),
    offsetMin: 0,
  };
}

const formatters = new Map<string, Intl.DateTimeFormat>();

/** Wall-clock fields in an IANA zone, by Intl. Null when the zone is unknown. */
export function wallIn(ms: number, timeZone: string): Wall | null {
  let f = formatters.get(timeZone);
  if (!f) {
    try {
      f = new Intl.DateTimeFormat("en-US", {
        timeZone,
        hourCycle: "h23",
        year: "numeric",
        month: "numeric",
        day: "numeric",
        hour: "numeric",
        minute: "numeric",
        second: "numeric",
        era: "short",
      });
    } catch {
      return null;
    }
    formatters.set(timeZone, f);
  }
  const parts: Record<string, string> = {};
  for (const p of f.formatToParts(new Date(ms))) parts[p.type] = p.value;
  let year = Number(parts.year);
  if (/^b/i.test(parts.era ?? "")) year = 1 - year;
  const month = Number(parts.month);
  const day = Number(parts.day);
  const hour = Number(parts.hour) % 24;
  const minute = Number(parts.minute);
  const second = Number(parts.second);
  const millis = ((ms % 1000) + 1000) % 1000;
  const asUtc = utcMs(year, month, day, hour, minute, second, millis);
  const offsetMin = Math.round((asUtc - ms) / 60_000);
  const weekday = new Date(utcMs(year, month, day, 0, 0, 0, 0)).getUTCDay();
  return { year, month, day, hour, minute, second, millis, weekday, offsetMin };
}

export function offsetLabel(offsetMin: number): string {
  if (offsetMin === 0) return "UTC";
  const sign = offsetMin < 0 ? "-" : "+";
  const abs = Math.abs(offsetMin);
  return `UTC${sign}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`;
}

/** "Fri 01 Jan 2027 09:00:00" plus milliseconds when there are any. */
export function formatWall(w: Wall, withMillis = w.millis !== 0): string {
  const time = `${pad(w.hour)}:${pad(w.minute)}:${pad(w.second)}${withMillis ? `.${pad(w.millis, 3)}` : ""}`;
  return `${WEEKDAYS[w.weekday]} ${pad(w.day)} ${MONTHS[w.month - 1]} ${w.year < 0 ? `${-w.year + 1} BCE` : w.year} ${time}`;
}

/** ISO 8601 with the zone's offset: 2027-01-01T09:00:00+08:00. */
export function isoWithOffset(w: Wall): string {
  const off = w.offsetMin === 0 ? "Z" : offsetLabel(w.offsetMin).slice(3);
  const frac = w.millis ? `.${pad(w.millis, 3)}` : "";
  return `${isoYear(w.year)}-${pad(w.month)}-${pad(w.day)}T${pad(w.hour)}:${pad(w.minute)}:${pad(w.second)}${frac}${off}`;
}

const UNITS: [string, number][] = [
  ["year", 365.2425 * 86_400_000],
  ["month", 30.436875 * 86_400_000],
  ["week", 7 * 86_400_000],
  ["day", 86_400_000],
  ["hour", 3_600_000],
  ["minute", 60_000],
  ["second", 1000],
];

/** "in 3 days", "2 hours ago", "just now". Deterministic: `now` is passed in. */
export function relative(ms: number, now: number): string {
  const diff = ms - now;
  const abs = Math.abs(diff);
  if (abs < 1000) return "right now";
  for (const [name, size] of UNITS) {
    if (abs >= size || name === "second") {
      let n = Math.round(abs / size);
      let unit = name;
      if (name === "month" && n >= 12) [n, unit] = [1, "year"];
      const words = `${n} ${unit}${n === 1 ? "" : "s"}`;
      return diff > 0 ? `in ${words}` : `${words} ago`;
    }
  }
  return "right now";
}

/** Seconds as a string, keeping fractions when there are milliseconds. */
export function secondsOf(ms: number): string {
  const s = ms / 1000;
  return Number.isInteger(s) ? String(s) : s.toFixed(3).replace(/0+$/, "");
}

