import { isRecord, read, write } from "../lib/storage";
import { DEFAULT_PREFS, record, type FocusPrefs, type HistoryEntry, type Phase, type TimerState } from "./engine";

/**
 * Where the focus timer lives between renders, tabs and visits: three
 * localStorage keys, and an event so every part of the page that shows the
 * timer hears about a change at once.
 */
const STATE = "act.focus";
const PREFS = "act.focus.prefs";
const HISTORY = "act.focus.history";
const EVENT = "act-focus";

const PHASES: Phase[] = ["focus", "short", "long"];
const num = (value: unknown, min: number, max: number): value is number => typeof value === "number" && Number.isFinite(value) && value >= min && value <= max;

function cleanState(raw: unknown): TimerState | null | undefined {
  if (raw === null) return null;
  if (!isRecord(raw)) return undefined;
  const { id, phase, durationMs, status, endsAt, remainingMs, startedAt, streak } = raw;
  if (typeof id !== "string" || !PHASES.includes(phase as Phase) || (status !== "running" && status !== "paused")) return undefined;
  if (!num(durationMs, 0, 24 * 3_600_000) || !num(endsAt, 0, 9e15) || !num(remainingMs, 0, 24 * 3_600_000) || !num(startedAt, 0, 9e15) || !num(streak, 0, 1e6)) return undefined;
  return { id: id.slice(0, 64), phase: phase as Phase, durationMs, status, endsAt, remainingMs, startedAt, streak };
}

function cleanPrefs(raw: unknown): FocusPrefs | undefined {
  if (!isRecord(raw)) return undefined;
  return {
    focus: num(raw.focus, 1, 240) ? Math.round(raw.focus) : DEFAULT_PREFS.focus,
    short: num(raw.short, 1, 60) ? Math.round(raw.short) : DEFAULT_PREFS.short,
    long: num(raw.long, 1, 120) ? Math.round(raw.long) : DEFAULT_PREFS.long,
    longEvery: num(raw.longEvery, 1, 12) ? Math.round(raw.longEvery) : DEFAULT_PREFS.longEvery,
    auto: raw.auto === true,
    sound: raw.sound === true,
    notify: raw.notify === true,
  };
}

function cleanHistory(raw: unknown): HistoryEntry[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  return raw.filter(
    (h): h is HistoryEntry =>
      isRecord(h) &&
      typeof h.id === "string" &&
      PHASES.includes(h.phase as Phase) &&
      num(h.start, 0, 9e15) &&
      num(h.end, 0, 9e15) &&
      num(h.plannedMs, 0, 9e15) &&
      num(h.spentMs, 0, 9e15) &&
      (h.outcome === "completed" || h.outcome === "abandoned" || h.outcome === "skipped"),
  );
}

export const loadState = () => read<TimerState | null>(STATE, null, cleanState);
export const loadPrefs = () => read<FocusPrefs>(PREFS, DEFAULT_PREFS, cleanPrefs);
export const loadHistory = () => read<HistoryEntry[]>(HISTORY, [], cleanHistory);

export function emit(): void {
  window.dispatchEvent(new Event(EVENT));
}

export function saveState(state: TimerState | null): void {
  write(STATE, state ?? undefined);
  emit();
}

export function savePrefs(prefs: FocusPrefs): void {
  write(PREFS, prefs);
  emit();
}

/** Adds history entries; returns those that weren't already recorded (by this tab or another). */
export function addHistory(entries: readonly HistoryEntry[], now: number): HistoryEntry[] {
  if (entries.length === 0) return [];
  const before = loadHistory();
  const seen = new Set(before.map((h) => h.id));
  write(HISTORY, record(before, entries, now));
  emit();
  return entries.filter((e) => !seen.has(e.id));
}

export function clearHistory(): void {
  write(HISTORY, undefined);
  emit();
}

/** Calls back on any change to the timer, from this tab or another. */
export function subscribe(callback: () => void): () => void {
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key.startsWith("act.focus")) callback();
  };
  window.addEventListener(EVENT, callback);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(EVENT, callback);
    window.removeEventListener("storage", onStorage);
  };
}
