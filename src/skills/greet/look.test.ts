import { describe, expect, it } from "vitest";
import { lookOf, particles } from "./look";
import type { Greeting } from "./payload";

const base: Greeting = { v: 1, o: "birthday", c: "", to: "Maya", from: "Cris", h: "Happy birthday", b: "Body", m: "", l: "en", p: "witty", a: "cake", d: "", s: 42 };

describe("lookOf", () => {
  it("is the same for the same greeting: the recipient sees what was previewed", () => {
    expect(lookOf(base)).toEqual(lookOf({ ...base }));
    expect(particles(base, 20)).toEqual(particles({ ...base }, 20));
  });

  it("varies with the seed", () => {
    const seen = new Set(Array.from({ length: 40 }, (_, s) => lookOf({ ...base, s }).composition));
    expect(seen.size).toBeGreaterThan(1);
  });

  it("keeps sincere and sensitive greetings quiet: no jokes, a book face", () => {
    for (const greeting of [{ ...base, p: "sincere" as const }, { ...base, o: "get-well" as const, p: "spicy" as const }]) {
      const look = lookOf(greeting);
      expect(["quiet", "centered"]).toContain(look.composition);
      expect(look.stamp).toBe("");
      expect(look.serif).toBe(true);
    }
  });

  it("only stamps a joke on the playful personalities", () => {
    expect(lookOf({ ...base, p: "wholesome" }).stamp).toBe("");
    expect(lookOf({ ...base, p: "unhinged" }).stamp).toContain("Maya");
  });

  it("follows the artwork for colour and atmosphere", () => {
    expect(lookOf({ ...base, a: "tree" }).atmosphere).toBe("snow");
    expect(lookOf({ ...base, a: "sky" }).atmosphere).toBe("stars");
  });
});
