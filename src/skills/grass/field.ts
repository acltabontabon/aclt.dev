import { hash2, noise, smooth } from "../greet/art/engine";

/**
 * The meadow's geometry and physics, without a canvas.
 *
 * The field is set in type. Every row of it is a line of text at its own
 * size, small at the horizon and larger as it comes closer, so distance is
 * the type getting smaller. Each character is a blade, rooted at its
 * baseline and turned about that root by the wind and by the visitor's hand.
 */

export { hash2, noise, smooth };

export interface Row {
  /** Baseline, in CSS pixels from the top of the scene. */
  y: number;
  /** Font size in CSS pixels. */
  size: number;
  /** 0 at the horizon, 1 at the bottom edge. */
  depth: number;
}

/** Monospace advance, as a share of the font size (Geist Mono). */
export const ADVANCE = 0.6;

/**
 * The rows of the meadow, from the horizon to just past the bottom edge.
 * Sizes grow with depth; rows are set a little tighter than their size so
 * blades overlap the row behind them, as grass does.
 */
export function meadowRows(top: number, bottom: number, small: number, large: number, leading = 0.74): Row[] {
  const rows: Row[] = [];
  const span = Math.max(1, bottom - top);
  let y = top + small * 0.5;
  for (let guard = 0; guard < 400 && y < bottom + large * 0.6; guard++) {
    const depth = Math.min(1, Math.max(0, (y - top) / span));
    const size = small + (large - small) * Math.pow(depth, 1.35);
    rows.push({ y, size, depth });
    y += Math.max(2, size * leading);
  }
  return rows;
}

// ───────── wind ─────────

/**
 * How far a blade leans in the wind, about -1 to 1 (positive: its tip to the
 * right). A steady lean, gusts that travel across the field as waves you can
 * see, and each blade's own small flutter.
 */
export function wind(x: number, depth: number, t: number, strength: number, phase: number): number {
  const lean = 0.18 * strength;
  // gusts roll in from the left; the field nearer the viewer moves faster across the screen
  const travel = t * (0.16 + 0.1 * depth);
  const g = noise(x * 2.6 - travel * 2.2, depth * 2.4 + t * 0.04, 3);
  const gust = smooth(0.42, 0.85, g) * 0.75 * strength;
  const sway = Math.sin(t * (1.1 + 0.5 * depth) + x * 9 + phase * 6.283) * 0.07;
  const flutter = Math.sin(t * 3.7 + phase * 40) * 0.03 * strength;
  return lean + gust + sway + flutter;
}

/** How much a gust is passing at a point, 0–1: the field shows the pale side of its blades there. */
export function gustAt(x: number, depth: number, t: number): number {
  const travel = t * (0.16 + 0.1 * depth);
  return smooth(0.5, 0.88, noise(x * 2.6 - travel * 2.2, depth * 2.4 + t * 0.04, 3));
}

/** Cloud shadows crossing the field, 0–1. */
export function shadowAt(x: number, depth: number, t: number, cover: number): number {
  if (cover < 0.05) return 0;
  const n =
    noise(x * 1.7 - t * 0.018, depth * 1.2 + 4, 41) * 0.75 + noise(x * 4 - t * 0.03, depth * 3, 43) * 0.25;
  return smooth(1 - cover * 0.75, 1.05 - cover * 0.6, n);
}

// ───────── glyphs ─────────

/** Blades: mostly upright strokes, some with a little weight at the top. */
/** Blades are the terminal's own strokes: box-drawing verticals, whole and half, light and heavy. */
const FAR = ["'", "'", ",", ".", "`", "'", "╵", ":", ";"];
const MID = ["│", "╵", "'", "|", ",", "╵", "│", ":", "'", "│"];
const NEAR = ["│", "│", "╵", "|", "┃", "╹", "'", "│", "╵", "!"];

/** Every character a blade can be. */
export const BLADES = [...new Set([...FAR, ...MID, ...NEAR])];

export function bladeGlyph(h: number, depth: number): string {
  const set = depth < 0.22 ? FAR : depth < 0.55 ? MID : NEAR;
  return set[Math.floor(h * set.length) % set.length];
}

export type FlowerKind = 0 | 1 | 2 | 3;

/** Wildflowers, by kind: their heads, and how tall their stems stand over the grass. */
export const FLOWERS: { heads: string[]; tall: number }[] = [
  { heads: ["*", "*", "+"], tall: 1.35 }, // daisies
  { heads: ["•", "•", "°"], tall: 1.2 }, // buttercups
  { heads: ["*", "*", "°"], tall: 1.5 }, // knapweed and clover
  { heads: ["'", ":", "¡"], tall: 1.65 }, // lavender, a spike of small marks
];

/**
 * Where flowers grow: in drifts, like a painter's dabs of one colour, never
 * evenly. Returns a kind, or -1 for grass.
 */
