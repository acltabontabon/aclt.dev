import type { EffortId, ModelId } from "../types";

/**
 * The steam off the bowl on the welcome (bowl.ts): a few thin threads that
 * rise off the broth on an uneven draught that leans them one way for a
 * minute and another the next. Each thread rides one
 * shared slow current, so neighbours curl together, widens and thins as it
 * climbs, and is gone by the time it reaches the top. A hand moving through
 * it parts it; a keystroke lets off a little more where it was typed.
 *
 * Pure: no DOM and no clock, its own random numbers from a seed, so the same
 * steps give the same steam (a still frame under reduced motion is always the
 * same picture). The canvas around it is `Signature.tsx`.
 */

interface Wisp {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  /** Radius at birth, px. It widens as it rises. */
  size: number;
  /** How much it shows, 0..1. A typed puff is brighter than the simmer. */
  heat: number;
  /** Its own offset in the current, so not every wisp turns at once. */
  phase: number;
}

export interface Steam {
  wisps: Wisp[];
  /** Seconds simulated. */
  t: number;
  seed: number;
  /** Fractional wisps owed by the simmer, one per vent. */
  carry: number[];
}

/** How a noodle effort steams: the bowl is the same, the broth isn't. */
export interface Heat {
  /** Wisps a second at full warmth, all vents together. */
  rate: number;
  /** Rising speed, as a multiple. */
  rise: number;
  /** How hard the current pushes, as a multiple. */
  sway: number;
  /** Lifetime, as a multiple. */
  life: number;
}

export const HEATS: Record<EffortId, Heat> = {
  instant: { rate: 20, rise: 0.9, sway: 0.75, life: 0.7 },
  aldente: { rate: 36, rise: 1, sway: 1, life: 1 },
  slow: { rate: 40, rise: 0.75, sway: 0.8, life: 1.3 },
};

/** The cook's temper in the steam: the Architect's rises straight, Unhinged's can't sit still. */
const TEMPERS: Record<ModelId, Heat> = {
  crisgpt: { rate: 1, rise: 1, sway: 1, life: 1 },
  architect: { rate: 0.85, rise: 1.05, sway: 0.45, life: 1 },
  unhinged: { rate: 1.4, rise: 1.3, sway: 1.9, life: 0.9 },
};

export function heatFor(effort: EffortId, model: ModelId): Heat {
  const base = HEATS[effort] ?? HEATS.aldente;
  const temper = TEMPERS[model] ?? TEMPERS.crisgpt;
  return { rate: base.rate * temper.rate, rise: base.rise * temper.rise, sway: base.sway * temper.sway, life: base.life * temper.life };
}

/**
 * Where along the source the steam comes from (a share of its spread) and
 * how much each place gives. Uneven on purpose: steam is never symmetrical.
 */
const VENTS: [at: number, weight: number][] = [
  [-0.95, 0.28],
  [-0.5, 0.55],
  [0.02, 0.6],
  [0.46, 0.9],
  [0.97, 0.75],
];

/** Where the steam comes from: the broth, a stretch of it this wide either side. */
export interface Source {
  x: number;
  y: number;
  /** Half-width of the stretch that steams, px. */
  spread: number;
}

/** A hand moving through the steam: where, how fast (px/s), how far it reaches. */
export interface Breath {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
}

/** More than this and a frame costs more than it shows. */
export const MAX_WISPS = 420;

const RISE = 26; // px/s
const LIFE = 8; // s

export function createSteam(seed = 1): Steam {
  return { wisps: [], t: 0, seed: seed >>> 0 || 1, carry: VENTS.map(() => 0) };
}

/**
 * The vents now: each wanders a little along the rim and comes and goes on
 * its own slow breath, sometimes going quiet altogether, so a thread thins,
 * gutters and starts again somewhere else.
 */
function vents(source: Source, t: number): { x: number; strength: number }[] {
  return VENTS.map(([at, weight], k) => ({
    x: source.x + at * source.spread + Math.sin(t * 0.11 + k * 2.1) * source.spread * 0.22,
    strength: weight * Math.max(0, Math.sin(t * (0.17 + k * 0.041) + k * 1.9) * 0.7 + 0.45),
  }));
}

/**
 * The room's draught, px/s: a lean to one side that drifts over minutes and
 * now and then turns back. It is why the steam is never a symmetrical shape.
 */
function draught(t: number): number {
  return 4 + 12 * Math.sin(t * 0.029 + 0.8) + 5 * Math.sin(t * 0.087 + 2.1);
}

