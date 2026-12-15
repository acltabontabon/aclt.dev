// Keeps the previous deployments' built files in a new deployment.
//
//   node scripts/retain-assets.mjs https://aclt.dev   (after npm run build)
//
// Every build names its files by their contents, and GitHub Pages replaces
// the whole site on each deploy, so a page opened before a deploy asks for
// files that are gone: every tool it hasn't opened yet fails to load (see
// src/terminal/chunks.ts, which handles what is left of that). This copies
// the files the live site still serves into dist/assets/ before the upload,
// so an open page keeps working across deploys for RETAIN_HOURS after its
// files stopped being current. Nothing is overwritten: a hashed name already
// in this build is this build's.
//
// What it keeps is written to dist/build-assets.json: each retained file,
// when it was last part of a live build, and its size. That file is read
// back from the live site next time. Without it (the first run, or if it is
// lost) the live deployment is crawled from its entry script, so at least the
// build being replaced is kept. Only this site's own files, by name, over
// HTTPS; nothing else is fetched, and a failure never stops a deploy (the
// pages degrade to "load the new version", they don't break).
import fs from "node:fs";
import path from "node:path";

export const RETAIN_HOURS = 72;
/** Retained files beyond the current build, at most. Oldest go first. */
export const MAX_BYTES = 120 * 1024 * 1024;
const HISTORY = "build-assets.json";

/** A built file's name: no folders, no dots at the start, a known extension. */
export const SAFE_NAME = /^[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)*\.(?:js|css|woff2|woff|wasm|json|png|svg|webp|jpg)$/;

/** File names under /assets/ that a built page, script or stylesheet refers to: "/assets/x", "assets/x" (preload lists), "./x" (imports). */
export function referencesIn(text) {
  const names = new Set();
  for (const match of text.matchAll(/(?:\/?assets\/|\.\/)([A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)*\.(?:js|css|woff2|woff|wasm|json|png|svg|webp|jpg))\b/g)) {
    if (SAFE_NAME.test(match[1])) names.add(match[1]);
  }
  return [...names];
}

/** The history as read from the live site: only well-formed entries survive. */
export function cleanHistory(raw) {
  const assets = raw && typeof raw === "object" && raw.version === 1 && raw.assets && typeof raw.assets === "object" ? raw.assets : {};
  const out = {};
  for (const [name, entry] of Object.entries(assets)) {
    if (!SAFE_NAME.test(name) || !entry || typeof entry !== "object") continue;
    const live = Date.parse(entry.live);
    if (!Number.isFinite(live) || !Number.isInteger(entry.bytes) || entry.bytes < 0) continue;
    out[name] = { live: new Date(live).toISOString(), bytes: entry.bytes };
  }
  return out;
}

/**
 * Which earlier files to keep: those last live within the window, newest
 * first, until the byte budget is spent. `current` are this build's files
 * (name → bytes); `previous` the cleaned history; `crawled` the live
 * deployment's files (name → bytes), live until now.
 */
export function plan({ current, previous, crawled = {}, now, retainMs = RETAIN_HOURS * 3600e3, maxBytes = MAX_BYTES }) {
  const stamp = new Date(now).toISOString();
  const candidates = new Map();
  for (const [name, entry] of Object.entries(previous)) candidates.set(name, entry);
  for (const [name, bytes] of Object.entries(crawled)) candidates.set(name, { live: stamp, bytes });
  const keep = [];
  let spent = 0;
  const ordered = [...candidates]
    .filter(([name, entry]) => !(name in current) && now - Date.parse(entry.live) <= retainMs)
    .sort((a, b) => Date.parse(b[1].live) - Date.parse(a[1].live) || a[0].localeCompare(b[0]));
  for (const [name, entry] of ordered) {
    if (spent + entry.bytes > maxBytes) continue;
    spent += entry.bytes;
    keep.push({ name, ...entry });
  }
  const assets = {};
  for (const [name, bytes] of Object.entries(current)) assets[name] = { live: stamp, bytes };
  for (const { name, live, bytes } of keep) assets[name] = { live, bytes };
  return { keep, history: { version: 1, assets } };
}

async function get(url, tries = 3) {
  for (let i = 1; ; i++) {
    try {
      const response = await fetch(url, { redirect: "error", headers: { "user-agent": "aclt.dev-deploy" } });
      return response;
    } catch (error) {
      if (i >= tries) throw error;
      await new Promise((resolve) => setTimeout(resolve, 1000 * i));
    }
  }
}

