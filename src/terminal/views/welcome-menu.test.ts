import { describe, expect, it } from "vitest";
import { COMMANDS } from "../registry";
import { dayNumber, LAST, MENU, PICK_SAYS, pickOf, PICKS } from "./welcome-menu";

describe("the welcome's menu", () => {
  it("only offers commands that exist", () => {
    for (const { to } of [...MENU, LAST, ...PICKS.map((p) => ({ to: `/${p.command}` }))]) {
      expect(COMMANDS[to.slice(1)], to).toBeDefined();
    }
  });

  it("says what every pick does in its own words", () => {
    for (const pick of PICKS) expect(PICK_SAYS[pick.command], pick.command).toBeTruthy();
  });

  it("never picks something already on the menu", () => {
    for (const pick of PICKS) expect(MENU.some((m) => m.to === `/${pick.command}`)).toBe(false);
  });

  it("changes the pick once a day, the same all day", () => {
    const morning = new Date(2026, 11, 14, 8).getTime();
    const night = new Date(2026, 11, 14, 23, 30).getTime();
    const tomorrow = new Date(2026, 11, 15, 8).getTime();
    expect(dayNumber(night)).toBe(dayNumber(morning));
    expect(pickOf(night)).toBe(pickOf(morning));
    expect(pickOf(tomorrow)).not.toBe(pickOf(morning));
    expect(pickOf(null)).toBe(PICKS[0]);
  });
});
