import { hash2 } from "../greet/art/engine";

/**
 * The pond's geometry and motion, as pure functions of size and time: shared
 * by the renderer (water.ts) and the page around it (where the duck's words
 * float, where the duck can be poked). Nothing in here draws.
 *
 * Distances are CSS pixels. The duck is designed 100 units long, facing
 * right, its waterline at y = 0, up negative.
 */

export interface PondLayout {
  w: number;
  h: number;
  /** Where the far water begins; above it, only mist. */
  horizon: number;
  /** Where the duck sits on the water. */
  waterline: number;
  /** The duck's resting place, across. */
  duckX: number;
  /** The duck's length; a unit is a hundredth of it. */
  duckLen: number;
  /** How far the duck wanders from its resting place, either way. */
  wander: number;
  /** A tall pond beside the notebook, or a band above it. */
  portrait: boolean;
}

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);

/** One character cell of the pond, CSS pixels: two dots across, four down. */
export const CELL = { w: 6, h: 11 };

/** The pond drawn into a box of this size: whole cells only, from the top left. */
export function pondGrid(w: number, h: number): { cols: number; rows: number; layout: PondLayout } {
  const cols = Math.max(20, Math.floor(w / CELL.w));
  const rows = Math.max(8, Math.floor(h / CELL.h));
  return { cols, rows, layout: pondLayout(cols * CELL.w, rows * CELL.h) };
}

export function pondLayout(w: number, h: number): PondLayout {
  const portrait = h > w * 0.9;
  if (portrait) {
    const duckLen = clamp(Math.min(w * 0.5, h * 0.36), 110, 210);
    return { w, h, horizon: h * 0.12, waterline: h * 0.4, duckX: w * 0.5, duckLen, wander: Math.min(30, w * 0.06), portrait };
  }
  const duckLen = clamp(Math.min(w * (w < 480 ? 0.37 : 0.32), h * 0.62), 96, 190);
  return { w, h, horizon: h * 0.18, waterline: h * 0.6, duckX: w * (w > 520 ? 0.6 : 0.54), duckLen, wander: Math.min(34, w * 0.05), portrait };
}

/** How high the duck stands above the water, in units (the top of its head). */
export const DUCK_TOP = 62;
/** How far its reflection reaches under the water, in units. */
export const DUCK_REFLECTION = 44;

// ───────── the duck's own motion ─────────

/** Drift around the resting place, -1 to 1: slow, never quite repeating. */
export function drift(t: number): number {
  return Math.sin(t * 0.071) * 0.62 + Math.sin(t * 0.0313 + 1.3) * 0.38;
}

/** Which way it's drifting: the sign of drift's slope. */
export function driftHeading(t: number): number {
  return Math.cos(t * 0.071) * 0.071 * 0.62 + Math.cos(t * 0.0313 + 1.3) * 0.0313 * 0.38;
}

/** Bobbing on the water: height in units, and a slight roll in radians. */
export function bob(t: number): { y: number; roll: number } {
  return { y: Math.sin(t * 1.25) * 1.1 + Math.sin(t * 0.43 + 2) * 0.6, roll: Math.sin(t * 0.9 + 0.4) * 0.022 };
}

const BLINK_EVERY = 4.2;
const BLINK_FOR = 0.13;

/** Whether the eye is shut at time t: a blink somewhere in every few seconds, sometimes two. */
export function blinking(t: number, seed = 0): boolean {
  const k = Math.floor(t / BLINK_EVERY);
  const at = k * BLINK_EVERY + 0.6 + hash2(k, seed, 3) * 2.8;
  if (t >= at && t < at + BLINK_FOR) return true;
  const twice = hash2(k, seed, 4) < 0.25;
  return twice && t >= at + 0.32 && t < at + 0.32 + BLINK_FOR;
}

/** The hop when poked: height in units (up is negative), settling within about a second and a half. */
export function hop(age: number): number {
  if (age < 0 || age > 1.6) return 0;
  return -7.5 * Math.exp(-3.4 * age) * Math.sin(age * 10.5);
}

/** A nod, twice, forwards: the head's angle in radians (positive dips the beak). */
export function nod(age: number): number {
  if (age < 0 || age > 1.7) return 0;
  const s = Math.sin((Math.PI * age) / 0.85);
  return 0.3 * s * s * (1 - age / 2.4);
}

// ───────── ripples ─────────

export type RippleKind = "paddle" | "splash" | "drop" | "poke" | "settle" | "sink";

export interface RippleSpec {
  /** Pixels a second. */
  speed: number;
  /** Rings in the train, and the gap between them. */
  crests: number;
  spacing: number;
  /** Half-width of a ring, pixels. */
  width: number;
  /** How quickly it fades, per second. */
  decay: number;
  amp: number;
}

