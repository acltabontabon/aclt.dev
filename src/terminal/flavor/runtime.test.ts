import { describe, expect, it } from "vitest";
import { MODELS, modelOf } from "./models";
import { moodLine, partOf } from "./runtime";

const at = (day: number, hour: number) => new Date(2026, 11, day, hour, 30);
const crisgpt = modelOf("crisgpt");

describe("the welcome's status line", () => {
  it("has something to say at every hour, weekday or weekend, in every voice", () => {
    for (const model of MODELS) for (const day of [14, 19]) for (let hour = 0; hour < 24; hour++) expect(moodLine(at(day, hour), model)).toBeTruthy();
  });

  it("says a line from the right part of the day", () => {
    expect(partOf(at(14, 10))).toBe("work"); // a Monday
    expect(partOf(at(14, 12))).toBe("lunch");
    expect(partOf(at(14, 2))).toBe("night");
    expect(partOf(at(19, 2))).toBe("night"); // nights are nights, weekend or not
    expect(partOf(at(19, 10))).toBe("weekend"); // a Saturday
    expect(crisgpt.moods.work).toContain(moodLine(at(14, 10), crisgpt));
  });

  it("doesn't change while you're here, and does by tomorrow", () => {
    expect(moodLine(at(14, 9), crisgpt)).toBe(moodLine(at(14, 11), crisgpt));
    expect(moodLine(at(15, 10), crisgpt)).not.toBe(moodLine(at(14, 10), crisgpt));
  });

  it("sounds different in each voice", () => {
    const lines = MODELS.map((model) => moodLine(at(14, 10), model));
    expect(new Set(lines).size).toBe(MODELS.length);
  });
});