export function flowerAt(x: number, depth: number, h: number, seed: number): FlowerKind | -1 {
  if (depth < 0.12) return -1;
  const drift = noise(x * 5.5 + seed, depth * 4, 61);
  if (drift < 0.54) return -1;
  const chance = smooth(0.54, 0.85, drift) * 0.22 * (0.4 + 0.6 * depth);
  if (h > chance) return -1;
  const kind = Math.floor(noise(x * 2.2 + seed * 3, depth * 1.5, 67) * 4.4) % 4;
  return kind as FlowerKind;
}

// ───────── touch ─────────

/**
 * The visitor's hand in the grass: a coarse grid over the meadow with two
 * fields. A spring per cell (a blade pushed aside bends, then wobbles back),
 * and a gentle wave field for ripples, so a tap sends a ring through the
 * vegetation. Screen space: the grid's cells are wider than tall, which is
 * what a circle on the ground looks like from here.
 */
/** Ripple steps a second: what a 60 Hz screen has always seen. */
const WAVE_PACE = 60;

export class TouchField {
  readonly cols: number;
  readonly rows: number;
  bend: Float32Array;
  vel: Float32Array;
  wave: Float32Array;
  prev: Float32Array;
  private next: Float32Array;
  /** Whether anything still moves: when not, a frame needs no physics. */
  awake = false;
  /** The part of a ripple step that a frame was too short to take, carried to the next. */
  private owed = 0;

  constructor(cols: number, rows: number) {
    this.cols = cols;
    this.rows = rows;
    const n = cols * rows;
    this.bend = new Float32Array(n);
    this.vel = new Float32Array(n);
    this.wave = new Float32Array(n);
    this.prev = new Float32Array(n);
    this.next = new Float32Array(n);
  }

  /**
   * A hand moving through, at (u, v) in 0–1 over the meadow, moving du across
   * per second. Blades in its path are pushed along with it and parted
   * around it.
   */
  brush(u: number, v: number, du: number, radius = 0.06) {
    const { cols, rows } = this;
    const cx = u * cols;
    const cy = v * rows;
    const rx = radius * cols;
    const ry = radius * cols * 0.5;
    const push = Math.max(-6, Math.min(6, du * 3));
    for (let j = Math.max(0, Math.floor(cy - ry)); j <= Math.min(rows - 1, Math.ceil(cy + ry)); j++) {
      for (let i = Math.max(0, Math.floor(cx - rx)); i <= Math.min(cols - 1, Math.ceil(cx + rx)); i++) {
        const dx = (i + 0.5 - cx) / rx;
        const dy = (j + 0.5 - cy) / ry;
        const r = dx * dx + dy * dy;
        if (r >= 1) continue;
        const f = (1 - r) * (1 - r);
        const k = j * cols + i;
        this.vel[k] += (push + Math.sign(dx) * 2.2) * f;
      }
    }
    this.awake = true;
  }

  /** A tap: a ring that runs out through the grass. */
  ripple(u: number, v: number, strength = 1) {
    const { cols, rows } = this;
    const ci = Math.round(u * cols - 0.5);
    const cj = Math.round(v * rows - 0.5);
    for (let j = cj - 1; j <= cj + 1; j++) {
      for (let i = ci - 2; i <= ci + 2; i++) {
        if (i < 0 || j < 0 || i >= cols || j >= rows) continue;
        const f = 1 / (1 + Math.abs(i - ci) + Math.abs(j - cj));
        this.wave[j * cols + i] += 4 * strength * f;
      }
    }
    this.awake = true;
  }

