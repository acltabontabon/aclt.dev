import { describe, expect, it } from "vitest";
import { toDay } from "../lib/days";
import { holidaysIn } from "../holidays/data";
import { cleanEvents, occasionsIn } from "./occasions";
import { setup, solve } from "./optimize";
import { MON_TO_FRI } from "./plan";
import type { Pool } from "./leave";

const d = (iso: string) => toDay(iso);

describe("occasions", () => {
  it("finds the days nobody proclaims", () => {
    const list = occasionsIn(d("2027-01-01"), d("2027-12-31"));
    const at = Object.fromEntries(list.map((o) => [o.id, o.day]));
    expect(at.valentines).toBe(d("2027-02-14"));
    expect(at.mothers).toBe(d("2027-05-09"));
    expect(at.fathers).toBe(d("2027-06-20"));
    expect(at.halloween).toBe(d("2027-10-31"));
  });

  it("puts yours first, then the birthday, and leaves out what you switched off", () => {
    const list = occasionsIn(d("2027-01-01"), d("2027-12-31"), { off: ["halloween"], birthday: { month: 2, day: 14 }, events: [["2027-02-14", "Gig"], ["2027-07-01", "Recital"]] });
    expect(list.find((o) => o.day === d("2027-02-14"))!.name).toBe("Gig");
    expect(list.some((o) => o.id === "halloween")).toBe(false);
    expect(list.find((o) => o.id === "own:2027-07-01")!.own).toBe(true);
    // a 29 February birthday in a year without one
    expect(occasionsIn(d("2027-01-01"), d("2027-12-31"), { birthday: { month: 2, day: 29 } }).find((o) => o.id === "birthday")!.day).toBe(d("2027-02-28"));
  });

  it("keeps only clean events", () => {
    expect(cleanEvents([["2027-02-30x", "a"], ["2027-03-01", "  a   b  "], ["2027-03-01", "dup"], "nope", ["2027-04-01", ""]])).toEqual([["2027-03-01", "a b"]]);
  });

  it("makes the plan lean towards them, for the same days away and credits", () => {
    const from = d("2027-01-01");
    const to = d("2027-12-31");
    const pools: Pool[] = [{ category: "vacation", count: 6, first: from, last: to, conditional: false, primary: true }];
    const rules = { workdays: MON_TO_FRI, holidays: holidaysIn(2027) };
    const plain = solve(setup(rules, from, to, pools, 6), "annual", 6);
    const valentines = d("2027-02-14");
    const leaning = solve(setup(rules, from, to, pools, 6, undefined, undefined, new Set([valentines])), "annual", 6);
    expect(leaning.days).toBe(plain.days);
    expect(leaning.credits).toBe(plain.credits);
    expect(leaning.breaks.some((b) => b.start <= valentines && valentines <= b.end && b.leave.length > 0)).toBe(true);
  });
});
