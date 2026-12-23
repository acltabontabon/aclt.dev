import { parseInput, type Reading } from "../lib/epoch";
import { isRecord } from "../lib/storage";
import { findPlace, placeForZone, type Place } from "../timezone/cities";
import { parseQuery, type ClockTime } from "../timezone/convert";
import { DAY, MINUTE, resolveWall, sameZone, wallDay, wallTime, type Resolution, type Wall } from "../timezone/zones";
import { coordsOf } from "./coords";

/**
 * One moment, seen from several places. Everything about people here is
 * about hours the visitor set (or the defaults, which say so): nobody's
 * actual habits are assumed.
 */

export const STEP = 15 * MINUTE;

export interface Settings {
  places: string[];
  /** Working hours, in hours after local midnight (half hours allowed). */
  start: number;
  end: number;
  /** Waking hours: outside them a meeting is "at night". */
  wake: number;
  sleep: number;
  /** Meeting length, minutes. */
  duration: number;
  /** Saturdays and Sundays are not working days. */
  weekends: boolean;
}

export const DEFAULTS: Settings = { places: ["Manila", "London", "New York"], start: 9, end: 17, wake: 7, sleep: 23, duration: 60, weekends: true };

export const DURATIONS = [15, 30, 45, 60, 90, 120];

/** Reads what /meanwhile (and the old /time, which kept the same key) stored. */
export function cleanSettings(raw: unknown): Settings | undefined {
  if (!isRecord(raw)) return undefined;
  const places = Array.isArray(raw.places)
    ? [...new Set(raw.places.filter((p): p is string => typeof p === "string" && p.length <= 64 && findPlace(p) !== undefined))].slice(0, 12)
    : DEFAULTS.places;
  const half = (v: unknown, min: number, max: number, fallback: number) =>
    typeof v === "number" && Number.isFinite(v) && Number.isInteger(v * 2) && v >= min && v <= max ? v : fallback;
  const start = half(raw.start, 0, 23.5, DEFAULTS.start);
  let end = half(raw.end, 0.5, 24, DEFAULTS.end);
  if (end <= start) end = Math.min(24, start + 1);
  let wake = half(raw.wake, 0, 23.5, DEFAULTS.wake);
  let sleep = half(raw.sleep, 0.5, 24, DEFAULTS.sleep);
  // waking hours always contain working hours
  wake = Math.min(wake, start);
  sleep = Math.max(sleep, end);
  const duration = typeof raw.duration === "number" && DURATIONS.includes(raw.duration) ? raw.duration : DEFAULTS.duration;
  const weekends = typeof raw.weekends === "boolean" ? raw.weekends : DEFAULTS.weekends;
  return { places, start, end, wake, sleep, duration, weekends };
}

// ───────── places ─────────

export interface Spot {
  place: Place;
  /** Latitude and longitude, for cities. */
  at?: [number, number];
  /** The visitor's own time zone. */
  here?: boolean;
}

function spotOf(place: Place, here = false): Spot {
  return { place, at: coordsOf(place), here: here || undefined };
}

/**
 * The places shown: the visitor's zone first (as the city that zone is named
 * after when there is one), unless it is already among them, in which case
 * that one moves first and is marked. When `lead` is set (a time was typed
 * for a place), that place leads and the visitor's follows.
 */
export function arrange(places: Place[], hereZone: string | null, lead = false): Spot[] {
  const unique = places.filter((p, i) => places.findIndex((q) => q.key === p.key) === i);
  const spots = unique.map((p) => spotOf(p));
  if (!hereZone) return spots;
  const mine = spots.findIndex((s) => sameZone(s.place.zone, hereZone));
  if (mine >= 0) {
    spots[mine].here = true;
    // the typed place keeps the lead; otherwise the visitor's comes first
    if (!(lead && mine > 0)) spots.unshift(...spots.splice(mine, 1));
    return spots;
  }
  spots.splice(lead && spots.length > 0 ? 1 : 0, 0, spotOf(placeForZone(hereZone), true));
  return spots;
}

/** "Europe/Paris" → "Paris", "America/Argentina/Buenos_Aires" → "Buenos Aires"; cities stay as they are. */
export function shortLabel(place: Place): string {
  if (!place.label.includes("/")) return place.label;
  return place.label.split("/").pop()!.replace(/_/g, " ");
}

// ───────── what a place's hour is, for the people in it ─────────

export type State = "work" | "early" | "late" | "night" | "weekend";

/** How much a state asks of someone, for ranking: night is the most. */
const COST: Record<State, number> = { work: 0, early: 1, late: 1, weekend: 2, night: 3 };

export function stateOfWall(w: Pick<Wall, "hour" | "minute" | "weekday">, s: Settings): State {
  const h = w.hour + w.minute / 60;
  if (h < s.wake || h >= s.sleep) return "night";
  if (s.weekends && (w.weekday === 0 || w.weekday === 6)) return "weekend";
  if (h >= s.start && h < s.end) return "work";
  return h < s.start ? "early" : "late";
}

