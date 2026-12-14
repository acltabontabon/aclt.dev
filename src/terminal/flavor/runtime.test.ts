import { describe, expect, it } from "vitest";
import { moodLine, MOODS } from "./runtime";

const at = (day: number, hour: number) => new Date(2026, 11, day, hour, 30);

describe("the welcome's status line", () => {
  it("has something to say at every hour, weekday or weekend", () => {
    for (const day of [14, 19]) for (let hour = 0; hour < 24; hour++) expect(moodLine(at(day, hour))).toBeTruthy();
  });

  it("says a line from the right part of the day", () => {
    const office = MOODS.find((m) => m.from === 8 && !m.weekend)!.lines;
    const night = MOODS.find((m) => m.from === 0)!.lines;
    const weekend = MOODS.find((m) => m.weekend)!.lines;
    expect(office).toContain(moodLine(at(14, 10))); // a Monday
    expect(night).toContain(moodLine(at(14, 2)));
    expect(night).toContain(moodLine(at(19, 2))); // nights are nights, weekend or not
    expect(weekend).toContain(moodLine(at(19, 10))); // a Saturday
  });

  it("doesn't change while you're here, and does by tomorrow", () => {
    expect(moodLine(at(14, 9))).toBe(moodLine(at(14, 11)));
    expect(moodLine(at(15, 10))).not.toBe(moodLine(at(14, 10)));
  });

  it("covers the clock without gaps", () => {
    for (let hour = 0; hour < 24; hour++) expect(MOODS.some((m) => !m.weekend && hour >= m.from && hour < m.to), String(hour)).toBe(true);
  });
});
