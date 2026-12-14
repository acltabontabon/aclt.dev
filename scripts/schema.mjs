// The shape of everything under content/, checked at build time by
// scripts/build-content.mjs. Node only: zod never reaches the client bundle.
import { z } from "zod";

// YAML reads an unquoted `date: 2025-05-13` as a Date, so accept both and
// normalise to "YYYY-MM-DD".
const isoDate = z
  .union([z.string(), z.date()])
  .transform((value) => (typeof value === "string" ? value : value.toISOString().slice(0, 10)))
  .refine((value) => /^\d{4}-\d{2}-\d{2}$/.test(value), "date must be YYYY-MM-DD");

// stable = a release is confirmed · beta/alpha = explicitly labelled so ·
// wip = ongoing development is documented · paused/archived = explicitly so.
// Leave `status` out when the project's own docs don't establish one.
export const contrabandStatus = z.enum(["stable", "beta", "alpha", "wip", "paused", "archived"]);

/** content/contraband/*.md: frontmatter only, one file per free thing. */
export const contrabandEntry = z.strictObject({
  title: z.string(),
  /** One sentence: what it is. */
  description: z.string(),
  /** The short line under it: why someone would want it. */
  hook: z.string().optional(),
  status: contrabandStatus.optional(),
  date: isoDate,
  draft: z.boolean().default(false),
  // No `version`: releases are read from GitHub (scripts/github.mjs and
  // src/github/), never typed by hand.
  github: z.url().optional(),
  /** A repository somewhere other than GitHub. */
  sourceUrl: z.url().optional(),
  liveUrl: z.url().optional(),
  /** What the primary link says, when "get it" isn't right. */
  actionLabel: z.string().optional(),
  /** A site path under public/, also the page's social image. */
  screenshot: z.string().startsWith("/").optional(),
  /** Display-cased, for /stack and the cards ("Spring Boot"). */
  tech: z.array(z.string()).default([]),
  /** The project's own accent, legible on a dark background. */
  accentDark: z.string().optional(),
});

// content/profile.yml: what CrisGPT knows beyond /contraband.
const sourceLink = z.strictObject({ label: z.string(), command: z.string().startsWith("/") });

export const profileFile = z.strictObject({
  now: z.string().default(""),
  topics: z
    .array(
      z.strictObject({
        id: z.string(),
        title: z.string(),
        match: z.array(z.string()).min(1),
        lines: z.array(z.string()).min(1),
        quote: z.string().optional(),
        quoteBy: z.string().optional(),
        sources: z.array(sourceLink).default([]),
      }),
    )
    .default([]),
});
