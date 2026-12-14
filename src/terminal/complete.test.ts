import { describe, expect, it } from "vitest";
import { LISTED } from "../skills/catalog";
import { fromPath } from "./registry";
import { complete, ghostOf } from "./complete";
import { DEFAULT_PREFS } from "./prefs";

const at = (input: string) => {
  const result = complete(input, DEFAULT_PREFS);
  return { ...result, picked: result.items[result.initial]?.insert };
};

it.each(LISTED)("keeps /$command aligned in direct links and command suggestions", ({ command }) => {
  const path = "/" + command;
  expect(fromPath(path + "/")).toEqual({ name: command, args: [] });
  expect(at(path).picked).toBe(path);
});

describe("complete: a complete command is what was meant", () => {
  it("does not swap a hidden command for a fuzzy match", () => {
    // `/ping` is a subsequence of "coping", `/ls` of "capitalism", `/id` of "decide"
    for (const word of ["/ping", "/ls", "/id"]) {
      const result = at(word);
      expect(result.items.length).toBeGreaterThan(0);
      expect(result.initial).toBe(-1);
      expect(ghostOf(word, result)).toBe("");
    }
  });

  it("keeps /git executable without an unrelated suggestion", () => {
    const word = "/git";
    const result = at(word);
    expect(result.initial).toBe(-1);
    expect(ghostOf(word, result)).toBe("");
    expect(result.items).toHaveLength(0);
  });

  it("prefers the exact shortcut or alias over a longer alias match", () => {
    expect(at("/time").picked).toBe("/time"); // not /focus, whose alias is "timer"
    expect(at("/cls").picked).toBe("/clear");
    expect(at("/me").picked).toBe("/about");
  });

  it("still highlights the first match while a name is being typed", () => {
    expect(at("/con").picked).toBe("/contraband");
    expect(at("/cop").picked).toBe("/coping");
    expect(at("/cbd").picked).toBe("/contraband");
  });
});
