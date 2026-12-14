import entries from "../../generated/contraband.json";

/**
 * What /contraband offers, as content/contraband/*.md says (validated and
 * written to generated/ by scripts/build-content.mjs). Identity lives here;
 * release facts come from GitHub (src/github/).
 */

export type ContrabandStatus = "stable" | "beta" | "alpha" | "wip" | "paused" | "archived";

export interface ContrabandShot {
  /** The large picture (at most 2000 px wide) and the small one beside it (720 px). */
  src: string;
  small: string;
  alt: string;
  label: string;
  width: number;
  height: number;
  /** The colour of the screenshot's own edge (it fills the frame around it), and whether it is a light surface. */
  mat: string;
  tone: "light" | "dark";
}

export interface Contraband {
  slug: string;
  meta: {
    title: string;
    /** What it does, in one plain line. */
    line: string;
    description: string;
    hook?: string;
    /** Omitted when the project's docs don't establish one. */
    status?: ContrabandStatus;
    date: string;
    featured: boolean;
    platform?: string;
    github?: string;
    sourceUrl?: string;
    liveUrl?: string;
    actionUrl?: string;
    actionLabel?: string;
    sample?: { lang: string; code: string };
    socialImage?: string;
    tech: string[];
    accentDark?: string;
  };
  /** Real screenshots, the first one leading (scripts/build-content.mjs adds sizes and mats). */
  shots: ContrabandShot[];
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

const providerName: Record<SourceProvider, string> = {
  github: "GitHub",
  gitlab: "GitLab",
  generic: "Source",
};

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

export interface Link {
  href: string;
  label: string;
}

/**
 * Where a thing's links point. One primary action, named for what is really
 * at the other end (the web app, the site that has the download, or the
 * repository), then its site and its source, each only when it isn't already
 * where the primary goes.
 */
export function actionsFor({ meta }: Contraband): {
  primary: Link | undefined;
  site: Link | undefined;
  source: Link | undefined;
} {
  const sourceHref = meta.sourceUrl ?? meta.github;
  const provider = sourceHref ? providerName[providerOf(sourceHref)] : undefined;
  const primaryHref = meta.actionUrl ?? meta.liveUrl ?? sourceHref;
  const primary = primaryHref
    ? {
        href: primaryHref,
        label:
          meta.actionLabel ??
          (primaryHref === meta.liveUrl
            ? "Visit the site"
            : provider === "Source"
              ? "Get the source"
              : `View on ${provider}`),
      }
    : undefined;
  const site =
    meta.liveUrl && meta.liveUrl !== primaryHref ? { href: meta.liveUrl, label: "Website" } : undefined;
  const source =
    sourceHref && sourceHref !== primaryHref
      ? { href: sourceHref, label: provider === "Source" ? "Source" : `Source on ${provider}` }
      : undefined;
  return { primary, site, source };
}
