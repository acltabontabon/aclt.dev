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

describe("complete: the / menu", () => {
  it("browses every listed command, by group, before anything is typed", () => {
    const { items, initial, mode } = at("/");
    expect(mode).toBe("command");
    expect(initial).toBe(0);
    for (const name of ["/contraband", "/coping", "/about", "/escape", "/sos", "/model", "/effort", "/help", "/clear"]) {
      expect(items.map((item) => item.insert)).toContain(name);
    }
    // groups stay together, in reading order
    const groups = items.map((item) => item.group).filter((group, i, all) => group !== all[i - 1]);
    expect(groups).toEqual(["explore", "coping mechanisms", "preferences", "session"]);
    // nothing hidden, and no shortcut, is listed
    expect(items.some((item) => ["/noodles", "/holidays", "/sudo"].includes(item.insert))).toBe(false);
  });

  it("marks the preferences as pickers, not answers", () => {
    const { items } = at("/");
    expect(items.filter((item) => item.picker).map((item) => item.insert)).toEqual(["/model", "/effort", "/theme"]);
  });

  it("suggests the command being typed", () => {
    expect(at("/esc").picked).toBe("/escape");
    expect(at("/escape").picked).toBe("/escape");
  });

  it("offers the three personalities and the three efforts as arguments", () => {
    expect(complete("/model ", DEFAULT_PREFS).items.map((item) => item.insert)).toEqual(["/model crisgpt", "/model architect", "/model unhinged"]);
    expect(complete("/effort ", DEFAULT_PREFS).items.map((item) => item.insert)).toEqual(["/effort instant", "/effort aldente", "/effort slow"]);
  });
});
