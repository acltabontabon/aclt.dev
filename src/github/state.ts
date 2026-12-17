import { createContext, useContext, useEffect, useState } from "react";
import snapshotJson from "../../generated/github.json";
import { read } from "@/skills/lib/storage";
import { parseFacts, repoKey, type Facts, type Release } from "./facts";
/**
 * The one place the site gets GitHub facts from. Every view that shows a
 * version, a release or a licence reads them here, so they always agree.
 *
 * Three layers, newest wins per repository:
 *   1. the build's snapshot (generated/github.json): what prerendered pages show
 *   2. the browser's copy (`act.github`), kept FRESH_FOR hours
 *   3. GitHub itself, asked once per visit at most, only when that copy is old
 *      and only once something on screen needs the facts
 * If GitHub can't be reached, whatever was known before stays on screen,
 * labelled with when it was last checked.
 */

export const SNAPSHOT: Facts = parseFacts(snapshotJson);
export const STORAGE_KEY = "act.github";

export interface GithubState {
  facts: Facts;
  /** A request to GitHub is in flight right now. */
  syncing: boolean;
  /** The last attempt could not read everything. */
  failed: boolean;
  /** Repositories whose newest release appeared during this visit. */
  arrived: string[];
}

export interface GithubApi extends GithubState {
  want: () => void;
}

export interface Stored {
  facts: Facts;
  blockedUntil?: number;
}

export const INITIAL: GithubState = { facts: SNAPSHOT, syncing: false, failed: false, arrived: [] };
export const GithubContext = createContext<GithubApi>({ ...INITIAL, want: () => {} });

export function readStored(): Stored {
  return read<Stored>(STORAGE_KEY, { facts: { fetchedAt: null, repos: {} } }, (raw) => {
    if (typeof raw !== "object" || raw === null) return undefined;
    const value = raw as { facts?: unknown; blockedUntil?: unknown };
    return {
      facts: parseFacts(value.facts),
      blockedUntil: typeof value.blockedUntil === "number" && Number.isFinite(value.blockedUntil) ? value.blockedUntil : undefined,
    };
  });
}

/** The newest release of each repository, to notice what is new. */
export function newest(facts: Facts): Map<string, string> {
  return new Map(Object.entries(facts.repos).map(([key, entry]) => [key, entry.releases[0]?.tag ?? ""]));
}

/** GitHub facts for a view. Asking is what starts a refresh, if one is due. */
export function useGithub(): GithubApi {
  const api = useContext(GithubContext);
  const { want } = api;
  useEffect(() => want(), [want]);
  return api;
}

/** Facts for one repository, by its GitHub URL's "owner/name". */
export function factsFor(facts: Facts, repo: string | undefined) {
  return repo ? facts.repos[repoKey(repo)] : undefined;
}

/** "none": the release has no notes. "failed": they couldn't be downloaded (opening them again tries again). */
type NotesState = { state: "loading" } | { state: "ready"; text: string } | { state: "none" } | { state: "failed" };

let notesFile: Promise<Record<string, Record<string, string>>> | undefined;

/**
 * A release's notes: already at hand when GitHub was read in this browser,
 * otherwise from the build's copy, which is only downloaded when someone
 * opens a release's notes.
 */
export function useNotes(repo: string, release: Release | undefined, active: boolean): NotesState {
  const [loaded, setLoaded] = useState<NotesState>({ state: "loading" });
  const tag = release?.tag;
  const inline = release?.notes;
  useEffect(() => {
    if (!active || inline || !tag) return;
    let live = true;
    // a failed download is forgotten, so opening the notes again tries again
    notesFile ??= import("../../generated/github-notes.json").then(
      (m) => m.default as Record<string, Record<string, string>>,
      (error: unknown) => {
        notesFile = undefined;
        throw error;
      },
    );
    notesFile
      .then((all) => {
        const text = all[repoKey(repo)]?.[tag];
        if (live) setLoaded(typeof text === "string" && text.trim() ? { state: "ready", text } : { state: "none" });
      })
      .catch(() => live && setLoaded({ state: "failed" }));
    return () => {
      live = false;
    };
  }, [active, inline, repo, tag]);
  if (!release) return { state: "none" };
  if (inline) return { state: "ready", text: inline };
  return loaded;
}
