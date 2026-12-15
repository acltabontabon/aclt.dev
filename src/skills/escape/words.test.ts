import { describe, expect, it } from "vitest";
import { toDay } from "../lib/days";
import { monthAxis, monthsBetween, nextHoliday, weekShape } from "./calendar";
import { runs } from "./marks";
import { insight, leap, spanLabel, workweekLabel } from "./words";
import type { Window } from "./plan";

const d = toDay;
const pts = (...days: number[]) => days.map((n, b) => ({ days: n, spent: b }));

describe("the credit ruler's one sentence", () => {
  it("points at the next big step, however many credits away", () => {
    expect(insight(pts(0, 6, 11, 12, 13, 16), 1)).toEqual(["One more vacation day would get you 5 more days away (one of them a working day; the rest were already off)."]);
    expect(insight(pts(0, 6, 11, 12, 13, 20), 3)).toEqual(["Two more vacation days would get you 8 more days away (two of them working days; the rest were already off)."]);
  });

  it("says plainly when the next credit buys little or nothing", () => {
    expect(insight(pts(0, 6, 7), 1)).toEqual(["One more vacation day gets you 1 more day away."]);
    expect(insight(pts(0, 6, 6), 1)).toEqual(["One more vacation day gets you nothing more here. Keep it."]);
  });

  it("notices credits that change nothing", () => {
    const flat = [
      { days: 0, spent: 0 },
      { days: 6, spent: 1 },
      { days: 6, spent: 1 },
    ];
    expect(insight(flat, 2)[0]).toBe("Only 1 of your 2 vacation days is needed; the other one buys nothing more here.");
    expect(insight(pts(0, 6, 9, 9, 10), 3)[0]).toBe("One vacation day fewer gets the same 9 days.");
  });
});

describe("labels", () => {
  it("writes ranges with the year once, or twice across New Year", () => {
    expect(spanLabel(d("2027-03-25"), d("2027-03-28"))).toBe("Thu 25 Mar – Sun 28 Mar 2027");
    expect(spanLabel(d("2026-12-24"), d("2027-01-03"))).toBe("Thu 24 Dec 2026 – Sun 3 Jan 2027");
  });

  it("names a workweek the way people say it", () => {
    expect(workweekLabel([1, 2, 3, 4, 5])).toBe("Mon–Fri");
    expect(workweekLabel([1, 2, 3, 4, 5, 6])).toBe("Mon–Sat");
    expect(workweekLabel([0, 2, 4])).toBe("Tue Thu Sun");
  });

  it("groups leave into the runs it's filed as", () => {
    expect(runs([21, 22, 23, 28, 29])).toEqual([
      [21, 23],
      [28, 29],
    ]);
  });
});

describe("calendar drawing", () => {
  it("lists every month a range touches, across a year boundary", () => {
    const rows = monthsBetween(d("2026-12-14"), d("2027-02-01"));
    expect(rows).toEqual([
      { year: 2026, month: 12 },
      { year: 2027, month: 1 },
      { year: 2027, month: 2 },
    ]);
  });

  it("counts break days per week, never more than seven", () => {
    const weeks = { first: d("2026-12-14"), count: 4 };
    const w = { start: d("2026-12-19"), end: d("2027-01-03") } as Window;
    expect(weekShape([w], weeks)).toEqual([2, 7, 7, 0]);
    expect(monthAxis(weeks)).toEqual(["", "", "J", ""]);
  });

  it("finds the next day off, skipping special working days", () => {
    expect(nextHoliday(d("2027-02-20"))?.name).toBe("Maundy Thursday");
  });
});

describe("the ruler's leap", () => {
  it("finds the credits that buy nothing and the next jump worth taking", () => {
    const pts = [{ days: 0, spent: 0 }, { days: 4, spent: 1 }, { days: 4, spent: 1 }, { days: 5, spent: 3 }, { days: 12, spent: 4 }];
    expect(leap(pts, 2)).toEqual({ spare: 1, to: 4, gain: 8 });
    expect(leap(pts, 4)).toEqual({ spare: 0, to: null, gain: 0 });
  });
});
