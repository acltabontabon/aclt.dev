/**
 * The focus timer as pure functions of wall-clock time.
 *
 * Nothing here counts down. A running phase stores the moment it ends; how
 * much is left is always `endsAt - now`. That is what keeps the timer right
 * through refreshes, background-tab throttling and a laptop lid closed over
 * lunch: whenever the page looks again, `settle` works out what has happened
 * since, including phases that finished while nobody was watching.
 *
 * The landscape drawn for a session is part of its state only as a seed: the
 * picture follows the timer, never the other way round.
 */

export type Phase = "focus" | "short" | "long";
/** What plays when a phase ends. */
export type Chime = "off" | "bell" | "bowl" | "wood";
/** How precisely the time left is shown. */
export type Countdown = "seconds" | "minutes" | "hidden";

/**
 * What plays while a phase runs. Rests always get birdsong over a quiet stream instead (nature sounds
 * restore attention; see Science in View.tsx), unless this is "none".
 */
export type Ambient = "none" | "music" | "rain" | "stream" | "brown";

export const CHIMES: Chime[] = ["off", "bell", "bowl", "wood"];
export const COUNTDOWNS: Countdown[] = ["seconds", "minutes", "hidden"];
export const AMBIENTS: Ambient[] = ["music", "rain", "stream", "brown", "none"];
/** How loud the ambient sound is: soft is the default, well under the level that starts to hurt reading. */
export const VOLUMES = [0.35, 0.6, 0.9] as const;

export interface FocusPrefs {
  /** Minutes. */
  focus: number;
  short: number;
  long: number;
  /** A long break after this many focus sessions. */
  longEvery: number;
  /** Start the next phase automatically. */
  auto: boolean;
  sound: Chime;
  notify: boolean;
  countdown: Countdown;
  /** The sound while focusing. On by default: it starts with the click that begins a session. */
  ambient: Ambient;
  /** One of VOLUMES. */
  volume: number;
}

export const DEFAULT_PREFS: FocusPrefs = {
  focus: 25,
  short: 5,
  long: 15,
  longEvery: 4,
  auto: false,
  // a rest nobody notices isn't taken: the end is heard by default
  sound: "bowl",
  notify: false,
  // figures that change every second are motion at the edge of your eye, and motion takes attention: minutes, unless asked
  countdown: "minutes",
  ambient: "music",
  volume: VOLUMES[0],
};

export interface TimerState {
  /** Unique per phase run; history uses it to record each phase once. */
  id: string;
  phase: Phase;
  durationMs: number;
  status: "running" | "paused";
  /** When a running phase ends. */
  endsAt: number;
  /** What was left when paused. */
  remainingMs: number;
  startedAt: number;
  /** Focus sessions finished in this run, for the long break. */
  streak: number;
  /** The landscape this phase paints, or rests in: a break keeps the one its focus session painted. */
  seed: number;
  /** The tab it was begun or last resumed in: the one that plays its sounds. */
  tab?: string;
}

export interface HistoryEntry {
  id: string;
  phase: Phase;
  start: number;
  end: number;
  plannedMs: number;
  /** Time actually spent in the phase, pauses excluded. */
  spentMs: number;
  outcome: "completed" | "abandoned" | "skipped";
  seed?: number;
}

const MINUTE = 60_000;

/** How far either way a length may go, in minutes. */
export const LIMITS: Record<Phase, [number, number]> = { focus: [1, 240], short: [1, 60], long: [1, 120] };

/** How late the end of a rest may be noticed and still begin the next session by itself: a background tab wakes about once a minute. */
const NOTICED = 2 * MINUTE;

/** A landscape seed for a session that starts at `ms`: any stable scramble will do. */
export function seedOf(ms: number): number {
  let h = Math.imul(Math.floor(ms / 1000) | 0, 2654435761) ^ 0x5bd1e995;
  h = Math.imul(h ^ (h >>> 15), 2246822519);
  return (h ^ (h >>> 13)) >>> 0;
}

function durationOf(phase: Phase, prefs: FocusPrefs): number {
  return (phase === "focus" ? prefs.focus : phase === "short" ? prefs.short : prefs.long) * MINUTE;
}

export function start(phase: Phase, prefs: FocusPrefs, now: number, streak = 0, minutes?: number, seed = seedOf(now)): TimerState {
  const durationMs = minutes !== undefined ? minutes * MINUTE : durationOf(phase, prefs);
  return { id: `${phase}-${now}`, phase, durationMs, status: "running", endsAt: now + durationMs, remainingMs: durationMs, startedAt: now, streak, seed };
}

