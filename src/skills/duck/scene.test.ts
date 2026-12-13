import { describe, expect, it } from "vitest";
import { alive, blinking, crest, DUCK_TOP, hop, lightHome, lightRow, nod, pondGrid, pondLayout, reach, RIPPLES } from "./scene";

describe("the pond's shape", () => {
  it("stands tall beside the page and lies wide above it", () => {
    expect(pondLayout(440, 560).portrait).toBe(true);
    expect(pondLayout(700, 260).portrait).toBe(false);
  });

  it("keeps the duck inside the picture, its head below the mist's top", () => {
    for (const [w, h] of [
      [343, 240],
      [700, 280],
      [440, 420],
      [440, 600],
      [1000, 288],
    ]) {
      const L = pondLayout(w, h);
      expect(L.duckX - L.duckLen * 0.62 - L.wander).toBeGreaterThan(0);
      expect(L.duckX + L.duckLen * 0.62 + L.wander).toBeLessThan(w);
      expect(L.waterline - (DUCK_TOP / 100) * L.duckLen).toBeGreaterThan(h * 0.08);
    }
  });

  it("draws whole cells only", () => {
    const g = pondGrid(437, 551);
    expect(g.layout.w).toBe(g.cols * 6);
    expect(g.layout.h).toBe(g.rows * 11);
  });
});

describe("thoughts on the water", () => {
  const L = pondLayout(437, 550);

  it("float in the water, clear of the duck, and never move when others arrive", () => {
    for (let n = 0; n < 60; n++) {
      const p = lightHome(n, L);
      expect(p.x).toBeGreaterThan(L.w * 0.06);
      expect(p.x).toBeLessThan(L.w * 0.94);
      expect(p.y).toBeGreaterThan(L.horizon);
      expect(p.y).toBeLessThanOrEqual(L.h - 10);
      const onDuck = Math.abs(p.x - L.duckX) < L.duckLen * 0.6 && p.y > L.waterline - L.duckLen * 0.64 && p.y < L.waterline + L.duckLen * 0.44;
      expect(onDuck, `thought ${n}`).toBe(false);
      expect(lightHome(n, L)).toEqual(p);
    }
  });

  it("line up in order at the end", () => {
    const xs = [0, 1, 2, 3, 4].map((n) => lightRow(n, 5, L).x);
    expect([...xs].sort((a, b) => a - b)).toEqual(xs);
    expect(new Set([0, 1, 2, 3, 4].map((n) => lightRow(n, 5, L).y)).size).toBe(1);
    expect(lightRow(0, 1, L).x).toBeCloseTo(L.duckX);
  });
});

describe("ripples", () => {
  it("travel outwards and fade away", () => {
    const spec = RIPPLES.drop;
    const front = (age: number) => {
      let best = 0;
      let at = 0;
      for (let d = 0; d < 200; d += 0.5) {
        const v = crest(d, age, spec);
        if (v > best) [best, at] = [v, d];
      }
      return { best, at };
    };
    const early = front(0.4);
    const late = front(1.4);
    expect(late.at).toBeGreaterThan(early.at);
    expect(late.best).toBeLessThan(early.best);
    expect(alive(30, spec)).toBe(false);
    expect(crest(10, -1, spec)).toBe(0);
    expect(reach(1, spec)).toBeGreaterThan(spec.speed);
  });
});

describe("the duck's habits", () => {
  it("blinks, briefly and not often", () => {
    let shut = 0;
    const samples = 6000;
    for (let i = 0; i < samples; i++) if (blinking(i / 100, 3)) shut++;
    expect(shut / samples).toBeGreaterThan(0.01);
    expect(shut / samples).toBeLessThan(0.08);
  });

  it("settles after a hop and a nod", () => {
    expect(Math.abs(hop(0))).toBe(0);
    expect(Math.min(...[0.05, 0.1, 0.15, 0.2].map(hop))).toBeLessThan(-2);
    expect(hop(2)).toBe(0);
    expect(Math.max(...[0.3, 0.4, 0.5].map(nod))).toBeGreaterThan(0.15);
    expect(nod(2)).toBe(0);
  });
});
