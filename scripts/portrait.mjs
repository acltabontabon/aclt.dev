// One-off: turns public/images/profile.jpg into everything the /about portrait
// draws from. Run it by hand (`npm run portrait`) when the photo changes; the
// outputs are committed.
//
//   src/terminal/about/portrait.webp   the tone map the engraving is cut from:
//                                      grey = tone (after local contrast), alpha
//                                      = what it is (0 wall, ~140 hair, 255 face)
//   src/terminal/art/portrait.ts       the same photo as a small character grid
//                                      (what shows before the engraving does),
//                                      the eye and brow boxes, and the glints
//
// Grid cells: a space is the wall behind the head, a digit 0–9 is face (0
// darkest), a letter a–j is hair at the same ten levels, and * is a catchlight
// in an eye. The eye, brow and glint positions are measured on the photo and
// written out in grid coordinates, so nothing downstream is tuned by hand.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { luminance, publicFile } from "./ascii.mjs";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const OUT = path.join(ROOT, "src", "terminal", "art", "portrait.ts");
const MAP_OUT = path.join(ROOT, "src", "terminal", "about", "portrait.webp");
const PHOTO = publicFile("/images/profile.jpg");

const COLS = Number(process.argv.find((a) => a.startsWith("--cols="))?.slice(7) ?? 84);
const MAP_W = Number(process.argv.find((a) => a.startsWith("--map="))?.slice(6) ?? 448);
// The top strip of the photo is a dark shelf above the hair; drop it so the
// hair is the first thing in frame.
const CROP = { left: 0, top: 46, width: 1282, height: 1236 };
// The wall behind the head is light; anything brighter than this that is
// connected to a top corner is background, not face.
const WALL = 120;
// Darker than this and connected to the top of the head: hair.
const HAIR = 64;

// Features, in photo pixels (1282 × 1282), measured by eye on the photo.
const FEATURES = {
  eyes: [
    { left: 235, right: 520, top: 1035, bottom: 1205, lid: 1125 },
    { left: 835, right: 1125, top: 995, bottom: 1165, lid: 1090 },
  ],
  brows: [
    { left: 135, right: 610, top: 820, bottom: 985 },
    { left: 755, right: 1185, top: 790, bottom: 950 },
  ],
};

/**
 * The wall and the hair, found the same way at any resolution: flood-fill the
 * bright cells from the top edge and the upper sides, then the dark cells
 * connected to the top of the head (the fringe stops above the brows).
 * `cellH` is how many photo pixels a cell is tall.
 */
function classify(cells, cols, rows, cellH, hairBand) {
  const gy = (py) => Math.round((py - CROP.top) / cellH);
  const wall = new Uint8Array(cols * rows);
  {
    const queue = [];
    const seed = (x, y) => {
      const i = y * cols + x;
      if (!wall[i] && cells[i] >= WALL) {
        wall[i] = 1;
        queue.push(i);
      }
    };
    for (let x = 0; x < cols; x++) seed(x, 0);
    for (let y = 0; y < Math.floor(rows * 0.45); y++) {
      seed(0, y);
      seed(cols - 1, y);
    }
    while (queue.length) {
      const i = queue.pop();
      const x = i % cols;
      const y = (i - x) / cols;
      if (y > rows * 0.5) continue;
      if (x > 0) seed(x - 1, y);
      if (x < cols - 1) seed(x + 1, y);
      if (y > 0) seed(x, y - 1);
      if (y < rows - 1) seed(x, y + 1);
    }
    // the cells on the wall's edge are half wall, half hair: take them too
    const edge = [];
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const i = y * cols + x;
        if (wall[i]) continue;
        if ((x > 0 && wall[i - 1]) || (x < cols - 1 && wall[i + 1]) || (y > 0 && wall[i - cols]) || (y < rows - 1 && wall[i + cols])) edge.push(i);
      }
    }
    for (const i of edge) wall[i] = 1;
  }

  const hair = new Uint8Array(cols * rows);
  {
    const queue = [];
    const seed = (i) => {
      if (!wall[i] && !hair[i] && cells[i] < HAIR) {
        hair[i] = 1;
        queue.push(i);
      }
    };
    for (let x = 0; x < cols; x++) for (let y = 0; y < hairBand; y++) seed(y * cols + x);
    const limit = gy(FEATURES.brows[1].top) - 1;
    const side = Math.max(4, Math.round(cols * 0.048));
    while (queue.length) {
      const i = queue.pop();
      const x = i % cols;
      const y = (i - x) / cols;
      if (y >= limit && x > side && x < cols - side) continue;
      if (x > 0) seed(i - 1);
      if (x < cols - 1) seed(i + 1);
      if (y > 0) seed(i - cols);
      if (y < rows - 1) seed(i + cols);
    }
  }
  return { wall, hair };
}

// ── the character grid: what shows before the engraving does
const lum = await luminance(PHOTO, { cols: COLS, crop: CROP, gamma: 1.35, clahe: 140 });
const { cols, rows, cells } = lum;
const cellW = CROP.width / cols;
const cellH = CROP.height / rows;
const gx = (px) => Math.round((px - CROP.left) / cellW);
const gy = (py) => Math.round((py - CROP.top) / cellH);

const { wall, hair } = classify(cells, cols, rows, cellH, 3);

