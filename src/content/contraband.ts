import entries from "../../generated/contraband.json";

/**
 * What /contraband offers, as content/contraband/*.md says (validated and
 * written to generated/ by scripts/build-content.mjs). Identity lives here;
 * release facts come from GitHub (src/github/).
 */

export type ContrabandStatus = "stable" | "beta" | "alpha" | "wip" | "paused" | "archived";

export interface Contraband {
  slug: string;
  meta: {
    title: string;
    description: string;
    hook?: string;
    /** Omitted when the project's docs don't establish one. */
    status?: ContrabandStatus;
    date: string;
    github?: string;
    sourceUrl?: string;
    liveUrl?: string;
    actionLabel?: string;
    screenshot?: string;
    tech: string[];
    accentDark?: string;
  };
  /** Intrinsic size of `meta.screenshot`, read at build time. */
  screenshotSize?: { width: number; height: number };
  /** The screenshot as a luminance grid (scripts/ascii.mjs), one string of digits per row. */
  ascii?: string[];
}

/** Every free thing, newest first. */
export const contraband = entries as Contraband[];

/**
 * Plain labels for a project's availability. Each should be backed by the
 * project's own release notes or documentation, not guessed from a version.
 */
export const statusLabel: Record<ContrabandStatus, string> = {
  stable: "Released",
  beta: "Beta",
  alpha: "Alpha",
  wip: "In development",
  paused: "Paused",
  archived: "Archived",
};

type SourceProvider = "github" | "gitlab" | "generic";

const providerName: Record<SourceProvider, string> = { github: "GitHub", gitlab: "GitLab", generic: "Source" };

/** Derived from the URL so a project never has to declare its own host. */
function providerOf(url: string): SourceProvider {
  try {
    const host = new URL(url).hostname.replace(/^www\./, "");
    if (host === "github.com") return "github";
    if (host === "gitlab.com") return "gitlab";
  } catch {
    // a malformed URL is just a source
  }
  return "generic";
}

/**
 * Where a thing's two links point: the primary is the live product if there
 * is one, else the repository; the source link is offered only when it isn't
 * already where the primary goes.
 */
export function actionsFor({ meta }: Contraband): {
  primary: { href: string; label: string } | undefined;
  /** `label` is fuller phrasing for screen readers and contains `name`. */
  source: { href: string; name: string; label: string } | undefined;
} {
  const sourceHref = meta.sourceUrl ?? meta.github;
  const primary = meta.liveUrl
    ? { href: meta.liveUrl, label: meta.actionLabel ?? "get it" }
    : sourceHref
      ? {
          href: sourceHref,
          label:
            meta.actionLabel ?? (providerOf(sourceHref) === "generic" ? "get the source" : `get it on ${providerName[providerOf(sourceHref)]}`),
        }
      : undefined;
  if (!sourceHref || sourceHref === primary?.href) return { primary, source: undefined };
  const name = providerName[providerOf(sourceHref)];
  return { primary, source: { href: sourceHref, name, label: `${meta.title} on ${name}` } };
}
