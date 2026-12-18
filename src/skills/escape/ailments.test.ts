import { describe, expect, it } from "vitest";
import { toDay, weekday } from "../lib/days";
import { AILMENTS, bradford, cleanCycle, diagnose, predict, weekendHuggers } from "./ailments";

const d = (iso: string) => toDay(iso);
/** Two sick days are one absence when only a weekend is between them. */
const together = (a: number, b: number) => {
  for (let x = a + 1; x < b; x++) if (weekday(x) !== 0 && weekday(x) !== 6) return false;
  return true;
};

describe("the fabricated medical history", () => {
  it("never says the same thing twice sooner than it would come back", () => {
    const days = ["2027-01-15", "2027-02-12", "2027-03-12", "2027-04-16", "2027-05-14", "2027-06-11", "2027-07-16", "2027-08-13", "2027-09-17", "2027-10-15", "2027-11-12", "2027-12-10"].map(d);
    const history = diagnose(days, together);
    expect(history).toHaveLength(12);
    for (const e of history) if (e.since !== undefined) expect(e.days[0] - e.since).toBeGreaterThanOrEqual(e.ailment.gap);
    // and never the same part of the body twice in a row
    history.slice(1).forEach((e, i) => expect(e.ailment.part).not.toBe(history[i].ailment.part));
    expect(new Set(history.map((e) => e.ailment.id)).size).toBeGreaterThanOrEqual(8);
  });

  it("fits the complaint to how long the absence is", () => {
    const [three] = diagnose([d("2027-07-13"), d("2027-07-14"), d("2027-07-15")], together);
    expect(three.days).toHaveLength(3);
    expect(three.ailment.max).toBeGreaterThanOrEqual(3);
  });

  it("keeps seasonal complaints in their season", () => {
    for (const day of ["2027-01-08", "2027-07-09", "2027-10-08"]) expect(diagnose([d(day)], together)[0].ailment.id).not.toBe("heat");
  });

  it("is the same history every time", () => {
    const days = [d("2027-03-05"), d("2027-06-07"), d("2027-09-10")];
    expect(diagnose(days, together)).toEqual(diagnose(days, together));
  });

  it("offers dysmenorrhea only on a predicted first day, so at most once a cycle", () => {
    const cycle = cleanCycle({ start: "2027-01-04", length: 28 })!;
    const { starts, likely } = predict(cycle, d("2027-01-01"), d("2027-03-31"));
    expect(starts).toEqual([d("2027-01-04"), d("2027-02-01"), d("2027-03-01"), d("2027-03-29")]);
    expect(likely.has(d("2027-02-02"))).toBe(true);
    expect(likely.has(d("2027-02-03"))).toBe(false);
    const history = diagnose([d("2027-02-01"), d("2027-02-10"), d("2027-03-02")], together, likely);
    expect(history.map((e) => e.ailment.id === "dysmenorrhea")).toEqual([true, false, true]);
    // without a cycle, never
    expect(diagnose([d("2027-02-01")], together).every((e) => e.ailment.id !== "dysmenorrhea")).toBe(true);
  });

  it("refuses a cycle that isn't one", () => {
    expect(cleanCycle({ start: "2027-01-04", length: 12 })).toBeNull();
    expect(cleanCycle({ start: "someday", length: 28 })).toBeNull();
    expect(cleanCycle(null)).toBeNull();
  });

  it("does HR's arithmetic", () => {
    const history = diagnose([d("2027-03-05"), d("2027-06-07"), d("2027-06-08")], together);
    expect(history).toHaveLength(2);
    // 2 spells, 3 days
    expect(bradford(history)).toBe(12);
    // Friday, then Monday–Tuesday
    expect(weekendHuggers(history)).toBe(2);
  });

  it("has a line for every complaint, and no two the same", () => {
    expect(new Set(AILMENTS.map((a) => a.note)).size).toBe(AILMENTS.length);
  });
});
