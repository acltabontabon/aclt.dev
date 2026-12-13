import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Everything this site keeps in the visitor's browser, in one list. /privacy
 * shows it and clears it. Only preferences and timer history belong here:
 * pasted payloads, tokens, notes and greeting messages are never stored.
 */
export const STORED: { key: string; label: string; what: string }[] = [
  { key: "act.prefs", label: "Runtime", what: "Theme, model, noodle effort and the secrets you have found." },
  { key: "act.escape", label: "Strategic Disappearance", what: "Leave budget, workweek, blocked dates and holiday overrides." },
  { key: "act.focus", label: "Focus timer", what: "The running timer, so a refresh doesn't lose it." },
  { key: "act.focus.prefs", label: "Focus settings", what: "Durations, auto-advance, sound and notification choices." },
  { key: "act.focus.history", label: "Focus history", what: "When each focus session started and ended. Nothing about what you worked on." },
  { key: "act.payday", label: "Financial Respawn", what: "Your pay schedule rule. No amounts, no employer." },
  { key: "act.tz", label: "Meeting Without Borders", what: "The places you compare and your working hours." },
  { key: "act.greet", label: "Human Connection Protocol", what: "Preferred language and tone. Never the names or the message." },
  { key: "act.noodles", label: "Midnight Noodle Shop", what: "How many times you have dropped by; how you like to watch (words with the people saying them, as subtitles or not at all, text size, whether the camera wanders or stays inside); the radio's volume, station and your own sound mix, and whether it may play in a background tab; which scenes and remarks have had their turn (as short codes, not words); and how far each regular's story has got." },
  { key: "act.github", label: "Project releases", what: "Public release facts from GitHub, so the site asks GitHub at most every six hours." },
];

export function read<T>(key: string, fallback: T, clean: (raw: unknown) => T | undefined): T {
  if (typeof localStorage === "undefined") return fallback;
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return fallback;
    return clean(JSON.parse(raw)) ?? fallback;
  } catch {
    return fallback;
  }
}

export function write(key: string, value: unknown): void {
  try {
    if (value === undefined) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // private mode or a full disk: the tool still works, it just forgets
  }
}

/**
 * A stored value that is the fallback during prerendering and the first
 * render (so hydration matches), then whatever the browser remembers.
 */
export function useStored<T>(key: string, fallback: T, clean: (raw: unknown) => T | undefined) {
  const [value, setValue] = useState<T>(fallback);
  const [loaded, setLoaded] = useState(false);
  const cleanRef = useRef(clean);
  cleanRef.current = clean;
  const fallbackRef = useRef(fallback);

  useEffect(() => {
    setValue(read(key, fallbackRef.current, cleanRef.current));
    setLoaded(true);
    const onStorage = (event: StorageEvent) => {
      if (event.key === key) setValue(read(key, fallbackRef.current, cleanRef.current));
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [key]);

  const update = useCallback(
    (next: T | ((current: T) => T)) => {
      setValue((current) => {
        const resolved = typeof next === "function" ? (next as (c: T) => T)(current) : next;
        write(key, resolved);
        return resolved;
      });
    },
    [key],
  );

  return [value, update, loaded] as const;
}

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
