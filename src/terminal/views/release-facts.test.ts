import { expect, it } from "vitest";
import { day } from "./release-facts";

it("dates a release by the day it was in Manila, like /about's record of the same release", () => {
  // 1:30 in the morning of New Year's Day in Manila is still the old year in UTC
  expect(day("2026-12-31T17:30:00Z")).toBe("1 Jan 2027");
  expect(day("2026-12-31T15:59:59Z")).toBe("31 Dec 2026");
});
