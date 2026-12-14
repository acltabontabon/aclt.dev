// Prepares a project's screenshot for /contraband (manual, outputs are committed):
//
//   node scripts/shots.mjs <slug> <name> path/to/screenshot.png [...more pairs]
//
// writes public/images/contraband/<slug>/<name>.webp (at most 2000 px wide,
// for the large plates) and <name>.sm.webp (720 px, for the index and as the
// instant placeholder under a large plate). Use real screenshots of the
// software, taken from the project's own repository; never a mock-up.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const [slug, ...rest] = process.argv.slice(2);
if (!slug || rest.length === 0 || rest.length % 2) {
  console.error("usage: node scripts/shots.mjs <slug> <name> <file> [<name> <file> ...]");
  process.exit(1);
}

const dir = path.join(ROOT, "public/images/contraband", slug);
fs.mkdirSync(dir, { recursive: true });

for (let i = 0; i < rest.length; i += 2) {
  const [name, file] = [rest[i], rest[i + 1]];
  const source = sharp(file, { animated: false }).flatten({ background: "#ffffff" });
  const { width } = await sharp(file).metadata();
  const large = path.join(dir, `${name}.webp`);
  const small = path.join(dir, `${name}.sm.webp`);
  await source
    .clone()
    .resize({ width: Math.min(width, 2000), withoutEnlargement: true })
    .webp({ quality: 80, smartSubsample: true })
    .toFile(large);
  await source
    .clone()
    .resize({ width: Math.min(width, 720), withoutEnlargement: true })
    .webp({ quality: 78 })
    .toFile(small);
  const kb = (f) => `${Math.round(fs.statSync(f).size / 1024)} KB`;
  console.log(`${path.relative(ROOT, large)} ${kb(large)} · ${path.basename(small)} ${kb(small)}`);
}
