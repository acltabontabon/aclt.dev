import type { Entry, Kind } from "./journal";
import { isRecord, read, write } from "../lib/storage";
import { backup, restore } from "./store";

/**
 * The small things /dsm keeps outside the journal. Words that aren't in it
 * yet (the line being written, an entry being reworded, one that couldn't be
 * saved) live in this tab's session storage only, so a reload, another view
 * or a wrong click doesn't take them, and they are gone when the tab closes.
 * "Later" remembers which open notes were set aside today: ids, never words.
 */

const DRAFT = "act.dsm.draft";
export const QUIET = "act.dsm.quiet";

// Old drafts are plain text. A tagged envelope keeps the selected kind across reloads.
const PREFIX = "\u0000dsm:";
export function loadDraft(): { text: string; chosen: Kind | null } {
  try {
    const raw = sessionStorage.getItem(DRAFT) ?? "";
    for (const chosen of ["done", "next", "blocked"] as const) {
      const prefix = PREFIX + chosen + ":";
      if (raw.startsWith(prefix)) return { text: raw.slice(prefix.length), chosen };
    }
    return { text: raw, chosen: null };
  } catch {
    return { text: "", chosen: null };
  }
}

export function saveDraft(text: string, chosen: Kind | null) {
  try {
    // a mark chosen before anything is written is kept too, so a reload doesn't quietly switch it back
    if (text || chosen) sessionStorage.setItem(DRAFT, chosen ? PREFIX + chosen + ":" + text : text);
    else sessionStorage.removeItem(DRAFT);
  } catch {
    /* a private window without storage keeps the draft in memory only */
  }
}

function keepForTab(key: string, value: string | null) {
  try {
    if (value === null) sessionStorage.removeItem(key);
    else sessionStorage.setItem(key, value);
  } catch {
    /* kept in memory only */
  }
}

/** An entry being reworded: the words so far, the words it had when that began, and the page it began on. */
export interface Rewrite {
  text: string;
  was: string;
  on: "today" | "archive";
}
const REWRITES = "act.dsm.rewrites";
/** The same entry can stand on several days' pages; it is being reworded on one. */
export const rewriteKey = (id: string, day: number) => `${id}@${day}`;

export function loadRewrites(): Record<string, Rewrite> {
  try {
    const raw: unknown = JSON.parse(sessionStorage.getItem(REWRITES) ?? "{}");
    if (!isRecord(raw)) return {};
    return Object.fromEntries(Object.entries(raw).filter((kept): kept is [string, Rewrite] => {
      const r = kept[1];
      return isRecord(r) && typeof r.text === "string" && typeof r.was === "string" && (r.on === "today" || r.on === "archive");
    }));
  } catch {
    return {};
  }
}

export function saveRewrites(rewrites: Record<string, Rewrite>) {
  keepForTab(REWRITES, Object.keys(rewrites).length ? JSON.stringify(rewrites) : null);
}

/** Entries the journal wouldn't take (storage full or off), waiting to be tried again. */
const UNSAVED = "act.dsm.unsaved";
export function loadUnsaved(): Entry[] {
  try {
    return restore(sessionStorage.getItem(UNSAVED) ?? "") ?? [];
  } catch {
    return [];
  }
}

export function saveUnsaved(entries: Entry[]) {
  keepForTab(UNSAVED, entries.length ? backup(entries) : null);
}

/**
 * Asks the browser not to clear the journal by itself when space runs low.
 * Firefox puts that question to the person, out of nowhere, so it isn't asked
 * there; the others decide quietly.
 */
export function askToKeep() {
  if (/firefox/i.test(navigator.userAgent)) return;
  navigator.storage?.persist?.().catch(() => {});
}

/** Whether this browser may delete a site's storage after a week without a visit (WebKit does, unless it agreed not to). */
export async function mayForget(): Promise<boolean> {
  if (!navigator.vendor?.startsWith("Apple") || (navigator as { standalone?: boolean }).standalone) return false;
  try {
    return !(await navigator.storage?.persisted?.());
  } catch {
    return true;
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
