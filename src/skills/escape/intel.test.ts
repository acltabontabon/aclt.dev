import { describe, expect, it } from "vitest";
import type { Holiday } from "../holidays/data";
import { fromDay, toDay } from "../lib/days";
import type { Pool } from "./leave";
import { collisions, longestStretch, oneCredit, paydayAligned, rank, reentry, rescue, sentence, softReentries, unclaimed } from "./intel";
import { planOf, setup, solve, type StrategyId } from "./optimize";
import { paydaysIn, payBasis } from "./payday";
import { MON_TO_FRI, type CalendarRules } from "./plan";

const d = (iso: string) => toDay(iso);
const hol = (date: string, extra: Partial<Holiday> = {}): Holiday => ({ date, name: `H ${date}`, type: "regular", status: "confirmed", source: "test", ...extra });
const vac = (count: number, from: string, to: string, extra: Partial<Pool> = {}): Pool => ({ category: "vacation", count, first: d(from), last: d(to), conditional: false, primary: true, ...extra });

function planOn(holidays: Holiday[], from: string, to: string, pools: Pool[], strategy: StrategyId, workdays: readonly number[] = MON_TO_FRI) {
  const rules: CalendarRules = { workdays, holidays };
  const k = pools.find((p) => p.primary)?.count ?? 0;
  const st = setup(rules, d(from), d(to), pools, k);
  return { st, plan: solve(st, strategy, k), k };
}

describe("unclaimed freedom", () => {
  // March 2027: Fri 5, Sat 6, Sun 7; Wed 17
  const local = (date: string) => hol(date, { type: "special-non-working", local: "Town", name: "Town Day" });

  it("reports only what the optimizer actually gains, against the same plan without the local day", () => {
    const pools = () => [vac(1, "2027-03-01", "2027-03-31")];
    const base = planOn([], "2027-03-01", "2027-03-31", pools(), "annual").plan;
    const { st, plan } = planOn([local("2027-03-05")], "2027-03-01", "2027-03-31", pools(), "annual");
    const fact = unclaimed(st, plan, base, "Town")!;
    expect(fact.days).toBe(plan.days - base.days);
    expect(fact.days).toBeGreaterThan(0);
    expect(fact.weight).toBeGreaterThanOrEqual(25);
    expect(fact.holidays).toEqual([{ day: d("2027-03-05"), name: "Town Day", onRest: false, shared: false }]);
  });

  it("says nothing worth leading with when the local day lands on a weekend", () => {
    const pools = () => [vac(1, "2027-03-01", "2027-03-31")];
    const base = planOn([], "2027-03-01", "2027-03-31", pools(), "annual").plan;
    const { st, plan } = planOn([local("2027-03-06")], "2027-03-01", "2027-03-31", pools(), "annual");
    const fact = unclaimed(st, plan, base, "Town")!;
    expect(fact.days).toBe(0);
    expect(fact.holidays[0].onRest).toBe(true);
    expect(fact.weight).toBeLessThan(25);
  });

  it("notices a local day on a national holiday, and gives it nothing", () => {
    const pools = () => [vac(1, "2027-03-01", "2027-03-31")];
    const base = planOn([hol("2027-03-17")], "2027-03-01", "2027-03-31", pools(), "annual").plan;
    const { st, plan } = planOn([hol("2027-03-17"), local("2027-03-17")], "2027-03-01", "2027-03-31", pools(), "annual");
    const fact = unclaimed(st, plan, base, "Town")!;
    expect(fact.holidays[0].shared).toBe(true);
    expect(fact.days).toBe(0);
    expect(plan.days).toBe(base.days);
  });
});

describe("the one-credit opportunity", () => {
  it("is the longest break one credit buys, never one padded by a free long weekend", () => {
    // Tue 9 Mar holiday: Mon 8 bridges Sat 6–Tue 9 (4 days). Fri 26 + Mon 29 holidays: free Fri 26–Mon 29; Tue 30 would only add a day
    const { st, plan, k } = planOn([hol("2027-03-09"), hol("2027-03-26"), hol("2027-03-29")], "2027-03-01", "2027-03-31", [vac(1, "2027-03-01", "2027-03-31")], "annual");
    const fact = oneCredit(st, plan, k)!;
    expect(fromDay(fact.w.leave[0])).toBe("2027-03-08");
    expect(fact.w.length).toBe(4);
  });
});

