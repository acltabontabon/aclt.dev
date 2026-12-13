// Prebuild step: reads content/{blog,garage}/*.md, validates
// frontmatter, and renders each body to HTML once — writing the result as
// plain JSON under generated/. The app (src/content/loader.ts) only ever
// reads that JSON, so none of gray-matter/zod/unified/remark/rehype/shiki
// end up in the client bundle. Run before `vite-react-ssg build` (and
// before `vite` in dev) — see package.json.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import matter from "gray-matter";
import { profileFile, schemaFor } from "./schema.mjs";
import { screenshotGrid } from "./ascii.mjs";
import { intrinsicSize, renderMarkdown } from "./markdown.mjs";
import { resolveVersion } from "./releases.mjs";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const CONTENT_DIR = path.join(ROOT, "content");
const OUT_DIR = path.join(ROOT, "generated");

function readingTime(text) {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  if (words < 360) return "1 min read";
  return `${Math.floor(words / 180)} min read`;
}

/**
 * A post's body as plain paragraphs, for the terminal's grep-style search.
 * Kept out of the index the app loads eagerly: fetched on the first question
 * the resolver can't place.
 */
function plainParagraphs(markdown) {
  return markdown
    .replace(/```[\s\S]*?```/g, "")
    .split(/\n\s*\n/)
    .map((block) =>
      block
        .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
        .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
        .replace(/^\s*(?:>+|#{1,6}|[-*]|\d+\.)\s?/gm, "")
        .replace(/[*_`]+/g, "")
        .replace(/\s+/g, " ")
        .trim(),
    )
    .filter((text) => text && !/^-{3,}$/.test(text));
}

const searchIndex = [];

async function buildType(type) {
  const schema = schemaFor[type];
  const dir = path.join(CONTENT_DIR, type);
  const outDir = path.join(OUT_DIR, type);
  fs.mkdirSync(outDir, { recursive: true });

  const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith(".md")) : [];
  let count = 0;
  const summaries = [];

  for (const file of files) {
    const slug = file.replace(/\.md$/, "");
    const raw = fs.readFileSync(path.join(dir, file), "utf-8");
    const { data, content } = matter(raw);

    const result = schema.safeParse(data);
    if (!result.success) {
      throw new Error(`Invalid frontmatter in content/${type}/${file}: ${result.error.message}`);
    }
    const meta = result.data;
    if (meta.draft) continue;
    // a garage project's version follows its latest GitHub release (see releases.mjs)
    if (type === "garage") meta.version = await resolveVersion(meta);

    const html = content.trim() ? await renderMarkdown(content) : "";
    const entry = { slug, meta, html, readingTime: readingTime(content) };
    // Pages that show a garage screenshot outside the markdown body reserve
    // its box from these, so it never shifts the layout as it loads.
    if (meta.screenshot) {
      const size = intrinsicSize(meta.screenshot);
      if (size) entry.screenshotSize = size;
      // The terminal shows this while the real image loads (see scripts/ascii.mjs).
      entry.ascii = await screenshotGrid(meta.screenshot);
    }
    if (type === "blog") {
      searchIndex.push({ slug, title: meta.title, paragraphs: plainParagraphs(content) });
    }
    fs.writeFileSync(path.join(outDir, `${slug}.json`), JSON.stringify(entry));
    const { html: body, ...summary } = entry;
    summaries.push({ ...summary, hasBody: body.length > 0 });
    count++;
  }

  // Keep article bodies out of the eagerly imported index used by the home,
  // lists and tag pages. Detail routes load just the entry they need.
  fs.writeFileSync(path.join(OUT_DIR, `${type}-index.json`), JSON.stringify(summaries));
  console.log(`Built ${count} ${type} entries`);
}

function buildProfile() {
  const file = path.join(CONTENT_DIR, "profile.yml");
  // gray-matter is already here for frontmatter; a profile is just frontmatter with no body.
  const { data } = matter(`---\n${fs.readFileSync(file, "utf-8")}\n---\n`);
  const result = profileFile.safeParse(data);
  if (!result.success) throw new Error(`Invalid content/profile.yml: ${result.error.message}`);
  fs.writeFileSync(path.join(OUT_DIR, "profile.json"), JSON.stringify(result.data));
  console.log(`Built profile (${result.data.experience.length} experience, ${result.data.topics.length} topics)`);
}

fs.rmSync(OUT_DIR, { recursive: true, force: true });
for (const type of Object.keys(schemaFor)) {
  await buildType(type);
}
buildProfile();
fs.writeFileSync(path.join(OUT_DIR, "search-index.json"), JSON.stringify(searchIndex));
