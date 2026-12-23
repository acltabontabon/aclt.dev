import { describe, expect, it } from "vitest";
import { LISTED } from "../skills/catalog";
import { fromPath } from "./registry";
import { resolve } from "./resolve";
import { complete, ghostOf, PROMPTS } from "./complete";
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
    expect(at("/fre").picked).toBe("/freeshit");
    expect(at("/cop").picked).toBe("/coping");
    expect(at("/fsh").picked).toBe("/freeshit");
  });
});

describe("complete: the / menu", () => {
  it("browses every listed command, by group, before anything is typed", () => {
    const { items, initial, mode } = at("/");
    expect(mode).toBe("command");
    expect(initial).toBe(0);
    for (const name of ["/freeshit", "/coping", "/about", "/escape", "/sos", "/model", "/effort", "/help", "/clear"]) {
      expect(items.map((item) => item.insert)).toContain(name);
    }
    // groups stay together, in reading order
    const groups = items.map((item) => item.group).filter((group, i, all) => group !== all[i - 1]);
    expect(groups).toEqual(["coping mechanisms", "explore", "preferences", "session"]);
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

describe("complete: Enter runs what was typed", () => {
  it("finishes a name being spelled out", () => {
    expect(at("/freeshit hab").picked).toBe("/freeshit habi");
    expect(at("/greet birth").picked).toBe("/greet birthday");
    expect(at("/model uni").picked ?? at("/model unh").picked).toBe("/model unhinged");
  });

  it("never swaps an example for what was meant", () => {
    // two minutes, not twenty-five; two people, not three; an accountant here, not in Singapore
    for (const typed of ["/focus 2", "/decide order Ana, Ben", "/underpaid accountant", "/decide ramen"]) {
      expect(at(typed).initial, typed).toBe(-1);
      expect(ghostOf(typed, at(typed)), typed).toBe("");
    }
  });

  it("offers every tool a nickname belongs to, and picks none of them", () => {
    const { items, initial } = at("/salary");
    expect(items.map((item) => item.insert)).toEqual(expect.arrayContaining(["/payday", "/capitalism", "/underpaid"]));
    expect(initial).toBe(-1);
    expect(resolve("/salary")).toEqual({ name: "clarify", args: ["money"] });
  });

  it("only suggests questions it can answer", () => {
    for (const question of PROMPTS) expect(resolve(question).name, question).not.toBe("fallback");
  });
});
