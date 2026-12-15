import { startTransition, useCallback, useEffect, useState } from "react";
import { write } from "@/skills/lib/storage";
import { DEFAULT_EFFORT, EFFORTS } from "./flavor/efforts";
import { DEFAULT_MODEL, MODELS } from "./flavor/models";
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

function read(): Prefs {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Prefs>;
    return {
      theme: THEMES.some((t) => t.id === saved.theme) ? saved.theme! : DEFAULT_PREFS.theme,
      model: MODELS.some((m) => m.id === saved.model) ? saved.model! : DEFAULT_PREFS.model,
      effort: EFFORTS.some((e) => e.id === saved.effort) ? saved.effort! : DEFAULT_PREFS.effort,
      unlocked: Array.isArray(saved.unlocked) ? saved.unlocked.filter((x) => typeof x === "string") : [],
    };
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
 * Theme, model and effort, remembered locally. The server (and the first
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
