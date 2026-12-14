import { describe, expect, it } from "vitest";
import { arrival, density, develop, FACE, gridFor, HAIR, kindOfAlpha, lensWeight, level, LEVELS, placement, radius, WALL } from "./portrait-core";

describe("the engraving's arithmetic", () => {
  it("reads what a pixel is from the map's alpha", () => {
    expect(kindOfAlpha(0)).toBe(WALL);
    expect(kindOfAlpha(140)).toBe(HAIR);
    expect(kindOfAlpha(255)).toBe(FACE);
  });

  it("makes light the ink on a dark theme and dark the ink on paper", () => {
    expect(density(230, FACE, false)).toBeGreaterThan(density(20, FACE, false));
    expect(density(230, FACE, true)).toBeLessThan(density(20, FACE, true));
    // the wall is never inked, on either
    expect(density(200, WALL, false)).toBe(0);
    expect(density(200, WALL, true)).toBe(0);
    // hair is a faint grain on black, and dense on paper
    expect(density(10, HAIR, false)).toBeLessThan(0.25);
    expect(density(10, HAIR, true)).toBeGreaterThan(0.8);
  });

  it("keeps it quiet: even the brightest skin is well short of solid", () => {
    expect(density(255, FACE, false)).toBeLessThan(0.75);
    expect(density(0, FACE, true)).toBeLessThan(0.85);
  });

  it("sizes a halftone dot by tone: none for nothing, the biggest for everything", () => {
    expect(level(0)).toBe(0);
    expect(level(1)).toBe(LEVELS);
    expect(level(2)).toBe(LEVELS);
    expect(level(-1)).toBe(0);
    expect(radius(0)).toBe(0);
    // area follows tone: twice the level is about twice the dot's area
    expect((radius(8) / radius(4)) ** 2).toBeCloseTo(2, 5);
    // a dot never reaches its neighbours' centres
    expect(radius(LEVELS)).toBeLessThan(0.6);
  });

  it("lays a lattice of whole device pixels over a box, finer on a small print", () => {
    for (const [w, h, dpr] of [[260, 250, 3], [420, 405, 2], [900, 870, 1]] as const) {
      const g = gridFor(w, h, dpr);
      expect(Number.isInteger(g.half)).toBe(true);
      expect((g.cols - 1) * g.half).toBeGreaterThanOrEqual(g.width - g.half);
      expect(g.rows * g.half).toBeGreaterThanOrEqual(g.height);
      // a dot always has room to vary in size, and is never coarse
      expect(g.half).toBeGreaterThanOrEqual(5);
      expect(g.half / dpr).toBeLessThanOrEqual(5);
    }
    expect(gridFor(260, 250, 3).half / 3).toBeLessThanOrEqual(gridFor(900, 870, 3).half / 3);
  });

  it("covers the box's width with the photo, sitting on its floor, and can bring it closer", () => {
    const g = gridFor(420, 405, 2);
    const whole = placement(g, 448, 432);
    expect(whole.left).toBeCloseTo(0, 5);
    expect(whole.top + 432 * whole.scale).toBeCloseTo(g.height, 5);
    const close = placement(g, 448, 432, 1.4);
    // cropped evenly at the sides
    expect(close.left).toBeLessThan(0);
    expect(close.left * 2 + 448 * close.scale).toBeCloseTo(g.width, 5);
  });

  it("develops from the eyes outward, and every dot is done by the end", () => {
    expect(arrival(0, 0.2)).toBeLessThan(arrival(0.5, 0.2));
    expect(arrival(10, 1)).toBeLessThanOrEqual(0.7);
    expect(develop(0, 0.4)).toBe(0);
    expect(develop(0.55, 0.4)).toBeGreaterThan(0);
    expect(develop(0.55, 0.4)).toBeLessThan(1);
    expect(develop(1, arrival(10, 1))).toBe(1);
  });

  it("holds the pointer's light strongest in the middle and not at all at its rim", () => {
    expect(lensWeight(0, 100)).toBe(1);
    expect(lensWeight(100, 100)).toBe(0);
    expect(lensWeight(500, 100)).toBe(0);
    expect(lensWeight(50, 100)).toBeGreaterThan(lensWeight(80, 100));
  });
});
