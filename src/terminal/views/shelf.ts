import type { GarageSummary } from "@/content/types";
import type { Release } from "@/github/facts";

/*
 * How /contraband sorts what's on offer: what you can use today first, the
 * rough stuff after, the freshest release first in each. Pure, so it can be
 * checked; the view is Contraband.tsx.
 */

export type Shelf = "ready" | "rough";

/**
 * Ready means someone could pick it up today: a stable release on GitHub
 * (or, with none, a project whose own docs call it released) and nothing in
 * its docs saying otherwise. Previews, alphas and works in progress are rough.
 */
export function shelfOf(entry: GarageSummary, stable?: Release): Shelf {
  const status = entry.meta.status;
  if (status === "alpha" || status === "wip" || status === "paused" || status === "archived") return "rough";
  if (stable) return "ready";
  return status === "stable" || status === "beta" ? "ready" : "rough";
}

/** When it last had something new: its newest release, else the date on file. */
export function freshness(entry: GarageSummary, ...releases: (Release | undefined)[]): number {
  const times = releases.filter((r): r is Release => Boolean(r)).map((r) => Date.parse(r.publishedAt));
  return times.length ? Math.max(...times) : Date.parse(String(entry.meta.date));
}
