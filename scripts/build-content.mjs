// Prebuild step (`npm run content`, also run by dev and build): reads
// content/, validates it against scripts/schema.mjs, and writes plain JSON
// to generated/ for the app to import:
//
//   generated/freeshit.json   every free thing, with each screenshot's size and
//                               the colour of its own edge (what fills the frame
//                               around a screenshot of another shape)
//   generated/profile.json      content/profile.yml
//   generated/github.json       the release snapshot (scripts/github.mjs)
//   generated/github-notes.json release notes, loaded only when asked for
//   generated/footprint.json    my public GitHub record for /about (scripts/footprint.mjs):
//                               loaded by the page only when it draws the year
//   generated/footprint-summary.json  what /about says about it, read up front
//   generated/underpaid.json    /underpaid's salary data, only what the page uses
//                               (src/skills/underpaid/data/ is the checked, complete copy)
//
// None of yaml/zod/sharp ever reaches the client bundle.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { parse } from "yaml";
import { freeshitEntry, profileFile } from "./schema.mjs";
import { publicFile } from "./ascii.mjs";
import { snapshot } from "./github.mjs";
import { footprint } from "./footprint.mjs";
import { repoOf } from "../src/github/facts.ts";
import { summarize, withReleases } from "../src/github/footprint.ts";
import { compact } from "../src/skills/underpaid/compact.ts";
import { site } from "../src/site.ts";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const CONTENT_DIR = path.join(ROOT, "content");
const OUT_DIR = path.join(ROOT, "generated");

// A running Vite server imports these files. Never remove the directory
// during a rebuild or expose a partially written response to a reader.
function writeJson(file, value) {
  const target = path.join(OUT_DIR, file);
  const content = JSON.stringify(value);
  if (fs.existsSync(target) && fs.readFileSync(target, "utf8") === content) return;
  const temp = `${target}.${process.pid}.tmp`;
  try {
    fs.writeFileSync(temp, content);
    fs.renameSync(temp, target);
  } finally {
    fs.rmSync(temp, { force: true });
  }
}

function check(schema, data, file) {
  const result = schema.safeParse(data);
  if (!result.success)
    throw new Error(
      `Invalid ${file}:\n${result.error.issues.map((i) => `  ${i.path.join(".")}: ${i.message}`).join("\n")}`,
    );
  return result.data;
}

/** A content file is YAML frontmatter; anything after it is ignored, and there shouldn't be any. */
function frontmatter(file) {
  const raw = fs.readFileSync(file, "utf-8");
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(raw);
  if (!match) throw new Error(`${path.relative(ROOT, file)} has no frontmatter`);
  if (match[2].trim())
    throw new Error(`${path.relative(ROOT, file)} has a body; only its frontmatter is read`);
  return parse(match[1]);
}

/**
 * The colour a screenshot's own edge settles on: the mat it is framed in, so
 * the software's surface carries on past its window (Scuttle stays cream).
 */
async function edgeOf(file) {
  const size = 48;
  const { data } = await sharp(file)
    .flatten({ background: "#ffffff" })
    .resize(size, size, { fit: "fill" })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const sum = [0, 0, 0];
  let n = 0;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (x > 1 && x < size - 2 && y > 1 && y < size - 2) continue;
      for (let c = 0; c < 3; c++) sum[c] += data[(y * size + x) * 3 + c];
      n++;
    }
  }
  const [r, g, b] = sum.map((v) => Math.round(v / n));
  const hex = `#${[r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
  const light = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255 > 0.5;
  return { mat: hex, tone: light ? "light" : "dark" };
}

async function buildFreeshit() {
  const dir = path.join(CONTENT_DIR, "freeshit");
  const entries = [];
  for (const file of fs.readdirSync(dir).filter((f) => f.endsWith(".md"))) {
    const where = `content/freeshit/${file}`;
    const meta = check(freeshitEntry, frontmatter(path.join(dir, file)), where);
    if (meta.draft) continue;
    const entry = { slug: file.replace(/\.md$/, ""), meta, shots: [] };
    for (const shot of meta.shots) {
      // The page reserves each picture's box from its size, and fills the
      // frame around a screenshot of another shape with its own colour.
      const small = shot.src.replace(/\.webp$/, ".sm.webp");
      for (const src of [shot.src, small]) {
        if (!fs.existsSync(publicFile(src)))
          throw new Error(`${where}: ${src} is missing (prepare it with scripts/shots.mjs)`);
      }
      const { width, height } = await sharp(publicFile(shot.src)).metadata();
      entry.shots.push({ ...shot, small, width, height, ...(await edgeOf(publicFile(shot.src))) });
    }
    if (meta.socialImage && !fs.existsSync(publicFile(meta.socialImage)))
      throw new Error(`${where}: ${meta.socialImage} is missing`);
    delete meta.shots;
    entries.push(entry);
  }
  const featured = entries.filter((entry) => entry.meta.featured);
  if (featured.length > 2)
    throw new Error(`At most two things can be featured; ${featured.map((e) => e.slug).join(", ")} are`);
  entries.sort((a, b) => b.meta.date.localeCompare(a.meta.date));
  writeJson("freeshit.json", entries);
  console.log(`Built ${entries.length} free things`);
  return entries;
}

function buildProfile() {
  const profile = check(
    profileFile,
    parse(fs.readFileSync(path.join(CONTENT_DIR, "profile.yml"), "utf-8")),
    "content/profile.yml",
  );
  writeJson("profile.json", profile);
  console.log(`Built profile (${profile.topics.length} topics)`);
}

// The GitHub snapshot survives a rebuild that can't reach GitHub.
function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(path.join(OUT_DIR, file), "utf-8"));
  } catch {
    return null;
  }
}
const previous = readJson("github.json");
const previousFootprint = readJson("footprint.json");
const previousNotes = readJson("github-notes.json") ?? {};
if (previous?.repos) {
  for (const [key, entry] of Object.entries(previous.repos)) {
    for (const release of entry.releases ?? []) release.notes = previousNotes[key]?.[release.tag];
  }
}

fs.mkdirSync(OUT_DIR, { recursive: true });

// /underpaid: the committed market files, cut down to what the page draws.
const SALARIES = path.join(ROOT, "src/skills/underpaid/data");
const markets = fs
  .readdirSync(SALARIES)
  .filter((f) => /^[a-z]{2}\.json$/.test(f))
  .sort()
  .map((f) => JSON.parse(fs.readFileSync(path.join(SALARIES, f), "utf-8")));
writeJson("underpaid.json", compact(markets));
console.log(`Built /underpaid data (${markets.map((m) => m.market).join(", ")})`);

const freeshit = await buildFreeshit();
buildProfile();

// Release notes are only read when someone asks for them, so they are kept
// out of the snapshot the pages import up front.
const repos = [...new Set(freeshit.map((entry) => repoOf(entry.meta.github)).filter(Boolean))];
const facts = await snapshot(repos, previous);
const notes = {};
for (const [key, entry] of Object.entries(facts.repos)) {
  for (const release of entry.releases) {
    if (release.notes) (notes[key] ??= {})[release.tag] = release.notes;
    delete release.notes;
  }
}
writeJson("github.json", facts);
writeJson("github-notes.json", notes);

// /about's public record: every public repository I own, not only /freeshit's.
const login = repoOf(`${site.social.github}/x`)?.split("/")[0];
const known = Object.fromEntries(Object.entries(facts.repos).map(([key, entry]) => [key, entry.releases]));
const record = withReleases(await footprint(login, previousFootprint), known);
writeJson("footprint.json", record);
writeJson("footprint-summary.json", summarize(record));
