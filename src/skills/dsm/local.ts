import { read, write } from "../lib/storage";

/**
 * The two small things /dsm keeps outside the journal. The unsaved draft
 * lives in this tab's session storage only, so a reload or a wrong click
 * doesn't take it, and it is gone when the tab closes. "Later" remembers
 * which open notes were set aside today: ids, never words.
 */

const DRAFT = "act.dsm.draft";
export const QUIET = "act.dsm.quiet";

export function loadDraft(): string {
  try {
    return sessionStorage.getItem(DRAFT) ?? "";
  } catch {
    return "";
  }
}

export function saveDraft(text: string) {
  try {
    if (text) sessionStorage.setItem(DRAFT, text);
    else sessionStorage.removeItem(DRAFT);
  } catch {
    /* a private window without storage keeps the draft in memory only */
  }
}

const id = /^[a-f0-9-]{36}$/;

export function loadQuiet(today: number): Set<string> {
  return read(QUIET, new Set<string>(), raw => {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
    const { day, ids } = raw as { day?: unknown; ids?: unknown };
    if (day !== today || !Array.isArray(ids)) return undefined;
    return new Set(ids.filter((x): x is string => typeof x === "string" && id.test(x)).slice(0, 500));
  });
}

export function saveQuiet(today: number, ids: Set<string>) {
  write(QUIET, ids.size ? { day: today, ids: [...ids] } : undefined);
}