/** Caches states per zone on the 15-minute grid: the threads ask for thousands while dragging. */
export class Clockwork {
  private cache = new Map<string, State>();
  private walls = new Map<string, Wall>();
  readonly settings: Settings;
  constructor(settings: Settings) {
    this.settings = settings;
  }

  wall(zone: string, ms: number): Wall {
    const key = `${zone}|${ms}`;
    let w = this.walls.get(key);
    if (!w) {
      if (this.walls.size > 20_000) this.walls.clear();
      w = wallTime(zone, ms);
      this.walls.set(key, w);
    }
    return w;
  }

  /** The state of the 15-minute stretch that `ms` falls in. */
  state(zone: string, ms: number): State {
    const at = Math.floor(ms / STEP) * STEP;
    const key = `${zone}|${at}`;
    let s = this.cache.get(key);
    if (!s) {
      if (this.cache.size > 20_000) this.cache.clear();
      s = stateOfWall(this.wall(zone, at), this.settings);
      this.cache.set(key, s);
    }
    return s;
  }

  /** The hardest state anyone in `zone` meets during a meeting from `start`. */
  meeting(zone: string, start: number): State {
    let worst: State = "work";
    // every quarter hour the meeting touches, including the one it starts inside
    for (let t = Math.floor(start / STEP) * STEP; t < start + this.settings.duration * MINUTE; t += STEP) {
      const s = this.state(zone, t);
      if (COST[s] > COST[worst]) worst = s;
    }
    return worst;
  }
}

// ───────── the verdict ─────────

interface Outside {
  index: number;
  /** The hardest the meeting gets for them. */
  state: State;
  /** Where it starts for them: one that begins inside working hours can still run past them. */
  begins: State;
}

export interface Verdict {
  start: number;
  outside: Outside[];
  /** Sum of what is asked of everyone. */
  cost: number;
}

export function verdict(clock: Clockwork, zones: string[], start: number): Verdict {
  const outside: Outside[] = [];
  let cost = 0;
  zones.forEach((zone, index) => {
    const state = clock.meeting(zone, start);
    if (state !== "work") outside.push({ index, state, begins: clock.state(zone, start) });
    cost += COST[state];
  });
  return { start, outside, cost };
}

const better = (a: Verdict, b: Verdict) => a.outside.length < b.outside.length || (a.outside.length === b.outside.length && a.cost < b.cost);

/** The nearest start within three hours that asks less of everyone, if there is one. */
export function nudge(clock: Clockwork, zones: string[], start: number): Verdict | undefined {
  const here = verdict(clock, zones, start);
  if (here.outside.length === 0) return undefined;
  let best: Verdict | undefined;
  for (let k = 1; k <= 12; k++) {
    for (const sign of [1, -1]) {
      const v = verdict(clock, zones, start + sign * k * STEP);
      if (better(v, best ?? here)) best = v;
    }
    // the nearest improvement wins over a slightly better one further away
    if (best) return best;
  }
  return best;
}

/** The first start at or after `from`, within `days`, that has everyone inside their working hours. */
export function nextWindow(clock: Clockwork, zones: string[], from: number, days = 14): number | undefined {
  const first = Math.ceil(from / STEP) * STEP;
  for (let t = first; t < first + days * DAY; t += STEP) {
    if (zones.every((zone) => clock.meeting(zone, t) === "work")) return t;
  }
  return undefined;
}

/** The start in the week from `from` that asks least of everyone, earliest first on ties: on a Friday evening the next day alone is all weekend. */
export function leastBad(clock: Clockwork, zones: string[], from: number): Verdict {
  const first = Math.ceil(from / STEP) * STEP;
  let best = verdict(clock, zones, first);
  for (let t = first + STEP; t < first + 7 * DAY; t += STEP) {
    const v = verdict(clock, zones, t);
    if (better(v, best)) best = v;
  }
  return best;
}

// ───────── reading what was typed ─────────

type Mode = "meeting" | "unix";

const MODE_WORDS: Record<string, Mode | "plain"> = {
  meeting: "meeting",
  meet: "meeting",
  timestamp: "unix",
  epoch: "unix",
  unix: "unix",
  convert: "plain",
  timezone: "plain",
};

export interface Opening {
  places: Place[];
  time?: ClockTime;
  date?: { day: number } | { relative: number };
  /** A Unix timestamp or ISO date-time, read as an instant. */
  stamp?: { raw: string; readings: Reading[]; certain: boolean; why: string } | { raw: string; ms: number; iso: true };
  mode?: Mode;
  unknown: string[];
  problems: string[];
}

