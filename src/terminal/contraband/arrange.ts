import type { CSSProperties } from "react";
import { statusLabel, type Contraband } from "@/content/contraband";
import {
  latestPreview,
  latestStable,
  repoKey,
  repoOf,
  type Facts,
  type ProjectFacts,
  type Release,
} from "@/github/facts";

/*
 * How /contraband arranges what's on offer. GitHub's releases and the
 * projects' own docs decide which shelf each piece stands on, the freshest
 * release first on each; curation decides only which one is selected when
 * the page opens (`featured`). Pure, so it can be checked; the view is
 * Catalogue.tsx.
 */

export type Shelf = "ready" | "rough" | "archived";

export const SHELVES: { id: Shelf; label: string }[] = [
  { id: "ready", label: "Ready when you are" },
  { id: "rough", label: "Rough edges" },
  { id: "archived", label: "The archives" },
];

/**
 * Ready means someone could pick it up today: a stable release on GitHub
 * (or, with none, a project whose own docs call it released) and nothing in
 * its docs saying otherwise. Archived means it says so, in its docs or on
 * GitHub; never because it has been quiet. The rest is rough.
 */
export function shelfOf(entry: Contraband, stable?: Release, archivedOnGithub = false): Shelf {
  const status = entry.meta.status;
  if (status === "archived" || archivedOnGithub) return "archived";
  if (status === "alpha" || status === "wip" || status === "paused") return "rough";
  if (stable) return "ready";
  return status === "stable" || status === "beta" ? "ready" : "rough";
}

/** When it last had something new: its newest release, else the date on file. */
export function freshness(entry: Contraband, ...releases: (Release | undefined)[]): number {
  const times = releases.filter((r): r is Release => Boolean(r)).map((r) => Date.parse(r.publishedAt));
  return times.length ? Math.max(...times) : Date.parse(String(entry.meta.date));
}

export interface Piece {
  entry: Contraband;
  shelf: Shelf;
  repo?: string;
  facts?: ProjectFacts;
  stable?: Release;
  preview?: Release;
  /** The release this piece is shown with: a preview on the rough shelf, else the stable one. */
  shown?: Release;
  license?: string;
}

export function pieceOf(entry: Contraband, facts: Facts): Piece {
  const repo = repoOf(entry.meta.github);
  const found = repo ? facts.repos[repoKey(repo)] : undefined;
  const stable = found && latestStable(found.releases);
  const preview = found && latestPreview(found.releases);
  const shelf = shelfOf(entry, stable, found?.repo?.archived);
  return {
    entry,
    shelf,
    repo,
    facts: found,
    stable,
    preview,
    shown: shelf === "rough" ? (preview ?? stable) : (stable ?? preview),
    license: found?.repo?.license,
  };
}

export interface Arrangement {
  /** Shelf by shelf, freshest first; empty shelves left out. */
  shelves: { id: Shelf; label: string; pieces: Piece[] }[];
  /** Every piece in reading order. */
  all: Piece[];
  /** Selected when the page opens: the curated pick, else the first piece. */
  initial: Piece | undefined;
}

export function arrange(entries: Contraband[], facts: Facts): Arrangement {
  const pieces = entries
    .map((entry) => pieceOf(entry, facts))
    .sort((a, b) => freshness(b.entry, b.stable, b.preview) - freshness(a.entry, a.stable, a.preview));
  const shelves = SHELVES.map((shelf) => ({
    ...shelf,
    pieces: pieces.filter((p) => p.shelf === shelf.id),
  })).filter((shelf) => shelf.pieces.length > 0);
  const all = shelves.flatMap((shelf) => shelf.pieces);
  return {
    shelves,
    all,
    initial: all.find((p) => p.entry.meta.featured && p.shelf !== "archived") ?? all[0],
  };
}

/** What condition it's in, from its release and its own docs: never guessed from a version number. */
export function condition(piece: Piece): string {
  const { entry, shelf, shown } = piece;
  if (shelf === "archived") return "Archived";
  if (shelf === "ready") return "Released";
  const status = entry.meta.status;
  if (status && status !== "stable") return statusLabel[status];
  return shown?.prerelease ? "Preview" : "Unreleased";
}

/** The custom properties a piece paints its small details with. */
export function accentOf(entry: Contraband): CSSProperties {
  return { "--accent-project": entry.meta.accentDark ?? "var(--accent)" } as CSSProperties;
}

/**
 * What a row says about where a piece is: its version when it's released, the
 * state it's in otherwise. Each fact is said once: the preview gives the date.
 */
export function standing(piece: Piece): string {
  if (piece.shelf === "ready") return piece.shown?.version ?? "released";
  return condition(piece).toLowerCase();
}

/**
 * Every piece's latest release on one line, oldest to newest, as shares of
 * the span between them (the line's ends are releases, never today, so it
 * renders the same wherever it's prerendered). Pieces with nothing released
 * aren't on it.
 */
export function releaseLine(pieces: readonly Piece[]): { slug: string; at: number; time: number }[] {
  const dated = pieces.flatMap((p) => {
    const t = p.shown ? Date.parse(p.shown.publishedAt) : NaN;
    return Number.isFinite(t) ? [{ slug: p.entry.slug, time: t }] : [];
  });
  if (!dated.length) return [];
  const first = Math.min(...dated.map((d) => d.time));
  const last = Math.max(...dated.map((d) => d.time));
  return dated.map((d) => ({ ...d, at: last === first ? 1 : (d.time - first) / (last - first) }));
}
