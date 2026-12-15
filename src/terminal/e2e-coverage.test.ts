import { describe, expect, it } from "vitest";
import { INTERNAL, PREFERENCES, SLASH_COMMANDS } from "../../e2e/commands";
import { COMMANDS } from "./registry";

describe("the end-to-end journeys cover every command", () => {
  it("lists every command a visitor can type, and nothing that isn't one", () => {
    const registered = new Set(Object.values(COMMANDS).map((def) => def.name));
    const listed = new Set<string>([...SLASH_COMMANDS, ...PREFERENCES, ...INTERNAL]);
    expect([...registered].filter((name) => !listed.has(name))).toEqual([]);
    expect([...listed].filter((name) => !registered.has(name))).toEqual([]);
    expect(PREFERENCES.every((name) => COMMANDS[name].pref)).toBe(true);
  });
});