describe("leave credit rescue", () => {
  it("finds credits a plan leaves to expire, and a whole-plan way to use them", () => {
    // Return on Absence spends only on the best break (Mon 8 bridges to the Tuesday holiday); the rest expire on 31 March
    const pools = [vac(1, "2027-03-01", "2027-06-30"), vac(2, "2027-03-01", "2027-03-31", { primary: undefined })];
    const { st, plan, k } = planOn([hol("2027-03-09")], "2027-03-01", "2027-06-30", pools, "return");
    const found = rescue(st, plan, k, pools, {}, d("2027-03-01"));
    const expiring = found.find((r) => r.last === d("2027-03-31"))!;
    expect(plan.credits).toBe(1);
    expect(expiring.count).toBe(2 - (plan.used.get(pools[1]) ?? 0));
    expect(expiring.count).toBeGreaterThan(0);
    if (expiring.suggestion) {
      expect(planOf(st, plan.strategy, k, expiring.suggestion.plan.leave.map((l) => l.day))).not.toBeNull();
      expect(expiring.suggestion.w.end).toBeLessThanOrEqual(d("2027-03-31"));
    }
  });

  it("mentions kept-back credits that expire, without counting them as planned", () => {
    const pools = [vac(1, "2027-03-01", "2027-06-30")];
    const { st, plan, k } = planOn([], "2027-03-01", "2027-06-30", pools, "annual");
    const found = rescue(st, plan, k, pools, { vacation: { count: 3, last: d("2027-04-30") } }, d("2027-03-01"));
    expect(found).toEqual([expect.objectContaining({ kept: 3, count: 0, last: d("2027-04-30") })]);
  });
});

describe("the longest sentence", () => {
  it("measures the longest stretch with no break of three days or more", () => {
    const { st } = planOn([], "2027-03-01", "2027-03-31", [vac(0, "2027-03-01", "2027-03-31")], "government");
    // weekends are two days: no long break at all, so the whole stretch
    expect(longestStretch(st, new Set()).days).toBe(31);
  });

  it("only offers a move that shortens it by two weeks or more, checked as a whole plan", () => {
    // holidays early in the year make the plan front-loaded; one credit could go in the empty middle
    const holidays = [hol("2027-01-04"), hol("2027-01-08"), hol("2027-06-04")];
    const { st, plan, k } = planOn(holidays, "2027-01-01", "2027-06-30", [vac(2, "2027-01-01", "2027-06-30")], "return");
    const fact = sentence(st, plan, k);
    if (fact?.better) {
      expect(fact.better.days).toBeLessThanOrEqual(fact.days - 14);
      expect(planOf(st, plan.strategy, k, fact.better.plan.leave.map((l) => l.day))).not.toBeNull();
      expect(longestStretch(st, new Set(fact.better.plan.leave.map((l) => l.day))).days).toBe(fact.better.days);
    }
  });
});

describe("the calendar's small injustices", () => {
  it("reports holidays on a rest day and two holidays on one date", () => {
    const { st } = planOn([hol("2027-03-06"), hol("2027-03-10"), hol("2027-03-10", { name: "Other" })], "2027-03-01", "2027-03-31", [vac(0, "2027-03-01", "2027-03-31")], "government");
    const fact = collisions(st)!;
    expect(fact.days.map((x) => [fromDay(x.day), x.why])).toEqual([
      ["2027-03-06", "rest"],
      ["2027-03-10", "together"],
    ]);
  });

  it("counts the working days back before the next day off, on any working week", () => {
    // Tuesday to Saturday: Sunday and Monday off. A break ending Monday 8 March means back Tuesday, five days to Sunday
    const { st } = planOn([], "2027-03-01", "2027-03-31", [vac(0, "2027-03-01", "2027-03-31")], "government", [2, 3, 4, 5, 6]);
    expect(reentry({ end: d("2027-03-08") }, st.days, new Set())).toEqual({ back: d("2027-03-09"), workdays: 5 });
    // leave on Thursday 11 makes the way back two days
    expect(reentry({ end: d("2027-03-08") }, st.days, new Set([d("2027-03-11")]))).toEqual({ back: d("2027-03-09"), workdays: 2 });
  });

  it("finds breaks that end with a short way back", () => {
    // leave Monday 8 after a Thursday-Friday pair of holidays: back Tuesday, four days to the weekend; a Wednesday holiday makes it one
    const { st, plan } = planOn([hol("2027-03-04"), hol("2027-03-05"), hol("2027-03-10")], "2027-03-01", "2027-03-31", [vac(1, "2027-03-01", "2027-03-31")], "witness");
    const fact = softReentries(st, plan);
    for (const b of fact?.breaks ?? []) expect(reentry(b.w, st.days, new Set(plan.leave.map((l) => l.day)))?.workdays).toBe(b.workdays);
  });

  it("lines breaks up with paydays", () => {
    const { plan } = planOn([], "2027-01-01", "2027-03-31", [vac(2, "2027-01-01", "2027-03-31")], "annual");
    const paid = paydaysIn(payBasis("15-last", null)!.rule, d("2026-12-25"), d("2027-04-10"));
    const fact = paydayAligned(plan, paid);
    for (const b of fact?.breaks ?? []) expect(b.w.start - b.payday.day).toBe(b.gap);
  });
});

describe("what gets said first", () => {
  it("leads with at most two heavy insights and keeps the rest back", () => {
    const r = rank([{ weight: 10 }, { weight: 90 }, null, { weight: 40 }, { weight: 30 }]);
    expect(r.lead.map((i) => i.weight)).toEqual([90, 40]);
    expect(r.more.map((i) => i.weight)).toEqual([30, 10]);
    expect(rank([{ weight: 5 }]).lead).toEqual([]);
  });
});
