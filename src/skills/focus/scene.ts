import { clamp, hash2, noise, smooth } from "../greet/art/engine";

/**
 * The landscape a focus session paints, as pure functions: no canvas, no
 * clock. A session's seed decides its ranges; how far through the session
 * the visitor is decides how much of them is painted, ridge by ridge, from
 * the farthest to the nearest, the brush going back and forth like a hand
 * laying in a wash. Before it starts, the whole range waits as a pencil
 * underdrawing; when it ends, a small light comes on in the foreground.
 * Breaks happen in the same landscape: a short one at dusk, a long one under
 * the stars. ridge.ts only draws what these functions say.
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

/** How much of ridge `k` is painted, 0–1, when `paint` of the whole range is. */
export function layerPaint(paint: number, k: number, n = RIDGES): number {
  return clamp(paint * n - k);
}

/**
 * The brush starts on the farthest ridge from the open side, where the
 * range rises (the words are on the other), and turns back on the next.
 */
export function leftToRight(k: number): boolean {
  return k % 2 === 1;
}

/** Whether `u` (0–1 across) of ridge `k` is painted, given how much of it is. Ignores the brush's ragged edge. */
export function painted(u: number, amount: number, k: number): boolean {
  if (amount <= 0) return false;
  if (amount >= 1) return true;
  return leftToRight(k) ? u <= amount : u >= 1 - amount;
}

/**
 * The order the brush reaches each column of a ridge, 0–1, given how much
 * of it can be seen there (0–1). Columns lost in the mist, or behind a
 * nearer ridge, take no time: the brush passes them at once, so a session's
 * minutes are only ever spent where they can be watched.
 */
export function paintOrder(seen: ArrayLike<number>, ltr: boolean): Float32Array {
  const n = seen.length;
  const order = new Float32Array(n);
  let total = 0;
  for (let i = 0; i < n; i++) total += seen[i] > 0.25 ? seen[i] : 0;
  let sum = 0;
  for (let j = 0; j < n; j++) {
    const i = ltr ? j : n - 1 - j;
    const w = total > 0 ? (seen[i] > 0.25 ? seen[i] : 0) / total : 1 / n;
    sum += w;
    // a column is painted once the brush has passed its middle
    order[i] = Math.min(1, sum - w / 2);
  }
  return order;
}

/** Where the brush is now: the ridge, and how far across (0–1) it has reached; null when nothing or everything is painted. */
export function brush(paint: number, n = RIDGES): { k: number; u: number } | null {
  if (paint <= 0 || paint >= 1) return null;
  const k = Math.min(n - 1, Math.floor(paint * n));
  const amount = layerPaint(paint, k, n);
  return { k, u: leftToRight(k) ? amount : 1 - amount };
}

export interface Air {
  /** How much of the range is painted, 0–1. */
  paint: number;
  /** The pencil underdrawing still waiting to be painted, 0–1. */
  sketch: number;
  /** The dusk glow of a short break, 0–1. */
  warm: number;
  /** Night: stars and the moon of a long break, 0–1. */
  night: number;
  /** How high the moon has climbed, 0–1. */
  moon: number;
  /** Mist in the valleys, 0–1. */
  mist: number;
  /** How fast the mist drifts: none at all while paused. */
  drift: number;
  /** The whole picture's strength: a paused one recedes a little. */
  dim: number;
  /** The small light in the foreground, 0–1. */
  lamp: number;
}

/**
 * The air of the scene for a mood, `p` of the way through it (0–1). The
 * picture changes with the time, so the time can be read off it: the range
 * fills in while focusing, the dusk sinks through a short break, the moon
 * climbs through a long one.
 */
export function air(mood: Mood, p: number, paused = false): Air {
  p = clamp(p);
  let a: Air;
  switch (mood) {
    case "ready":
      a = { paint: 0, sketch: 1, warm: 0, night: 0, moon: 0, mist: 0.55, drift: 0.5, dim: 1, lamp: 0 };
      break;
    case "rested":
      a = { paint: 0, sketch: 1, warm: 0, night: 0.12, moon: 0, mist: 0.6, drift: 0.5, dim: 1, lamp: 0 };
      break;
    case "focus":
      // the mist thins as the session goes on
      a = { paint: p, sketch: 0.75, warm: 0, night: 0, moon: 0, mist: 0.55 - 0.3 * p, drift: 1, dim: 1, lamp: 0 };
      break;
    case "done":
      a = { paint: 1, sketch: 0, warm: 0.12, night: 0.22, moon: 0, mist: 0.25, drift: 0.35, dim: 1, lamp: 1 };
      break;
    case "short":
      // the glow sinks behind the far range, and the mist rises to meet it
      a = { paint: 1, sketch: 0, warm: 1 - 0.75 * p, night: 0.3 * smooth(0.4, 1, p), moon: 0, mist: 0.25 + 0.45 * p, drift: 0.6, dim: 1, lamp: 0.55 + 0.25 * p };
      break;
    case "long":
      // the stars come out, and the moon climbs over the range
      a = { paint: 1, sketch: 0, warm: 0.25 * (1 - smooth(0, 0.25, p)), night: 0.35 + 0.65 * smooth(0, 0.45, p), moon: p, mist: 0.4, drift: 0.45, dim: 1, lamp: 0.85 };
      break;
  }
  if (paused) {
    a.drift = 0;
    a.dim = 0.62;
  }
  return a;
}

/** Eases one air towards another by `k` (0–1), field by field. */
export function blend(from: Air, to: Air, k: number): Air {
  const out = { ...from };
  for (const key of Object.keys(to) as (keyof Air)[]) out[key] = from[key] + (to[key] - from[key]) * k;
  return out;
}

/** Whether two airs are close enough that easing between them would draw nothing new. */
export function settled(a: Air, b: Air): boolean {
  return (Object.keys(a) as (keyof Air)[]).every((key) => Math.abs(a[key] - b[key]) < 0.004);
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
