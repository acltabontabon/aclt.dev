import { describe, expect, it } from "vitest";
import {
  airAt,
  ATMOSPHERES,
  atmosphereOf,
  forward,
  hourOf,
  lightFrom,
  nextAtmosphere,
  orbs,
  travelTime,
  wrap,
} from "./day";
import { flowerAt, growTree, inPond, meadowRows, TouchField, wind } from "./field";
import { COOLDOWN, REMARKS, remarkFor, type Moment } from "./words";

const dist = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

describe("the day", () => {
  it("changes light continuously, around the whole clock", () => {
    for (let h = 0; h < 24; h += 0.05) {
      const a = airAt(h);
      const b = airAt(h + 0.05);
      expect(dist(a.grassHi, b.grassHi)).toBeLessThan(12);
      expect(Math.abs(a.light - b.light)).toBeLessThan(0.05);
    }
    expect(dist(airAt(23.999).skyLo, airAt(0).skyLo)).toBeLessThan(1);
  });

  it("is dark at night and bright in the afternoon", () => {
    expect(airAt(14).light).toBeGreaterThan(airAt(23).light);
    expect(airAt(23).stars).toBe(1);
    expect(airAt(14).stars).toBe(0);
    expect(airAt(23).fireflies).toBeGreaterThan(0.9);
    expect(airAt(14).butterflies).toBeGreaterThan(0.9);
    expect(airAt(7.4).fog).toBeGreaterThan(airAt(14).fog);
    expect(airAt(18.25).warm).toBeGreaterThan(0.8);
  });

  it("greys whatever hour it rains at, and sends the butterflies home", () => {
    const dry = airAt(14);
    const wet = airAt(14, 1);
    const sat = (c: number[]) => Math.max(...c) - Math.min(...c);
    expect(sat(wet.skyHi)).toBeLessThan(sat(dry.skyHi));
    expect(wet.cover).toBeGreaterThan(0.85);
    expect(wet.butterflies).toBe(0);
    expect(wet.light).toBeLessThan(dry.light);
  });

  it("has the sun up by day and the moon up by night", () => {
    const sun = (h: number) => orbs(h).find((o) => o.kind === "sun")!;
    const moon = (h: number) => orbs(h).find((o) => o.kind === "moon")!;
    expect(sun(13).alt).toBeGreaterThan(0.8);
    expect(sun(23).alt).toBeLessThan(0);
    expect(moon(0.5).alt).toBeGreaterThan(0.5);
    expect(moon(13).alt).toBeLessThan(0);
    // golden hour: low, towards the right, going down behind the tree
    expect(sun(18.25).alt).toBeLessThan(0.45);
    expect(sun(18.25).x).toBeGreaterThan(0.7);
    expect(lightFrom(18.25).low).toBeGreaterThan(0.5);
  });

  it("names four atmospheres, each at an hour of its own, in order", () => {
    for (const a of ATMOSPHERES) expect(atmosphereOf(a.hour)).toBe(a.id);
    expect(nextAtmosphere(hourOf("morning"))).toBe("afternoon");
    expect(nextAtmosphere(hourOf("night"))).toBe("morning");
    expect(atmosphereOf(3)).toBe("night");
  });

  it("only moves the clock forward", () => {
    expect(forward(23, 7.4)).toBeCloseTo(8.4);
    expect(forward(14, 18.25)).toBeCloseTo(4.25);
    expect(forward(14, 14)).toBe(0);
    expect(wrap(-1)).toBe(23);
    expect(travelTime(0)).toBe(0);
    expect(travelTime(1)).toBeLessThan(travelTime(8));
    expect(travelTime(20)).toBeLessThanOrEqual(7.5);
  });
});

