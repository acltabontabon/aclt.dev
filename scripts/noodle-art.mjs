#!/usr/bin/env node
/**
 * Prepares the noodle shop's paintings for the web (manual, like
 * `npm run portrait`; the output is committed). Takes a folder of the
 * original PNGs, as they came out of image generation and were chosen by
 * hand, and writes compressed WebP to public/images/noodles/:
 *
 *   backgrounds  <shot>.png            →  <shot>.webp           (1920 wide)
 *   portraits    <who>.png, chef-*.png →  people/<who>.webp     (1100 tall, alpha kept)
 *
 * Usage: node scripts/noodle-art.mjs <folder>
 */
import { mkdir, readdir } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";

const SHOTS = new Set(["street", "street-clear", "street-dawn", "front", "room", "busy", "bowl", "window", "kitchen"]);
// customers stand on the left and look right, towards the chef; anyone painted looking the other way is mirrored
const MIRROR = new Set(["kid"]);
const from = process.argv[2];
if (!from) {
  console.error("usage: node scripts/noodle-art.mjs <folder of PNGs>");
  process.exit(1);
}
const out = join(process.cwd(), "public/images/noodles");
await mkdir(join(out, "people"), { recursive: true });

for (const file of (await readdir(from)).filter((name) => name.endsWith(".png")).sort()) {
  const name = file.replace(/\.png$/, "");
  const source = sharp(join(from, file));
  if (SHOTS.has(name)) {
    const info = await source.resize({ width: 1920, withoutEnlargement: true }).webp({ quality: 74, effort: 6 }).toFile(join(out, `${name}.webp`));
    console.log(`${name}.webp  ${Math.round(info.size / 1024)} kB`);
  } else if (/^[a-z]+(-[a-z]+)?$/.test(name)) {
    // trim the empty air around the person, so they stand on the bottom edge
    const facing = MIRROR.has(name) ? source.flop() : source;
    const info = await facing.trim({ threshold: 2 }).resize({ height: 1100, withoutEnlargement: true }).webp({ quality: 80, alphaQuality: 90, effort: 6 }).toFile(join(out, "people", `${name}.webp`));
    console.log(`people/${name}.webp  ${Math.round(info.size / 1024)} kB`);
  }
}
