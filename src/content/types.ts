export type GarageStatus = "stable" | "beta" | "alpha" | "wip" | "paused" | "archived";

export interface BlogMeta {
  title: string;
  description: string;
  date: string;
  tags: string[];
  draft: boolean;
  image?: string;
}

export interface GarageMeta {
  title: string;
  description: string;
  /** Omitted when the project's docs don't establish one. */
  status?: GarageStatus;
  date: string;
  tags: string[];
  draft: boolean;
  featured: boolean;
  github?: string;
  liveUrl?: string;
  actionLabel?: string;
  sourceUrl?: string;
  screenshot?: string;
  hook?: string;
  version?: string;
  tech: string[];
  accent?: string;
  accentDark?: string;
  art?: string;
}

export interface Entry<Meta> {
  slug: string;
  meta: Meta;
  /** Pre-rendered HTML of the markdown body, empty string if the post has no body. */
  html: string;
  readingTime: string;
}

export type BlogEntry = Entry<BlogMeta>;
export type GarageEntry = Entry<GarageMeta> & {
  /** Intrinsic size of `meta.screenshot`, read at build time. */
  screenshotSize?: { width: number; height: number };
  /** The screenshot as a luminance grid (scripts/ascii.mjs), one string of digits per row. */
  ascii?: string[];
};

/** Index pages need metadata, not the HTML of every article. */
export type EntrySummary<T extends Entry<unknown>> = Omit<T, "html"> & { hasBody: boolean };
export type BlogSummary = EntrySummary<BlogEntry>;
export type GarageSummary = EntrySummary<GarageEntry>;
