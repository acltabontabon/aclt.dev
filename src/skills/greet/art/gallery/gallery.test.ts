import { describe, expect, it } from "vitest";
import { motionOf } from "../../look";
import { ODD } from "../draw";
import { clearLayer, createLayer, createWorld, setMask, settle } from "../engine";
import { GALLERY, GALLERY_IDS } from "./index";

const HEX = /^#[0-9a-f]{6}$/i;

describe("the gallery", () => {
  it("has every piece, each with a unique name, a hint and its own light", () => {
    expect(Object.keys(GALLERY).sort()).toEqual([...GALLERY_IDS].sort());
    const names = GALLERY_IDS.map((id) => GALLERY[id].name);
    expect(new Set(names).size).toBe(names.length);
    for (const id of GALLERY_IDS) {
      const piece = GALLERY[id];
      expect(piece.name.length, id).toBeLessThanOrEqual(18);
      expect(piece.touch, id).toMatch(/^[a-z]/);
      for (const value of Object.values(piece.light)) expect(value, id).toMatch(HEX);
      expect(piece.spec.glyphs.length, id).toBeGreaterThan(0);
      expect(piece.spec.glyphs.length + ODD.length, id).toBeLessThan(64);
    }
  });

  for (const id of GALLERY_IDS) {
    it(`${id}: draws the name and its own material, answers a tap, and stays in its glyphs, at phone and desktop sizes`, () => {
      const spec = GALLERY[id].spec;
      for (const width of [320, 1080]) {
        for (const tone of ["witty", "unhinged", "sincere"] as const) {
          const w = createWorld(width, 280, 8, 14, motionOf(tone));
          const mask = new Float32Array(w.dw * w.dh);
          mask.fill(1, w.dw * 35, w.dw * 40);
          setMask(w, mask);
          settle(w, 1, true);
          const system = spec.create(w, { seed: 42, year: 2027, odd: 256 + spec.glyphs.length });
          const layer = createLayer(w);
          const began = performance.now();
          for (let f = 0; f < 30; f++) {
            clearLayer(layer);
            system.step(w, layer, 1 / 30, 4 + f / 30);
          }
          // thirty frames at desktop size well inside a second, even in a test runner
          expect(performance.now() - began, `${id} at ${width}`).toBeLessThan(900);
          const still = layer.glyph.slice();
          expect(still.some((g) => g >= 256), `${id} draws its own glyphs`).toBe(true);
          expect(still.some((g) => g > 0 && g < 256), `${id} draws the name`).toBe(true);
          expect(still.every((g) => g < 256 + spec.glyphs.length + ODD.length), `${id} stays in its glyphs`).toBe(true);
          expect([...layer.color].every((c) => c >= 0 && c <= 3), `${id} uses palette slots 0-3`).toBe(true);
          expect([...layer.alpha].every((a) => Number.isFinite(a) && a >= 0 && a <= 1), `${id} alpha`).toBe(true);
          if (system.touch) {
            system.touch(w, width / 2, 80, 4.9);
            clearLayer(layer);
            system.step(w, layer, 1 / 30, 5.2);
            expect(layer.glyph.some((g, i) => g !== still[i]), `${id} answers a tap`).toBe(true);
          }
        }
      }
    });
  }
});