/** mulberry32, kept on the steam so it is reproducible. */
function random(steam: Steam): number {
  steam.seed = (steam.seed + 0x6d2b79f5) >>> 0;
  let t = steam.seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** Roughly normal, -1..1 mostly: three uniforms averaged. */
function centred(steam: Steam): number {
  return random(steam) + random(steam) + random(steam) - 1.5;
}

function spawn(steam: Steam, x: number, y: number, heat: Heat, bright: number, lift: number): void {
  if (steam.wisps.length >= MAX_WISPS) steam.wisps.shift();
  steam.wisps.push({
    x,
    y,
    vx: centred(steam) * 3,
    vy: -RISE * heat.rise * lift * (0.6 + random(steam) * 0.5),
    age: 0,
    life: LIFE * heat.life * (0.6 + random(steam) * 0.65),
    size: 2.2 + random(steam) * 1.8,
    heat: bright,
    phase: random(steam) * Math.PI * 2,
  });
}

/**
 * The bowl simmering: a thread off each vent that is breathing. `warmth`
 * (0..1) is how recently anyone was here; at 0 nothing new rises.
 */
export function simmer(steam: Steam, dt: number, source: Source, heat: Heat, warmth: number): void {
  const w = Math.max(0, Math.min(1, warmth));
  if (w === 0) return;
  vents(source, steam.t).forEach((vent, k) => {
    steam.carry[k] += (heat.rate / VENTS.length) * vent.strength * w * dt;
    while (steam.carry[k] >= 1) {
      steam.carry[k] -= 1;
      spawn(steam, vent.x + centred(steam) * 3, source.y + random(steam) * 3, heat, 0.55 + random(steam) * 0.25, 1);
    }
  });
}

/** A little extra off one spot: a keystroke, a new effort, a tap. */
export function puff(steam: Steam, x: number, y: number, count: number, heat: Heat, strength = 1): void {
  for (let i = 0; i < count; i++) {
    spawn(steam, x + centred(steam) * 8, y + random(steam) * 3, heat, Math.min(1, 0.6 + 0.3 * strength), 1 + 0.4 * strength);
  }
}

/** The shared current: smooth in space and time, so wisps near each other drift together. */
function current(x: number, y: number, t: number): number {
  return Math.sin(y * 0.017 + t * 0.55 + 1.7 * Math.sin(x * 0.0105 - t * 0.21)) + 0.5 * Math.sin(y * 0.043 - t * 0.85 + x * 0.006);
}

/** Moves every wisp on by `dt` seconds and lets the finished ones go. */
export function step(steam: Steam, dt: number, heat: Heat, breath?: Breath | null): void {
  steam.t += dt;
  const ease = Math.min(1, dt * 1.6);
  const lean = draught(steam.t) * heat.sway;
  const kept: Wisp[] = [];
  for (const w of steam.wisps) {
    w.age += dt;
    if (w.age >= w.life) continue;
    const p = w.age / w.life;
    // the current takes hold as it leaves the bowl, and curls it more the higher it gets
    const hold = Math.min(1, w.age / 1.2);
    const sway = current(w.x, w.y, steam.t + w.phase * 0.08) * 26 * heat.sway * (0.25 + 0.75 * hold) * (1 + 1.2 * p);
    w.vx += (sway + lean * (0.25 + p) - w.vx) * ease;
    // rising slows as it cools
    const rise = -RISE * heat.rise * (1.05 - 0.5 * p);
    w.vy += (rise - w.vy) * ease * 0.6;
    if (breath) {
      const dx = w.x - breath.x;
      const dy = w.y - breath.y;
      const d = Math.hypot(dx, dy);
      if (d < breath.radius) {
        const f = (1 - d / breath.radius) ** 2;
        w.vx += breath.vx * f * 0.09;
        w.vy += breath.vy * f * 0.09;
        // and a little out of the way, so a hand parts it
        if (d > 0.01) {
          w.vx += (dx / d) * f * 40;
          w.vy += (dy / d) * f * 24;
        }
      }
    }
    w.x += w.vx * dt;
    w.y += w.vy * dt;
    kept.push(w);
  }
  steam.wisps = kept;
}

/** How much a wisp shows now: in gently, out slowly. */
function presence(w: Wisp): number {
  const p = w.age / w.life;
  return Math.min(1, w.age / 0.6) * (1 - p) ** 1.1 * w.heat;
}

/** Its radius now: it widens as it climbs. */
function radius(w: Wisp): number {
  return w.size * (1 + 4.6 * (w.age / w.life));
}

/** A density field on the dot grid the canvas draws: how much steam, and how much of it is fresh. */
export interface Field {
  cols: number;
  rows: number;
  /** px between dots */
  pitchX: number;
  pitchY: number;
  value: Float32Array;
  /** The share of `value` that is young, hot steam (for its colour). */
  fresh: Float32Array;
}

export function createField(cols: number, rows: number, pitchX: number, pitchY: number): Field {
  const n = Math.max(0, cols * rows);
  return { cols, rows, pitchX, pitchY, value: new Float32Array(n), fresh: new Float32Array(n) };
}

/** Lays every wisp onto the field as a soft round blot. */
export function splat(steam: Steam, field: Field): void {
  const { cols, rows, pitchX, pitchY, value, fresh } = field;
  value.fill(0);
  fresh.fill(0);
  for (const w of steam.wisps) {
    const amount = presence(w);
    if (amount < 0.01) continue;
    const r = radius(w);
    // a wider wisp is the same steam spread thinner
    const peak = amount * 1.95 * Math.pow(6 / (r + 3), 0.5);
    const young = (1 - w.age / w.life) ** 3;
    const cx = w.x / pitchX;
    const cy = w.y / pitchY;
    const rx = r / pitchX;
    const ry = r / pitchY;
    const x0 = Math.max(0, Math.floor(cx - rx));
    const x1 = Math.min(cols - 1, Math.ceil(cx + rx));
    const y0 = Math.max(0, Math.floor(cy - ry));
    const y1 = Math.min(rows - 1, Math.ceil(cy + ry));
    for (let y = y0; y <= y1; y++) {
      const dy = (y - cy) / ry;
      const row = y * cols;
      for (let x = x0; x <= x1; x++) {
        const dx = (x - cx) / rx;
        const d2 = dx * dx + dy * dy;
        if (d2 >= 1) continue;
        const k = (1 - d2) * (1 - d2) * peak;
        value[row + x] += k;
        fresh[row + x] += k * young;
      }
    }
  }
}

/** 4×4 ordered dither: the dot at (x, y) shows once the steam there passes this. */
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
export function threshold(x: number, y: number): number {
  return 0.06 + ((BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16) * 0.88;
}

/** Runs the simmer for `seconds` at a fixed step, for a still picture. */
export function settle(steam: Steam, seconds: number, source: Source, heat: Heat): void {
  const dt = 1 / 30;
  for (let t = 0; t < seconds; t += dt) {
    simmer(steam, dt, source, heat, 1);
    step(steam, dt, heat);
  }
}
