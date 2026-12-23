/**
 * The greeting's artwork is a grid of character cells drawn on a canvas. This
 * file is the part every occasion shares: the grid (the World), the
 * recipient's name rasterised into a mask at braille resolution (2×4 dots a
 * cell), the dots' presence as the name materialises, a distance field around
 * the name, the output layer each occasion writes glyphs into, and the
 * renderer, which stamps glyphs from a pre-drawn atlas.
 *
 * Nothing here knows about occasions (systems.ts) or the DOM around it
 * (runtime.ts). The browser is only needed to rasterise text and draw.
 */

export interface Motion {
  /** Time scale for everything that moves. */
  speed: number;
  /** The name sways like jelly (Unhinged). */
  wobble: number;
  /** A rising shimmer (Extra Spicy). */
  heat: number;
  /** Now and then a cell says something it shouldn't (Unhinged). */
  jitter: number;
  /** How much ambient decoration there is, 0.5–1.3. */
  density: number;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** What one occasion drew this frame: a glyph, its opacity and its colour, per cell. */
export interface Layer {
  glyph: Int16Array;
  alpha: Float32Array;
  color: Uint8Array;
}

export interface World {
  /** Size in CSS pixels. */
  w: number;
  h: number;
  /** One cell, in CSS pixels. */
  cw: number;
  ch: number;
  cols: number;
  rows: number;
  /** The dot grid: two dots across and four down per cell. */
  dw: number;
  dh: number;
  /** The name, as dot coverage 0–1: where the dots want to be. */
  mask: Float32Array;
  /** Where the dots are: each eases towards the mask at its own pace, so a name materialises rather than appears. */
  presence: Float32Array;
  rate: Float32Array;
  /** Presence averaged per cell, refreshed every frame. */
  pcell: Float32Array;
  /** Mask coverage per cell. */
  cell: Float32Array;
  /** Distance from each cell to the name, in pixels (from the centre of the art when there's no name). */
  dist: Float32Array;
  hasName: boolean;
  /** Bumped whenever the mask changes. */
  version: number;
  /** The name's bounds, in cells, inclusive. */
  box: { c0: number; r0: number; c1: number; r1: number };
  /** The name's centre, in pixels. */
  center: { x: number; y: number };
  /** How tall the name is set, in cells: a long name on a phone is only three or four. */
  letter: number;
  /** The region given to the art, in pixels. */
  hero: Rect;
  /** Per cell, 0–1: how much text sits there. The art steps back from it. */
  quiet: Float32Array;
  /** A fixed random number per cell. */
  hash: Float32Array;
  pointer: { x: number; y: number; on: boolean };
  motion: Motion;
  /** How quickly dots find their places: slower during an opening. */
  speed: number;
  /** Seconds since the world was made. */
  time: number;
}

export const BRAILLE = 256;
/** A system's own glyphs are numbered after the 256 braille patterns. */
export const G = (k: number) => BRAILLE + k;

/** Dot positions in a braille cell, by bit: [x, y]. */
export const DOTS: [number, number][] = [
  [0, 0],
  [0, 1],
  [0, 2],
  [1, 0],
  [1, 1],
  [1, 2],
  [0, 3],
  [1, 3],
];

// ───────── noise and hashing ─────────

export function hash2(x: number, y: number, s = 0): number {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Smooth value noise, 0–1. */
export function noise(x: number, y: number, s = 0): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi, s);
  const b = hash2(xi + 1, yi, s);
  const c = hash2(xi, yi + 1, s);
  const d = hash2(xi + 1, yi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

export const clamp = (v: number, lo = 0, hi = 1) => (v < lo ? lo : v > hi ? hi : v);
export const smooth = (e0: number, e1: number, x: number) => {
  const t = clamp((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
};
export const easeOut = (t: number) => 1 - Math.pow(1 - clamp(t), 3);

// ───────── the world ─────────

export function createWorld(w: number, h: number, cw: number, ch: number, motion: Motion): World {
  const cols = Math.max(1, Math.ceil(w / cw));
  const rows = Math.max(1, Math.ceil(h / ch));
  const dw = cols * 2;
  const dh = rows * 4;
  const cells = cols * rows;
  const dots = dw * dh;
  const rate = new Float32Array(dots);
  for (let i = 0; i < dots; i++) rate[i] = 2.2 + 9 * hash2(i, 7, 3);
  const hash = new Float32Array(cells);
  for (let i = 0; i < cells; i++) hash[i] = hash2(i % cols, Math.floor(i / cols), 11);
  const world: World = {
    w,
    h,
    cw,
    ch,
    cols,
    rows,
    dw,
    dh,
    mask: new Float32Array(dots),
    presence: new Float32Array(dots),
    rate,
    pcell: new Float32Array(cells),
    cell: new Float32Array(cells),
    dist: new Float32Array(cells),
    hasName: false,
    version: 0,
    box: { c0: 0, r0: 0, c1: 0, r1: 0 },
    center: { x: w / 2, y: h / 2 },
    letter: Infinity,
    hero: { x: 0, y: 0, w, h },
    quiet: new Float32Array(cells),
    hash,
    pointer: { x: 0, y: 0, on: false },
    motion,
    speed: 1,
    time: 0,
  };
  setMask(world, null);
  return world;
}

export function createLayer(world: World): Layer {
  const n = world.cols * world.rows;
  return { glyph: new Int16Array(n).fill(-1), alpha: new Float32Array(n), color: new Uint8Array(n) };
}

export function clearLayer(layer: Layer): void {
  layer.glyph.fill(-1);
  layer.alpha.fill(0);
}

export interface TextSpec {
  text: string;
  /** A CSS font shorthand, e.g. `800 200px "Geist Mono Variable"`. */
  font: string;
  /** The size in it, in CSS pixels. */
  size: number;
  /** Centre x and alphabetic baseline, in CSS pixels. */
  x: number;
  y: number;
}

/** Text as dot coverage, 0–1. */
export function rasterize(world: World, specs: TextSpec[]): Float32Array {
  const out = new Float32Array(world.dw * world.dh);
  if (typeof document === "undefined" || specs.every((s) => !s.text)) return out;
  const canvas = document.createElement("canvas");
  canvas.width = world.dw;
  canvas.height = world.dh;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return out;
  ctx.scale(world.dw / world.w, world.dh / world.h);
  ctx.fillStyle = "#fff";
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  for (const spec of specs) {
    ctx.font = spec.font;
    ctx.fillText(spec.text, spec.x, spec.y);
  }
  const data = ctx.getImageData(0, 0, world.dw, world.dh).data;
  for (let i = 0; i < out.length; i++) out[i] = data[i * 4 + 3] / 255;
  return out;
}

/** Sets the name (a dot mask, and the size it's set at in pixels), or clears it; recomputes everything derived from it. */
export function setMask(world: World, mask: Float32Array | null, size = Infinity): void {
  const { cols, rows, dw, cw, ch } = world;
  world.letter = size / ch;
  if (mask) world.mask.set(mask);
  else world.mask.fill(0);
  let c0 = cols;
  let r0 = rows;
  let c1 = -1;
  let r1 = -1;
  let sx = 0;
  let sy = 0;
  let n = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      let sum = 0;
      for (let b = 0; b < 8; b++) sum += world.mask[(r * 4 + DOTS[b][1]) * dw + c * 2 + DOTS[b][0]];
      const v = sum / 8;
      world.cell[r * cols + c] = v;
      if (v > 0.2) {
        c0 = Math.min(c0, c);
        r0 = Math.min(r0, r);
        c1 = Math.max(c1, c);
        r1 = Math.max(r1, r);
        sx += (c + 0.5) * cw * v;
        sy += (r + 0.5) * ch * v;
        n += v;
      }
    }
  }
  world.hasName = n > 0;
  const hero = world.hero;
  if (world.hasName) {
    world.box = { c0, r0, c1, r1 };
    world.center = { x: sx / n, y: sy / n };
  } else {
    const cx = hero.x + hero.w / 2;
    const cy = hero.y + hero.h / 2;
    world.center = { x: cx, y: cy };
    const c = Math.floor(cx / cw);
    const r = Math.floor(cy / ch);
    world.box = { c0: c, r0: r, c1: c, r1: r };
  }
  distanceField(world);
  world.version++;
}

/** Two-pass chamfer distance in pixels from every cell to the name (or to the centre). */
function distanceField(world: World): void {
  const { cols, rows, cw, ch, dist, cell } = world;
  const BIG = 1e9;
  if (!world.hasName) {
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) dist[r * cols + c] = Math.hypot((c + 0.5) * cw - world.center.x, (r + 0.5) * ch - world.center.y);
    }
    return;
  }
  for (let i = 0; i < dist.length; i++) dist[i] = cell[i] > 0.3 ? 0 : BIG;
  const dg = Math.hypot(cw, ch);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      let d = dist[i];
      if (c > 0) d = Math.min(d, dist[i - 1] + cw);
      if (r > 0) {
        d = Math.min(d, dist[i - cols] + ch);
        if (c > 0) d = Math.min(d, dist[i - cols - 1] + dg);
        if (c < cols - 1) d = Math.min(d, dist[i - cols + 1] + dg);
      }
      dist[i] = d;
    }
  }
  for (let r = rows - 1; r >= 0; r--) {
    for (let c = cols - 1; c >= 0; c--) {
      const i = r * cols + c;
      let d = dist[i];
      if (c < cols - 1) d = Math.min(d, dist[i + 1] + cw);
      if (r < rows - 1) {
        d = Math.min(d, dist[i + cols] + ch);
        if (c < cols - 1) d = Math.min(d, dist[i + cols + 1] + dg);
        if (c > 0) d = Math.min(d, dist[i + cols - 1] + dg);
      }
      dist[i] = d;
    }
  }
}

