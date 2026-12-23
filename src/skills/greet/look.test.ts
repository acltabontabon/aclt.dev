import { describe, expect, it } from "vitest";
import { arrivingYear, artsFor, displayHeadline, motionOf, paletteOf, scatter, variantOf } from "./look";
import { OCCASIONS, TONES } from "./payload";

describe("the look of a greeting", () => {
  it("has a palette for every occasion, look and personality", () => {
    for (const occasion of OCCASIONS) {
      for (let v = 0; v < artsFor(occasion).length; v++) {
        for (const tone of TONES) {
          const p = paletteOf(occasion, v, tone);
          expect(p.colors).toHaveLength(4);
          for (const color of [p.bg, ...p.colors]) expect(color).toMatch(/^#[0-9a-f]{6}$/);
        }
      }
    }
  });

  it("reads the look from the link's artwork, falling back to the first", () => {
    expect(variantOf("birthday", "gift")).toBe(1);
    expect(variantOf("birthday", "tree")).toBe(0);
  });

  it("gives each personality its own way of moving", () => {
    const motions = TONES.map((t) => JSON.stringify(motionOf(t)));
    expect(new Set(motions).size).toBe(TONES.length);
    expect(motionOf("unhinged").jitter).toBeGreaterThan(0);
    expect(motionOf("spicy").heat).toBeGreaterThan(0);
  });

  it("sets gentle headlines as sentences and leaves the others alone", () => {
    expect(displayHeadline("ANOTHER YEAR, WELL LIVED", "wholesome")).toBe("Another year, well lived");
    expect(displayHeadline("WHAT I MEAN", "sincere")).toBe("What I mean");
    expect(displayHeadline("CAKE IS MANDATORY", "witty")).toBe("CAKE IS MANDATORY");
    expect(displayHeadline("Typed by hand", "wholesome")).toBe("Typed by hand");
  });

  it("knows which year a New Year greeting arrives at", () => {
    expect(arrivingYear({ d: "" }, new Date("2026-12-31T10:00:00Z"))).toBe(2027);
    expect(arrivingYear({ d: "" }, new Date("2027-01-02T10:00:00Z"))).toBe(2027);
    expect(arrivingYear({ d: "" }, new Date("2027-08-02T10:00:00Z"))).toBe(2027);
    expect(arrivingYear({ d: "2027-12-30" }, new Date("2026-03-01T00:00:00Z"))).toBe(2028);
  });

  it("scatters an unhinged headline the same way every time", () => {
    expect(scatter(["A", "B", "C"], 7)).toEqual(scatter(["A", "B", "C"], 7));
    expect(scatter(["A", "B", "C"], 7)).not.toEqual(scatter(["A", "B", "C"], 8));
  });
});
