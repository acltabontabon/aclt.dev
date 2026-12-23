import { describe, expect, it } from "vitest";
import { toDay, weekday } from "../lib/days";
import { allocate } from "./around";
import { defaultArsenal, type Arsenal, type Category, type CategoryConfig } from "./leave";
import { countedFrom, dated, leftOf, leftWords, retyped, standing } from "./standing";

const d = toDay;
const working = (day: number) => weekday(day) !== 0 && weekday(day) !== 6;
const have = (leave: Partial<Record<Category, Partial<CategoryConfig>>>, birthday: Arsenal["birthday"] = null): Arsenal => {
  const base = defaultArsenal();
  for (const [c, config] of Object.entries(leave)) base.leave[c as Category] = { ...base.leave[c as Category], on: true, ...config };
  return { ...base, birthday };
};
const saved = (...days: [string, Category][]) => new Map(days.map(([day, c]) => [d(day), c] as const));
const at = (arsenal: Arsenal, plan: ReadonlyMap<number, Category>, today: string, to = "2027-12-31") => standing(arsenal, plan, d(today), d(to), working, "custom");
const hand = (s: ReturnType<typeof at>, c: Category = "vacation") => s.now.leave[c].credits;

describe("what a balance is worth today", () => {
  it("is the number typed, on the day it was typed", () => {
    const s = at(have({ vacation: { credits: 5, asOf: "2026-12-23" } }), new Map(), "2026-12-23");
    expect(hand(s)).toBe(5);
    expect(s.pools).toEqual([expect.objectContaining({ category: "vacation", primary: true, count: 5, total: 5, first: d("2026-12-23") })]);
    expect(s.taken).toEqual({});
  });

  it("goes down by the leave that has been taken since, and never comes back", () => {
    const arsenal = have({ vacation: { credits: 5, asOf: "2026-12-01" } });
    const plan = saved(["2026-12-28", "vacation"], ["2026-12-29", "vacation"], ["2027-02-12", "vacation"]);
    // before the break: all five are still in hand, and the plan is what uses them
    expect(hand(at(arsenal, plan, "2026-12-23"))).toBe(5);
    const after = at(arsenal, plan, "2027-01-04");
    expect(hand(after)).toBe(3);
    expect(after.taken.vacation).toEqual({ days: 2, since: d("2026-12-01") });
    // a month later the answer is the same
    expect(hand(at(arsenal, plan, "2027-02-01"))).toBe(3);
  });

  it("knows a number typed after a break already has that break in it", () => {
    const arsenal = have({ vacation: { credits: 3, asOf: "2027-01-04" } });
    expect(hand(at(arsenal, saved(["2026-12-28", "vacation"]), "2027-01-04"))).toBe(3);
  });

  it("keeps a January grant after the first of January, instead of losing it on the second", () => {
    const arsenal = have({ vacation: { credits: 2, renews: 15, expires: "2026-12-31", asOf: "2026-12-10" } });
    const before = at(arsenal, new Map(), "2026-12-23");
    expect(hand(before)).toBe(2);
    expect(leftWords(leftOf("vacation", before.pools, new Map(), d("2026-12-23")))).toBe("2 of 2, then 15 of 15 from January 2027");
    for (const day of ["2027-01-01", "2027-01-02", "2027-06-30"]) expect(hand(at(arsenal, new Map(), day)), day).toBe(15);
    // and the two that lapsed are said to have lapsed, not silently dropped
    expect(at(arsenal, new Map(), "2027-01-02").now.leave.vacation.expires).toBe("");
  });

  it("adds each January's grant once a year, however long nobody looked", () => {
    const arsenal = have({ vacation: { credits: 2, renews: 10, asOf: "2026-06-01" } });
    expect(hand(at(arsenal, new Map(), "2028-03-01", "2028-12-31"))).toBe(22);
    expect(countedFrom(arsenal, d("2028-03-01"))).toBe(d("2026-06-01"));
  });

  it("takes past leave out of the grant it was drawn on, so what is left lapses when it should", () => {
    // two days that lapse on 31 March and ten that don't: a day taken in February is one of the two
    const arsenal = have({ vacation: { credits: 2, expires: "2027-03-31", renews: 10, asOf: "2026-12-10" } });
    const s = at(arsenal, saved(["2027-02-12", "vacation"]), "2027-02-20");
    expect(s.pools.filter((p) => p.category === "vacation").map((p) => [p.total, p.last === d("2027-03-31")])).toEqual([[1, true], [10, false]]);
    expect(hand(s)).toBe(11);
  });

  it("says what expired unused, and treats an older visit's undated number as today's", () => {
    const s = at(have({ wellness: { credits: 3, expires: "2026-12-31", asOf: "2026-12-01" } }), new Map(), "2027-01-05");
    expect(s.notes).toEqual([{ category: "wellness", text: "3 expired on Thu 31 Dec 2026" }]);
    expect(hand(s, "wellness")).toBe(0);
    // never recorded a day: good for today, and saved dates behind it are left out of it
    expect(hand(at(have({ vacation: { credits: 5 } }), saved(["2026-12-28", "vacation"]), "2027-01-04"))).toBe(5);
  });

  it("counts a shared kind against the balance it shares", () => {
    const arsenal = have({ vacation: { credits: 5, asOf: "2026-12-01" }, sick: { shared: true, asOf: "2026-12-01" } });
    const s = at(arsenal, saved(["2026-12-28", "sick"]), "2027-01-04");
    expect(hand(s)).toBe(4);
    expect(s.taken.vacation?.days).toBe(1);
  });

  it("spends birthday leave once a year and gives it back the next", () => {
    const arsenal = have({ birthday: { credits: 1, asOf: "2026-12-01" } }, { month: 1, day: 13, policy: "day" });
    const plan = saved(["2027-01-13", "birthday"]);
    expect(hand(at(arsenal, plan, "2027-02-01", "2028-12-31"), "birthday")).toBe(0);
    expect(hand(at(arsenal, plan, "2028-01-02", "2028-12-31"), "birthday")).toBe(1);
  });

  it("only lets a suggestion place what the page says can be", () => {
    const s = standing(have({ vacation: { credits: 5, reserved: 2, asOf: "2026-12-01" } }), saved(["2026-12-28", "vacation"]), d("2027-01-04"), d("2027-12-31"), working, "custom");
    // four in hand, two of them kept back
    expect(s.now.leave.vacation).toMatchObject({ credits: 4, reserved: 2 });
    expect(s.pools.find((p) => p.primary)).toMatchObject({ total: 4, count: 2 });
    // a preset's share is read off the same number
    const sick = standing(have({ sick: { credits: 10, asOf: "2026-12-01" } }), saved(["2026-12-28", "sick"], ["2026-12-29", "sick"], ["2026-12-30", "sick"]), d("2027-01-04"), d("2027-12-31"), working, "strategic");
    expect(sick.pools.find((p) => p.category === "sick")).toMatchObject({ total: 7, count: 2 });
  });
});

