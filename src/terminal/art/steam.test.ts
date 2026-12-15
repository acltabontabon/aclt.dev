import { describe, expect, it } from "vitest";
import { createField, createSteam, HEATS, heatFor, MAX_WISPS, puff, settle, simmer, splat, step, threshold, type Source } from "./steam";

const source: Source = { x: 400, y: 300, spread: 120 };
const heat = HEATS.aldente;

describe("steam", () => {
  it("is the same picture from the same seed", () => {
    const a = createSteam(7);
    const b = createSteam(7);
    settle(a, 3, source, heat);
    settle(b, 3, source, heat);
    const fa = createField(200, 80, 4, 4);
    const fb = createField(200, 80, 4, 4);
    splat(a, fa);
    splat(b, fb);
    expect(Array.from(fa.value)).toEqual(Array.from(fb.value));
  });

  it("rises from the source", () => {
    const steam = createSteam(3);
    settle(steam, 3, source, heat);
    expect(steam.wisps.length).toBeGreaterThan(10);
    expect(steam.wisps.every((w) => w.y <= source.y + 4)).toBe(true);
    const oldest = steam.wisps.reduce((a, b) => (a.age > b.age ? a : b));
    expect(oldest.y).toBeLessThan(source.y - 40);
  });

  it("stops simmering when nobody is around, and the last wisps fade", () => {
    const steam = createSteam(5);
    settle(steam, 2, source, heat);
    for (let i = 0; i < 30 * 16; i++) {
      simmer(steam, 1 / 30, source, heat, 0);
      step(steam, 1 / 30, heat);
    }
    expect(steam.wisps).toHaveLength(0);
  });

  it("steams more at a higher effort, and more again in the hands of Unhinged", () => {
    const low = createSteam(1);
    const high = createSteam(1);
    for (let i = 0; i < 60; i++) {
      simmer(low, 1 / 30, source, HEATS.instant, 1);
      simmer(high, 1 / 30, source, HEATS.slow, 1);
    }
    expect(high.wisps.length).toBeGreaterThan(low.wisps.length);
    const calm = createSteam(1);
    const wild = createSteam(1);
    for (let i = 0; i < 60; i++) {
      simmer(calm, 1 / 30, source, heatFor("aldente", "crisgpt"), 1);
      simmer(wild, 1 / 30, source, heatFor("aldente", "unhinged"), 1);
    }
    expect(wild.wisps.length).toBeGreaterThan(calm.wisps.length);
  });

  it("parts around a hand moving through it", () => {
    const still = createSteam(9);
    const brushed = createSteam(9);
    puff(still, 400, 200, 1, heat);
    puff(brushed, 400, 200, 1, heat);
    const breath = { x: 380, y: 200, vx: 600, vy: 0, radius: 80 };
    for (let i = 0; i < 6; i++) {
      step(still, 1 / 30, heat);
      step(brushed, 1 / 30, heat, breath);
    }
    expect(brushed.wisps[0].x).toBeGreaterThan(still.wisps[0].x + 5);
  });

  it("leans on the draught instead of rising as a symmetrical shape", () => {
    const steam = createSteam(4);
    settle(steam, 6, source, heat);
    const high = steam.wisps.filter((w) => w.y < source.y - 60);
    const mean = high.reduce((sum, w) => sum + w.x, 0) / high.length;
    expect(high.length).toBeGreaterThan(5);
    expect(Math.abs(mean - source.x)).toBeGreaterThan(8);
  });

  it("never keeps more wisps than it can draw", () => {
    const steam = createSteam(2);
    puff(steam, 100, 100, MAX_WISPS + 50, heat);
    expect(steam.wisps.length).toBe(MAX_WISPS);
  });

  it("dithers every level between nothing and full", () => {
    const levels = new Set<number>();
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) levels.add(threshold(x, y));
    expect(levels.size).toBe(16);
    expect(Math.min(...levels)).toBeGreaterThan(0);
    expect(Math.max(...levels)).toBeLessThan(1);
  });
});
