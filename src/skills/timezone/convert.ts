import { isISODate, toDay } from "../lib/days";
import { readPlaces, type Place } from "./cities";
import { DAY, HOUR, offsetMinutes, resolveWall, wallDay, wallTime, zoneAbbrev, type Resolution, type Wall } from "./zones";

/**
 * Reading "/timezone 9am tomorrow Manila to New York" and converting it.
 * The first place named is where the time is meant; the rest are converted.
 */

export interface ClockTime {
  hour: number;
  minute: number;
}

export interface Query {
  time?: ClockTime;
  /** A calendar date (day number), or days relative to today in the first place. */
  date?: { day: number } | { relative: number };
  places: Place[];
  unknown: string[];
  problems: string[];
}

const FILLER = new Set(["to", "in", "and", "from", "vs", "versus", "at", "for", "with", "between", "is", "it", "the", "what", "time", "convert", "on", "&", "->", "→", "=", "meeting"]);

/** "9am", "9:30pm", "21:00", "noon", "midnight", "9" → a clock time. */
export function parseTime(text: string): ClockTime | { error: string } | undefined {
  const t = text.trim().toLowerCase().replace(/\s+/g, "").replace(/\./g, "");
  if (t === "noon" || t === "midday") return { hour: 12, minute: 0 };
  if (t === "midnight") return { hour: 0, minute: 0 };
  const m = /^(\d{1,2})(?:[:h](\d{2}))?(am|pm|a|p)?$/.exec(t);
  if (!m) return undefined;
  let hour = Number(m[1]);
  const minute = m[2] ? Number(m[2]) : 0;
  const suffix = m[3]?.[0];
  if (minute > 59) return { error: `"${text}" has ${minute} minutes.` };
  if (suffix) {
    if (hour < 1 || hour > 12) return { error: `"${text}": with am/pm the hour is 1–12.` };
    if (suffix === "a" && hour === 12) hour = 0;
    else if (suffix === "p" && hour !== 12) hour += 12;
  } else if (hour > 23) {
    return { error: `"${text}": the hour is 0–23.` };
  }
  return { hour, minute };
}

/** Splits the words into a time, a date and places. Unknown words are reported, never guessed. */
export function parseQuery(args: readonly string[]): Query {
  const words = args
    .join(" ")
    .split(/[\s,;]+/)
    .filter(Boolean);
  const rest: string[] = [];
  const problems: string[] = [];
  let time: ClockTime | undefined;
  let date: Query["date"];

  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    const lower = word.toLowerCase();
    if (FILLER.has(lower)) continue;
    if (!date && (lower === "today" || lower === "tomorrow" || lower === "yesterday")) {
      date = { relative: lower === "today" ? 0 : lower === "tomorrow" ? 1 : -1 };
      continue;
    }
    if (!date && /^\d{4}-\d{2}-\d{2}$/.test(word)) {
      if (isISODate(word)) date = { day: toDay(word) };
      else problems.push(`"${word}" isn't a real date.`);
      continue;
    }
    if (!time && lower !== "now") {
      // "9 am" written with a space
      const next = words[i + 1]?.toLowerCase().replace(/\./g, "");
      const joined = next && /^(am|pm)$/.test(next) && /^\d{1,2}(:\d{2})?$/.test(word) ? `${word}${next}` : word;
      const parsed = parseTime(joined);
      if (parsed && "error" in parsed) {
        problems.push(parsed.error);
        if (joined !== word) i++;
        continue;
      }
      if (parsed) {
        time = parsed;
        if (joined !== word) i++;
        continue;
      }
    }
    if (lower === "now") continue;
    rest.push(word);
  }
  const { places, unknown } = readPlaces(rest);
  return { time, date, places, unknown, problems };
}

export interface Row {
  place: Place;
  wall: Wall;
  /** Calendar days ahead of (+) or behind (−) the source date. */
  dayDelta: number;
  offset: number;
  abbrev: string;
}

export function rowsAt(instant: number, places: Place[], sourceDay: number): Row[] {
  return places.map((place) => {
    const wall = wallTime(place.zone, instant);
    return { place, wall, dayDelta: wallDay(wall) - sourceDay, offset: offsetMinutes(place.zone, instant), abbrev: zoneAbbrev(place.zone, instant) };
  });
}

export interface Conversion {
  instant: number;
  resolution: Resolution;
  rows: Row[];
}

const civilOf = (day: number) => {
  const d = new Date(day * DAY);
  return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate() };
};

/** A clock time on a calendar day in the source place, everywhere else. */
export function convertAt(source: Place, day: number, time: ClockTime, places: Place[]): Conversion {
  const { y, m, d } = civilOf(day);
  const resolution = resolveWall(source.zone, y, m, d, time.hour, time.minute);
  return { instant: resolution.ms, resolution, rows: rowsAt(resolution.ms, places, day) };
}

/** The instant a local calendar day starts in a zone (or the first instant after, if midnight is skipped). */
export function startOfDay(zone: string, day: number): number {
  const { y, m, d } = civilOf(day);
  return resolveWall(zone, y, m, d, 0, 0).ms;
}

/** "the next day", "2 days earlier", "" */
export function dayDeltaLabel(delta: number): string {
  if (delta === 0) return "";
  if (delta === 1) return "next day";
  if (delta === -1) return "previous day";
  return delta > 0 ? `${delta} days later` : `${-delta} days earlier`;
}

export interface Hours {
  /** Minutes after local midnight. */
  start: number;
  end: number;
}

export type CellKind = "work" | "awake" | "night" | "weekend";

export interface Cell {
  ms: number;
  hour: number;
  minute: number;
  kind: CellKind;
}

const NIGHT_FROM = 22 * 60;
const NIGHT_TO = 7 * 60;

export function kindAt(wall: Wall, hours: Hours, weekends = true): CellKind {
  const min = wall.hour * 60 + wall.minute;
  if (min >= NIGHT_FROM || min < NIGHT_TO) return "night";
  if (weekends && (wall.weekday === 0 || wall.weekday === 6)) return "weekend";
  return min >= hours.start && min < hours.end ? "work" : "awake";
}

/** One cell per hour from `startMs`, in a zone's own clock. */
export function hourCells(zone: string, startMs: number, hours: Hours, count = 24, weekends = true): Cell[] {
  const cells: Cell[] = [];
  for (let i = 0; i < count; i++) {
    const ms = startMs + i * HOUR;
    const wall = wallTime(zone, ms);
    cells.push({ ms, hour: wall.hour, minute: wall.minute, kind: kindAt(wall, hours, weekends) });
  }
  return cells;
}
