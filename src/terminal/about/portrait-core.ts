/**
 * The self-portrait's arithmetic, apart from any drawing: how the photo's tone
 * becomes dots, how the dots are dithered, how a grid of braille cells is laid
 * over a box, when each cell arrives while the portrait resolves, and what the
 * "words" medium is made of. Pure and deterministic; engraving.ts only draws.
 */

/** The ramp the portrait was first drawn with, sparse to dense. */
export const RAMP = " .:-=+*#%@";
/** What the portrait is made of before it is anything: loose symbols. */
export const SYMBOLS = "/\\|-_=+*#%:;.,'`~^";
/** The words medium is set in the page's own motto, over and over. */
export const STREAM = "think it through. then act. ";

export type Medium = "dots" | "characters" | "words";
export const MEDIUMS: readonly Medium[] = ["dots", "characters", "words"];

/** What a cell in the map is: wall (nothing), hair, or face. */
export const WALL = 0;
export const HAIR = 1;
export const FACE = 2;
export type Kind = typeof WALL | typeof HAIR | typeof FACE;

/** The map's alpha says what each pixel is. */
export function kindOfAlpha(alpha: number): Kind {
  return alpha < 40 ? WALL : alpha < 200 ? HAIR : FACE;
}

export const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
export const smoothstep = (e0: number, e1: number, x: number) => {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
};

/** How many sizes a halftone dot comes in (0 is no dot at all). */
export const LEVELS = 14;

/** The size step of a dot for a density: area follows tone, as in a printed halftone. */
export function level(d: number): number {
  return Math.max(0, Math.min(LEVELS, Math.round(clamp01(d) * LEVELS)));
}

/** A dot's radius at a level, as a fraction of the lattice pitch. */
export function radius(l: number): number {
  return 0.58 * Math.sqrt(l / LEVELS);
}

/**
 * How much ink a point of the photo gets, 0–1. On a dark theme light is ink
 * (the forehead glows, the eyes are dark voids) and the hair is a faint grain
 * so its outline survives; on paper it is the other way round, as an engraving
 * would be: dark is dense. The middle is stretched a little so the brows and
 * the eyes stay crisp.
 */
export function density(tone: number, kind: Kind, light: boolean): number {
  if (kind === WALL) return 0;
  const t = tone / 255;
  if (light) {
    return kind === HAIR ? clamp01(0.62 + (1 - t) * 0.38) : clamp01(smoothstep(0.03, 0.9, 1 - t) * 0.72 + 0.03);
  }
  return kind === HAIR ? clamp01(0.06 + t * 1.2) * 0.22 : smoothstep(0.05, 0.98, Math.pow(t, 1.05)) * 0.6;
}

/** Characters carry less tone than dots: stretch the middle so a face still reads in them. */
export function inkOf(m: number): number {
  return Math.pow(clamp01((m - 0.08) / 0.9), 1.7);
}

/** The ramp glyph for a density. */
export function rampGlyph(m: number): string {
  return RAMP[Math.round(clamp01(m) * (RAMP.length - 1))];
}

// ───────── the grid ─────────

export interface Grid {
  /** Cells across and down. */
  cols: number;
  rows: number;
  /** One cell, in device pixels: two dots across, four down. */
  W: number;
  H: number;
  /** One dot's pitch, in device pixels. */
  half: number;
  /** Device pixels of the whole canvas. */
  width: number;
  height: number;
}

/**
 * Braille cells laid over a box. The dot pitch follows the width (finer on a
 * phone than on a wide desktop, but never coarser than a few pixels), and is a
 * whole number of device pixels so the dots never blur.
 */
export function gridFor(cssW: number, cssH: number, dpr: number): Grid {
  const pitch = Math.min(3.8, Math.max(2.8, cssW / 190));
  const half = Math.max(2, Math.round(pitch * dpr));
  const W = half * 2;
  const H = half * 4;
  const width = Math.max(1, Math.round(cssW * dpr));
  const height = Math.max(1, Math.round(cssH * dpr));
  return { cols: Math.ceil(width / W), rows: Math.ceil(height / H), W, H, half, width, height };
}

