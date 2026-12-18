import { describe, expect, it } from "vitest";
import { blend, light, profile, ranges, ridgeTop, RIDGES, settled, sunPath } from "./scene";

describe("the ranges", () => {
  it("are the same for the same seed, and different for another", () => {
    expect(ranges(42)).toEqual(ranges(42));
    expect(ridgeTop(ranges(42)[0], 0.3)).not.toBe(ridgeTop(ranges(43)[0], 0.3));
  });

  it("stand far to near, each lower on the page than the last, and inside the picture", () => {
    for (const seed of [1, 99, 123456, 2 ** 31]) {
      const r = ranges(seed);
      expect(r).toHaveLength(RIDGES);
      for (let k = 1; k < r.length; k++) expect(r[k].base).toBeGreaterThan(r[k - 1].base);
      for (const ridge of r) {
        for (let u = 0; u <= 1; u += 0.05) {
          const top = ridgeTop(ridge, u);
          expect(top).toBeGreaterThan(0.1);
          expect(top).toBeLessThan(1);
        }
      }
    }
  });
});

describe("the light", () => {
  it("reads as the time: the sun crosses the sky, the afterglow sinks, the moon climbs", () => {
    expect(light("focus", 0.4).sun).toBeCloseTo(0.4);
    expect(light("ready", 0).sun).toBe(0);
    expect(light("done", 0).sun).toBe(1);
    expect(light("short", 0.5).sun).toBeLessThan(0);
    expect(light("focus", 0.95).dusk).toBeGreaterThan(light("focus", 0.5).dusk);
    expect(light("short", 0.9).dusk).toBeLessThan(light("short", 0.1).dusk);
    expect(light("long", 0.8).moon).toBeGreaterThan(light("long", 0.2).moon);
    expect(light("long", 0.8).night).toBeGreaterThan(light("short", 0.8).night);
    expect(light("done", 0).lamp).toBe(1);
  });

  it("holds still while paused, and keeps the time", () => {
    const l = light("focus", 0.5, true);
    expect(l.drift).toBe(0);
    expect(l.dim).toBeLessThan(1);
    expect(l.sun).toBeCloseTo(0.5);
  });

  it("eases from one mood to the next, but never sweeps the sun back across the sky", () => {
    const from = light("focus", 1);
    const to = light("short", 0);
    expect(blend(from, to, 0)).toMatchObject({ ...from, sun: to.sun });
    expect(settled(blend(from, to, 1), to)).toBe(true);
    expect(blend(from, to, 0.5).night).toBeCloseTo(to.night / 2);
    // a new session: the sun is back at the start at once, not dragged there
    expect(blend(light("done", 0), light("focus", 0), 0.1).sun).toBe(0);
  });
});

describe("the sun's path", () => {
  const box = { left: 100, right: 900, top: 50, startY: 400, endY: 420 };

  it("rises from behind the ridge, peaks past the middle, and sets into it", () => {
    expect(sunPath(0, box)).toEqual({ x: 100, y: 400 });
    expect(sunPath(1, box).x).toBe(900);
    expect(sunPath(1, box).y).toBeCloseTo(420);
    let peak = { t: 0, y: Infinity };
    for (let t = 0; t <= 1; t += 0.01) {
      const y = sunPath(t, box).y;
      if (y < peak.y) peak = { t, y };
    }
    expect(peak.y).toBeCloseTo(50, 0);
    expect(peak.t).toBeGreaterThan(0.5);
  });

  it("only ever moves on, left to right, as the time goes", () => {
    let last = -Infinity;
    for (let t = 0; t <= 1; t += 0.05) {
      const { x } = sunPath(t, box);
      expect(x).toBeGreaterThan(last);
      last = x;
    }
    expect(sunPath(-1, box)).toEqual(sunPath(0, box));
    expect(sunPath(2, box)).toEqual(sunPath(1, box));
  });
});

describe("the day's line", () => {
  const H = 3_600_000;
  it("raises one hill per period, where it happened, as high as the time it held", () => {
    const { height, whole } = profile(
      [
        { start: 9 * H, end: 10 * H, spentMs: H, completed: true },
        { start: 14 * H, end: 14.25 * H, spentMs: 0.25 * H, completed: false },
      ],
      0,
      288,
      300_000,
    );
    const at = (hours: number) => Math.floor((hours * H) / 300_000);
    expect(height[at(9.5)]).toBeCloseTo(1, 1);
    expect(whole[at(9.5)]).toBe(1);
    expect(height[at(14.1)]).toBeLessThan(0.3);
    expect(whole[at(14.1)]).toBe(0);
    expect(height[at(12)]).toBe(0);
  });
});

/** A ridgeline's fractal dimension, from its variogram: mean squared height change grows as lag^(2H), and D = 2 − H. */
function dimension(profile: number[]): number {
  const pts = [1, 2, 4, 8, 16].map((lag) => {
    let sum = 0;
    for (let i = 0; i + lag < profile.length; i++) sum += (profile[i + lag] - profile[i]) ** 2;
    return [Math.log(lag), Math.log(sum / (profile.length - lag))];
  });
  const mx = pts.reduce((s, p) => s + p[0], 0) / pts.length;
  const my = pts.reduce((s, p) => s + p[1], 0) / pts.length;
  const slope = pts.reduce((s, p) => s + (p[0] - mx) * (p[1] - my), 0) / pts.reduce((s, p) => s + (p[0] - mx) ** 2, 0);
  return 2 - slope / 2;
}

it("draws ridgelines as rough as the natural fractals people find most restful: 1.3 to 1.5 near, smoother far", () => {
  // about as many dots as a laptop screen gives the scene
  const N = 320;
  const byRidge: number[][] = Array.from({ length: RIDGES }, () => []);
  for (let s = 1; s <= 40; s++) ranges(s * 7919).forEach((r, k) => byRidge[k].push(dimension(Array.from({ length: N }, (_, i) => ridgeTop(r, i / (N - 1))))));
  const mean = byRidge.map((d) => d.reduce((a, b) => a + b, 0) / d.length);
  for (let k = 1; k < RIDGES; k++) {
    expect(mean[k]).toBeGreaterThan(1.28);
    expect(mean[k]).toBeLessThan(1.52);
    expect(mean[k]).toBeGreaterThan(mean[k - 1]);
  }
  expect(mean[0]).toBeGreaterThan(1.1);
  expect(mean[0]).toBeLessThan(mean[1]);
});
