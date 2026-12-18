import { describe, expect, it } from "vitest";
import { air, blend, brush, layerPaint, painted, paintOrder, profile, ranges, ridgeTop, RIDGES, settled } from "./scene";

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

describe("painting", () => {
  it("spends no time where the ridge can't be seen", () => {
    // visible, hidden, hidden, visible: the hidden columns are passed at once
    const order = paintOrder([1, 0, 0, 1], true);
    expect(order[0]).toBeCloseTo(0.25);
    expect(order[1]).toBeCloseTo(0.5);
    expect(order[2]).toBeCloseTo(0.5);
    expect(order[3]).toBeCloseTo(0.75);
    expect(paintOrder([1, 1], false)[1]).toBeCloseTo(0.25);
    // nothing to see at all: an even sweep
    expect(paintOrder([0, 0], true)[1]).toBeCloseTo(0.75);
  });

  it("fills one ridge after another, far to near", () => {
    expect(layerPaint(0, 0)).toBe(0);
    expect(layerPaint(0.1, 0)).toBeCloseTo(0.5);
    expect(layerPaint(0.1, 1)).toBe(0);
    expect(layerPaint(0.5, 2)).toBeCloseTo(0.5);
    expect(layerPaint(1, 4)).toBe(1);
    // the amounts always add up to the progress
    for (const p of [0, 0.13, 0.5, 0.77, 1]) {
      const total = Array.from({ length: RIDGES }, (_, k) => layerPaint(p, k)).reduce((a, b) => a + b, 0);
      expect(total / RIDGES).toBeCloseTo(p);
    }
  });

  it("goes back and forth, like a brush", () => {
    // the farthest ridge from the right, where the sky is open; the next one back from the left
    expect(painted(0.8, 0.3, 0)).toBe(true);
    expect(painted(0.2, 0.3, 0)).toBe(false);
    expect(painted(0.2, 0.3, 1)).toBe(true);
    expect(painted(0.8, 0.3, 1)).toBe(false);
    expect(brush(0.1)).toEqual({ k: 0, u: expect.closeTo(0.5) });
    expect(brush(0.05)?.u).toBeCloseTo(0.75);
    expect(brush(0.3)?.k).toBe(1);
    expect(brush(0.3)?.u).toBeCloseTo(0.5);
    expect(brush(0)).toBeNull();
    expect(brush(1)).toBeNull();
  });
});

describe("the air", () => {
  it("follows the time: the range fills, the dusk sinks, the moon climbs", () => {
    expect(air("focus", 0.4).paint).toBeCloseTo(0.4);
    expect(air("short", 0.9).warm).toBeLessThan(air("short", 0.1).warm);
    expect(air("long", 0.8).moon).toBeGreaterThan(air("long", 0.2).moon);
    expect(air("long", 0.8).night).toBeGreaterThan(air("short", 0.8).night);
    expect(air("done", 0).lamp).toBe(1);
    expect(air("ready", 0).sketch).toBe(1);
  });

  it("holds still while paused", () => {
    const a = air("focus", 0.5, true);
    expect(a.drift).toBe(0);
    expect(a.dim).toBeLessThan(1);
    expect(a.paint).toBeCloseTo(0.5);
  });

  it("eases from one mood to the next", () => {
    const from = air("focus", 1);
    const to = air("short", 0);
    expect(blend(from, to, 0)).toEqual(from);
    expect(settled(blend(from, to, 1), to)).toBe(true);
    expect(blend(from, to, 0.5).warm).toBeCloseTo(0.5);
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
