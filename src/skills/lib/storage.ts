import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Everything this site keeps in localStorage (the /dsm journal uses IndexedDB), in one list. /privacy
 * shows it and clears it. Only preferences and timer history belong here,
 * plus the one line a visitor may write for their focus session and the last
 * few groups of candidates given to /decide, the place chosen in /sos, and /capitalism's and /underpaid's
 * amounts when the visitor asks for them to be remembered: pasted payloads, tokens, other
 * notes and greeting messages are never stored.
 */
export const STORED: { key: string; label: string; what: string }[] = [
  { key: "act.prefs", label: "Runtime", what: "Theme, model, noodle effort and the secrets you have found." },
  { key: "act.escape", label: "Strategic Disappearance", what: "Your leave (kinds, balances and the day you typed them, birthday month and day), planning mode, work week, blocked dates, holiday overrides, which destination and weather preference you picked (never your position; for “staying home”, the nearest public weather record to a location you shared, such as “Baguio”, until you forget it or pick another place), the dates you saved or kept free, the occasions you named, a cycle you chose to track (one date and a length), whether sick leave may be used for recovery days, the workplace you named for its local holidays (a city, never an address), the local days you left out, and which payday schedule to show." },
  { key: "act.escape.weather", label: "Strategic Disappearance weather", what: "Up to four forecasts for public destinations, asked for whenever a weather preference and a place are chosen (only the place's rounded coordinates are sent). Fresh for three hours and usable offline for up to twelve. A forecast for your own location is never kept here: it stays in memory." },
  { key: "act.focus", label: "Focus timer", what: "The running timer, so a refresh doesn't lose it." },
  { key: "act.focus.prefs", label: "Focus settings", what: "Durations, auto-advance, the chime, notifications, how the countdown is shown, and the sound while you focus and how loud." },
  { key: "act.focus.intent", label: "Focus intention", what: "The line you wrote about what deserves your attention, until you clear it. Never kept in the history." },
  { key: "act.focus.history", label: "Focus history", what: "When each focus session started and ended. Nothing about what you worked on." },
  { key: "act.payday", label: "Financial Respawn", what: "Your pay schedule rule. No amounts, no employer." },
  {
    key: "act.capitalism",
    label: "The Cost of Existing",
    what: "Salary, tax inputs, dates, region, work schedule and other calculator entries. Saved only if you turn on “Remember on this device”.",
  },
  {
    key: "act.underpaid",
    label: "The Loyalty Tax",
    what: "“Remember on this device” saves your occupation, country, pay period and current salary. Offers stay in memory. It reads /capitalism’s saved salary and leaves it unchanged.",
  },
  { key: "act.tz", label: "Meanwhile, Elsewhere", what: "The places you follow, and the working and waking hours they are judged by." },
  { key: "act.decide", label: "Delegated Accountability", what: "The last five groups of candidates you delegated, with their question, so a team can reuse its stand-up rota. Never the verdicts." },
  { key: "act.dsm.quiet", label: "Proof of Employment", what: "Which open notes you set aside for today, by id. Never what they say. (The journal itself is in IndexedDB.)" },
  { key: "act.json", label: "JSON Rehabilitation Center", what: "How you like your JSON indented. Never a payload." },
  { key: "act.greet", label: "Human Connection Protocol", what: "Preferred language and tone. Never the names or the message." },
  { key: "act.noodles", label: "Just Noodles", what: "Bowl count, sound settings, last order and codes for jokes you’ve already endured." },
  { key: "act.sos", label: "Emergency numbers (/sos)", what: "The place you picked manually. No GPS coordinates or messages." },
  { key: "act.github", label: "Project releases", what: "Public GitHub releases, repository details and when to check again." },
];

export function read<T>(key: string, fallback: T, clean: (raw: unknown) => T | undefined): T {
  try {
    if (typeof localStorage === "undefined") return fallback;
    const raw = localStorage.getItem(key);
    if (raw === null) return fallback;
    return clean(JSON.parse(raw)) ?? fallback;
  } catch {
    return fallback;
  }
}

/** Native storage events reach other tabs only. Also notify open tools in this terminal. */
export function removeStored(key: string): void {
  if (localStorage.getItem(key) === null) return;
  localStorage.removeItem(key);
  if (typeof window !== "undefined") window.dispatchEvent(new StorageEvent("storage", { key, newValue: null }));
}

// Same-tab inventory updates carry no values. Defer until React finishes
// applying the update that initiated a write.
export const STORED_CHANGE = "act-stored";
export function write(key: string, value: unknown, source?: symbol): boolean {
  try {
    if (value === undefined) removeStored(key);
    else {
      localStorage.setItem(key, JSON.stringify(value));
      if (typeof window !== "undefined") queueMicrotask(() => window.dispatchEvent(new CustomEvent(STORED_CHANGE, { detail: { key, source } })));
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * A stored value that is the fallback during prerendering and the first
 * render (so hydration matches), then whatever the browser remembers.
 * Updating it says whether the browser kept it: storage can be full or
 * switched off, and a page that says "saved" has to know.
 */
export function useStored<T>(key: string, fallback: T, clean: (raw: unknown) => T | undefined) {
  const [value, setValue] = useState<T>(fallback);
  const [loaded, setLoaded] = useState(false);
  const cleanRef = useRef(clean);
  cleanRef.current = clean;
  const fallbackRef = useRef(fallback);

  const latest = useRef(fallback);
  const source = useRef(Symbol());
  useEffect(() => {
    const refresh = () => {
      latest.current = read(key, fallbackRef.current, cleanRef.current);
      setValue(latest.current);
    };
    refresh();
    setLoaded(true);
    const onStorage = (event: StorageEvent) => {
      if (event.key === key || event.key === null) refresh();
    };
    const onLocal = (event: Event) => {
      const detail = (event as CustomEvent<{ key: string; source?: symbol }>).detail;
      if (detail?.key === key && detail.source !== source.current) refresh();
    };
    window.addEventListener("storage", onStorage);
    window.addEventListener(STORED_CHANGE, onLocal);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener(STORED_CHANGE, onLocal);
    };
  }, [key]);

  const update = useCallback(
    (next: T | ((current: T) => T)): boolean => {
      // Keep sequential updates in sync without writing from a React updater,
      // which React can run more than once.
      const resolved = typeof next === "function" ? (next as (c: T) => T)(latest.current) : next;
      latest.current = resolved;
      setValue(resolved);
      return write(key, resolved, source.current);
    },
    [key],
  );

  return [value, update, loaded] as const;
}

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
