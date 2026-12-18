import { clamp, hash2, noise, smooth } from "../greet/art/engine";

/**
 * The view a focus session looks out on, as pure functions: no canvas, no
 * clock. A session's seed decides its mountains. The time decides the light:
 * the sun crosses the sky over a focus session along a path you can see,
 * so how much is left is where the sun still has to go, and it sets behind
 * the ridge as the session ends. A short rest is the dusk after it, a long
 * one the night, with stars and the moon climbing. A small window lights up
 * on the near hillside when a session is done. horizon.ts only draws what
 * these functions say.
 */

/** What the scene is showing. "done" is a focus session just finished; "rested" a break just over. */
export type Mood = "ready" | "focus" | "short" | "long" | "done" | "rested";

export const RIDGES = 5;

export interface Ridge {
  /** Where the ridge sits, as a fraction of the scene's height from the top. */
  base: number;
  /** How high its peaks rise above that, same units. */
  amp: number;
  /** Feature size: how many hills across the scene. */
  scale: number;
  /** 0 smooth and rounded, 1 sharp and broken. */
  rough: number;
  /** Where across the scene (0–1) the range gathers into its highest ground. */
  peak: number;
  /** How wide that high ground is. */
  spread: number;
  seed: number;
}

/**
 * The ranges for a seed, farthest first. Far ranges are tall, smooth and
 * pale; near ones low, broken and dark. The high ground leans to one side,
 * so the sky on the other stays open for the words.
 */
export function ranges(seed: number, n = RIDGES): Ridge[] {
  const lean = 0.62 + 0.22 * hash2(seed, 1, 7);
  return Array.from({ length: n }, (_, k) => {
    const f = n === 1 ? 0 : k / (n - 1);
    const h = (i: number) => hash2(seed, k, i + 11);
    return {
      base: 0.47 + 0.4 * f,
      amp: 0.3 - 0.17 * f + 0.05 * (h(1) - 0.5),
      scale: 1.6 + 4.6 * f + 1.2 * h(2),
      rough: 0.45 + 0.45 * f,
      // the farther ranges gather where the composition leans; the nearer ones wander
      peak: clamp(lean + (h(3) - 0.5) * (0.15 + 0.7 * f), 0.08, 0.95),
      spread: 0.16 + 0.16 * h(4) + 0.12 * f,
      seed: (seed ^ Math.imul(k + 1, 0x9e3779b1)) >>> 0,
    };
  });
}

/** Ridged fractal noise: sharp crests, rounded valleys. */
function crest(x: number, seed: number, rough: number): number {
  let sum = 0;
  let amp = 1;
  let norm = 0;
  let freq = 1;
  for (let o = 0; o < 6; o++) {
    const n = noise(x * freq, o * 17.3, seed + o);
    const ridged = 1 - Math.abs(2 * n - 1);
    sum += amp * (rough * ridged * ridged + (1 - rough) * n);
    norm += amp;
    amp *= 0.56 + 0.1 * rough;
    freq *= 2.03;
  }
  return sum / norm;
}

/** The top of a ridge at `u` (0–1 across), as a fraction of the scene's height from the top. */
export function ridgeTop(r: Ridge, u: number): number {
  const d = (u - r.peak) / r.spread;
  const gather = 0.45 + 0.55 * Math.exp(-d * d);
  const shape = crest(u * r.scale, r.seed, r.rough);
  return r.base - r.amp * gather * (0.25 + 1.05 * shape * shape);
}

export interface Light {
  /** Where the sun is on its path, 0 (just risen) to 1 (set), or -1 when it isn't up. */
  sun: number;
  /** How clearly the sun and its path show, 0–1. */
  day: number;
  /** The warmth of dawn at the horizon, 0–1. */
  dawn: number;
  /** The glow after sunset, 0–1. */
  dusk: number;
  /** Night: stars, 0–1. */
  night: number;
  /** How high the moon has climbed, 0–1 (0: not up). */
  moon: number;
  /** How fast things drift: none at all while paused. */
  drift: number;
  /** The whole picture's strength: a paused one recedes a little. */
  dim: number;
  /** The lit window, 0–1. */
  lamp: number;
}

/**
 * The light for a mood, `p` of the way through it (0–1). The picture changes
 * with the time, so the time can be read off it: the sun travels while
 * focusing, the afterglow fades through a short rest, the moon climbs
 * through a long one.
 */
