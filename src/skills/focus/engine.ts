/**
 * Productivity, Allegedly: the timer as pure functions of wall-clock time.
 *
 * Nothing here counts down. A running phase stores the moment it ends; how
 * much is left is always `endsAt - now`. That is what keeps the timer right
 * through refreshes, background-tab throttling and a laptop lid closed over
 * lunch: whenever the page looks again, `settle` works out what has happened
 * since, including phases that finished while nobody was watching.
 */

export type Phase = "focus" | "short" | "long";

export interface FocusPrefs {
  /** Minutes. */
  focus: number;
  short: number;
  long: number;
  /** A long break after this many focus sessions. */
  longEvery: number;
  /** Start the next phase automatically. */
  auto: boolean;
  sound: boolean;
  notify: boolean;
}

export const DEFAULT_PREFS: FocusPrefs = { focus: 25, short: 5, long: 15, longEvery: 4, auto: false, sound: false, notify: false };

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
}

const MINUTE = 60_000;

export function durationOf(phase: Phase, prefs: FocusPrefs): number {
  return (phase === "focus" ? prefs.focus : phase === "short" ? prefs.short : prefs.long) * MINUTE;
}

export function start(phase: Phase, prefs: FocusPrefs, now: number, streak = 0, minutes?: number): TimerState {
  const durationMs = minutes !== undefined ? minutes * MINUTE : durationOf(phase, prefs);
  return { id: `${phase}-${now}`, phase, durationMs, status: "running", endsAt: now + durationMs, remainingMs: durationMs, startedAt: now, streak };
}

export function remaining(state: TimerState, now: number): number {
  return state.status === "paused" ? state.remainingMs : Math.max(0, state.endsAt - now);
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

function entry(state: TimerState, end: number, outcome: HistoryEntry["outcome"], spentMs: number): HistoryEntry {
  return { id: state.id, phase: state.phase, start: state.startedAt, end, plannedMs: state.durationMs, spentMs: Math.max(0, spentMs), outcome };
}

export interface Settled {
  state: TimerState | null;
  finished: HistoryEntry[];
}

/**
 * Brings a stored timer up to `now`. A running phase that has ended is
 * recorded as completed at the moment it ended. With auto-advance, the next
 * phase is taken to have started right then, and so on, so a laptop that
 * slept through a focus session and a break wakes up in the right place.
 */
export function settle(state: TimerState | null, prefs: FocusPrefs, now: number): Settled {
  const finished: HistoryEntry[] = [];
  let current = state;
  for (let guard = 0; current && current.status === "running" && current.endsAt <= now && guard < 50; guard++) {
    finished.push(entry(current, current.endsAt, "completed", current.durationMs));
    if (!prefs.auto) {
      current = null;
      break;
    }
    const streak = current.phase === "focus" ? current.streak + 1 : current.streak;
    current = start(next(current.phase, streak, prefs), prefs, current.endsAt, streak);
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
  const streak = state.phase === "focus" ? state.streak + 1 : state.streak;
  return {
    state: start(next(state.phase, streak, prefs), prefs, now, streak),
    entry: spent >= 10_000 ? entry(state, now, "skipped", spent) : null,
  };
}

/** Adds entries once each, newest last, keeping a bounded history. */
export function record(history: readonly HistoryEntry[], entries: readonly HistoryEntry[], now: number): HistoryEntry[] {
  const seen = new Set(history.map((h) => h.id));
  const merged = [...history, ...entries.filter((e) => !seen.has(e.id))];
  const cutoff = now - 120 * 24 * 60 * MINUTE;
  return merged.filter((h) => h.end >= cutoff).slice(-500);
}

export interface DayStats {
  day: number;
  focusMs: number;
  sessions: number;
}

export interface Stats {
  today: DayStats;
  week: DayStats[];
  /** Consecutive days, up to today, with at least one completed focus session. */
  streakDays: number;
  completed: number;
  abandoned: number;
}

/**
 * Focus statistics by the visitor's calendar day. `localDay` maps an instant
 * to a day number in their time zone; injected so tests don't depend on it.
 */
export function stats(history: readonly HistoryEntry[], today: number, localDay: (ms: number) => number): Stats {
  const byDay = new Map<number, DayStats>();
  let completed = 0;
  let abandoned = 0;
  for (const h of history) {
    if (h.phase !== "focus") continue;
    const day = localDay(h.start);
    const stat = byDay.get(day) ?? { day, focusMs: 0, sessions: 0 };
    stat.focusMs += h.spentMs;
    if (h.outcome === "completed") {
      stat.sessions++;
      completed++;
    } else if (h.outcome === "abandoned") {
      abandoned++;
    }
    byDay.set(day, stat);
  }
  const week = Array.from({ length: 7 }, (_, i) => byDay.get(today - 6 + i) ?? { day: today - 6 + i, focusMs: 0, sessions: 0 });
  let streakDays = 0;
  // today without a session yet doesn't break a streak that ran until yesterday
  for (let day = (byDay.get(today)?.sessions ?? 0) > 0 ? today : today - 1; (byDay.get(day)?.sessions ?? 0) > 0; day--) streakDays++;
  return { today: byDay.get(today) ?? { day: today, focusMs: 0, sessions: 0 }, week, streakDays, completed, abandoned };
}

/** "24:59", or "1:04:59" past the hour. */
export function clock(ms: number): string {
  const total = Math.ceil(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const mm = h > 0 ? String(m).padStart(2, "0") : String(m);
  return `${h > 0 ? `${h}:` : ""}${mm}:${String(s).padStart(2, "0")}`;
}
