import { isRecord, read, write } from "../lib/storage";
import { AMBIENTS, CHIMES, COUNTDOWNS, DEFAULT_PREFS, record, seedOf, VOLUMES, type Ambient, type Chime, type Countdown, type FocusPrefs, type HistoryEntry, type Phase, type TimerState } from "./engine";

/**
 * Where the focus timer lives between renders, tabs and visits: four
 * localStorage keys, and an event so every part of the page that shows the
 * timer hears about a change at once.
 */
const STATE = "act.focus";
const PREFS = "act.focus.prefs";
const HISTORY = "act.focus.history";
/** The one line the visitor may write about what they're doing. Kept until they clear it, never in the history. */
const INTENT = "act.focus.intent";
export const INTENT_MAX = 90;
const EVENT = "act-focus";

const PHASES: Phase[] = ["focus", "short", "long"];
const num = (value: unknown, min: number, max: number): value is number => typeof value === "number" && Number.isFinite(value) && value >= min && value <= max;

function cleanState(raw: unknown): TimerState | null | undefined {
  if (raw === null) return null;
  if (!isRecord(raw)) return undefined;
  const { id, phase, durationMs, status, endsAt, remainingMs, startedAt, streak, seed } = raw;
  if (typeof id !== "string" || !PHASES.includes(phase as Phase) || (status !== "running" && status !== "paused")) return undefined;
  if (!num(durationMs, 0, 24 * 3_600_000) || !num(endsAt, 0, 9e15) || !num(remainingMs, 0, 24 * 3_600_000) || !num(startedAt, 0, 9e15) || !num(streak, 0, 1e6)) return undefined;
  // timers stored before landscapes had seeds get one from when they started
  const landscape = num(seed, 0, 2 ** 32) ? Math.floor(seed) : seedOf(startedAt);
  const tab = typeof raw.tab === "string" ? raw.tab.slice(0, 40) : undefined;
  return { id: id.slice(0, 64), phase: phase as Phase, durationMs, status, endsAt, remainingMs, startedAt, streak, seed: landscape, tab };
}

function cleanPrefs(raw: unknown): FocusPrefs | undefined {
  if (!isRecord(raw)) return undefined;
  return {
    focus: num(raw.focus, 1, 240) ? Math.round(raw.focus) : DEFAULT_PREFS.focus,
    short: num(raw.short, 1, 60) ? Math.round(raw.short) : DEFAULT_PREFS.short,
    long: num(raw.long, 1, 120) ? Math.round(raw.long) : DEFAULT_PREFS.long,
    longEvery: num(raw.longEvery, 1, 12) ? Math.round(raw.longEvery) : DEFAULT_PREFS.longEvery,
    auto: raw.auto === true,
    // the chime used to be on or off: on was the bell
    sound: CHIMES.includes(raw.sound as Chime) ? (raw.sound as Chime) : raw.sound === true ? "bell" : DEFAULT_PREFS.sound,
    notify: raw.notify === true,
    countdown: COUNTDOWNS.includes(raw.countdown as Countdown) ? (raw.countdown as Countdown) : DEFAULT_PREFS.countdown,
    ambient: AMBIENTS.includes(raw.ambient as Ambient) ? (raw.ambient as Ambient) : DEFAULT_PREFS.ambient,
    volume: (VOLUMES as readonly number[]).includes(raw.volume as number) ? (raw.volume as number) : DEFAULT_PREFS.volume,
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
      (h.outcome === "completed" || h.outcome === "abandoned" || h.outcome === "skipped") &&
      (h.seed === undefined || num(h.seed, 0, 2 ** 32)),
  );
}

const cleanIntent = (raw: unknown): string | undefined => (typeof raw === "string" ? raw.replace(/\s+/g, " ").slice(0, INTENT_MAX) : undefined);

/**
 * What the browser refused to keep (storage switched off, or full). A timer
 * that is begun has to run all the same, so it lives here until the page goes.
 */
const unsaved = new Map<string, unknown>();

function keep(key: string, value: unknown): void {
  if (write(key, value)) unsaved.delete(key);
  else unsaved.set(key, value ?? null);
}

function kept<T>(key: string, fallback: T, clean: (raw: unknown) => T | undefined): T {
  return unsaved.has(key) ? (clean(unsaved.get(key)) ?? fallback) : read(key, fallback, clean);
}

/** Whether a refresh would lose what is on the page. */
export const fleeting = (): boolean => unsaved.size > 0;

export const loadState = () => kept<TimerState | null>(STATE, null, cleanState);
export const loadPrefs = () => kept<FocusPrefs>(PREFS, DEFAULT_PREFS, cleanPrefs);
export const loadHistory = () => kept<HistoryEntry[]>(HISTORY, [], cleanHistory);
export const loadIntent = () => kept<string>(INTENT, "", cleanIntent);

const TAB = "act.focus.tab";
let thisTab: string | undefined;
/** A name for this tab, the same across a refresh: two open tabs shouldn't both play a session's music. */
export function tabName(): string {
  if (thisTab) return thisTab;
  try {
    thisTab = sessionStorage.getItem(TAB) ?? undefined;
    if (!thisTab) {
      thisTab = Math.random().toString(36).slice(2, 12);
      sessionStorage.setItem(TAB, thisTab);
    }
  } catch {
    thisTab ??= Math.random().toString(36).slice(2, 12);
  }
  return thisTab;
}

function emit(): void {
  window.dispatchEvent(new Event(EVENT));
}

export function saveState(state: TimerState | null): void {
  keep(STATE, state ?? undefined);
  emit();
}

export function savePrefs(prefs: FocusPrefs): void {
  keep(PREFS, prefs);
  emit();
}

/** Adds history entries; returns those that weren't already recorded (by this tab or another). */
export function addHistory(entries: readonly HistoryEntry[], now: number): HistoryEntry[] {
  if (entries.length === 0) return [];
  const before = loadHistory();
  const seen = new Set(before.map((h) => h.id));
  const fresh = entries.filter((e) => !seen.has(e.id));
  if (fresh.length === 0) return [];
  keep(HISTORY, record(before, fresh, now));
  emit();
  return fresh;
}

export function saveIntent(text: string): void {
  const clean = cleanIntent(text) ?? "";
  keep(INTENT, clean.trim() ? clean : undefined);
  emit();
}

/**
 * Thoughts parked during a session: written down so they stop pulling at
 * you, handed back when it ends. Session storage only (gone with the tab),
 * never in the history, never sent anywhere.
 */
const PARKED = "act.focus.parked";
export const PARKED_MAX = 20;
export const PARKED_LENGTH = 140;

export function loadParked(): string[] {
  try {
    const raw: unknown = JSON.parse(sessionStorage.getItem(PARKED) ?? "[]");
    return Array.isArray(raw) ? raw.filter((t): t is string => typeof t === "string").map((t) => t.slice(0, PARKED_LENGTH)).slice(0, PARKED_MAX) : [];
  } catch {
    return [];
  }
}

export function saveParked(thoughts: readonly string[]): void {
  try {
    if (thoughts.length) sessionStorage.setItem(PARKED, JSON.stringify(thoughts.slice(0, PARKED_MAX)));
    else sessionStorage.removeItem(PARKED);
  } catch {
    // private mode or full: they stay on the page until it closes
  }
  emit();
}

export function clearHistory(): void {
  keep(HISTORY, undefined);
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