export const RIPPLES: Record<RippleKind, RippleSpec> = {
  // typing: the duck paddles
  paddle: { speed: 24, crests: 1, spacing: 0, width: 1.7, decay: 1.5, amp: 0.55 },
  // a tap on the water
  splash: { speed: 46, crests: 3, spacing: 8, width: 2.1, decay: 0.85, amp: 1 },
  // a thought set down
  drop: { speed: 36, crests: 2, spacing: 5, width: 1.9, decay: 0.55, amp: 1 },
  poke: { speed: 34, crests: 2, spacing: 7, width: 2, decay: 1, amp: 0.85 },
  // the end: one slow ring out to the edges
  settle: { speed: 58, crests: 1, spacing: 0, width: 2.8, decay: 0.3, amp: 0.85 },
  // forgetting: a thought goes under
  sink: { speed: 20, crests: 1, spacing: 0, width: 1.5, decay: 1.3, amp: 0.6 },
};

/** Rings look like ellipses on water seen at a low angle. */
export const RING_ASPECT = 0.34;

/** How strongly a ripple shows at distance d (already corrected for the angle), age seconds after it began: 0 to about 1. */
export function crest(d: number, age: number, spec: RippleSpec): number {
  if (age < 0) return 0;
  const fade = spec.amp * Math.exp(-spec.decay * age);
  if (fade < 0.02) return 0;
  let v = 0;
  for (let k = 0; k < spec.crests; k++) {
    const front = spec.speed * age - k * spec.spacing;
    if (front <= 0) continue;
    const x = (d - front) / spec.width;
    if (x > 4 || x < -4) continue;
    v += Math.exp(-x * x) * Math.pow(0.62, k);
  }
  // rings thin out as they spread
  return (v * fade) / (1 + d / 140);
}

/** Whether a ripple still shows anywhere. */
export function alive(age: number, spec: RippleSpec): boolean {
  return spec.amp * Math.exp(-spec.decay * age) >= 0.02;
}

/** The furthest a ripple reaches at this age, pixels (for drawing only where it is). */
export function reach(age: number, spec: RippleSpec): number {
  return Math.max(0, spec.speed * age) + spec.width * 4;
}

// ───────── thoughts on the water ─────────

/** How much bigger things look nearer the viewer: 0.6 at the horizon to 1.2 at the bottom. */
export function nearness(y: number, L: PondLayout): number {
  return 0.6 + 0.6 * clamp((y - L.horizon) / (L.h - L.horizon), 0, 1);
}

/**
 * Where the nth thought floats: on a golden-angle spiral around the duck,
 * clear of it and its reflection, inside the water. It depends only on n and
 * the pond's size, so a thought never moves when another arrives.
 */
export function lightHome(n: number, L: PondLayout): { x: number; y: number } {
  const turn = Math.floor(n / 21);
  const i = n % 21;
  const a = i * 2.39996 + 0.9 + turn * 0.7;
  const r = 0.34 + 0.66 * Math.sqrt((i + 0.5 + turn * 0.37) / 21.4);
  const below = L.h - L.waterline;
  const above = L.waterline - L.horizon;
  const cy = L.waterline + below * 0.2;
  const ax = Math.min(L.w * 0.42, L.duckLen * 2.6);
  const ay = Math.sin(a) > 0 ? below * 0.78 : above * 0.85;
  let x = L.duckX + Math.cos(a) * r * ax;
  let y = cy + Math.sin(a) * r * ay;
  y = clamp(y, L.horizon + above * 0.18, L.h - 10);
  // never on the duck, nor in its reflection
  const half = L.duckLen * 0.62;
  const top = L.waterline - L.duckLen * 0.66;
  const bottom = L.waterline + L.duckLen * 0.46;
  if (Math.abs(x - L.duckX) < half && y > top && y < bottom) x = L.duckX + (x < L.duckX ? -half : half) * (1 + 0.15 * hash2(n, 1, 9));
  return { x: clamp(x, L.w * 0.07, L.w * 0.93), y };
}

/** At the end, the thoughts line up on the near water in the order they were written. */
export function lightRow(n: number, count: number, L: PondLayout): { x: number; y: number } {
  const span = Math.min(L.w * 0.76, Math.max(60, (count - 1) * 30));
  const x0 = L.duckX - span / 2;
  const f = count <= 1 ? 0.5 : n / (count - 1);
  const x = clamp(x0 + span * f, L.w * 0.08, L.w * 0.92);
  return { x, y: L.waterline + (L.h - L.waterline) * 0.62 };
}

/** Ease in and out, 0 to 1. */
export function ease(t: number): number {
  const c = clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
}