describe("changing a balance", () => {
  const today = d("2027-01-04");
  const stored = have({ vacation: { credits: 5, asOf: "2026-12-01" }, sick: { credits: 10, asOf: "2026-12-01" } });
  const plan = saved(["2026-12-28", "vacation"], ["2026-12-29", "sick"]);
  const shown = at(stored, plan, "2027-01-04").now;

  it("keeps the number on the screen, from today, for the kind that was changed", () => {
    const next = retyped(stored, shown, { ...shown, leave: { ...shown.leave, vacation: { ...shown.leave.vacation, credits: 12 } } }, today);
    expect(next.leave.vacation).toMatchObject({ credits: 12, asOf: "2027-01-04" });
    // the other kind keeps what was typed and when, so its taken day stays taken
    expect(next.leave.sick).toMatchObject({ credits: 10, asOf: "2026-12-01" });
    expect(hand(at(next, plan, "2027-01-04"), "sick")).toBe(9);
    expect(hand(at(next, plan, "2027-01-04"))).toBe(12);
  });

  it("doesn't rewrite the past when only the yearly grant is changed", () => {
    const next = retyped(stored, shown, { ...shown, leave: { ...shown.leave, vacation: { ...shown.leave.vacation, renews: 15 } } }, today);
    // the grant of the January that just went by isn't made up after the fact
    expect(hand(at(next, plan, "2027-01-04"))).toBe(4);
    expect(at(next, plan, "2027-01-04", "2028-12-31").pools.filter((p) => p.category === "vacation").map((p) => p.total)).toEqual([4, 15]);
  });

  it("gives every kind a day when dates are saved, and on 1 January still counts that day's grant", () => {
    const undated = have({ vacation: { credits: 2, renews: 15 } });
    expect(dated(undated, d("2026-12-23")).leave.vacation.asOf).toBe("2026-12-23");
    const newYear = dated(undated, d("2027-01-01"));
    expect(newYear.leave.vacation.asOf).toBe("2026-12-31");
    expect(hand(at(newYear, new Map(), "2027-01-02"))).toBe(17);
    expect(dated(newYear, d("2027-03-01"))).toBe(newYear);
  });
});

it("says what saved dates leave of what is in hand, and of the grants still to come", () => {
  const s = at(have({ vacation: { credits: 5, renews: 15, expires: "2026-12-31", asOf: "2026-12-23" } }), new Map(), "2026-12-23");
  const { used } = allocate([{ day: d("2026-12-28"), category: "vacation" }, { day: d("2027-02-12"), category: "vacation" }], s.pools, s.shared);
  expect(leftWords(leftOf("vacation", s.pools, used, d("2026-12-23")))).toBe("4 of 5, then 14 of 15 from January 2027");
});
