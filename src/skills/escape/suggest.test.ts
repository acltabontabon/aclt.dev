import { describe, expect, it } from "vitest";
import { HOLIDAYS } from "../holidays/data";
import { toDay, weekday } from "../lib/days";
import { groundFor } from "./around";
import { apply, fromStored, historyOf, record, undo } from "./edits";
import type { Category, Pool } from "./leave";
import { setup, type StrategyId } from "./optimize";
import { MON_TO_FRI, type CalendarRules } from "./plan";
import { rangeFor } from "./range";
import { addMonths, because, briefSpan, candidates, costWords, extension, freeBreaks, fullSpan, fund, monthSpan, monthsThrough, nearestMonth, ordinal, placeableIn, takeWords, tradeOff, type Candidate } from "./suggest";
import { awayOf } from "./tally";

const d = (iso: string) => toDay(iso);
/** 18 December 2026, a Friday: holidays are known to the end of 2027. */
const TODAY = d("2026-12-18");
const LAST = d("2027-12-31");
const vac = (count: number, total = count): Pool => ({ category: "vacation", count, total, first: TODAY, last: LAST, primary: true });
const PH: CalendarRules = { workdays: MON_TO_FRI, holidays: HOLIDAYS };
const OCCASIONS = new Map([[d("2027-02-14"), "Valentine's Day"]]);

/** The calendar with a plan on it, and a search over one stretch of it. */
function world(opts: { rules?: CalendarRules; pools?: Pool[]; pins?: [string, Category][]; guards?: string[] } = {}) {
  const pools = opts.pools ?? [vac(5)];
  const k = pools.find((p) => p.primary)?.count ?? 0;
  const st = setup(opts.rules ?? PH, TODAY, LAST, pools, 15);
  const pins = new Map((opts.pins ?? []).map(([iso, c]) => [d(iso), c]));
  const ground = groundFor(st, pools, [], k, pins, new Set((opts.guards ?? []).map(d)), undefined, new Set(pins.keys()));
  const leave = new Set(ground.fixed.map((l) => l.day));
  const find = (from: string, to: string, budget: number, more: { goal?: StrategyId; hazards?: string[] } = {}) =>
    candidates({ st, ground: ground.st.days, leave, from: d(from), to: d(to), budget, pools: ground.pools, today: TODAY, goal: more.goal ?? "annual", occasions: OCCASIONS, hazards: new Set((more.hazards ?? []).map(d)) });
  return { st, ground, leave, find };
}

const leaveOf = (c: Candidate) => c.leave.map((l) => l.day);

