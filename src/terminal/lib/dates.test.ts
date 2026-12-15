import { describe, expect, it } from "vitest";
import { dayMonth, dayMonthYear, longDate, monthDayYear, monthOf, monthYear, weekdayDayMonth } from "./dates";

const SEP = new Date("2026-09-01T00:00:00Z");

describe("dates in words", () => {
  it("spells September the same everywhere (Node's Intl says Sept, Safari's Sep)", () => {
    expect(monthOf(SEP)).toBe("Sep");
    expect(dayMonth(SEP)).toBe("1 Sep");
    expect(dayMonthYear(SEP)).toBe("1 Sep 2026");
    expect(weekdayDayMonth(SEP)).toBe("Tue 1 Sep");
    expect(monthDayYear(SEP)).toBe("Sep 1, 2026");
    expect(monthYear(SEP)).toBe("Sep 2026");
    expect(longDate(SEP)).toBe("1 September 2026");
  });

  it("says every other month as Intl would in en-GB", () => {
    for (let month = 0; month < 12; month++) {
      if (month === 8) continue;
      const d = new Date(Date.UTC(2026, month, 15));
      expect(dayMonthYear(d)).toBe(d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }));
      expect(longDate(d)).toBe(d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }));
    }
  });

  it("reads the UTC fields, never the machine's zone", () => {
    expect(dayMonthYear(new Date("2026-12-31T23:30:00Z"))).toBe("31 Dec 2026");
  });
});
