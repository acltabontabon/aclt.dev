// Prebuild step (`npm run content`, also run by dev and build): reads
// content/, validates it against scripts/schema.mjs, and writes plain JSON
// to generated/ for the app to import:
//
//   generated/contraband.json   every free thing, with its screenshot's size
//                               and a luminance grid of it (scripts/ascii.mjs)
//   generated/profile.json      content/profile.yml
//   generated/github.json       the release snapshot (scripts/github.mjs)
//   generated/github-notes.json release notes, loaded only when asked for
//   generated/footprint.json    my public GitHub record for /about (scripts/footprint.mjs):
//                               loaded by the page only when it draws the year
//   generated/footprint-summary.json  what /about says about it, read up front
//
// None of yaml/zod/sharp ever reaches the client bundle.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { parse } from "yaml";
import { contrabandEntry, profileFile } from "./schema.mjs";
import { publicFile, screenshotGrid } from "./ascii.mjs";
import { snapshot } from "./github.mjs";
import { footprint } from "./footprint.mjs";
import { repoOf } from "../src/github/facts.ts";
import { summarize } from "../src/github/footprint.ts";
import { site } from "../src/site.ts";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const CONTENT_DIR = path.join(ROOT, "content");
const OUT_DIR = path.join(ROOT, "generated");

function check(schema, data, file) {
  const result = schema.safeParse(data);
  if (!result.success) throw new Error(`Invalid ${file}:\n${result.error.issues.map((i) => `  ${i.path.join(".")}: ${i.message}`).join("\n")}`);
  return result.data;
}

/** A content file is YAML frontmatter; anything after it is ignored, and there shouldn't be any. */
function frontmatter(file) {
  const raw = fs.readFileSync(file, "utf-8");
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(raw);
  if (!match) throw new Error(`${path.relative(ROOT, file)} has no frontmatter`);
  if (match[2].trim()) throw new Error(`${path.relative(ROOT, file)} has a body; only its frontmatter is read`);
  return parse(match[1]);
}

async function buildContraband() {
  const dir = path.join(CONTENT_DIR, "contraband");
  const entries = [];
  for (const file of fs.readdirSync(dir).filter((f) => f.endsWith(".md"))) {
    const meta = check(contrabandEntry, frontmatter(path.join(dir, file)), `content/contraband/${file}`);
    if (meta.draft) continue;
    const entry = { slug: file.replace(/\.md$/, ""), meta };
    if (meta.screenshot) {
      // The page reserves the screenshot's box from its size, and draws it in
      // characters while the real image loads.
      const { width, height } = await sharp(publicFile(meta.screenshot)).metadata();
      entry.screenshotSize = { width, height };
      entry.ascii = await screenshotGrid(meta.screenshot);
    }
    entries.push(entry);
  }
  entries.sort((a, b) => b.meta.date.localeCompare(a.meta.date));
  fs.writeFileSync(path.join(OUT_DIR, "contraband.json"), JSON.stringify(entries));
  console.log(`Built ${entries.length} contraband entries`);
  return entries;
}

function buildProfile() {
  const profile = check(profileFile, parse(fs.readFileSync(path.join(CONTENT_DIR, "profile.yml"), "utf-8")), "content/profile.yml");
  fs.writeFileSync(path.join(OUT_DIR, "profile.json"), JSON.stringify(profile));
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

fs.rmSync(OUT_DIR, { recursive: true, force: true });
fs.mkdirSync(OUT_DIR, { recursive: true });
const contraband = await buildContraband();
buildProfile();

// Release notes are only read when someone asks for them, so they are kept
// out of the snapshot the pages import up front.
const repos = [...new Set(contraband.map((entry) => repoOf(entry.meta.github)).filter(Boolean))];
const facts = await snapshot(repos, previous);
const notes = {};
for (const [key, entry] of Object.entries(facts.repos)) {
  for (const release of entry.releases) {
    if (release.notes) (notes[key] ??= {})[release.tag] = release.notes;
    delete release.notes;
  }
}
fs.writeFileSync(path.join(OUT_DIR, "github.json"), JSON.stringify(facts));
fs.writeFileSync(path.join(OUT_DIR, "github-notes.json"), JSON.stringify(notes));

// /about's public record: every public repository I own, not only /contraband's.
const login = repoOf(`${site.social.github}/x`)?.split("/")[0];
const record = await footprint(login, previousFootprint);
fs.writeFileSync(path.join(OUT_DIR, "footprint.json"), JSON.stringify(record));
fs.writeFileSync(path.join(OUT_DIR, "footprint-summary.json"), JSON.stringify(summarize(record)));
