import { useMemo } from "react";
import type { GarageSummary } from "@/content/types";
import { latestPreview, latestStable, repoKey, repoOf, type ProjectFacts, type Release } from "@/github/facts";
import { factsFor, useGithub } from "@/github/state";
import { useNow } from "@/skills/hooks";

/** "12 Dec 2026", the same on the server and in every browser. */
export function day(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}

export function ago(ms: number): string {
  const minutes = Math.round(ms / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  return `${days} day${days === 1 ? "" : "s"} ago`;
}

export interface ProjectRelease {
  repo?: string;
  facts?: ProjectFacts;
  stable?: Release;
  preview?: Release;
}

/** What GitHub says about one thing in /contraband, from the shared provider. */
export function useProjectRelease(entry: GarageSummary | undefined): ProjectRelease {
  const { facts } = useGithub();
  return useMemo(() => {
    const repo = repoOf(entry?.meta.github);
    const found = factsFor(facts, repo);
    return { repo, facts: found, stable: found && latestStable(found.releases), preview: found && latestPreview(found.releases) };
  }, [entry, facts]);
}

/** How old the facts for these repos are, in one plain sentence. */
export function useProvenance(repos: string[]): { syncing: boolean; text: string } {
  const { facts, syncing, failed } = useGithub();
  const now = useNow(60_000);
  const checked = repos
    .map((repo) => facts.repos[repoKey(repo)]?.checkedAt)
    .filter((at): at is string => Boolean(at))
    .map((at) => Date.parse(at));
  const oldest = checked.length ? Math.min(...checked) : undefined;
  if (syncing) return { syncing, text: "Release facts via GitHub, checking now." };
  if (oldest === undefined) return { syncing, text: "No release information from GitHub yet." };
  const when = now === null ? `as of ${day(new Date(oldest).toISOString())}` : `checked ${ago(now - oldest)}`;
  return { syncing, text: failed ? `Release facts via GitHub, which didn't answer just now; ${when}.` : `Release facts via GitHub, ${when}.` };
}
