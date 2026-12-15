import { describe, expect, it } from "vitest";
import { broth, COLS, H, rimFront, ROWS, ASPECT, SIMMERS, simmerFor, steamMask, STEAM_SOURCE, svgPaths, vessel, W } from "./bowl";

const all = (d: ReturnType<typeof broth>) => [...d.strokes.flatMap((s) => s.points.filter((_, k) => k % 2 === 0).map((x, k) => [x, s.points[k * 2 + 1]])), ...d.specks.map((p) => [p.x, p.y])];

describe("the bowl", () => {
  it("is the same picture every time", () => {
    expect(vessel()).toBe(vessel());
    expect(broth(12.5, SIMMERS.aldente, 0.3)).toEqual(broth(12.5, SIMMERS.aldente, 0.3));
    expect(svgPaths(vessel())).toEqual(svgPaths(vessel()));
  });

  it("stays inside its frame", () => {
    for (const [x, y] of [...all(vessel()), ...all(broth(40, simmerFor("slow", "unhinged"), 1))]) {
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThanOrEqual(W);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(y).toBeLessThanOrEqual(H);
    }
  });

  it("keeps the noodles in the broth", () => {
    for (const t of [0, 7, 61, 300]) {
      const noodles = broth(t, simmerFor("aldente", "unhinged"), 1).strokes.filter((s) => s.role === "noodle");
      expect(noodles.length).toBeGreaterThan(3);
      for (const { points } of noodles) {
        for (let k = 0; k < points.length; k += 2) {
          // under the rim's front edge, never over the bowl's wall
          expect(points[k + 1]).toBeLessThan(rimFront(points[k]));
        }
      }
    }
  });

  it("simmers: the noodles move, slowly", () => {
    const at = (t: number) => broth(t, SIMMERS.aldente).strokes.find((s) => s.role === "noodle")!.points.slice(0, 40);
    expect(at(0)).not.toEqual(at(4));
    const step = Math.max(...at(0).map((v, k) => Math.abs(v - at(1 / 30)[k])));
    expect(step).toBeLessThan(0.2);
  });

  it("lets steam rise only above the bowl, from its broth", () => {
    const mask = steamMask();
    expect(mask.length).toBe(COLS * ROWS);
    const i = Math.round(STEAM_SOURCE.i);
    // over the wall and on the table beside it: nothing
    expect(mask[(ROWS - 3) * COLS + i]).toBe(0);
    expect(mask[(ROWS - 3) * COLS + 2]).toBe(0);
    // above the broth: some, and more lower down than at the very top
    const low = mask[Math.floor(STEAM_SOURCE.j - 3) * COLS + i];
    const high = mask[2 * COLS + i];
    expect(low).toBeGreaterThan(0.5);
    expect(high).toBeLessThan(low);
    expect(STEAM_SOURCE.j * ASPECT).toBeLessThan(rimFront(STEAM_SOURCE.i));
  });

  it("prerenders small", () => {
    const svg = svgPaths({ strokes: [...vessel().strokes, ...broth(0, SIMMERS.aldente, 0, 0.6).strokes], specks: [...vessel().specks, ...broth(0, SIMMERS.aldente).specks] });
    const size = svg.reduce((n, g) => n + g.lines.length + g.dots.length, 0);
    expect(size).toBeLessThan(24_000);
  });
});
