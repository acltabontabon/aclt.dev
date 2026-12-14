import profileJson from "../../generated/profile.json";
import { contraband, type Contraband } from "@/content/contraband";
import { repoKey, repoOf } from "@/github/facts";

// Structured retrieval over what the build generated. Nothing here writes
// copy: views decide how much to show, this only finds things.

interface TopicEntry {
  id: string;
  title: string;
  match: string[];
  lines: string[];
  quote?: string;
  quoteBy?: string;
  sources: { label: string; command: string }[];
}

export interface Profile {
  now: string;
  topics: TopicEntry[];
}

export const profile = profileJson as Profile;

export const projects: Contraband[] = contraband;

/** What /contraband offers that lives on GitHub, with the repository names. */
export const REPOS = projects
  .map((entry) => ({ entry, repo: repoOf(entry.meta.github) }))
  .filter((p): p is { entry: Contraband; repo: string } => Boolean(p.repo));

export const REPO_NAMES = REPOS.map((p) => p.repo);

export function projectOf(repo: string): Contraband | undefined {
  return REPOS.find((p) => repoKey(p.repo) === repoKey(repo))?.entry;
}

export function project(slug: string | undefined): Contraband | undefined {
  return projects.find((p) => p.slug === slug);
}

const squash = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, "");

/** "draft canvas", "Draft-Canvas", "openwealth" → a project slug. */
export function matchProject(text: string): Contraband | undefined {
  const key = squash(text);
  if (!key) return undefined;
  return (
    projects.find((p) => squash(p.slug) === key || squash(p.meta.title) === key) ??
    projects.find((p) => key.length >= 3 && (squash(p.slug).startsWith(key) || squash(p.meta.title).startsWith(key)))
  );
}

export interface TechUse {
  name: string;
  projects: Contraband[];
}

/** Every technology the contraband is made of, with what uses it. */
export function stack(): TechUse[] {
  const uses = new Map<string, Contraband[]>();
  for (const entry of projects) {
    for (const tech of entry.meta.tech) {
      uses.set(tech, [...(uses.get(tech) ?? []), entry]);
    }
  }
  return [...uses.entries()]
    .map(([name, list]) => ({ name, projects: list }))
    .sort((a, b) => b.projects.length - a.projects.length || a.name.localeCompare(b.name));
}

export function matchTech(text: string): TechUse | undefined {
  const key = squash(text);
  if (!key) return undefined;
  const all = stack();
  return all.find((t) => squash(t.name) === key) ?? all.find((t) => key.length >= 2 && squash(t.name).startsWith(key));
}

/** Labelled as unfinished in its own curated status. Release facts come from GitHub. */
export function inProgress(entry: Contraband): boolean {
  const { status } = entry.meta;
  return status === "wip" || status === "alpha" || status === "beta";
}

/** "github.com/acltabontabon/habi" from a full URL. */
export function shortUrl(url: string): string {
  return url.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");
}
