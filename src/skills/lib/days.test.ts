import { expect, it } from "vitest";
import { fromDay, parseDateList, parseWeekdays } from "./days";

it("wraps weekday ranges at the weekend without accepting chained ranges", () => {
  expect(parseWeekdays("Fri–Mon, Sun")).toEqual([0, 1, 5, 6]);
  expect(parseWeekdays("Mon-Wed-Fri")).toBeUndefined();
});

it("includes leap day once across overlapping ranges and flags broken ones", () => {
  const result = parseDateList("2028-02-28 .. 2028-03-01, 2028-02-29 – 2028-03-01");
  expect(result.days.map(fromDay)).toEqual(["2028-02-28", "2028-02-29", "2028-03-01"]);
  expect(result.invalid).toEqual([]);
  expect(parseDateList("2027-02-29 2028-02-29..2028-03-01..2028-03-02").invalid).toHaveLength(2);
});