export function remaining(state: TimerState, now: number): number {
  return state.status === "paused" ? state.remainingMs : Math.max(0, state.endsAt - now);
}

/** How far through its phase a timer is, 0–1. */
export function progress(state: TimerState, now: number): number {
  return state.durationMs <= 0 ? 1 : Math.min(1, Math.max(0, 1 - remaining(state, now) / state.durationMs));
}

export function pause(state: TimerState, now: number): TimerState {
  if (state.status !== "running") return state;
  return { ...state, status: "paused", remainingMs: Math.max(0, state.endsAt - now) };
}

export function resume(state: TimerState, now: number): TimerState {
  if (state.status !== "paused") return state;
  return { ...state, status: "running", endsAt: now + state.remainingMs };
}

/** What follows a phase: a break after focus (long every n-th), focus after a break. */
export function next(phase: Phase, streak: number, prefs: FocusPrefs): Phase {
  if (phase !== "focus") return "focus";
  return streak > 0 && streak % Math.max(1, prefs.longEvery) === 0 ? "long" : "short";
}

/** The phase after this one, begun at `at`: a break rests in the landscape just painted. */
function follow(state: TimerState, prefs: FocusPrefs, at: number): TimerState {
  const streak = state.phase === "focus" ? state.streak + 1 : state.streak;
  const phase = next(state.phase, streak, prefs);
  return { ...start(phase, prefs, at, streak, undefined, phase === "focus" ? seedOf(at) : state.seed), tab: state.tab };
}

function entry(state: TimerState, end: number, outcome: HistoryEntry["outcome"], spentMs: number): HistoryEntry {
  return { id: state.id, phase: state.phase, start: state.startedAt, end, plannedMs: state.durationMs, spentMs: Math.max(0, spentMs), outcome, seed: state.seed };
}

export interface Settled {
  state: TimerState | null;
  finished: HistoryEntry[];
}

/**
 * Brings a stored timer up to `now`. A running phase that has ended is
 * recorded as completed at the moment it ended. With auto-advance, the next
 * phase is taken to have started right then, so a laptop that slept through
 * the end of a session wakes up in its rest. A session never begins like that:
 * the record is of attention, and nobody was there to pay any. A rest that
 * ended unseen stops the timer, and the next session waits to be begun.
 */
export function settle(state: TimerState | null, prefs: FocusPrefs, now: number): Settled {
  const finished: HistoryEntry[] = [];
  let current = state;
  for (let guard = 0; current && current.status === "running" && current.endsAt <= now && guard < 50; guard++) {
    finished.push(entry(current, current.endsAt, "completed", current.durationMs));
    if (!prefs.auto || (current.phase !== "focus" && now - current.endsAt > NOTICED)) {
      current = null;
      break;
    }
    current = follow(current, prefs, current.endsAt);
  }
  return { state: current, finished };
}

/** Stops early. Returns the history entry, or null for a phase too short to mention. */
export function abandon(state: TimerState, now: number): HistoryEntry | null {
  const spent = state.durationMs - remaining(state, now);
  return spent >= 10_000 ? entry(state, now, "abandoned", spent) : null;
}

/** Ends this phase now and starts the next one. */
export function skip(state: TimerState, prefs: FocusPrefs, now: number): { state: TimerState; entry: HistoryEntry | null } {
  const spent = state.durationMs - remaining(state, now);
  return { state: follow(state, prefs, now), entry: spent >= 10_000 ? entry(state, now, "skipped", spent) : null };
}

/** Adds entries once each, newest last, keeping a bounded history. */
export function record(history: readonly HistoryEntry[], entries: readonly HistoryEntry[], now: number): HistoryEntry[] {
  const seen = new Set(history.map((h) => h.id));
  const merged = [...history, ...entries.filter((e) => !seen.has(e.id))];
  const cutoff = now - 120 * 24 * 60 * MINUTE;
  return merged.filter((h) => h.end >= cutoff).slice(-500);
}

/**
 * The moment a phase came to its natural end, if that is what the visitor
 * should still be looking at: the newest entry, completed, under half an
 * hour ago, with nothing started since.
 */
export function ending(history: readonly HistoryEntry[], state: TimerState | null, now: number): HistoryEntry | null {
  if (state) return null;
  const last = history[history.length - 1];
  if (!last || last.outcome !== "completed" || now - last.end > 30 * MINUTE || now < last.end) return null;
  return last;
}

/**
 * Focus sessions completed in the current run, for counting towards the
 * long break when the visitor starts each phase themselves: since the last
 * long break, with no gap of more than an hour anywhere in between.
 */
