/**
 * Renders the /sos home-screen icons: a white handset on emergency red, no
 * emblem (the red cross is protected), no brand. Output is committed:
 *
 *   node scripts/sos-icon.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const OUT = path.join(ROOT, "public/images/sos");
fs.mkdirSync(OUT, { recursive: true });

// the handset from src/skills/sos/icons.tsx, centred in a 24-unit box with a safe margin for masking
const svg = (rounded) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">
  <rect width="24" height="24" rx="${rounded ? 5 : 0}" fill="#c11f1f"/>
  <g transform="translate(3.0 3.36) scale(0.72)">
    <path d="M6.7 3.5h2.9l1.5 4-2 1.3a11 11 0 0 0 6.1 6.1l1.3-2 4 1.5v2.9a2 2 0 0 1-2.2 2A16.8 16.8 0 0 1 4.7 5.7a2 2 0 0 1 2-2.2z" fill="#ffffff"/>
  </g>
</svg>`;

for (const [name, size, rounded] of [
  ["icon-192.png", 192, false],
  ["icon-512.png", 512, false],
  ["icon-180.png", 180, false],
]) {
  await sharp(Buffer.from(svg(rounded))).resize(size, size).png().toFile(path.join(OUT, name));
  console.log(`wrote public/images/sos/${name}`);
}