// ── glints: the bright specks inside the dark pupils, measured on the photo
const raw = await sharp(PHOTO).extract(CROP).greyscale().raw().toBuffer({ resolveWithObject: true });
const glints = [];
{
  const { data } = raw;
  const at = (x, y) => data[y * CROP.width + x];
  for (const eye of FEATURES.eyes) {
    const found = [];
    for (let y = eye.top - CROP.top + 6; y < eye.bottom - CROP.top - 6; y += 2) {
      for (let x = eye.left + 6; x < eye.right - 6; x += 2) {
        const v = at(x, y);
        if (v < 150) continue;
        // a speck, not a bright area: its surroundings are dark
        let sum = 0;
        let n = 0;
        for (let dy = -10; dy <= 10; dy += 2) {
          for (let dx = -10; dx <= 10; dx += 2) {
            if (Math.abs(dx) < 4 && Math.abs(dy) < 4) continue;
            sum += at(x + dx, y + dy);
            n++;
          }
        }
        const around = sum / n;
        if (around < 70) found.push({ x, y, score: v - around });
      }
    }
    found.sort((a, b) => b.score - a.score);
    const kept = [];
    for (const f of found) {
      if (kept.length >= 3) break;
      if (kept.every((k) => Math.hypot(k.x - f.x, k.y - f.y) > 28)) kept.push(f);
    }
    for (const k of kept) glints.push({ x: +(k.x / CROP.width).toFixed(4), y: +(k.y / CROP.height).toFixed(4) });
  }
}

const catchlight = new Uint8Array(cols * rows);
for (const g of glints) {
  const x = Math.min(cols - 1, Math.floor(g.x * cols));
  const y = Math.min(rows - 1, Math.floor(g.y * rows));
  if (!wall[y * cols + x]) catchlight[y * cols + x] = 1;
}

const grid = [];
for (let y = 0; y < rows; y++) {
  let line = "";
  for (let x = 0; x < cols; x++) {
    const i = y * cols + x;
    const level = Math.min(9, Math.floor((cells[i] / 256) * 10));
    line += wall[i] ? " " : catchlight[i] ? "*" : hair[i] ? "abcdefghij"[level] : String(level);
  }
  grid.push(line);
}

const box = (b) => ({
  top: gy(b.top),
  bottom: gy(b.bottom),
  left: gx(b.left),
  right: gx(b.right),
  ...(b.lid ? { lid: gy(b.lid) } : {}),
});
const eyes = FEATURES.eyes.map(box);
const brows = FEATURES.brows.map(box);

if (process.argv.includes("--print")) {
  const ramp = " .:-=+*#%@";
  for (const line of grid) {
    console.log(
      [...line]
        .map((c) => (c === " " ? " " : c === "*" ? "o" : /[a-j]/.test(c) ? (c.charCodeAt(0) - 97 > 2 ? "," : "/") : ramp[Number(c)]))
        .join(""),
    );
  }
  console.log(`${cols} × ${rows}`, JSON.stringify({ eyes, brows, glints }));
  process.exit(0);
}

// ── the tone map: the same photo at 448 pixels across, square pixels
const MAP_H = Math.round((MAP_W * CROP.height) / CROP.width);
let grey = sharp(PHOTO).extract(CROP).flatten({ background: "#000000" }).greyscale();
grey = sharp(await sharp(await grey.png().toBuffer()).clahe({ width: 140, height: 140, maxSlope: 3 }).png().toBuffer());
const { data: tone } = await grey
  .resize(MAP_W, MAP_H, { fit: "fill", kernel: "lanczos3" })
  .normalise()
  .gamma(1.35)
  .extractChannel(0)
  .raw()
  .toBuffer({ resolveWithObject: true });
const mapCells = new Uint8Array(tone.buffer, tone.byteOffset, MAP_W * MAP_H);
const mapClass = classify(mapCells, MAP_W, MAP_H, CROP.height / MAP_H, 14);
const rgba = Buffer.alloc(MAP_W * MAP_H * 4);
for (let i = 0; i < MAP_W * MAP_H; i++) {
  const v = mapCells[i];
  rgba[i * 4] = v;
  rgba[i * 4 + 1] = v;
  rgba[i * 4 + 2] = v;
  rgba[i * 4 + 3] = mapClass.wall[i] ? 0 : mapClass.hair[i] ? 140 : 255;
}
fs.mkdirSync(path.dirname(MAP_OUT), { recursive: true });
await sharp(rgba, { raw: { width: MAP_W, height: MAP_H, channels: 4 } })
  .webp({ quality: 84, alphaQuality: 100, effort: 6 })
  .toFile(MAP_OUT);

const body = `// Generated by scripts/portrait.mjs from public/images/profile.jpg. Do not edit by hand:
// re-run \`npm run portrait\`. A space is the wall behind the head, a digit 0–9 is
// face (0 darkest), a letter a–j is hair at the same levels, * is a catchlight.
export const PORTRAIT_COLS = ${cols};
export const PORTRAIT_ROWS = ${rows};
/** The tone map's size (src/terminal/about/portrait.webp). */
export const MAP_SIZE = { w: ${MAP_W}, h: ${MAP_H} } as const;
/** Eye and brow boxes in grid cells; \`lid\` is the row a blink closes on. */
export const EYES = ${JSON.stringify(eyes)} as const;
export const BROWS = ${JSON.stringify(brows)} as const;
/** Catchlights, as fractions of the photo's width and height. */
export const GLINTS: readonly { x: number; y: number }[] = ${JSON.stringify(glints)};
export const PORTRAIT: readonly string[] = ${JSON.stringify(grid, null, 2)};
`;
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, body);
console.log(`Wrote ${path.relative(ROOT, OUT)} (${cols} × ${rows}), ${path.relative(ROOT, MAP_OUT)} (${MAP_W} × ${MAP_H}), ${glints.length} glints`);
