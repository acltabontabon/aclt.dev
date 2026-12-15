import type { EffortId, ModelId } from "../types";

/**
 * The bowl: After Hours' signature. A ceramic bowl seen from a little above,
 * a zigzag band round its belly, a tangle of noodles in a broth the colour
 * of the noodle effort, a pair of chopsticks laid across the rim. It is drawn
 * the way an engraver stipples: every line is a row of fine round dots, so it
 * sits with the steam (steam.ts) and the other stipple on the site.
 *
 * Pure geometry in one frame of reference, `W` × `H` units, so the same
 * picture is prerendered as an SVG (there before any script runs) and then
 * drawn on a canvas at any size. `vessel()` is what never moves; `broth()` is
 * what simmers: the surface, the noodles shifting now and then, a bubble.
 * Nothing here reads a clock: time is an argument.
 */

/** The steam's grid (steam.ts draws on it): dots across, dots down, and a dot's pitch down as a share of across. */
export const COLS = 120;
export const ROWS = 52;
export const ASPECT = 1.13;
/** The frame, in units: one unit is one dot of the steam's grid across. */
export const W = COLS;
export const H = ROWS * ASPECT;

/** A dot's diameter, and the distance between dots along a line, in units. */
export const DOT = 0.44;
export const GAP = 0.8;

const CX = 60;
const RIM_Y = 37.3;
const A = 26; // the rim's half-width
const B = 6.1; // and half-height: a flat ellipse, seen from above
const DEPTH = 14.6;
const LIP = { a: A - 1.6, b: B - 0.95, dy: 0.25 };
const SURFACE = { y: RIM_Y + 1.6, a: A - 3.6, b: B - 2.1 };
const FOOT = { y: RIM_Y + DEPTH + 0.5, a: 10, b: 1.5 };

/** What a dot is, which decides its colour. */
export type Role = "rim" | "wall" | "shade" | "band" | "broth" | "noodle" | "stick";
export const ROLES: Role[] = ["shade", "wall", "rim", "band", "broth", "noodle", "stick"];
/** 0 faint, 1 present, 2 bright. */
export type Tone = 0 | 1 | 2;

/** A dotted line through `points` (x, y, x, y, …). */
interface Stroke {
  role: Role;
  tone: Tone;
  points: number[];
}

/** A loose dot: shading, the broth, a bubble. */
interface Speck {
  x: number;
  y: number;
  role: Role;
  tone: Tone;
}

export interface Drawing {
  strokes: Stroke[];
  specks: Speck[];
}

/** How the broth moves at a noodle effort: bubbles a second, how restless the noodles are. */
export interface Simmer {
  bubbles: number;
  restless: number;
}

export const SIMMERS: Record<EffortId, Simmer> = {
  instant: { bubbles: 0.25, restless: 0.6 },
  aldente: { bubbles: 0.5, restless: 1 },
  slow: { bubbles: 0.35, restless: 0.7 },
};

/**
 * The cook's temper, on top of the effort: the Architect keeps the pot
 * orderly, Unhinged lets it boil a little. The same bowl, a different hand.
 */
const TEMPERS: Record<ModelId, Simmer> = {
  crisgpt: { bubbles: 1, restless: 1 },
  architect: { bubbles: 0.6, restless: 0.65 },
  unhinged: { bubbles: 2.6, restless: 1.9 },
};

export function simmerFor(effort: EffortId, model: ModelId): Simmer {
  const base = SIMMERS[effort] ?? SIMMERS.aldente;
  const temper = TEMPERS[model] ?? TEMPERS.crisgpt;
  return { bubbles: base.bubbles * temper.bubbles, restless: base.restless * temper.restless };
}

const clamp = (v: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));

/** A small integer hash, 0..1: the same input always lands in the same place. */
function hash(n: number): number {
  let x = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b);
  x ^= x >>> 13;
  x = Math.imul(x, 0xc2b2ae35);
  x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}

/** The front edge of the rim at `x`, in units; NaN beside the bowl. */
export function rimFront(x: number): number {
  const u = (x - CX) / A;
  return Math.abs(u) >= 1 ? NaN : RIM_Y + B * Math.sqrt(1 - u * u);
}

/** The bottom of the bowl at `x`: a full curve, a little fuller than an ellipse. */
function bottom(x: number): number {
  const u = (x - CX) / A;
  return Math.abs(u) >= 1 ? NaN : RIM_Y + DEPTH * Math.pow(1 - u * u, 0.42);
}

