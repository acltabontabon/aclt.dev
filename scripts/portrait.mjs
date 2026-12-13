// One-off: turns public/images/profile.jpg into the luminance grid behind the
// welcome portrait, written to src/terminal/art/portrait.ts. Run it by hand
// (`npm run portrait`) when the photo changes; the output is committed.
//
// Cells: a space is the wall behind the head, a digit 0–9 is face (0 darkest),
// a letter a–j is hair at the same ten levels, and * is a catchlight in an eye.
// The eye and brow boxes are measured on the photo below and written out in
// grid coordinates, so Portrait.tsx never has to be re-tuned by hand.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { luminance, publicFile } from "./ascii.mjs";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const OUT = path.join(ROOT, "src", "terminal", "art", "portrait.ts");
const PHOTO = publicFile("/images/profile.jpg");

const COLS = Number(process.argv.find((a) => a.startsWith("--cols="))?.slice(7) ?? 84);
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

const lum = await luminance(PHOTO, { cols: COLS, crop: CROP, gamma: 1.35, clahe: 140 });
const { cols, rows, cells } = lum;
const cellW = CROP.width / cols;
const cellH = CROP.height / rows;
const gx = (px) => Math.round((px - CROP.left) / cellW);
const gy = (py) => Math.round((py - CROP.top) / cellH);

// ── the wall: flood-fill bright cells from the top edge and the upper sides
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

// ── hair: dark cells connected to the top of the head (brows and eyes are not)
const hair = new Uint8Array(cols * rows);
{
  const queue = [];
  const seed = (i) => {
    if (!wall[i] && !hair[i] && cells[i] < HAIR) {
      hair[i] = 1;
      queue.push(i);
    }
  };
  for (let x = 0; x < cols; x++) for (let y = 0; y < 3; y++) seed(y * cols + x);
  while (queue.length) {
    const i = queue.pop();
    const x = i % cols;
    const y = (i - x) / cols;
    // the fringe stops above the brows
    const limit = gy(FEATURES.brows[1].top) - 1;
    if (y >= limit && x > 3 && x < cols - 4) continue;
    if (x > 0) seed(i - 1);
    if (x < cols - 1) seed(i + 1);
    if (y > 0) seed(i - cols);
    if (y < rows - 1) seed(i + cols);
  }
}

// ── catchlights: a bright speck inside a dark pupil survives as one cell
const catchlight = new Uint8Array(cols * rows);
{
  const { data } = await sharp(PHOTO).extract(CROP).greyscale().raw().toBuffer({ resolveWithObject: true });
  for (const eye of FEATURES.eyes) {
    let best = { score: 0, i: -1 };
    for (let y = gy(eye.top); y <= gy(eye.bottom); y++) {
      for (let x = gx(eye.left); x <= gx(eye.right); x++) {
        let max = 0;
        let sum = 0;
        let n = 0;
        for (let py = Math.floor(y * cellH); py < Math.floor((y + 1) * cellH); py++) {
          for (let px = Math.floor(x * cellW); px < Math.floor((x + 1) * cellW); px++) {
            const v = data[py * CROP.width + px];
            max = Math.max(max, v);
            sum += v;
            n++;
          }
        }
        const mean = sum / n;
        const score = mean < 90 ? max - mean : 0;
        if (score > best.score) best = { score, i: y * cols + x };
      }
    }
    if (best.score > 110) catchlight[best.i] = 1;
  }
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
  console.log(`${cols} × ${rows}`, JSON.stringify({ eyes, brows }));
} else {
  const body = `// Generated by scripts/portrait.mjs from public/images/profile.jpg. Do not edit by hand:
// re-run \`npm run portrait\`. A space is the wall behind the head, a digit 0–9 is
// face (0 darkest), a letter a–j is hair at the same levels, * is a catchlight.
export const PORTRAIT_COLS = ${cols};
export const PORTRAIT_ROWS = ${rows};
/** Eye and brow boxes in grid cells; \`lid\` is the row a blink closes on. */
export const EYES = ${JSON.stringify(eyes)} as const;
export const BROWS = ${JSON.stringify(brows)} as const;
export const PORTRAIT: readonly string[] = ${JSON.stringify(grid, null, 2)};
`;
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, body);
  console.log(`Wrote ${path.relative(ROOT, OUT)} (${cols} × ${rows})`);
}
