import { describe, expect, it } from "vitest";
import {
  arrival,
  density,
  erode,
  FACE,
  gridFor,
  HAIR,
  inkOf,
  kindOfAlpha,
  lensWeight,
  MEDIUMS,
  phaseOf,
  placement,
  rampGlyph,
  STREAM,
  edgeFade,
  level,
  LEVELS,
  radius,
  WALL as WALLKIND,
  wordsFor,
} from "./portrait-core";

describe("the engraving's arithmetic", () => {
  it("reads what a pixel is from the map's alpha", () => {
    expect(kindOfAlpha(0)).toBe(WALLKIND);
    expect(kindOfAlpha(140)).toBe(HAIR);
    expect(kindOfAlpha(255)).toBe(FACE);
  });

  it("makes light the ink on a dark theme and dark the ink on paper", () => {
    expect(density(230, FACE, false)).toBeGreaterThan(density(20, FACE, false));
    expect(density(230, FACE, true)).toBeLessThan(density(20, FACE, true));
    // the wall is never inked, on either
    expect(density(200, WALLKIND, false)).toBe(0);
    expect(density(200, WALLKIND, true)).toBe(0);
    // hair is a faint grain on black, and dense on paper
    expect(density(10, HAIR, false)).toBeLessThan(0.15);
    expect(density(10, HAIR, true)).toBeGreaterThan(0.8);
  });

  it("sizes a halftone dot by tone: none for nothing, the biggest for everything", () => {
    expect(level(0)).toBe(0);
    expect(level(1)).toBe(LEVELS);
    expect(level(2)).toBe(LEVELS);
    expect(level(-1)).toBe(0);
    expect(radius(0)).toBe(0);
    // area follows tone: twice the level is about twice the dot's area
    expect((radius(8) / radius(4)) ** 2).toBeCloseTo(2, 5);
    // a dot never touches its neighbours' centres
    expect(radius(LEVELS)).toBeLessThan(0.6);
  });

  it("lays braille cells over a box: two dots across, four down, whole device pixels", () => {
    for (const [w, h, dpr] of [[358, 420, 3], [1039, 612, 2], [1800, 700, 1]] as const) {
      const g = gridFor(w, h, dpr);
      expect(g.W).toBe(g.half * 2);
      expect(g.H).toBe(g.half * 4);
      expect(g.cols * g.W).toBeGreaterThanOrEqual(g.width);
      expect(g.rows * g.H).toBeGreaterThanOrEqual(g.height);
      // never coarser than a few css pixels a dot
      expect(g.half / dpr).toBeLessThanOrEqual(4.2);
    }
  });

  it("puts the photo on the floor of the box, trailing dust, and brings it closer on a phone", () => {
    const wide = placement(gridFor(1039, 612, 2), 448, 432, 1039);
    expect(wide.bottom + wide.trail).toBe(gridFor(1039, 612, 2).height);
    expect(wide.top).toBeLessThan(0);
    expect(wide.left).toBeCloseTo(0, 5);
    const phone = placement(gridFor(358, 420, 2), 448, 432, 358);
    // zoomed in: the photo is wider than the box, cropped evenly at the sides
    expect(phone.left).toBeLessThan(0);
    expect(phone.scale * 448).toBeGreaterThan(gridFor(358, 420, 2).width);
  });

  it("thins the picture at the edges that meet the page and leaves the middle alone", () => {
    const edges = { left: 0.2, right: 0.03, top: 0.06 };
    expect(edgeFade(500, 300, 1000, 600, edges)).toBe(1);
    expect(edgeFade(0, 300, 1000, 600, edges)).toBe(0);
    expect(edgeFade(500, 0, 1000, 600, edges)).toBe(0);
    const part = edgeFade(100, 300, 1000, 600, edges, 0.5);
    expect(part).toBeGreaterThan(0);
    expect(part).toBeLessThan(1);
    // an edge with no fade is not faded at all
    expect(edgeFade(1, 300, 1000, 600, { left: 0, right: 0, top: 0 })).toBe(1);
    // a torn edge moves in or out, never past the bounds
    for (const r of [0, 0.25, 0.75, 1]) {
      const v = edgeFade(100, 300, 1000, 600, edges, r);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
    }
  });

  it("erodes the face from the lower lids down: nothing at first, nothing left at the end", () => {
    // at the lids every dot survives, whatever the noise says
    for (const n of [0, 0.5, 1]) expect(erode(0, n)).toBe(1);
    // at the end of the dust nothing is left where the noise is middling
    expect(erode(1, 0.5)).toBe(0);
    // the front wanders: higher noise carries the picture further down
    expect(erode(0.6, 0.2)).toBeGreaterThan(erode(0.6, 0.8));
    // and the further down, the less survives
    expect(erode(0.3, 0.5)).toBeGreaterThan(erode(0.7, 0.5));
    for (const e of [0, 0.4, 0.8, 1]) {
      expect(erode(e, 0.5)).toBeGreaterThanOrEqual(0);
      expect(erode(e, 0.5)).toBeLessThanOrEqual(1);
    }
  });

  it("resolves from loose symbols, to the old ramp, to the engraving", () => {
    expect(phaseOf(0.1, 0.4)).toBe("waiting");
    expect(phaseOf(0.42, 0.4)).toBe("symbol");
    expect(phaseOf(0.55, 0.4)).toBe("ramp");
    expect(phaseOf(0.8, 0.4)).toBe("done");
    // every cell has arrived by the end
    expect(phaseOf(1, arrival(10, 10, 1))).toBe("done");
    // the eyes come first
    expect(arrival(0, 0, 0.2)).toBeLessThan(arrival(0.5, 0.2, 0.2));
  });

  it("holds the pointer's light strongest in the middle and not at all at its rim", () => {
    expect(lensWeight(0, 100)).toBe(1);
    expect(lensWeight(100, 100)).toBe(0);
    expect(lensWeight(500, 100)).toBe(0);
    expect(lensWeight(50, 100)).toBeGreaterThan(lensWeight(80, 100));
    expect(MEDIUMS).toEqual(["dots", "characters", "words"]);
  });

  it("stretches the middle tones for characters, which carry less than dots", () => {
    expect(inkOf(0)).toBe(0);
    expect(inkOf(0.98)).toBe(1);
    // bright areas are not all the densest glyph: the middle keeps its range
    expect(inkOf(0.9)).toBeLessThan(0.95);
    expect(inkOf(0.6)).toBeGreaterThan(inkOf(0.3));
    expect(rampGlyph(0)).toBe(" ");
    expect(rampGlyph(1)).toBe("@");
  });

  it("sets the words in the motto, and marks the three letters of act", () => {
    const lit = new Float32Array(200).fill(0.5);
    lit[3] = 0;
    lit[4] = 0.05;
    const { ch, act } = wordsFor(lit);
    // dark cells get no letter, and don't use one up
    expect(ch[3]).toBe(-1);
    expect(ch[4]).toBe(-1);
    expect(ch[2]).toBe(2);
    expect(ch[5]).toBe(3);
    // the letters marked are exactly the word "act" in the stream
    const marked = [...ch].map((c, i) => (act[i] ? STREAM[c] : "")).join("");
    expect(marked.replace(/(act)+/g, "")).toBe("");
    expect(marked.length).toBeGreaterThan(0);
  });
});