export function runOf(history: readonly HistoryEntry[], now: number): number {
  let count = 0;
  let after = now;
  for (let i = history.length - 1; i >= 0; i--) {
    const h = history[i];
    if (after - h.end > 60 * MINUTE) break;
    if (h.phase === "long" && h.outcome !== "abandoned") break;
    if (h.phase === "focus" && h.outcome === "completed") count++;
    after = h.start;
  }
  return count;
}

/** The landscape most recently painted, for a break started by hand to rest in. */
export function lastSeed(history: readonly HistoryEntry[]): number | undefined {
  for (let i = history.length - 1; i >= 0; i--) if (history[i].phase === "focus" && history[i].seed !== undefined) return history[i].seed;
  return undefined;
}

/** One focus period on a day's line. */
interface Mark {
  start: number;
  end: number;
  spentMs: number;
  completed: boolean;
}

export interface Day {
  day: number;
  focusMs: number;
  /** Completed focus sessions. */
  sessions: number;
  marks: Mark[];
}

/**
 * Focus time by the visitor's calendar day, the last `count` days up to
 * today. `localDay` maps an instant to a day number in their time zone;
 * injected so tests don't depend on it. A session belongs to the day it
 * started on. Breaks aren't counted: this is a record of attention, not of
 * time at the desk.
 */
export function days(history: readonly HistoryEntry[], today: number, localDay: (ms: number) => number, count = 7): Day[] {
  const result: Day[] = Array.from({ length: count }, (_, i) => ({ day: today - count + 1 + i, focusMs: 0, sessions: 0, marks: [] }));
  const first = today - count + 1;
  for (const h of history) {
    if (h.phase !== "focus") continue;
    const day = localDay(h.start);
    if (day < first || day > today) continue;
    const d = result[day - first];
    d.focusMs += h.spentMs;
    if (h.outcome === "completed") d.sessions++;
    d.marks.push({ start: h.start, end: h.end, spentMs: h.spentMs, completed: h.outcome === "completed" });
  }
  return result;
}

/** "24:59", or "1:04:59" past the hour. */
export function clock(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const mm = h > 0 ? String(m).padStart(2, "0") : String(m);
  return `${h > 0 ? `${h}:` : ""}${mm}:${String(s).padStart(2, "0")}`;
}

/**
 * The time left as the face shows it: minutes large, seconds small beside
 * them. Counting by the minute rounds up, so "1" means under a minute left.
 */
export function face(ms: number, countdown: Countdown): { big: string; small: string } {
  if (countdown === "hidden") return { big: "", small: "" };
  if (countdown === "minutes") {
    const mins = Math.max(0, Math.ceil(ms / MINUTE));
    return { big: mins >= 60 ? `${Math.floor(mins / 60)}:${String(mins % 60).padStart(2, "0")}` : String(mins), small: "" };
  }
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  return { big: h > 0 ? `${h}:${String(m).padStart(2, "0")}` : String(m), small: String(total % 60).padStart(2, "0") };
}

/** The status line and tab title: "24:59", "25m", or nothing, as the visitor chose. */
export function shortClock(ms: number, countdown: Countdown): string {
  if (countdown === "hidden") return "";
  if (countdown === "minutes") return `${Math.max(0, Math.ceil(ms / MINUTE))}m`;
  return clock(ms);
}

/** The time left as a screen reader should hear it, at the precision the countdown setting allows: nothing at all when hidden. */
export function spokenLeft(ms: number, countdown: Countdown): string {
  if (countdown === "hidden") return "";
  if (countdown === "minutes") {
    const m = Math.max(0, Math.ceil(ms / MINUTE));
    return `${m} ${m === 1 ? "minute" : "minutes"}`;
  }
  return clock(ms);
}

/** "1h 05m", "25m", "40s". */
export function span(ms: number): string {
  if (ms < MINUTE) return `${Math.round(ms / 1000)}s`;
  const total = Math.round(ms / MINUTE);
  return total >= 60 ? `${Math.floor(total / 60)}h ${String(total % 60).padStart(2, "0")}m` : `${total}m`;
}

/** The same, for a screen reader, which would read "25m" as metres: "1 hour 5 minutes", "25 minutes", "40 seconds". */
export function spanWords(ms: number): string {
  const unit = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
  if (ms < MINUTE) return unit(Math.round(ms / 1000), "second");
  const total = Math.round(ms / MINUTE);
  const hours = Math.floor(total / 60);
  const minutes = total % 60;
  if (!hours) return unit(minutes, "minute");
  return minutes ? `${unit(hours, "hour")} ${unit(minutes, "minute")}` : unit(hours, "hour");
}