describe("one break in one month", () => {
  it("February 2027 with one leave day: take Friday the 12th, and Valentine's Sunday comes with it", () => {
    const best = world().find("2027-02-01", "2027-02-28", 1)[0];
    expect(leaveOf(best)).toEqual([d("2027-02-12")]);
    expect([best.start, best.end, best.length]).toEqual([d("2027-02-12"), d("2027-02-14"), 3]);
    expect(best.leave[0].category).toBe("vacation");
    expect(fullSpan(best.start, best.end)).toBe("12–14 February 2027");
    expect(`Take ${takeWords(leaveOf(best))}. ${because(best, "weekend")}`).toBe("Take Friday the 12th. Valentine's Day falls on Sunday.");
  });

  it("never proposes leave outside the month, on a rest day, in the past, or beyond the budget", () => {
    const w = world();
    for (const budget of [1, 2, 3]) {
      const list = w.find("2027-03-01", "2027-03-31", budget);
      expect(list.length).toBeGreaterThan(0);
      for (const c of list) {
        expect(c.leave.length).toBeLessThanOrEqual(budget);
        for (const day of leaveOf(c)) {
          expect(day).toBeGreaterThanOrEqual(d("2027-03-01"));
          expect(day).toBeLessThanOrEqual(d("2027-03-31"));
          expect([1, 2, 3, 4, 5]).toContain(weekday(day));
        }
      }
    }
    expect(w.find("2027-03-01", "2027-03-31", 0)).toEqual([]);
  });

  it("counts what a break adds the way the whole plan would be counted", () => {
    const w = world({ pins: [["2027-02-12", "vacation"]] });
    for (const c of w.find("2027-02-01", "2027-03-31", 2)) {
      const after = new Set([...w.leave, ...leaveOf(c)]);
      expect(c.gain, briefSpan(c.start, c.end)).toBe(awayOf(w.st, after) - awayOf(w.st, w.leave));
    }
  });

  it("shows a break whole when it runs past the month, with every leave day still inside it", () => {
    // 28 and 29 December join Christmas to the New Year: the break ends on 3 January
    const best = world().find("2026-12-19", "2026-12-31", 2)[0];
    expect(leaveOf(best)).toEqual([d("2026-12-28"), d("2026-12-29")]);
    expect(fullSpan(best.start, best.end)).toBe("24 December 2026 – 3 January 2027");
    expect(best.length).toBe(11);
    expect(best.end).toBeGreaterThan(d("2026-12-31"));
  });

  it("follows the work week it is given", () => {
    const tueSat: CalendarRules = { workdays: [2, 3, 4, 5, 6], holidays: HOLIDAYS };
    const list = world({ rules: tueSat }).find("2027-02-01", "2027-02-28", 1);
    expect(list.length).toBeGreaterThan(0);
    for (const c of list) for (const day of leaveOf(c)) expect([2, 3, 4, 5, 6]).toContain(weekday(day));
    // Chinese New Year is a Saturday, a working day here: with Sunday and Monday it is three days off, and a day beside it makes four
    expect(list[0].length).toBe(4);
    expect(list[0].holidays.map((h) => h.name)).toEqual(["Chinese New Year"]);
    expect([d("2027-02-05"), d("2027-02-09")]).toContain(leaveOf(list[0])[0]);
  });
});

describe("credits", () => {
  it("has nothing to suggest with no credits, and the free long weekends are still there", () => {
    const w = world({ pools: [vac(0)] });
    expect(w.find("2026-12-19", "2027-01-31", 3)).toEqual([]);
    const free = freeBreaks({ ground: w.ground.st.days, from: d("2026-12-19"), to: d("2027-01-31") });
    expect(free.map((f) => fullSpan(f.start, f.end))).toContain("24–27 December 2026");
    expect(free.every((f) => f.length >= 3)).toBe(true);
  });

  it("never reaches sick leave that isn't offered, or credits kept back", () => {
    const sickKept: Pool = { category: "sick", count: 0, total: 5, first: TODAY, last: LAST };
    expect(world({ pools: [vac(0), sickKept] }).find("2027-02-01", "2027-02-28", 2)).toEqual([]);
    expect(fund([d("2027-02-12")], [vac(0, 5), sickKept])).toBeNull();
    // offered (planned recovery days allowed): it may pay, and says so
    const sick: Pool = { ...sickKept, count: 2 };
    const list = world({ pools: [vac(0), sick] }).find("2027-02-01", "2027-02-28", 1);
    expect(list[0].leave[0].category).toBe("sick");
  });

  it("spends the grant that lapses first, and vacation leave last", () => {
    const comp: Pool = { category: "compensatory", count: 1, total: 1, first: TODAY, last: d("2027-03-31") };
    expect(fund([d("2027-02-12")], [vac(5), comp])).toEqual([{ day: d("2027-02-12"), category: "compensatory" }]);
    expect(fund([d("2027-04-09")], [vac(5), comp])).toEqual([{ day: d("2027-04-09"), category: "vacation" }]);
    expect(fund([d("2027-02-11"), d("2027-02-12")], [vac(1)])).toBeNull();
    expect(placeableIn([vac(5), comp], d("2027-04-01"), d("2027-04-30"))).toBe(5);
    expect(placeableIn([vac(5), comp], d("2027-02-01"), d("2027-02-28"))).toBe(6);
  });

  it("counts credits saved in other months as gone", () => {
    const pins: [string, Category][] = [["2027-03-05", "vacation"], ["2027-04-16", "vacation"], ["2027-05-14", "vacation"], ["2027-06-11", "vacation"]];
    const w = world({ pins });
    // four of five are saved elsewhere: one is left, so no two-day break can be made
    const list = w.find("2027-02-01", "2027-02-28", 2);
    expect(list.length).toBeGreaterThan(0);
    expect(list.every((c) => c.leave.length === 1)).toBe(true);
  });
});

