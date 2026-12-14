/**
 * The self-portrait's arithmetic, apart from any drawing: how the photo's tone
 * becomes the size of a dot, how a lattice of dots is laid over a box, when
 * each dot develops while the print comes up, and how the pointer's light
 * falls. Pure and deterministic; engraving.ts only draws.
 */

/** What a pixel of the map is: wall (nothing), hair, or face. */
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
 * (the forehead glows, the eyes are dark) and the hair is a faint grain so its
 * outline survives; on paper it is the other way round, as an engraving would
 * be: dark is dense. Kept quiet on purpose: this is a small print on a page,
 * not a poster.
 */
export function density(tone: number, kind: Kind, light: boolean): number {
  if (kind === WALL) return 0;
  const t = tone / 255;
  if (light) {
    return kind === HAIR ? clamp01(0.62 + (1 - t) * 0.38) : clamp01(smoothstep(0.03, 0.9, 1 - t) * 0.78 + 0.03);
  }
  return kind === HAIR ? clamp01(0.1 + t * 1.3) * 0.42 : smoothstep(0.05, 0.98, Math.pow(t, 1.05)) * 0.7;
}

// ───────── the lattice ─────────

export interface Grid {
  /** One lattice step, in device pixels. */
  half: number;
  /** Dots across and down. */
  cols: number;
  rows: number;
  /** Device pixels of the whole canvas. */
  width: number;
  height: number;
}

/**
 * A lattice of dots over a box. The step follows the width (finer on a small
 * print than on a big one, never coarser than a few pixels) and is a whole
 * number of device pixels so the dots never blur.
 */
export function gridFor(cssW: number, cssH: number, dpr: number): Grid {
  const pitch = Math.min(3.4, Math.max(2.4, cssW / 150));
  // a halftone dot needs a few pixels to have a size at all: on a plain screen the step is never under five
  const half = Math.max(5, Math.round(pitch * dpr));
  const width = Math.max(1, Math.round(cssW * dpr));
  const height = Math.max(1, Math.round(cssH * dpr));
  // every other row is shifted half a step, so there is one more column to catch the spill
  return { half, cols: Math.ceil(width / half) + 1, rows: Math.ceil(height / half), width, height };
}

export interface Placement {
  /** Device pixels per map pixel. */
  scale: number;
  /** Device pixel column and row of the photo's top left corner. */
  left: number;
  top: number;
}

/** The photo covers the box's width, `zoom` times over, and sits on its floor. */
export function placement(grid: Grid, mapW: number, mapH: number, zoom = 1): Placement {
  const scale = (grid.width / mapW) * zoom;
  return { scale, left: (grid.width - mapW * scale) / 2, top: grid.height - mapH * scale };
}

// ───────── developing ─────────

/** When a dot develops while the print comes up, 0–0.7: the eyes first, then outward. */
export function arrival(distance: number, jitter: number): number {
  return Math.min(0.7, distance * 0.95 + jitter * 0.25);
}

/** How far a dot has come, 0–1, when the whole print is `p` of the way (a dot takes 0.3 of it). */
export function develop(p: number, at: number): number {
  return smoothstep(0, 1, (p - at) / 0.3);
}

// ───────── the pointer ─────────

/** How strongly the pointer's light holds a point: 1 at its centre, softly 0 at its rim. */
export function lensWeight(dist: number, radius: number): number {
  return smoothstep(radius, radius * 0.3, dist);
}

/** Moods nudge the density a little: a drowsy portrait is fainter, a wide-eyed one brighter. */
export const MOOD_BIAS = { neutral: 0, brow: 0.03, squint: -0.04, wide: 0.07, drowsy: -0.09 } as const;
