import { describe, expect, it } from "vitest";
import { cleanPrefs, DEFAULT_PREFS } from "./prefs";

describe("stored preferences", () => {
  it("keeps what is still valid", () => {
    expect(cleanPrefs({ theme: "paper", model: "unhinged", effort: "slow", unlocked: ["skill:http"] })).toEqual({
      theme: "paper",
      model: "unhinged",
      effort: "slow",
      unlocked: ["skill:http"],
    });
  });

  it("moves retired personalities to their nearest neighbour", () => {
    expect(cleanPrefs({ model: "overthinking" }).model).toBe("architect");
    expect(cleanPrefs({ model: "uncaffeinated" }).model).toBe("crisgpt");
    expect(cleanPrefs({ model: "2am" }).model).toBe("crisgpt");
  });

  it("moves retired efforts to Slow-cooked, the most there is now", () => {
    expect(cleanPrefs({ effort: "spicy" }).effort).toBe("slow");
    expect(cleanPrefs({ effort: "forbidden" }).effort).toBe("slow");
  });

  it("folds the old secrets into the one that remains", () => {
    expect(cleanPrefs({ unlocked: ["forbidden", "broth", "2am", "sincere"] }).unlocked).toEqual(["forbidden", "sincere"]);
    expect(cleanPrefs({ unlocked: ["broth"] }).unlocked).toEqual(["forbidden"]);
  });

  it("survives anything", () => {
    for (const junk of [null, 3, "x", [], { model: 4, effort: {}, theme: null, unlocked: "no" }]) {
      expect(cleanPrefs(junk)).toEqual(DEFAULT_PREFS);
    }
  });
});