describe("the field", () => {
  it("sets rows smaller at the horizon and larger nearer, down past the edge", () => {
    const rows = meadowRows(300, 640, 6, 24, 0.8);
    expect(rows.length).toBeGreaterThan(20);
    for (let i = 1; i < rows.length; i++) {
      expect(rows[i].y).toBeGreaterThan(rows[i - 1].y);
      expect(rows[i].size).toBeGreaterThanOrEqual(rows[i - 1].size);
      expect(rows[i].depth).toBeGreaterThanOrEqual(rows[i - 1].depth);
    }
    expect(rows[0].size).toBeCloseTo(6, 0);
    expect(rows[rows.length - 1].y).toBeGreaterThanOrEqual(640);
  });

  it("leans in the wind, within reason", () => {
    for (let i = 0; i < 400; i++) {
      const b = wind((i * 0.37) % 1, (i * 0.13) % 1, i * 0.7, 0.8, (i * 0.61) % 1);
      expect(Math.abs(b)).toBeLessThan(1.2);
    }
    expect(wind(0.3, 0.5, 4, 0, 0.2)).not.toBeNaN();
  });

  it("grows flowers in drifts, the same ones every time", () => {
    let flowers = 0;
    for (let x = 0; x < 1; x += 0.002)
      for (let d = 0; d < 1; d += 0.05)
        if (flowerAt(x, d, (((x * 997 + d * 131) % 1) + 1) % 1, 3) >= 0) flowers++;
    expect(flowers).toBeGreaterThan(5);
    expect(flowers).toBeLessThan(500 * 20 * 0.1);
    expect(flowerAt(0.42, 0.6, 0.01, 3)).toBe(flowerAt(0.42, 0.6, 0.01, 3));
    expect(flowerAt(0.42, 0.05, 0, 3)).toBe(-1);
  });

  it("bends where it was touched, then comes back to rest", () => {
    const f = new TouchField(40, 12);
    f.brush(0.5, 0.5, 2);
    for (let i = 0; i < 6; i++) f.step(1 / 30);
    expect(Math.abs(f.at(0.5, 0.5))).toBeGreaterThan(0.01);
    for (let i = 0; i < 30 * 20; i++) f.step(1 / 30);
    expect(f.awake).toBe(false);
    expect(f.at(0.5, 0.5)).toBe(0);
  });

  it("sends a ring outwards from a tap", () => {
    const f = new TouchField(60, 20);
    f.ripple(0.5, 0.5);
    for (let i = 0; i < 12; i++) f.step(1 / 30);
    // the ring has left the centre and reached a blade some way off
    expect(Math.abs(f.at(0.72, 0.5))).toBeGreaterThan(0.001);
  });

  it("runs its ripples at one pace, whatever the frame rate", () => {
    // the same half second of a ring, seen at 30, 60 and 120 frames a second
    const ring = (fps: number) => {
      const f = new TouchField(60, 20);
      f.ripple(0.5, 0.5);
      for (let i = 0; i < fps / 2; i++) f.step(1 / fps);
      return Array.from(f.wave);
    };
    const reference = ring(60);
    for (const fps of [30, 120]) {
      const other = ring(fps);
      const off = other.reduce((sum, v, i) => sum + Math.abs(v - reference[i]), 0);
      const total = reference.reduce((sum, v) => sum + Math.abs(v), 0);
      expect(off / total).toBeLessThan(0.15);
    }
  });

  it("grows the same tree from the same seed, about one unit tall", () => {
    const a = growTree(7);
    const b = growTree(7);
    expect(a).toEqual(b);
    expect(a.branches.length).toBeGreaterThan(6);
    expect(a.clumps.length).toBeGreaterThan(6);
    const top = Math.max(...a.clumps.map((c) => c.y + c.r));
    expect(top).toBeGreaterThan(0.6);
    expect(top).toBeLessThan(1.6);
    expect(growTree(8)).not.toEqual(a);
  });

  it("knows where the water is", () => {
    const p = { cx: 100, cy: 50, rx: 60, ry: 12 };
    expect(inPond(p, 100, 50)).toBeLessThan(1);
    expect(inPond(p, 100, 80)).toBeGreaterThan(1);
    expect(inPond(p, 190, 50)).toBeGreaterThan(1);
  });
});

describe("what it says", () => {
  it("says each thing once a visit, and leaves quiet between lines", () => {
    const said = new Set<Moment>();
    const first = remarkFor("tree", said, -1e9, 0, 0.2);
    expect(REMARKS.tree).toContain(first);
    said.add("tree");
    expect(remarkFor("tree", said, -1e9, 1e9, 0.2)).toBeNull();
    expect(remarkFor("cloud", said, 0, COOLDOWN - 1, 0.2)).toBeNull();
    expect(remarkFor("cloud", said, 0, COOLDOWN, 0.9)).not.toBeNull();
  });

  it("keeps every line short", () => {
    for (const lines of Object.values(REMARKS))
      for (const line of lines) expect(line.length).toBeLessThanOrEqual(60);
  });
});
