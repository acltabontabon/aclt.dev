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
/** Below the photo: dust that used to be the rest of the face. */
export const DUST = 3;
export type Kind = typeof WALL | typeof HAIR | typeof FACE | typeof DUST;

/** The map's alpha says what each pixel is. */
export function kindOfAlpha(alpha: number): Kind {
  return alpha < 40 ? WALL : alpha < 200 ? HAIR : FACE;
}

export const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
export const smoothstep = (e0: number, e1: number, x: number) => {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
};

/**
 * Interleaved gradient noise: a stable, fine-grained threshold for every dot.
 * Where a dot's density beats it, the dot is cut.
 */
export function threshold(x: number, y: number): number {
  const f = 0.06711056 * x + 0.00583715 * y;
  const g = (f - Math.floor(f)) * 52.9829189;
  return g - Math.floor(g);
}

/**
 * How much ink a point of the photo gets, 0–1. On a dark theme light is ink
 * (the forehead glows, the eyes are dark voids) and the hair is a faint grain
 * so its outline survives; on paper it is the other way round, as an engraving
 * would be: dark is dense.
 */
export function density(tone: number, kind: Kind, light: boolean): number {
  if (kind === WALL) return 0;
  const t = tone / 255;
  if (light) {
    return kind === HAIR ? clamp01(0.6 + (1 - t) * 0.4) : clamp01((1 - t) * 0.96 + 0.05);
  }
  return kind === HAIR ? clamp01(0.07 + t * 1.5) * 0.7 : clamp01(Math.pow(t, 1.12) * 1.06);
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
  const pitch = Math.min(3.3, Math.max(2.4, cssW / 360));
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
export function placement(grid: Grid, mapW: number, mapH: number, trailFrac = 0.17): Placement {
  const scale = grid.width / mapW;
  const trail = Math.round(grid.height * trailFrac);
  const bottom = grid.height - trail;
  return { scale, top: bottom - mapH * scale, bottom, trail };
}

/** How present the picture is at a point of the box, 0–1: it thins out at the sides and at the top. */
export function vignette(x: number, y: number, w: number, h: number): number {
  const side = Math.min(smoothstep(0, w * 0.045, x), smoothstep(0, w * 0.045, w - x));
  const top = smoothstep(0, h * 0.16, y);
  return side * top;
}

/**
 * The photo's own lower edge thins before the dust starts: `u` is how far
 * down the stretch between the lower lids and the bottom of the photo we are.
 */
export function floorFade(u: number): number {
  return 1 - 0.55 * smoothstep(0, 1, u);
}

/** How far down a column's dust falls, as a fraction of the trail, 0.15–1. */
export function dustLength(col: number, hash: number, wave: number): number {
  return 0.15 + 0.85 * Math.pow(clamp01(hash * 0.55 + wave * 0.6), 1.5);
}

/** The density of dust `f` of the way down its fall (0 at the photo, 1 at the end). */
export function dustFall(base: number, f: number, length: number): number {
  const x = clamp01(1 - f / length);
  return base * Math.pow(x, 1.5) * 0.9;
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

/** How strongly the lens holds a cell: 1 at its centre, softly 0 at its rim. */
export function lensWeight(dist: number, radius: number): number {
  return smoothstep(radius, radius * 0.3, dist);
}

/** What the lens shows instead: dots become characters, anything else becomes dots. */
export function otherMedium(m: Medium): Medium {
  return m === "dots" ? "characters" : "dots";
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
