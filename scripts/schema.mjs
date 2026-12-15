// The shape of everything under content/, checked at build time by
// scripts/build-content.mjs. Node only: zod never reaches the client bundle.
import { z } from "zod";

// YAML reads an unquoted `date: 2025-05-13` as a Date, so accept both and
// normalise to "YYYY-MM-DD".
const isoDate = z
  .union([z.string(), z.date()])
  .transform((value) => (typeof value === "string" ? value : value.toISOString().slice(0, 10)))
  .refine((value) => /^\d{4}-\d{2}-\d{2}$/.test(value), "date must be YYYY-MM-DD");

// Project actions become navigable links in the static HTML.
const projectLink = z.url({ protocol: /^https$/ }).refine((s) => {
  const url = new URL(s);
  return !url.username && !url.password;
}, "Project links must not contain credentials");

// stable = a release is confirmed · beta/alpha = explicitly labelled so ·
// wip = ongoing development is documented · paused/archived = explicitly so.
// Leave `status` out when the project's own docs don't establish one.
export const contrabandStatus = z.enum(["stable", "beta", "alpha", "wip", "paused", "archived"]);

/** One picture of the software, as it really looks: a screenshot from its own repository. */
const contrabandShot = z.strictObject({
  /** prepared by scripts/shots.mjs, which also writes the `.sm.webp` beside it */
  src: z
    .string()
    .regex(
      /^\/images\/contraband\/[a-z0-9-]+\/[a-z0-9-]+\.webp$/,
      "src must be /images/contraband/<slug>/<name>.webp",
    ),
  /** what is on screen, for someone who can't see it */
  alt: z.string().min(12),
  /** a word or two for the gallery ("Findings") */
  label: z.string().max(24),
});

/** content/contraband/*.md: frontmatter only, one file per free thing. */
export const contrabandEntry = z.strictObject({
  title: z.string(),
  /** What it does, in one plain line: what the index says about it (fits one row on a desktop). */
  line: z.string().max(64),
  /** One or two sentences for its own page. Not the line again. */
  description: z.string(),
  /** Its own tagline, in its own voice (the command menu and /about use it). */
  hook: z.string().optional(),
  status: contrabandStatus.optional(),
  date: isoDate,
  draft: z.boolean().default(false),
  /** The one piece selected when /contraband opens, whatever its release date. */
  featured: z.boolean().default(false),
  /** Where it runs, as its own docs say ("macOS, Windows"). */
  platform: z.string().optional(),
  // No `version`: releases are read from GitHub (scripts/github.mjs and
  // src/github/), never typed by hand.
  github: projectLink.optional(),
  /** A repository somewhere other than GitHub. */
  sourceUrl: projectLink.optional(),
  /** Its own website. */
  liveUrl: projectLink.optional(),
  /** Where the primary action goes when it isn't the website (the web app itself). */
  actionUrl: projectLink.optional(),
  /** What the primary action says, true to where it goes ("Get the app", "Open the app"). */
  actionLabel: z.string().optional(),
  /** Real screenshots, the first one leading. */
  shots: z.array(contrabandShot).default([]),
  /** A library with nothing to screenshot: a usage example quoted from its README. */
  sample: z.strictObject({ lang: z.string(), code: z.string() }).optional(),
  /** The page's social image, when it has one made for that; else the first shot. */
  socialImage: z.string().startsWith("/").optional(),
  /** Display-cased for the project’s “Built with” list ("Spring Boot"). */
  tech: z.array(z.string()).default([]),
  /** The project's own accent, legible on a dark background. */
  accentDark: z.string().optional(),
});

// content/profile.yml: what CrisGPT knows beyond /contraband.
const sourceLink = z.strictObject({ label: z.string(), command: z.string().startsWith("/") });

export const profileFile = z.strictObject({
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
