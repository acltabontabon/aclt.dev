import { useMemo } from "react";
import type { Contraband } from "@/content/contraband";
import { latestPreview, latestStable, repoOf, type ProjectFacts, type Release } from "@/github/facts";
import { factsFor, useGithub } from "@/github/state";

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
export function useProjectRelease(entry: Contraband | undefined): ProjectRelease {
  const { facts } = useGithub();
  return useMemo(() => {
    const repo = repoOf(entry?.meta.github);
    const found = factsFor(facts, repo);
    return { repo, facts: found, stable: found && latestStable(found.releases), preview: found && latestPreview(found.releases) };
  }, [entry, facts]);
}