const STAMP = /^(-?\d{9,19}(\.\d+)?\s*(s|ms|us|µs|ns)?|\d{4}-\d{2}-\d{2}T\S+)$/i;
/** After "timestamp" or "epoch", any number is one: 0 is where they start. */
const SHORT_STAMP = /^-?\d+(\.\d+)?$/;
/** A date and time with no offset says a clock's time, not an instant: it is read in the place it was typed for, like every other time here. */
const LOCAL_ISO = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})(?::\d{2}(?:[.,]\d+)?)?$/i;
const apart = (word: string): string[] => {
  const m = LOCAL_ISO.exec(word);
  return m ? [m[1], m[2]] : [word];
};

/** "/meanwhile 9am Manila London", "/meanwhile meeting Tokyo", "/time 1735689600". Nothing is guessed. */
export function readOpening(args: readonly string[]): Opening {
  let words = args.join(" ").trim().split(/\s+/).filter(Boolean);
  let mode: Mode | undefined;
  const head = words[0]?.toLowerCase() ?? "";
  const first = Object.hasOwn(MODE_WORDS, head) ? MODE_WORDS[head] : undefined;
  if (first) {
    if (first !== "plain") mode = first;
    words = words.slice(1);
  }
  words = words.flatMap(apart);
  // a timestamp may come with places after it
  const stampAt = words.findIndex((w, i) => STAMP.test(w) || (mode === "unix" && SHORT_STAMP.test(w)) || (STAMP.test(`${w} ${words[i + 1] ?? ""}`) && /^(s|ms|us|µs|ns)$/i.test(words[i + 1] ?? "")));
  let stamp: Opening["stamp"];
  const problems: string[] = [];
  if (stampAt >= 0) {
    const unit = /^(s|ms|us|µs|ns)$/i.test(words[stampAt + 1] ?? "") ? words[stampAt + 1] : "";
    const raw = unit ? `${words[stampAt]} ${unit}` : words[stampAt];
    const parsed = parseInput(raw);
    if (parsed.kind === "number" && parsed.readings.length > 0) stamp = { raw, readings: parsed.readings, certain: parsed.certain, why: parsed.why };
    else if (parsed.kind === "date") stamp = { raw, ms: parsed.ms, iso: true };
    else if (parsed.kind === "error") problems.push(parsed.message);
    words = words.filter((_, i) => i !== stampAt && !(unit && i === stampAt + 1));
    mode = mode ?? "unix";
  }
  const q = parseQuery(words);
  return { places: q.places, time: stamp ? undefined : q.time, date: stamp ? undefined : q.date, stamp, mode, unknown: q.unknown, problems: [...problems, ...q.problems] };
}

/** The instant a stamp stands for: its first reading. */
export function stampInstant(stamp: NonNullable<Opening["stamp"]>): number {
  return "iso" in stamp ? stamp.ms : stamp.readings[0].ms;
}

const civil = (day: number) => {
  const d = new Date(day * DAY);
  return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate() };
};

/**
 * A clock time and date, as read in `zone`, relative to `now` there: "9am"
 * is today, "tomorrow 9am" is tomorrow, a date alone is that day at 09:00.
 */
export function resolveIn(zone: string, now: number, time: ClockTime | undefined, date: Opening["date"]): Resolution {
  const today = wallDay(wallTime(zone, now));
  const day = !date ? today : "day" in date ? date.day : today + date.relative;
  const { y, m, d } = civil(day);
  const t = time ?? { hour: 9, minute: 0 };
  return resolveWall(zone, y, m, d, t.hour, t.minute);
}

/**
 * What the visitor typed into a place's time: "9am", "tomorrow 14:30",
 * "2027-01-04 9am", a Unix timestamp or an ISO date-time. Dates are that
 * place's own. A bare clock time is on the day being shown; "today" and
 * "tomorrow" are counted from now, wherever the page has been dragged to.
 */
export function readTyped(text: string, zone: string, shown: number, now = shown): { resolution: Resolution } | { error: string } {
  const raw = apart(text.trim()).join(" ");
  if (!raw) return { error: "Type a time, like 9am or tomorrow 14:30." };
  if (STAMP.test(raw)) {
    const parsed = parseInput(raw);
    if (parsed.kind === "number" && parsed.readings.length > 0) return { resolution: { kind: "exact", ms: parsed.readings[0].ms } };
    if (parsed.kind === "date") return { resolution: { kind: "exact", ms: parsed.ms } };
  }
  const q = parseQuery(raw.split(/\s+/));
  if (q.problems.length > 0) return { error: q.problems[0] };
  if (q.unknown.length > 0 || q.places.length > 0) return { error: `Only a time and a date here: "${[...q.unknown, ...q.places.map((p) => p.label)][0]}" isn't one.` };
  if (!q.time && !q.date) return { error: "Type a time, like 9am or tomorrow 14:30." };
  return { resolution: resolveIn(zone, q.date && "relative" in q.date ? now : shown, q.time, q.date) };
}
