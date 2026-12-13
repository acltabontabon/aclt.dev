// Plain-JS mirror of the content shape, used only by the Node prebuild
// script (scripts/build-content.mjs). Kept separate from src/ so the app
// bundle never has a reason to import zod — see that script for why.
import { z } from "zod";

// YAML auto-parses an unquoted `date: 2025-05-13` into a JS Date, so accept
// both that and a plain string, and normalize to "YYYY-MM-DD" either way.
const isoDate = z
  .union([z.string(), z.date()])
  .transform((value) => (typeof value === "string" ? value : value.toISOString().slice(0, 10)))
  .refine((value) => /^\d{4}-\d{2}-\d{2}$/.test(value), "date must be YYYY-MM-DD");

export const blogFrontmatter = z.object({
  title: z.string(),
  description: z.string(),
  date: isoDate,
  tags: z.array(z.string()).default([]),
  draft: z.boolean().default(false),
  image: z.string().optional(),
});

// stable = a release is confirmed · beta/alpha = explicitly labelled so ·
// wip = ongoing development is documented · paused/archived = explicitly so.
// Leave `status` out when the project's own docs don't establish one.
export const garageStatus = z.enum(["stable", "beta", "alpha", "wip", "paused", "archived"]);

export const garageFrontmatter = z.object({
  title: z.string(),
  description: z.string(),
  status: garageStatus.optional(),
  date: isoDate,
  tags: z.array(z.string()).default([]),
  draft: z.boolean().default(false),
  featured: z.boolean().default(false),
  github: z.string().url().optional(),
  liveUrl: z.string().url().optional(),
  // Overrides the label on a cover's primary action ("Explore", "Read more",
  // "Source" are derived from what the entry has, but a project can say it
  // better itself).
  actionLabel: z.string().optional(),
  // Generic repository link. `github` stays the shorthand most entries use;
  // this exists so a project hosted anywhere else doesn't need new markup —
  // the provider (and so the icon) is resolved from the URL.
  sourceUrl: z.string().url().optional(),
  screenshot: z.string().optional(),
  // The 4-10 word positioning line that carries the cover. Falls back to
  // `description` if absent, but every featured project should set one.
  hook: z.string().optional(),
  // Current release, shown as the catalogue's release slug. Plain string so
  // it can carry a prerelease suffix ("0.1.0-alpha.23").
  version: z.string().optional(),
  // Display-cased tech list for the cover footer ("Java", "Spring Boot").
  // Distinct from `tags`, which are lowercase slugs feeding /tags/:tag.
  tech: z.array(z.string()).default([]),
  // A project may bring its own restrained secondary accent (the site's
  // purple is the fallback). Two values so a dark-on-light brand colour can
  // be swapped for a legible one under prefers-color-scheme: dark.
  accent: z.string().optional(),
  accentDark: z.string().optional(),
  // Which bespoke cover artwork to render, keyed into the registry in
  // src/components/garage/covers. Unknown/absent falls back to a generic
  // composition built from the screenshot.
  art: z.string().optional(),
});

// content/profile.yml: the facts CrisGPT has beyond the Garage and the posts.
const sourceLink = z.object({ label: z.string(), command: z.string().startsWith("/") });

export const profileFile = z.object({
  experience: z
    .array(
      z.object({
        org: z.string(),
        when: z.string(),
        lines: z.array(z.string()).min(1),
        // shown from slow-cooked effort up
        detail: z.array(z.string()).default([]),
        quote: z.string().optional(),
        // slug of the post these facts come from
        source: z.string(),
      }),
    )
    .default([]),
  now: z.string().default(""),
  topics: z
    .array(
      z.object({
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

export const schemaFor = {
  blog: blogFrontmatter,
  garage: garageFrontmatter,
};