export function light(mood: Mood, p: number, paused = false): Light {
  p = clamp(p);
  let l: Light;
  switch (mood) {
    case "ready":
      // the sun waits at the start of its path, the whole of it ahead
      l = { sun: 0, day: 0.75, dawn: 0.7, dusk: 0, night: 0, moon: 0, drift: 0.4, dim: 1, lamp: 0 };
      break;
    case "rested":
      l = { sun: 0, day: 0.6, dawn: 0.5, dusk: 0, night: 0.1, moon: 0, drift: 0.4, dim: 1, lamp: 0 };
      break;
    case "focus":
      // dawn burns off early; the last stretch turns golden as the sun nears the ridge
      l = { sun: p, day: 1, dawn: 0.6 * (1 - smooth(0, 0.3, p)), dusk: 0.6 * smooth(0.82, 1, p), night: 0, moon: 0, drift: 1, dim: 1, lamp: 0 };
      break;
    case "done":
      l = { sun: 1, day: 0.5, dawn: 0, dusk: 0.85, night: 0.15, moon: 0, drift: 0.4, dim: 1, lamp: 1 };
      break;
    case "short":
      // the afterglow sinks; the first stars come out near the end
      l = { sun: -1, day: 0, dawn: 0, dusk: 1 - 0.65 * p, night: 0.55 * smooth(0.35, 1, p), moon: 0, drift: 0.7, dim: 1, lamp: 0.6 + 0.3 * p };
      break;
    case "long":
      l = { sun: -1, day: 0, dawn: 0, dusk: 0.35 * (1 - smooth(0, 0.25, p)), night: 0.45 + 0.55 * smooth(0, 0.4, p), moon: Math.max(0.02, p), drift: 0.6, dim: 1, lamp: 0.85 };
      break;
  }
  if (paused) {
    l.drift = 0;
    l.dim = 0.7;
  }
  return l;
}

/** Eases one light towards another by `k` (0–1), field by field; the sun jumps rather than sweeping back across the sky. */
export function blend(from: Light, to: Light, k: number): Light {
  const out = { ...from };
  for (const key of Object.keys(to) as (keyof Light)[]) out[key] = from[key] + (to[key] - from[key]) * k;
  if (from.sun < 0 || to.sun < 0 || Math.abs(to.sun - from.sun) > 0.25) out.sun = to.sun;
  return out;
}

/** Whether two lights are close enough that easing between them would draw nothing new. */
export function settled(a: Light, b: Light): boolean {
  return (Object.keys(a) as (keyof Light)[]).every((key) => Math.abs(a[key] - b[key]) < 0.004);
}

/**
 * Where the sun is at `t` (0–1) along its path: it rises from behind the
 * ridge at the left foot (`startY`), peaks a little past the middle at
 * `top`, and sets behind the ridge at the right foot (`endY`).
 */
export function sunPath(t: number, box: { left: number; right: number; top: number; startY: number; endY: number }): { x: number; y: number } {
  t = clamp(t);
  const x = box.left + (box.right - box.left) * t;
  const foot = box.startY + (box.endY - box.startY) * t;
  // a sine arc, its peak pulled a little right, so the sun climbs longer than it sinks
  const lift = Math.sin(Math.PI * Math.pow(t, 1.2));
  return { x, y: foot - (foot - box.top) * lift };
}

/**
 * A day's attention as a low range of hills: one hill per focus period,
 * standing where it happened on the day's line, as wide as it lasted and as
 * high as the time it held (an hour is a full hill). Periods left unfinished
 * stand lower. `cols` columns of `colMs` each, from `dayStart`.
 */
export function profile(marks: readonly { start: number; end: number; spentMs: number; completed: boolean }[], dayStart: number, cols: number, colMs: number) {
  const height = new Float32Array(cols);
  const whole = new Uint8Array(cols);
  for (const m of marks) {
    const c0 = (m.start - dayStart) / colMs;
    const c1 = Math.max(c0 + 1, (m.end - dayStart) / colMs);
    const peak = Math.min(1, Math.pow(m.spentMs / 3_600_000, 0.7)) * (m.completed ? 1 : 0.55);
    const slope = Math.max(1.5, (c1 - c0) * 0.4);
    const mid = (c0 + c1) / 2;
    const half = (c1 - c0) / 2 + slope;
    for (let c = Math.max(0, Math.floor(mid - half)); c <= Math.min(cols - 1, Math.ceil(mid + half)); c++) {
      const bump = Math.max(0, 1 - Math.abs(c + 0.5 - mid) / half);
      const h = peak * Math.pow(bump, 0.8);
      if (h > height[c]) {
        height[c] = h;
        whole[c] = m.completed ? 1 : 0;
      }
    }
  }
  return { height, whole };
}

/** Where the foreground light sits: on the nearest ridge, on the side the range leans. */
export function lampAt(seed: number): number {
  return 0.58 + 0.3 * hash2(seed, 3, 41);
}
