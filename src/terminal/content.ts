import profileJson from "../../generated/profile.json";
import { allTaggedEntries, blogEntries, garageEntries } from "@/content/loader";
import type { BlogSummary, GarageSummary } from "@/content/types";
import { repoKey, repoOf } from "@/github/facts";

// Structured retrieval over what the build generated. Nothing here writes
// copy: views decide how much to show, this only finds things.

export interface ExperienceEntry {
  org: string;
  when: string;
  lines: string[];
  detail: string[];
  quote?: string;
  source: string;
}

export interface TopicEntry {
  id: string;
  title: string;
  match: string[];
  lines: string[];
  quote?: string;
  quoteBy?: string;
  sources: { label: string; command: string }[];
}

export interface Profile {
  experience: ExperienceEntry[];
  now: string;
  topics: TopicEntry[];
}

export const profile = profileJson as Profile;

export const projects: GarageSummary[] = garageEntries;
export const posts: BlogSummary[] = blogEntries;

/** What /contraband offers that lives on GitHub, with the repository names. */
export const REPOS = projects
  .map((entry) => ({ entry, repo: repoOf(entry.meta.github) }))
  .filter((p): p is { entry: GarageSummary; repo: string } => Boolean(p.repo));

export const REPO_NAMES = REPOS.map((p) => p.repo);

export function projectOf(repo: string): GarageSummary | undefined {
  return REPOS.find((p) => repoKey(p.repo) === repoKey(repo))?.entry;
}

export function project(slug: string | undefined): GarageSummary | undefined {
  return projects.find((p) => p.slug === slug);
}

export function post(slug: string | undefined): BlogSummary | undefined {
  return posts.find((p) => p.slug === slug);
}

const squash = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, "");

/** "draft canvas", "Draft-Canvas", "openwealth" → a project slug. */
export function matchProject(text: string): GarageSummary | undefined {
  const key = squash(text);
  if (!key) return undefined;
  return (
    projects.find((p) => squash(p.slug) === key || squash(p.meta.title) === key) ??
    projects.find((p) => key.length >= 3 && (squash(p.slug).startsWith(key) || squash(p.meta.title).startsWith(key)))
  );
}

export function matchPost(text: string): BlogSummary | undefined {
  const key = squash(text);
  if (!key) return undefined;
  return (
    posts.find((p) => squash(p.slug) === key || squash(p.meta.title) === key) ??
    posts.find((p) => key.length >= 4 && (squash(p.slug).includes(key) || squash(p.meta.title).includes(key)))
  );
}

/** Note numbers count up from the oldest post, as the old Writing index did. */
export function noteNumber(slug: string): number {
  return posts.length - posts.findIndex((p) => p.slug === slug);
}

export interface TechUse {
  name: string;
  projects: GarageSummary[];
}

/** Every technology the contraband is made of, with what uses it. */
export function stack(): TechUse[] {
  const uses = new Map<string, GarageSummary[]>();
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
export function inProgress(entry: GarageSummary): boolean {
  const { status } = entry.meta;
  return status === "wip" || status === "alpha" || status === "beta";
}

export function tagCounts(): { tag: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const entry of allTaggedEntries()) {
    for (const tag of entry.tags) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
}

/** "github.com/acltabontabon/habi" from a full URL. */
export function shortUrl(url: string): string {
  return url.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");
}
