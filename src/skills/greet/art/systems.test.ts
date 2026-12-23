import { artsFor, motionOf, sceneOf, variantOf } from "../look";
import { OCCASIONS } from "../payload";
import { clearLayer, createLayer, createWorld, setMask, settle } from "./engine";
import { describe, expect, it } from "vitest";
import { keyOf, type ArtConfig } from "./runtime";
import { nearAngle, SYSTEMS } from "./systems";

describe("the artwork", () => {
  it("finds the angles near a crack, on the crack's side of the circle, wrapping at a full turn", () => {
    const cracks = [0.4, 1.7, 2.9, 4.1, 5.5];
    expect(nearAngle(0.41, cracks, 0.035)).toBe(true);
    expect(nearAngle(5.5 + 0.02, cracks, 0.035)).toBe(true);
    // the point opposite a crack is not a crack
    expect(nearAngle(0.4 + Math.PI, cracks, 0.035)).toBe(false);
    expect(nearAngle(0.02, [Math.PI * 2 - 0.01], 0.035)).toBe(true);
    expect(nearAngle(1, cracks, 0.035)).toBe(false);
  });

  it("only restarts an artwork for a new year when the artwork is the new year's", () => {
    const base: ArtConfig = { occasion: "birthday", variant: 0, tone: "witty", seed: 4, year: 2026 };
    expect(keyOf({ ...base, year: 2027 })).toBe(keyOf(base));
    expect(keyOf({ ...base, occasion: "new-year", year: 2027 })).not.toBe(keyOf({ ...base, occasion: "new-year" }));
    expect(keyOf({ ...base, seed: 5 })).not.toBe(keyOf(base));
    // the atlas rebuild reads occasion, look and personality back out of the key
    expect(keyOf(base).split("|").slice(0, 3)).toEqual(["birthday", "0", "witty"]);
  });
});

it("every offered design selects a different scene and preserves the original default", () => {
  for (const occasion of OCCASIONS) {
    const scenes = artsFor(occasion).map((id) => sceneOf(occasion, variantOf(occasion, id)));
    expect(scenes[0]).toBe(occasion);
    expect(new Set(scenes).size, occasion).toBe(scenes.length);
  }
});

it("the night skies draw a still and react to a tap at phone and desktop sizes", () => {
  for (const width of [320, 1080]) {
    for (const spec of [SYSTEMS.orbit, SYSTEMS.lanterns, SYSTEMS.tide]) {
      const w = createWorld(width, 280, 8, 14, motionOf("witty"));
      const mask = new Float32Array(w.dw * w.dh);
      mask.fill(1, w.dw * 35, w.dw * 40);
      setMask(w, mask);
      settle(w, 1, true);
      const system = spec.create(w, { seed: 42, year: 2027, odd: 256 + spec.glyphs.length });
      const layer = createLayer(w);
      system.step(w, layer, 0, 10);
      const still = layer.glyph.slice();
      expect(still.some((g) => g >= 256)).toBe(true);
      expect(still.some((g) => g > 0 && g < 256)).toBe(true);
      system.touch!(w, width / 2, 80, 9.6);
      clearLayer(layer);
      system.step(w, layer, 0, 10);
      expect(layer.glyph.some((g, i) => g !== still[i])).toBe(true);
    }
  }
});

/** How much of a name on a phone is drawn by its own dots, bright enough to read. Its strokes: `size` px letters, a stroke and a gap in dots. */
function dotted(scene: string, size: number, stroke: number, gap: number): number {
  const spec = SYSTEMS[scene as keyof typeof SYSTEMS];
  const w = createWorld(335, 280, 6.5, 11.5, motionOf("witty"));
  const mask = new Float32Array(w.dw * w.dh);
  const tall = Math.round((size * 0.7) / (w.ch / 4));
  const top = Math.round(w.dh / 2 - tall / 2);
  for (let y = top; y < top + tall; y++) for (let x = 6; x < w.dw - 6; x++) if (x % (stroke + gap) < stroke) mask[y * w.dw + x] = 1;
  setMask(w, mask, size);
  settle(w, 1, true);
  const system = spec.create(w, { seed: 42, year: 2027, odd: 256 + spec.glyphs.length });
  const layer = createLayer(w);
  for (let f = 0; f < 60; f++) {
    clearLayer(layer);
    system.step(w, layer, 1 / 30, 9 + f / 30);
  }
  const letters = [...w.cell.keys()].filter((i) => w.cell[i] > 0.2);
  return letters.filter((i) => layer.glyph[i] > 0 && layer.glyph[i] < 256 && layer.alpha[i] >= 0.6).length / letters.length;
}

it("a long name on a phone is drawn by its own dots in every design, bright enough to read", () => {
  const dim = Object.keys(SYSTEMS).map((scene) => ({ scene, read: dotted(scene, 39, 2, 3) }));
  expect(dim.filter(({ read }) => read < 0.9)).toEqual([]);
});

it("so is an ordinary one, in the two designs that would otherwise fill its letters with ornaments", () => {
  // five letters are set at about 99px there, and "Maria" in confetti is a guess
  for (const scene of ["birthday", "friendship"]) expect(dotted(scene, 99, 4, 6), scene).toBeGreaterThan(0.9);
  // with room for it, the confetti is the point
  expect(dotted("birthday", 160, 7, 9)).toBeLessThan(0.5);
});