describe("the plan under a search", () => {
  it("offers the day that lengthens a saved break, the day after first", () => {
    const w = world({ pins: [["2027-02-12", "vacation"]] });
    const ext = extension(w.st, w.leave, new Set(), { start: d("2027-02-12"), end: d("2027-02-14") }, TODAY)!;
    expect(ext.day).toBe(d("2027-02-15"));
    expect([ext.run.start, ext.run.end, ext.run.length, ext.away]).toEqual([d("2027-02-12"), d("2027-02-15"), 4, 1]);
  });

  it("puts a break of its own before one that only lengthens a saved break", () => {
    const w = world({ pins: [["2027-02-12", "vacation"]] });
    const list = w.find("2027-02-01", "2027-02-28", 1);
    expect(list[0].joins).toEqual([]);
    expect(list.some((c) => c.joins.length > 0)).toBe(true);
    const joined = list.find((c) => c.joins.length > 0)!;
    expect(because(joined, "weekend")).toBe("It joins the leave you already saved.");
  });

  it("never proposes leave on a date being avoided, or a break with a forecast hazard in it", () => {
    const avoided = world({ guards: ["2027-02-12"] }).find("2027-02-01", "2027-02-28", 2);
    expect(avoided.length).toBeGreaterThan(0);
    expect(avoided.some((c) => leaveOf(c).includes(d("2027-02-12")))).toBe(false);
    const stormy = world().find("2027-02-01", "2027-02-28", 1, { hazards: ["2027-02-13"] });
    expect(stormy.length).toBeGreaterThan(0);
    expect(stormy.some((c) => c.start <= d("2027-02-13") && c.end >= d("2027-02-13"))).toBe(false);
  });

  it("ranks by days per leave day when that is the goal", () => {
    const list = world().find("2026-12-19", "2026-12-31", 2, { goal: "return" });
    // one day after the Christmas weekend is five days for one; the eleven-day break needs two (5.5 each)
    expect(list[0].length / list[0].leave.length).toBe(Math.max(...list.map((c) => c.length / c.leave.length)));
  });
});

describe("saving and taking back", () => {
  it("a saved date is dropped without being marked as avoided, a move is one step, and undo restores both", () => {
    let h = historyOf({ ...fromStored(null), held: [] });
    h = record(h, { type: "assign", leave: [{ day: d("2027-02-12"), category: "vacation" }], auto: [], capped: true });
    expect([...h.present.pins.keys()]).toEqual([d("2027-02-12")]);
    expect(h.present.capped.has(d("2027-02-12"))).toBe(true);
    const moved = apply(h.present, { type: "move", take: [{ day: d("2027-02-19"), category: "vacation" }], release: [d("2027-02-12")] });
    expect([...moved.pins.keys()]).toEqual([d("2027-02-19")]);
    expect(moved.guards.size).toBe(0);
    h = record(h, { type: "drop", days: [d("2027-02-12")] });
    expect(h.present.pins.size).toBe(0);
    expect(h.present.guards.size).toBe(0);
    h = undo(h);
    expect([...h.present.pins.keys()]).toEqual([d("2027-02-12")]);
    // avoiding a date is its own edit, and it is remembered
    h = record(h, { type: "remove", days: [d("2027-02-18")], auto: [] });
    expect([...h.present.guards]).toEqual([d("2027-02-18")]);
  });
});

