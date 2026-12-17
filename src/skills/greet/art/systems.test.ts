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
