import { describe, expect, it } from "vitest";
import { LANGS, OCCASIONS, RELATIONS, TONES } from "./payload";
import { compose, effectiveTone } from "./templates";

describe("greeting templates", () => {
  it("compose for every occasion, language, tone and relationship", () => {
    for (const occasion of OCCASIONS)
      for (const lang of LANGS)
        for (const tone of TONES)
          for (const relation of RELATIONS) {
            const g = compose({ occasion, custom: "passing the bar", to: "Juan", lang, tone, relation, seed: 42 });
            expect(g.headline.length).toBeGreaterThan(0);
            expect(g.body).toContain("Juan");
            expect(`${g.headline}\n${g.body}`).not.toMatch(/[{}]/);
          }
  });

  it("is deterministic for a seed and varies across seeds", () => {
    const input = { occasion: "birthday" as const, custom: "", to: "Ana", lang: "en" as const, tone: "unhinged" as const, relation: "friend" as const };
    expect(compose({ ...input, seed: 7 })).toEqual(compose({ ...input, seed: 7 }));
    const variants = new Set(Array.from({ length: 20 }, (_, i) => compose({ ...input, seed: i + 1 }).body));
    expect(variants.size).toBeGreaterThan(3);
  });

  it("keeps sensitive occasions gentle", () => {
    expect(effectiveTone("get-well", "unhinged")).toBe("witty");
    expect(effectiveTone("farewell", "spicy")).toBe("witty");
    expect(effectiveTone("birthday", "spicy")).toBe("spicy");
    const g = compose({ occasion: "get-well", custom: "", to: "Lola", lang: "en", tone: "spicy", relation: "family", seed: 3 });
    expect(g.softened).toBe(true);
    expect(g.body).not.toMatch(/P\.S\./);
  });

  it("leaves jokes out of wholesome and sincere greetings", () => {
    for (let seed = 1; seed < 30; seed++) {
      const g = compose({ occasion: "birthday", custom: "", to: "Ana", lang: "en", tone: "wholesome", relation: "friend", seed });
      expect(g.body).not.toMatch(/rollback|documentation|release|compile/i);
    }
  });
});