describe("months and words", () => {
  it("clips a month to today and to where the calendar stops", () => {
    expect(monthSpan({ year: 2026, month: 12 }, TODAY, LAST)).toEqual({ from: TODAY, to: d("2026-12-31") });
    expect(monthSpan({ year: 2027, month: 2 }, TODAY, LAST)).toEqual({ from: d("2027-02-01"), to: d("2027-02-28") });
    expect(monthSpan({ year: 2028, month: 1 }, TODAY, LAST)).toBeNull();
    const months = monthsThrough(TODAY, LAST);
    expect(months.length).toBe(13);
    expect(months[0]).toEqual({ year: 2026, month: 12 });
    expect(addMonths({ year: 2026, month: 12 }, 1)).toEqual({ year: 2027, month: 1 });
    expect(addMonths({ year: 2027, month: 1 }, -1)).toEqual({ year: 2026, month: 12 });
  });

  it("says dates the way a person would", () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 31].map(ordinal)).toEqual(["1st", "2nd", "3rd", "4th", "11th", "12th", "13th", "21st", "22nd", "23rd", "31st"]);
    expect(fullSpan(d("2027-01-30"), d("2027-02-01"))).toBe("30 January – 1 February 2027");
    expect(briefSpan(d("2027-01-30"), d("2027-02-01"))).toBe("30 Jan – 1 Feb");
    expect(takeWords([d("2027-02-11"), d("2027-02-12")])).toBe("Thursday the 11th and Friday the 12th");
    expect(takeWords([d("2027-02-10"), d("2027-02-11"), d("2027-02-12")])).toBe("3 days: Wed 10, Thu 11 and Fri 12 Feb");
    const short = (c: Category) => c;
    expect(costWords([{ day: 1, category: "vacation" }], short)).toBe("One vacation day");
    expect(costWords([{ day: 1, category: "vacation" }, { day: 2, category: "birthday" }], short)).toBe("Two leave days");
    const plain = { joins: [], occasions: [], holidays: [], leave: [{ day: d("2027-03-05"), category: "vacation" as Category }], length: 3 };
    expect(because(plain, "weekend")).toBe("The weekend does the rest.");
    expect(because({ ...plain, length: 1 }, "weekend")).toBe("No day off beside it, so it stands alone.");
    expect(because({ ...plain, occasions: [{ day: d("2027-03-05"), name: "The recital" }] }, "weekend")).toBe("It's The recital.");
  });

  it("names every month a run of leave days touches", () => {
    expect(takeWords([d("2026-12-29"), d("2026-12-31"), d("2027-01-04"), d("2027-01-05")])).toBe("4 days: Tue 29, Thu 31 Dec, Mon 4 and Tue 5 Jan");
  });

  it("goes to the nearest month that can be planned", () => {
    const m = (year: number, month: number) => ({ year, month });
    expect(nearestMonth(m(2027, 2), TODAY, LAST)).toEqual(m(2027, 2));
    expect(nearestMonth(m(2026, 12), TODAY, LAST)).toEqual(m(2026, 12));
    expect(nearestMonth(m(2025, 6), TODAY, LAST)).toEqual(m(2026, 12));
    expect(nearestMonth(m(2031, 5), TODAY, LAST)).toEqual(m(2027, 12));
  });

  it("reads a month however it is said", () => {
    const month = (...words: string[]) => rangeFor(words, {}, TODAY).month;
    expect(month("march")).toEqual({ year: 2027, month: 3 });
    expect(month("dec")).toEqual({ year: 2026, month: 12 });
    expect(month("march", "2028")).toEqual({ year: 2028, month: 3 });
    expect(month("2027-03")).toEqual({ year: 2027, month: 3 });
    expect(month("next", "month")).toEqual({ year: 2027, month: 1 });
    expect(month("this", "month")).toEqual({ year: 2026, month: 12 });
    // a year alone is a year
    expect(month("2027")).toBeUndefined();
    expect(month("next", "year")).toBeUndefined();
  });

  it("names a real trade-off, and says nothing when there isn't one", () => {
    const list = world().find("2027-02-01", "2027-02-28", 2);
    const one = list.find((c) => c.leave.length === 1)!;
    const two = list.find((c) => c.leave.length === 2)!;
    expect(tradeOff(one, two)).toMatch(/more day.* off, 1 more leave day/);
    expect(tradeOff(one, one)).toBeNull();
  });
});
