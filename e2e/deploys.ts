import fs from "node:fs";
import path from "node:path";
import { retain } from "../scripts/retain-assets.mjs";
import { serve } from "../scripts/serve-pages.mjs";

/**
 * Deployments to test against, all made from the one production build in
 * dist/ (npm run build):
 *
 * - old:      the build as it is: the deployment a visitor opened.
 * - next:     the next deploy, as GitHub Pages would serve it without
 *             retention: every built file renamed (a new build renames them
 *             all once the entry changes), references rewritten, the old
 *             names gone.
 * - retained: the next deploy after scripts/retain-assets.mjs ran against
 *             the old one, the way the deploy workflow does it.
 * - stuck:    the old pages and their eagerly loaded files, but the next
 *             deploy's build.json and none of the old lazy files: what a
 *             visitor sees when a cache keeps handing out old HTML.
 */
export const ROOT = path.resolve("test-results/deploys");
export const DEPLOYS = {
  old: path.join(ROOT, "old"),
  next: path.join(ROOT, "next"),
  retained: path.join(ROOT, "retained"),
  stuck: path.join(ROOT, "stuck"),
} as const;
export type Deploy = keyof typeof DEPLOYS;

const TEXT = /\.(?:html|js|mjs|css|json|webmanifest|xml|txt)$/;

function files(dir: string): string[] {
  return fs.readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => path.join(e.parentPath, e.name));
}

/**
 * A new name for a built file: same stem, a different hash. Every file gets
 * one, whatever its hash looks like: Vite's hashes are base64url, so one can
 * end in "-" or "_" (Composition-cBFMZsA-.js), and a file left with its old
 * name but new contents would make an open page load a second React.
 */
const renamed = (name: string) => name.replace(/(\.[a-z0-9]+)$/i, "n$1");

function nextDeploy(from: string, to: string) {
  fs.cpSync(from, to, { recursive: true });
  const assets = path.join(to, "assets");
  const names = fs.readdirSync(assets);
  const map = new Map(names.map((name) => [name, renamed(name)]));
  for (const [before, after] of map) fs.renameSync(path.join(assets, before), path.join(assets, after));
  const pattern = new RegExp(`(?<![A-Za-z0-9_-])(${[...map.keys()].map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})(?![A-Za-z0-9_.-])`, "g");
  for (const file of files(to)) {
    if (!TEXT.test(file)) continue;
    const text = fs.readFileSync(file, "utf8");
    const next = text.replace(pattern, (name) => map.get(name)!);
    if (next !== text) fs.writeFileSync(file, next);
  }
}

function stuck(old: string, next: string, to: string) {
  fs.cpSync(old, to, { recursive: true });
  fs.copyFileSync(path.join(next, "build.json"), path.join(to, "build.json"));
  // keep only what /coping loads up front: every other file is gone, so
  // whichever page the visitor lands on next can't load what it needs
  const eager = new Set<string>();
  for (const match of fs.readFileSync(path.join(to, "coping", "index.html"), "utf8").matchAll(/\/assets\/([\w.-]+)/g)) eager.add(match[1]);
  for (const name of fs.readdirSync(path.join(to, "assets"))) {
    if (!eager.has(name) && !name.endsWith(".woff2")) fs.rmSync(path.join(to, "assets", name));
  }
}

export default async function setup() {
  const dist = path.resolve("dist");
  if (!fs.existsSync(path.join(dist, "build.json"))) throw new Error("Run `npm run build` first: the journeys test the production build in dist/.");
  fs.rmSync(ROOT, { recursive: true, force: true });
  fs.mkdirSync(ROOT, { recursive: true });
  fs.cpSync(dist, DEPLOYS.old, { recursive: true });
  nextDeploy(DEPLOYS.old, DEPLOYS.next);
  stuck(DEPLOYS.old, DEPLOYS.next, DEPLOYS.stuck);
  // the real retention step, against the old deployment served like Pages
  fs.cpSync(DEPLOYS.next, DEPLOYS.retained, { recursive: true });
  const live = await serve({ port: 0, dir: DEPLOYS.old });
  try {
    await retain(live.origin, DEPLOYS.retained);
  } finally {
    await live.close();
  }
  const entry = (dir: string) => JSON.parse(fs.readFileSync(path.join(dir, "build.json"), "utf8")).entry;
  if (entry(DEPLOYS.old) === entry(DEPLOYS.next)) throw new Error("The next deploy must have a new entry");
}
