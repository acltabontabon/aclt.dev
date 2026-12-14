// Renders the icons in public/favicon/ from the bowl: scripts/favicon.svg (the
// welcome's bowl, simplified) for 32px and up, scripts/favicon-16.svg (the same
// bowl as pixel art) for 16px, and packs favicon.ico. Run by hand; output is committed.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const DIR = path.join(ROOT, "public", "favicon");
const render = (file, size, base) =>
  sharp(fs.readFileSync(path.join(ROOT, "scripts", file)), { density: (72 * size) / base })
    .resize(size, size)
    .png()
    .toBuffer();

const [s16, s32, s48, s180] = await Promise.all([
  render("favicon-16.svg", 16, 16),
  render("favicon.svg", 32, 32),
  render("favicon.svg", 48, 32),
  render("favicon.svg", 180, 32),
]);
fs.writeFileSync(path.join(DIR, "favicon-16x16.png"), s16);
fs.writeFileSync(path.join(DIR, "favicon-32x32.png"), s32);
fs.writeFileSync(path.join(DIR, "apple-touch-icon.png"), s180);

const images = [
  [16, s16],
  [32, s32],
  [48, s48],
];
const header = Buffer.alloc(6 + 16 * images.length);
header.writeUInt16LE(0, 0);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(images.length, 4);
let offset = header.length;
images.forEach(([size, data], i) => {
  const at = 6 + 16 * i;
  header.writeUInt8(size, at);
  header.writeUInt8(size, at + 1);
  header.writeUInt16LE(1, at + 4);
  header.writeUInt16LE(32, at + 6);
  header.writeUInt32LE(data.length, at + 8);
  header.writeUInt32LE(offset, at + 12);
  offset += data.length;
});
fs.writeFileSync(path.join(DIR, "favicon.ico"), Buffer.concat([header, ...images.map(([, data]) => data)]));
console.log("wrote favicon-16x16.png, favicon-32x32.png, apple-touch-icon.png, favicon.ico");
