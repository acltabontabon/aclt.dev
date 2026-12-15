import { startTransition, useCallback, useEffect, useState } from "react";
import { write } from "@/skills/lib/storage";
import { DEFAULT_EFFORT, migrateEffort } from "./flavor/efforts";
import { DEFAULT_MODEL, migrateModel } from "./flavor/models";
import { DEFAULT_THEME, THEMES } from "./flavor/runtime";
import type { Prefs } from "./types";

// Also read by the inline script in index.html, which applies the theme
// before first paint. Keep the key and the shape in step with it.
const KEY = "act.prefs";

export const DEFAULT_PREFS: Prefs = {
  theme: DEFAULT_THEME,
  model: DEFAULT_MODEL,
  effort: DEFAULT_EFFORT,
  unlocked: [],
};

/** Secrets that once meant something and no longer do. */
const RETIRED = new Set(["2am", "broth"]);

/**
 * Whatever an earlier visit stored, as today's preferences: retired
 * personalities and efforts land on their nearest neighbour, anything
 * unrecognisable on the default. Pure, so it can be tested.
 */
export function cleanPrefs(saved: unknown): Prefs {
  const raw = (saved && typeof saved === "object" ? saved : {}) as Record<string, unknown>;
  const unlocked = Array.isArray(raw.unlocked) ? raw.unlocked.filter((x): x is string => typeof x === "string") : [];
  return {
    theme: THEMES.some((t) => t.id === raw.theme) ? (raw.theme as Prefs["theme"]) : DEFAULT_PREFS.theme,
    model: migrateModel(raw.model) ?? DEFAULT_PREFS.model,
    effort: migrateEffort(raw.effort) ?? DEFAULT_PREFS.effort,
    // the broth used to be two secrets (an effort and a theme); it's one now
    unlocked: [...new Set(unlocked.map((x) => (x === "broth" ? "forbidden" : x)).filter((x) => !RETIRED.has(x)))],
  };
}

function read(): Prefs {
  try {
    const stored = localStorage.getItem(KEY);
    const prefs = cleanPrefs(JSON.parse(stored ?? "{}"));
    // write the cleaned shape back, so a retired id doesn't outlive this visit
    if (stored !== null && stored !== JSON.stringify(prefs)) write(KEY, prefs);
    return prefs;
  } catch {
    return DEFAULT_PREFS;
  }
}

function applyTheme(prefs: Prefs) {
  const root = document.documentElement;
  root.dataset.theme = prefs.theme;
  const chrome = THEMES.find((t) => t.id === prefs.theme)?.chrome;
  if (chrome) document.querySelector('meta[name="theme-color"]')?.setAttribute("content", chrome);
}

/**
 * Theme, personality and effort, remembered locally. Changing one is a
 * preference, never a command: nothing here touches the transcript. The server (and the first
 * client render) always use the defaults so hydration matches; the saved
 * values arrive in an effect.
 */
export function usePrefs(): [Prefs, (patch: Partial<Prefs>) => void] {
  const [prefs, setPrefs] = useState<Prefs>(DEFAULT_PREFS);

  useEffect(() => {
    const saved = read();
    // a transition, so it can't interrupt a lazily loaded view that is still hydrating
    startTransition(() => setPrefs(saved));
    applyTheme(saved);
    const reset = (event: StorageEvent) => {
      if ((event.key === KEY || event.key === null) && event.newValue === null) {
        setPrefs(DEFAULT_PREFS);
        applyTheme(DEFAULT_PREFS);
      }
    };
    window.addEventListener("storage", reset);
    return () => window.removeEventListener("storage", reset);
  }, []);

  const update = useCallback((patch: Partial<Prefs>) => {
    setPrefs((current) => {
      const next = { ...current, ...patch };
      write(KEY, next);
      applyTheme(next);
      return next;
    });
  }, []);

  return [prefs, update];
}