  /** A breeze from a point: everything nearby leans away from it. */
  breeze(u: number, v: number, strength: number, radius = 0.22) {
    const { cols, rows } = this;
    const cx = u * cols;
    const cy = v * rows;
    const rx = radius * cols;
    const ry = rx * 0.45;
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const dx = (i + 0.5 - cx) / rx;
        const dy = (j + 0.5 - cy) / ry;
        const r = Math.sqrt(dx * dx + dy * dy);
        if (r >= 1 || r < 0.02) continue;
        this.vel[j * cols + i] += Math.sign(dx) * strength * (1 - r) * Math.min(1, r * 4);
      }
    }
    this.awake = true;
  }

  /** Moves everything on by dt seconds. */
  step(dt: number) {
    if (!this.awake) return;
    const { cols, rows, bend, vel, wave, prev, next } = this;
    const n = cols * rows;
    const k = 38;
    const c = 4.2;
    let energy = 0;
    for (let i = 0; i < n; i++) {
      vel[i] += (-k * bend[i] - c * vel[i]) * dt;
      bend[i] += vel[i] * dt;
      if (bend[i] > 1.4) bend[i] = 1.4;
      else if (bend[i] < -1.4) bend[i] = -1.4;
      energy += Math.abs(bend[i]) + Math.abs(vel[i]) * 0.1;
    }
    // the ripple: a damped wave, stepped at a fixed pace whatever the frame rate
    // (rounding each frame instead would run it at 30 steps a second on one screen and 120 on another)
    this.owed += dt * WAVE_PACE;
    const steps = Math.floor(this.owed);
    this.owed -= steps;
    for (let s = 0; s < steps; s++) {
      for (let j = 0; j < rows; j++) {
        for (let i = 0; i < cols; i++) {
          const q = j * cols + i;
          const l = i > 0 ? wave[q - 1] : 0;
          const r = i < cols - 1 ? wave[q + 1] : 0;
          const u = j > 0 ? wave[q - cols] : 0;
          const d = j < rows - 1 ? wave[q + cols] : 0;
          next[q] = ((l + r + u + d) * 0.5 - prev[q]) * 0.968;
        }
      }
      prev.set(wave);
      wave.set(next);
    }
    for (let i = 0; i < n; i++) energy += Math.abs(wave[i]);
    // asleep once nothing anywhere moves more than a hair
    if (energy < 0.03) {
      bend.fill(0);
      vel.fill(0);
      wave.fill(0);
      prev.fill(0);
      this.owed = 0;
      this.awake = false;
    }
  }

  /** The lean the hand and the ripples give a blade at (u, v). */
  at(u: number, v: number): number {
    if (!this.awake) return 0;
    const { cols, rows } = this;
    const x = Math.min(cols - 1.001, Math.max(0, u * cols - 0.5));
    const y = Math.min(rows - 1.001, Math.max(0, v * rows - 0.5));
    const i = Math.floor(x);
    const j = Math.floor(y);
    const fx = x - i;
    const fy = y - j;
    const q = j * cols + i;
    const b = this.bend;
    const bend =
      (b[q] * (1 - fx) + b[q + 1] * fx) * (1 - fy) + (b[q + cols] * (1 - fx) + b[q + cols + 1] * fx) * fy;
    // blades lean away from where the ring is highest
    const w = this.wave;
    const slope = (w[q + 1] - (i > 0 ? w[q - 1] : w[q])) * 0.5;
    return bend + slope * 2.2;
  }
}

// ───────── the tree ─────────

interface Branch {
  /** From and to, in tree units: x across from the trunk, y up from the ground; the tree is about 1 tall. */
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  /** Thickness at its base, in tree units. */
  w: number;
  depth: number;
}

interface Clump {
  x: number;
  y: number;
  r: number;
}

export interface Tree {
  branches: Branch[];
  clumps: Clump[];
}

/**
 * One broad tree, grown from a seed: a trunk that forks a few times, and
 * clumps of leaves at the ends of its branches. Units are relative to its
 * height, so it can be drawn at any size.
 */
export function growTree(seed: number): Tree {
  const branches: Branch[] = [];
  const clumps: Clump[] = [];
  let k = 0;
  const rnd = () => hash2(k++, seed, 91);
  const grow = (x: number, y: number, angle: number, length: number, w: number, depth: number) => {
    const x1 = x + Math.sin(angle) * length;
    const y1 = y + Math.cos(angle) * length;
    branches.push({ x0: x, y0: y, x1, y1, w, depth });
    if (depth >= 3 || length < 0.09) {
      clumps.push({ x: x1, y: y1 + 0.02, r: 0.12 + rnd() * 0.08 });
      return;
    }
    const forks = depth === 0 ? 3 : 2 + (rnd() < 0.35 ? 1 : 0);
    for (let f = 0; f < forks; f++) {
      const spread = forks === 3 ? (f - 1) * 0.62 : f === 0 ? -0.48 : 0.5;
      const a = angle * 0.55 + spread + (rnd() - 0.5) * 0.35;
      grow(x1, y1, a, length * (0.66 + rnd() * 0.16), w * 0.62, depth + 1);
    }
    // a few clumps along the way, so the crown isn't hollow
    if (depth >= 1)
      clumps.push({ x: (x + x1) / 2 + (rnd() - 0.5) * 0.08, y: (y + y1) / 2 + 0.05, r: 0.1 + rnd() * 0.06 });
  };
  grow(0, 0, (hash2(1, seed, 92) - 0.5) * 0.12, 0.36, 0.06, 0);
  return { branches, clumps };
}

// ───────── the pond ─────────

export interface Pond {
  /** Centre, in CSS pixels. */
  cx: number;
  cy: number;
  /** Half width and half height. */
  rx: number;
  ry: number;
}

/** How far inside the pond a point is: below 1 is water. The shore wobbles a little. */
export function inPond(p: Pond, x: number, y: number): number {
  const dx = (x - p.cx) / p.rx;
  const dy = (y - p.cy) / p.ry;
  const a = Math.atan2(dy, dx);
  const wobble = 1 + 0.08 * Math.sin(a * 3 + 1.3) + 0.05 * Math.sin(a * 5 + 0.4);
  return Math.sqrt(dx * dx + dy * dy) / wobble;
}