export interface Placement {
  /** Device pixels per map pixel. */
  scale: number;
  /** Device pixel column of the photo's left edge (negative when it is cropped at the sides). */
  left: number;
  /** Device pixel row of the photo's top edge (negative when it runs off the top). */
  top: number;
  /** Device pixel row of the photo's bottom edge. */
  bottom: number;
  /** How far the dust falls below it. */
  trail: number;
}

/**
 * The photo covers the box's width and sits on its floor, a trail of dust
 * beneath: the top of the head runs off the page, the eyes stay in view.
 */
export function placement(grid: Grid, mapW: number, mapH: number, cssW: number, trailFrac = cssW < 600 ? 0.18 : 0.22): Placement {
  // on a narrow screen the face is brought closer, so the eyes are still the picture
  const zoom = 1 + 0.46 * clamp01((720 - cssW) / 340);
  const scale = (grid.width / mapW) * zoom;
  const trail = Math.round(grid.height * trailFrac);
  const bottom = grid.height - trail;
  return { scale, left: (grid.width - mapW * scale) / 2, top: bottom - mapH * scale, bottom, trail };
}

/**
 * How present the picture is at a point of the box, 0–1: it thins out at the
 * edges that meet the page (`left`, `right`, `top` are fractions of the box).
 * `ragged` (a noise value 0–1) tears the edge instead of trimming it.
 */
export function edgeFade(x: number, y: number, w: number, h: number, edges: { left: number; right: number; top: number }, ragged = 0.5): number {
  const side = Math.min(edges.left > 0 ? smoothstep(0, w * edges.left, x) : 1, edges.right > 0 ? smoothstep(0, w * edges.right, w - x) : 1);
  const top = edges.top > 0 ? smoothstep(0, h * edges.top, y) : 1;
  const v = side * top;
  return clamp01(v + (ragged - 0.5) * 0.9 * Math.sin(Math.PI * v));
}

/**
 * Below the lower lids the face comes apart. `e` is how far through that
 * stretch a dot is (0 at the lids, 1 at the end of the dust) and `n` a noise
 * value 0–1: the front of the erosion wanders a quarter of the stretch either
 * way with it, so the picture thins out unevenly, like sand, never in a line.
 */
export function erode(e: number, n: number): number {
  return 1 - smoothstep(0.3, 1, e + (n - 0.5) * 0.4);
}

// ───────── arriving ─────────

/** When a cell arrives while the portrait resolves, 0–0.7: the eyes first, then outward. */
export function arrival(dx: number, dy: number, jitter: number): number {
  return Math.min(0.7, Math.hypot(dx, dy * 0.9) * 0.95 + jitter * 0.25);
}

export type Phase = "waiting" | "symbol" | "ramp" | "done";

/** Symbols first, then the old ramp, then the engraving. `p` is the whole resolve, 0–1. */
export function phaseOf(p: number, at: number): Phase {
  const local = (p - at) / 0.3;
  if (local < 0) return "waiting";
  if (local < 0.4) return "symbol";
  if (local < 0.7) return "ramp";
  return "done";
}

// ───────── the pointer ─────────

/** How strongly the pointer's light holds a cell: 1 at its centre, softly 0 at its rim. */
export function lensWeight(dist: number, radius: number): number {
  return smoothstep(radius, radius * 0.3, dist);
}

// ───────── words ─────────

/** For each of the first `n` lit cells (in reading order), the stream's character and whether it belongs to "act". */
export function wordsFor(lit: ArrayLike<number>, threshold = 0.1): { ch: Int8Array; act: Uint8Array } {
  const n = lit.length;
  const ch = new Int8Array(n).fill(-1);
  const act = new Uint8Array(n);
  const actAt = new Set<number>();
  for (let i = 0; i < STREAM.length; i++) {
    if (STREAM.startsWith("act", i) && STREAM[i - 1] === " ") for (let k = 0; k < 3; k++) actAt.add(i + k);
  }
  let k = 0;
  for (let i = 0; i < n; i++) {
    if (lit[i] < threshold) continue;
    const at = k % STREAM.length;
    ch[i] = at;
    act[i] = actAt.has(at) ? 1 : 0;
    k++;
  }
  return { ch, act };
}

/** Moods nudge the density a little: a drowsy portrait is fainter, a wide-eyed one brighter. */
export const MOOD_BIAS = { neutral: 0, brow: 0.03, squint: -0.04, wide: 0.07, drowsy: -0.09 } as const;