/** Downloads a live built file; null if the site doesn't have it (any more). */
async function download(origin, name) {
  const response = await get(`${origin}/assets/${name}`);
  if (response.status !== 200) return null;
  const type = response.headers.get("content-type") ?? "";
  // a missing file comes back as the 404 page: never keep HTML under a script's name
  if (type.includes("text/html")) return null;
  return Buffer.from(await response.arrayBuffer());
}

/** The live deployment's own files, followed from its entry script. */
async function crawl(origin, have) {
  const found = new Map();
  const build = await get(`${origin}/build.json`);
  let entry = null;
  if (build.ok) entry = /^\/assets\/([\w.-]+\.js)$/.exec((await build.json().catch(() => ({}))).entry ?? "")?.[1] ?? null;
  if (!entry) {
    // deployments from before build.json: the homepage names its entry
    const html = await (await get(`${origin}/`)).text();
    entry = /<script type="module"[^>]*src="\/assets\/([\w.-]+\.js)"/.exec(html)?.[1] ?? null;
    for (const name of referencesIn(html)) if (!found.has(name)) found.set(name, null);
  }
  if (!entry) return found;
  const queue = [entry, ...found.keys()];
  found.set(entry, null);
  while (queue.length) {
    const batch = queue.splice(0, 8);
    await Promise.all(
      batch.map(async (name) => {
        if (have.has(name)) return found.delete(name);
        const body = await download(origin, name).catch(() => null);
        if (!body) return found.delete(name);
        found.set(name, body);
        if (/\.(?:js|css)$/.test(name)) {
          for (const next of referencesIn(body.toString("utf8"))) {
            if (!found.has(next) && !have.has(next)) {
              found.set(next, null);
              queue.push(next);
            }
          }
        }
      }),
    );
  }
  return found;
}

/** Copies what the live site at `origin` still serves into `dist`; see the top of this file. */
export async function retain(origin, dist = "dist") {
  const url = new URL(origin);
  if (url.protocol !== "https:" && url.hostname !== "127.0.0.1" && url.hostname !== "localhost") throw new Error("Only https origins");
  const base = url.origin;
  const dir = path.join(dist, "assets");
  const current = {};
  for (const name of fs.readdirSync(dir)) {
    const stat = fs.statSync(path.join(dir, name));
    if (stat.isFile()) current[name] = stat.size;
  }
  const have = new Set(Object.keys(current));
  const now = Date.now();

  let previous = {};
  try {
    const response = await get(`${base}/${HISTORY}`);
    if (response.ok) previous = cleanHistory(await response.json());
    else console.log(`No ${HISTORY} on ${base} (HTTP ${response.status}): starting from the live build.`);
  } catch (error) {
    console.log(`::warning::Couldn't read ${base}/${HISTORY} (${error.message}); keeping only what the live build serves.`);
  }

  const bodies = new Map();
  let crawled = {};
  try {
    for (const [name, body] of await crawl(base, have)) {
      if (!body) continue;
      bodies.set(name, body);
      crawled[name] = body.length;
    }
  } catch (error) {
    console.log(`::warning::Couldn't follow the live build (${error.message}).`);
    crawled = {};
  }

  const { keep, history } = plan({ current, previous, crawled, now });
  let kept = 0;
  let bytes = 0;
  await Promise.all(
    keep.map(async ({ name, bytes: expected }) => {
      const body = bodies.get(name) ?? (await download(base, name).catch(() => null));
      // gone, or not the file that was recorded: forget it
      if (!body || body.length !== expected) return delete history.assets[name];
      const target = path.join(dir, name);
      if (fs.existsSync(target)) return;
      fs.writeFileSync(target, body);
      kept += 1;
      bytes += body.length;
    }),
  );
  fs.writeFileSync(path.join(dist, HISTORY), JSON.stringify(history) + "\n");
  console.log(`Kept ${kept} earlier files (${(bytes / 1048576).toFixed(1)} MB) from ${base}, retained for ${RETAIN_HOURS} hours after they were last live.`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const origin = process.argv[2];
  if (!origin) throw new Error("Usage: node scripts/retain-assets.mjs <origin> [dist]");
  await retain(origin, process.argv[3]);
}