/** Marks where text sits, feathered, so the art can give it room. */
export function setQuiet(world: World, rects: Rect[]): void {
  const { cols, rows, cw, ch, quiet } = world;
  quiet.fill(0);
  const feather = 28;
  for (const rect of rects) {
    const c0 = Math.max(0, Math.floor((rect.x - feather) / cw));
    const c1 = Math.min(cols - 1, Math.ceil((rect.x + rect.w + feather) / cw));
    const r0 = Math.max(0, Math.floor((rect.y - feather) / ch));
    const r1 = Math.min(rows - 1, Math.ceil((rect.y + rect.h + feather) / ch));
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const x = (c + 0.5) * cw;
        const y = (r + 0.5) * ch;
        const dx = Math.max(rect.x - x, 0, x - rect.x - rect.w);
        const dy = Math.max(rect.y - y, 0, y - rect.y - rect.h);
        const v = 1 - smooth(0, feather, Math.hypot(dx, dy));
        const i = r * cols + c;
        if (v > quiet[i]) quiet[i] = v;
      }
    }
  }
}

/** Moves every dot towards the mask; refreshes the per-cell presence. */
export function settle(world: World, dt: number, instantly = false): void {
  const { mask, presence, rate, dw, cols, rows, pcell } = world;
  const k = dt * world.speed;
  for (let i = 0; i < presence.length; i++) {
    const target = mask[i] > 0.42 ? 1 : 0;
    const p = presence[i];
    if (p === target) continue;
    presence[i] = instantly ? target : p + (target - p) * (1 - Math.exp(-rate[i] * k));
    if (Math.abs(presence[i] - target) < 0.002) presence[i] = target;
  }
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      let sum = 0;
      for (let b = 0; b < 8; b++) sum += presence[(r * 4 + DOTS[b][1]) * dw + c * 2 + DOTS[b][0]];
      pcell[r * cols + c] = sum / 8;
    }
  }
}

