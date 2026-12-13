import { HOUR_MS, type Stage } from "./cycle";

/**
 * The light of the seascape, as a function of where the pay cycle is. One
 * cycle is one day of the wallet: payday is sunrise; the sun crosses the
 * first half, the moon the second; the last 24 hours before the next payday
 * are the hour before dawn. Pure and deterministic: the same moment always
 * gives the same sky.
 */

export interface Light {
  /** Sun above the horizon, -1 to 1 (0 on the horizon). */
  sun: number;
  /** Moon above the horizon, -1 to 1. */
  moon: number;
  /** How much daylight there is, 0 to 1. */
  day: number;
  /** Warm light around a low sun, morning or evening, 0 to 1. */
  warm: number;
  /** How visible the stars are, 0 to 1. */
  night: number;
  /** The glow over the next payday before it arrives, 0 to 1. */
  dawn: number;
  /** Seconds between flashes of the next payday's lighthouse. */
  beacon: number;
}

const clamp = (v: number, lo = 0, hi = 1) => (v < lo ? lo : v > hi ? hi : v);
const smooth = (e0: number, e1: number, x: number) => {
  const t = clamp((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
};

export function lightAt(progress: number, left: number, stage: Stage): Light {
  const p = clamp(progress);
  const sun = Math.sin(2 * Math.PI * p);
  const moon = -sun;
  const day = smooth(-0.08, 0.3, sun);
  // warm light gathers whenever the sun is low: just after payday, at dusk, and just before the next
  const warm = smooth(0.4, 0.02, sun) * smooth(-0.25, 0.02, sun);
  // the dawn belongs to the last day, however long the cycle is
  const hours = left / HOUR_MS;
  const dawn = stage === "payday" ? 0 : stage === "eve" ? Math.pow(clamp(1 - hours / 24), 1.4) : 0;
  const night = clamp(smooth(0.05, -0.35, sun) * (1 - dawn * 0.8));
  // the next lighthouse quickens as it comes into reach
  const beacon = stage === "eve" ? 1.6 + 1.4 * clamp(hours / 24) : 7 - 4 * Math.pow(p, 2);
  return { sun, moon, day, warm, night, dawn, beacon };
}

/** Where on the horizon a moment falls, 0 at the previous payday and 1 at the next. */
export function along(at: number, prevAt: number, nextAt: number): number {
  return clamp((at - prevAt) / (nextAt - prevAt));
}

/** Calendar days of the cycle as fractions of its width, for the islands and ticks. */
export function dayBounds(day: number, firstDay: number, length: number): [number, number] {
  return [(day - firstDay) / length, (day - firstDay + 1) / length];
}

/** A flash of the lighthouse, 0 to 1, sharp at its peak. */
export function flash(seconds: number, period: number): number {
  const phase = (seconds / period) % 1;
  const c = Math.cos(2 * Math.PI * phase);
  return c > 0 ? Math.pow(c, 10) : 0;
}