/** An arc of an ellipse, from angle `from` to `to` (radians, y down). */
function arc(cx: number, cy: number, a: number, b: number, from: number, to: number, steps = 64): number[] {
  const points: number[] = [];
  for (let s = 0; s <= steps; s++) {
    const th = from + ((to - from) * s) / steps;
    points.push(cx + a * Math.cos(th), cy + b * Math.sin(th));
  }
  return points;
}

/** The chopsticks, as segments: tips to the left, a little closer together there. */
const STICKS: [number, number, number, number][] = [
  [CX - 0.66 * A, RIM_Y - 1.42 * B, CX + 1.38 * A, RIM_Y - 0.12 * B],
  [CX - 0.62 * A, RIM_Y - 1.2 * B, CX + 1.4 * A, RIM_Y + 0.26 * B],
];

/** How close a point is to the nearer chopstick. */
function nearStick(x: number, y: number): number {
  let best = Infinity;
  for (const [x0, y0, x1, y1] of STICKS) {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const t = clamp(((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy));
    best = Math.min(best, Math.hypot(x - (x0 + dx * t), y - (y0 + dy * t)));
  }
  return best;
}

/** Splits a line wherever `keep` says no: what passes under a chopstick, or out of the broth. */
function runs(points: number[], keep: (x: number, y: number) => boolean): number[][] {
  const out: number[][] = [];
  let run: number[] = [];
  for (let k = 0; k < points.length; k += 2) {
    if (keep(points[k], points[k + 1])) run.push(points[k], points[k + 1]);
    else if (run.length) {
      if (run.length >= 4) out.push(run);
      run = [];
    }
  }
  if (run.length >= 4) out.push(run);
  return out;
}

const clear = (x: number, y: number) => nearStick(x, y) > 1.05;

function add(strokes: Stroke[], role: Role, tone: Tone, points: number[], keep: (x: number, y: number) => boolean = clear): void {
  for (const run of runs(points, keep)) strokes.push({ role, tone, points: run });
}

let vesselCache: Drawing | null = null;

/** Everything that never moves: the rim, the wall with its band and shadow, the foot, the chopsticks. */
export function vessel(): Drawing {
  if (vesselCache) return vesselCache;
  const strokes: Stroke[] = [];
  const specks: Speck[] = [];

  // the rim, and the lip just inside it; the far side a little dimmer
  add(strokes, "rim", 1, arc(CX, RIM_Y, A, B, Math.PI, Math.PI * 2, 90));
  add(strokes, "rim", 2, arc(CX, RIM_Y, A, B, 0, Math.PI, 90));
  add(strokes, "rim", 0, arc(CX, RIM_Y + LIP.dy, LIP.a, LIP.b, Math.PI, Math.PI * 2, 80));
  add(strokes, "rim", 1, arc(CX, RIM_Y + LIP.dy, LIP.a, LIP.b, 0, Math.PI, 80));

  // the wall's silhouette, down each side and round the bottom
  const wall: number[] = [];
  for (let s = 0; s <= 120; s++) {
    // more samples near the sides, where it turns fastest
    const x = CX + A * Math.sin(((-1 + (2 * s) / 120) * Math.PI) / 2);
    wall.push(x, bottom(x));
  }
  add(strokes, "wall", 2, wall);

  // the band: two fine lines round the belly and a zigzag between them, bunching up towards the sides as it turns away
  const line = (v: number): number[] => {
    const points: number[] = [];
    for (let s = 0; s <= 80; s++) {
      const x = CX + A * 0.965 * Math.sin(((-1 + (2 * s) / 80) * Math.PI) / 2);
      const top = rimFront(x);
      points.push(x, top + (bottom(x) - top) * v);
    }
    return points;
  };
  add(strokes, "band", 1, line(0.2));
  add(strokes, "band", 1, line(0.47));
  const zig: number[] = [];
  const TEETH = 34;
  for (let k = 0; k <= TEETH; k++) {
    const x = CX + A * 0.94 * Math.sin(-Math.PI / 2 + (k * Math.PI) / TEETH);
    const top = rimFront(x);
    zig.push(x, top + (bottom(x) - top) * (k % 2 ? 0.25 : 0.42));
  }
  add(strokes, "band", 2, zig);

  // the light comes from the upper left: a little shadow gathers low on the right
  for (let y = RIM_Y; y < RIM_Y + DEPTH; y += 1.05) {
    for (let x = CX - A; x < CX + A; x += 1.05) {
      const n = Math.round(x * 7.3) * 1009 + Math.round(y * 5.1);
      const px = x + (hash(n) - 0.5) * 0.7;
      const py = y + (hash(n + 1) - 0.5) * 0.7;
      const top = rimFront(px);
      const end = bottom(px);
      if (!Number.isFinite(top) || py < top || py > end - 0.9) continue;
      const v = (py - top) / (end - top);
      if (v < 0.55) continue;
      const u = (px - CX) / A;
      const density = 0.7 * clamp((u - 0.05) * 1.6) * clamp((v - 0.55) * 2.6);
      if (hash(n + 2) < density) specks.push({ x: px, y: py, role: "shade", tone: 0 });
    }
  }

  // the foot: a low ring under the bottom
  add(strokes, "wall", 1, arc(CX, FOOT.y, FOOT.a, FOOT.b, 0.05, Math.PI - 0.05, 40));

  // the chopsticks, over everything
  for (const [x0, y0, x1, y1] of STICKS) {
    const tip = 0.2;
    const mx = x0 + (x1 - x0) * tip;
    const my = y0 + (y1 - y0) * tip;
    strokes.push({ role: "stick", tone: 1, points: [x0, y0, mx, my] });
    strokes.push({ role: "stick", tone: 2, points: [mx, my, x1, y1] });
  }

  vesselCache = { strokes, specks };
  return vesselCache;
}

/** The noodles: each strand a slow wave across the bowl, at its own depth. */
const STRANDS: { y: number; amp: number; freq: number; phase: number; span: number; deep: boolean }[] = [
  { y: -0.46, amp: 0.28, freq: 4.4, phase: 0.4, span: 0.78, deep: true },
  { y: -0.16, amp: 0.4, freq: 5.8, phase: 2.1, span: 0.86, deep: false },
  { y: 0.08, amp: 0.36, freq: 3.5, phase: 4.0, span: 0.9, deep: true },
  { y: 0.32, amp: 0.32, freq: 6.4, phase: 1.2, span: 0.8, deep: false },
  { y: -0.02, amp: 0.48, freq: 2.7, phase: 3.1, span: 0.7, deep: false },
  { y: 0.5, amp: 0.2, freq: 4.9, phase: 5.2, span: 0.6, deep: true },
];

const inBroth = (margin: number) => (x: number, y: number) => {
  const u = (x - CX) / SURFACE.a;
  const v = (y - SURFACE.y) / SURFACE.b;
  return u * u + v * v < margin && clear(x, y);
};

/**
 * What moves: the noodles drifting and now and then settling somewhere new,
 * the broth's surface, a bubble or two. `t` in seconds; `stir` (0..1) is how
 * recently someone typed, which sets the noodles going. `detail` is the
 * distance between the points of a noodle, in units.
 */
export function broth(t: number, simmer: Simmer, stir = 0, detail = 0.25): Drawing {
  const strokes: Stroke[] = [];
  const specks: Speck[] = [];
  const live = clamp(stir);
  const inside = inBroth(0.86);

  STRANDS.forEach((s, k) => {
    // each strand slides a little now and then, and rests between
    const settle = Math.sin(t * 0.045 * simmer.restless + k * 1.9);
    const drift = t * 0.05 * simmer.restless + settle * 0.9;
    const y0 = s.y + 0.08 * Math.sin(t * 0.03 + k * 2.4);
    const points: number[] = [];
    for (let u = -s.span; u <= s.span + 1e-9; u += detail / SURFACE.a) {
      const wobble = live * 0.08 * Math.sin(u * 16 + t * 11 + k);
      // a wave with a kink in it, calmer towards the ends: a noodle, not a sine
      const a = u * s.freq * Math.PI + s.phase + drift;
      const taper = 1 - 0.45 * (u / s.span) ** 4;
      const y = y0 + s.amp * taper * (Math.sin(a) + 0.38 * Math.sin(a * 2.3 + s.phase * 1.7 - drift * 0.6)) / 1.2 + wobble;
      points.push(CX + u * SURFACE.a, SURFACE.y + y * SURFACE.b);
    }
    add(strokes, "noodle", s.deep ? 1 : 2, points, inside);
  });

  // the broth: a faint, slowly moving stipple, brightest at the edge where the light catches it
  for (let y = SURFACE.y - SURFACE.b; y <= SURFACE.y + SURFACE.b; y += 0.95) {
    for (let x = CX - SURFACE.a; x <= CX + SURFACE.a; x += 0.95) {
      const n = Math.round(x * 3.1) * 7919 + Math.round(y * 4.3);
      const px = x + (hash(n) - 0.5) * 0.6;
      const py = y + (hash(n + 1) - 0.5) * 0.6;
      const u = (px - CX) / SURFACE.a;
      const v = (py - SURFACE.y) / SURFACE.b;
      const e = u * u + v * v;
      if (e >= 0.97 || !clear(px, py)) continue;
      const shimmer = 0.08 * Math.sin(px * 0.5 + t * 0.9) * Math.sin(py * 0.8 - t * 0.7);
      if (hash(n + 2) < 0.03 + 0.42 * e * e + shimmer) specks.push({ x: px, y: py, role: "broth", tone: e > 0.7 ? 1 : 0 });
    }
  }

  // a bubble now and then, opening on the surface and gone
  const slot = 1 / Math.max(0.05, simmer.bubbles);
  for (let back = 0; back < 3; back++) {
    const n = Math.floor(t / slot) - back;
    const age = t - n * slot;
    if (age < 0 || age > 0.9 || hash(n * 3 + 7) > 0.8) continue;
    const bx = (hash(n * 3 + 1) * 2 - 1) * 0.75;
    const by = (hash(n * 3 + 2) * 2 - 1) * 0.5;
    if (bx * bx + by * by > 0.6) continue;
    const r = 0.5 + age * 1.3;
    for (let s = 0; s < 7; s++) {
      const th = (s / 7) * Math.PI * 2;
      const x = CX + bx * SURFACE.a + r * Math.cos(th);
      const y = SURFACE.y + by * SURFACE.b + r * 0.55 * Math.sin(th);
      if (clear(x, y)) specks.push({ x, y, role: "broth", tone: age < 0.55 ? 2 : 1 });
    }
  }

  return { strokes, specks };
}

/** The steam comes off the broth: where, and how wide, in the steam grid's dots and rows. */
export const STEAM_SOURCE = { i: CX, j: SURFACE.y / ASPECT, spread: SURFACE.a * 0.62 };

/**
 * Where steam may show, 0..1 per cell of the steam's grid: above the broth and
 * the rim, not over the bowl's own wall, thinning towards the top and the sides.
 */
export function steamMask(): Float32Array {
  const mask = new Float32Array(COLS * ROWS);
  for (let j = 0; j < ROWS; j++) {
    const y = j * ASPECT;
    const climb = clamp(y / (RIM_Y * 0.92)) ** 1.5;
    for (let i = 0; i < COLS; i++) {
      const side = clamp(Math.min(i, COLS - 1 - i) / 18) ** 1.2;
      const front = rimFront(i);
      // below the rim's front edge is the bowl itself; beside the bowl, nothing rises from the table
      const blocked = Number.isFinite(front) ? y > front - 1 : y > RIM_Y - 1;
      mask[j * COLS + i] = blocked ? 0 : climb * side;
    }
  }
  return mask;
}

const fmt = (v: number) => String(Math.round(v * 10) / 10);

/**
 * The prerendered bowl as SVG paths, one per role and tone: lines as polylines
 * (the dots are their dash pattern), loose dots as zero-length lines with
 * round caps.
 */
export function svgPaths(drawing: Drawing): { role: Role; tone: Tone; lines: string; dots: string }[] {
  const groups = new Map<string, { role: Role; tone: Tone; lines: string; dots: string }>();
  const group = (role: Role, tone: Tone) => {
    const key = `${role}${tone}`;
    let g = groups.get(key);
    if (!g) {
      g = { role, tone, lines: "", dots: "" };
      groups.set(key, g);
    }
    return g;
  };
  for (const { role, tone, points } of drawing.strokes) {
    let d = `M${fmt(points[0])} ${fmt(points[1])}`;
    for (let k = 2; k < points.length; k += 2) d += `L${fmt(points[k])} ${fmt(points[k + 1])}`;
    group(role, tone).lines += d;
  }
  for (const { role, tone, x, y } of drawing.specks) group(role, tone).dots += `M${fmt(x)} ${fmt(y)}h0`;
  return [...groups.values()];
}
