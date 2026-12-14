import { describe, expect, it } from "vitest";
import { HOURS, hoursLine } from "./runtime";

describe("the welcome's hour", () => {
  it("has a line for every hour of the day", () => {
    for (let hour = 0; hour < 24; hour++) expect(hoursLine(hour)).toBeTruthy();
  });

  it("changes at the hours it says it does", () => {
    expect(hoursLine(23)).toBe(hoursLine(21));
    expect(hoursLine(3)).toBe(HOURS[0][1]);
    expect(hoursLine(18)).not.toBe(hoursLine(17));
  });

  it("is in order", () => {
    const starts = HOURS.map(([from]) => from);
    expect(starts).toEqual([...starts].sort((a, b) => a - b));
    expect(starts[0]).toBe(0);
  });
});
