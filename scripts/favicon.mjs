// Scales public/favicon/apple-touch-icon.png (rendered from scripts/favicon.html)
// down to the tab icons and packs favicon.ico (PNG entries). Run by hand; output is committed.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const DIR = path.join(path.dirname(path.dirname(fileURLToPath(import.meta.url))), "public", "favicon");
const master = path.join(DIR, "apple-touch-icon.png");
const png = (size) => sharp(master).resize(size, size, { kernel: "lanczos3" }).png().toBuffer();

const [s16, s32, s48] = await Promise.all([png(16), png(32), png(48)]);
fs.writeFileSync(path.join(DIR, "favicon-16x16.png"), s16);
fs.writeFileSync(path.join(DIR, "favicon-32x32.png"), s32);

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
console.log("wrote favicon-16x16.png, favicon-32x32.png, favicon.ico");
