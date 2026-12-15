import { describe, expect, it } from "vitest";
import { MODELS } from "../flavor/models";
import { COMMANDS } from "../registry";
import { dayNumber, SUGGESTIONS, suggestionOf } from "./welcome-menu";

describe("the welcome's suggestion", () => {
  it("only suggests commands that exist, and never /sos", () => {
    for (const { command } of SUGGESTIONS) {
      expect(COMMANDS[command], command).toBeDefined();
      expect(command).not.toBe("sos");
    }
  });

  it("says what each one does in every personality's own words", () => {
    for (const { command, say } of SUGGESTIONS) {
      for (const model of MODELS) expect(say[model.id], `${command} · ${model.id}`).toBeTruthy();
      expect(new Set(Object.values(say)).size, command).toBe(MODELS.length);
    }
  });

  it("changes once a day, the same all day", () => {
    const morning = new Date(2026, 11, 14, 8).getTime();
    const night = new Date(2026, 11, 14, 23, 30).getTime();
    const tomorrow = new Date(2026, 11, 15, 8).getTime();
    expect(dayNumber(night)).toBe(dayNumber(morning));
    expect(suggestionOf(night)).toBe(suggestionOf(morning));
    expect(suggestionOf(tomorrow)).not.toBe(suggestionOf(morning));
    expect(suggestionOf(null)).toBe(SUGGESTIONS[0]);
  });
});