// ───────── drawing ─────────

export interface Atlas {
  canvas: HTMLCanvasElement;
  /** Cell size in device pixels. */
  W: number;
  H: number;
  perRow: number;
  rowsPerColor: number;
}

const FONT_STACK = '"Geist Mono Variable", ui-monospace, "SF Mono", Menlo, "Apple Symbols", "Segoe UI Symbol", "Noto Sans Symbols 2", "Noto Sans Symbols", monospace';

/** Every glyph a system uses, in every colour of its palette, drawn once. Braille is drawn as real dots. */
export function buildAtlas(glyphs: string[], colors: string[], W: number, H: number): Atlas {
  const total = BRAILLE + glyphs.length;
  const perRow = 32;
  const rowsPerColor = Math.ceil(total / perRow);
  const canvas = document.createElement("canvas");
  canvas.width = perRow * W;
  canvas.height = rowsPerColor * H * colors.length;
  const ctx = canvas.getContext("2d")!;
  const radius = Math.max(0.55, Math.min(W * 0.15, H * 0.082));
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `500 ${Math.round(H * 0.74)}px ${FONT_STACK}`;
  colors.forEach((color, k) => {
    ctx.fillStyle = color;
    for (let g = 0; g < total; g++) {
      const x = (g % perRow) * W;
      const y = (k * rowsPerColor + Math.floor(g / perRow)) * H;
      if (g < BRAILLE) {
        for (let b = 0; b < 8; b++) {
          if (!(g & (1 << b))) continue;
          ctx.beginPath();
          ctx.arc(x + W * (0.25 + 0.5 * DOTS[b][0]), y + H * (0.125 + 0.25 * DOTS[b][1]), radius, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        ctx.fillText(glyphs[g - BRAILLE], x + W / 2, y + H * 0.54);
      }
    }
  });
  return { canvas, W, H, perRow, rowsPerColor };
}

/** A cheap, stable scramble glyph for cells caught between two artworks. */
const morphGlyph = (i: number, t: number) => Math.floor(hash2(i, Math.floor(t * 12), 5) * 255) + 1;

/**
 * Draws a band of rows. `from` is the outgoing artwork during a transition:
 * each cell switches at its own moment, and cells at the edge of the change
 * show a scrambled dot pattern, so one artwork morphs into the next.
 */
export function render(
  ctx: CanvasRenderingContext2D,
  world: World,
  layer: Layer,
  atlas: Atlas,
  rows: [number, number],
  offsetY: number,
  dpr: number,
  from?: { layer: Layer; atlas: Atlas; progress: number },
): void {
  const { cols, cw, ch, quiet, hash, pointer } = world;
  const { W, H } = atlas;
  const px = pointer.on ? pointer.x : -1e6;
  const py = pointer.on ? pointer.y : -1e6;
  const r0 = Math.max(0, rows[0]);
  const r1 = Math.min(world.rows - 1, rows[1]);
  for (let r = r0; r <= r1; r++) {
    const dy = Math.round((r * ch - offsetY) * dpr);
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      let L = layer;
      let A = atlas;
      let g: number;
      let a: number;
      let col: number;
      if (from) {
        const edge = hash[i] - from.progress;
        if (edge > 0.07) {
          L = from.layer;
          A = from.atlas;
        } else if (edge > -0.07) {
          const a1 = Math.max(layer.alpha[i], from.layer.alpha[i]);
          if (a1 < 0.02) continue;
          g = morphGlyph(i, world.time);
          a = a1 * 0.7;
          col = layer.glyph[i] >= 0 ? layer.color[i] : 1;
          draw(ctx, atlas, g, col, a * (1 - quiet[i] * 0.9), c, dy, W, H, cw, dpr);
          continue;
        }
      }
      g = L.glyph[i];
      if (g < 0) continue;
      a = L.alpha[i];
      if (a < 0.02) continue;
      // a soft lantern around the pointer
      const lx = (c + 0.5) * cw - px;
      const ly = (r + 0.5) * ch - py;
      const near = lx * lx + ly * ly;
      if (near < 14400) a = Math.min(1, a * (1 + 0.6 * (1 - near / 14400)));
      a *= 1 - quiet[i] * 0.9;
      if (a < 0.02) continue;
      draw(ctx, A, g, L.color[i], a, c, dy, W, H, cw, dpr);
    }
  }
}

function draw(ctx: CanvasRenderingContext2D, atlas: Atlas, g: number, color: number, a: number, c: number, dy: number, W: number, H: number, cw: number, dpr: number) {
  const sx = (g % atlas.perRow) * W;
  const sy = (color * atlas.rowsPerColor + Math.floor(g / atlas.perRow)) * H;
  ctx.globalAlpha = a > 1 ? 1 : a;
  ctx.drawImage(atlas.canvas, sx, sy, W, H, Math.round(c * cw * dpr), dy, W, H);
}
