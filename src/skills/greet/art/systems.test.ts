import { describe, expect, it } from "vitest";
import { keyOf, type ArtConfig } from "./runtime";
import { nearAngle } from "./systems";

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
