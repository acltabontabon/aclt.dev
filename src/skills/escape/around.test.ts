import { describe, expect, it } from "vitest";
import { rng } from "@/terminal/lib/seed";
import { HOLIDAYS, type Holiday } from "../holidays/data";
import { dayOf, fromDay, toDay, weekday } from "../lib/days";
import { allocate, arrange, balances, groundFor } from "./around";
import { apply, fromStored, historyOf, NO_EDITS, record, redo, release, toStored, undo } from "./edits";
import type { Category, Pool } from "./leave";
import { setup, STRATEGIES } from "./optimize";
import { breaksOf, LONG, MON_TO_FRI, type CalendarRules } from "./plan";
import { autoSplit, fits, gainOf, look, lookRange, lossOf, opportunities } from "./playground";
import { awayOf, baselineOf, everyBreak, ledger } from "./tally";

const d = (iso: string) => toDay(iso);
const hol = (date: string): Holiday => ({ date, name: `H ${date}`, type: "regular", status: "confirmed", source: "test" });
const vac = (count: number, from: number, to: number, total = count): Pool => ({ category: "vacation", count, total, first: from, last: to, primary: true });
const PH: CalendarRules = { workdays: MON_TO_FRI, holidays: HOLIDAYS };
const FROM = d("2027-01-01");
const TO = d("2027-12-31");

/** The year with 15 vacation (2 kept back) and 10 sick (3 planned). */
function year() {
  const pools: Pool[] = [vac(13, FROM, TO, 15), { category: "sick", count: 3, total: 10, first: FROM, last: TO }];
  const st = setup(PH, FROM, TO, pools, 13);
  return { st, pools };
}

const workday = (st: ReturnType<typeof year>["st"], from: number) => st.days.find((x) => x.day >= from && !x.off)!.day;

describe("dates fixed by hand", () => {
  it("are never moved, use their own kind, and the optimizer plans the rest around them", () => {
    const { st, pools } = year();
    const day = workday(st, d("2027-06-16"));
    const pins = new Map<number, Category>([[day, "sick"]]);
    const ground = groundFor(st, pools, [], 13, pins, new Set());
    for (const strategy of STRATEGIES.filter((s) => !s.weather).map((s) => s.id)) {
      const a = arrange(st, ground, strategy, 13, null);
      expect(a.plan.leave.find((l) => l.day === day)?.category, strategy).toBe("sick");
      // the optimizer never places more than its cap; the pin comes on top, within what exists
      expect(a.auto.filter((l) => l.category === "vacation").length).toBeLessThanOrEqual(13);
      expect(a.auto.filter((l) => l.category === "sick").length).toBeLessThanOrEqual(3);
      expect(a.plan.byCategory.sick ?? 0).toBeLessThanOrEqual(4);
    }
  });

  it("may use credits the optimizer is told to keep back, and nothing beyond them", () => {
    const { st, pools } = year();
    const days = st.days.filter((x) => !x.off && x.day >= d("2027-08-02")).slice(0, 11).map((x) => x.day);
    const pins = new Map<number, Category>(days.map((x) => [x, "sick"]));
    const ground = groundFor(st, pools, [], 13, pins, new Set());
    expect(ground.fixed).toHaveLength(10);
    expect(ground.conflicts).toEqual([{ day: days[10], category: "sick", why: "balance" }]);
    const a = arrange(st, ground, "annual", 13, null);
    // all ten sick credits are pinned, so the optimizer places none
    expect(a.plan.byCategory.sick).toBe(10);
    const b = balances(pools, [], 13, a.fixed, a.auto);
    expect(b.sick).toEqual({ total: 10, cap: 3, fixed: 10, auto: 0, unallocated: 0, kept: 0 });
  });

  it("says why a date can't count instead of dropping it", () => {
    const { st, pools } = year();
    const saturday = st.days.find((x) => x.day >= d("2027-03-01") && weekday(x.day) === 6)!.day;
    const ground = groundFor(st, pools, [], 13, new Map([[saturday, "vacation"], [d("2028-02-01"), "vacation"]]), new Set());
    expect(ground.conflicts.map((c) => c.why)).toEqual(["off", "outside"]);
    expect(ground.fixed).toEqual([]);
  });

  it("draws sick leave that shares vacation leave's balance from vacation leave", () => {
    const { st } = year();
    const pools: Pool[] = [vac(2, FROM, TO)];
    const days = st.days.filter((x) => !x.off && x.day >= d("2027-05-03")).slice(0, 3).map((x) => x.day);
    const { placed, short } = allocate(days.map((day) => ({ day, category: "sick" as Category })), pools, ["sick"]);
    expect(placed).toHaveLength(2);
    expect(short).toHaveLength(1);
  });

  it("keeps the optimizer's other dates where they were while editing, and gives back the ideal on request", () => {
    // no credits kept back: a pin has to take one of the optimizer's
    const pools: Pool[] = [vac(13, FROM, TO)];
    const st = setup(PH, FROM, TO, pools, 13);
    const before = arrange(st, groundFor(st, pools, [], 13, new Map(), new Set()), "annual", 13, null);
    const auto = before.auto.map((l) => l.day);
    const day = workday(st, d("2027-09-15"));
    const edits = apply(NO_EDITS, { type: "assign", leave: [{ day, category: "vacation" }], auto });
    const ground = groundFor(st, pools, [], 13, edits.pins, edits.guards);
    const held = arrange(st, ground, "annual", 13, edits.held);
    // one vacation credit went to the pin: exactly one held date gave way, the latest
    expect(held.gaveWay).toEqual([auto.filter((x) => x !== day).sort((a, b) => a - b).at(-1)]);
    expect(held.auto.map((l) => l.day)).toEqual(auto.filter((x) => x !== day && x !== held.gaveWay[0]));
    const ideal = arrange(st, ground, "annual", 13, null);
    expect(ideal.auto.map((l) => l.day)).toEqual(ideal.ideal.map((l) => l.day));
  });

  it("keeps a removed date free of leave even when the rest is optimized again", () => {
    const { st, pools } = year();
    const before = arrange(st, groundFor(st, pools, [], 13, new Map(), new Set()), "annual", 13, null);
    const day = before.auto[0].day;
    const edits = apply(apply(NO_EDITS, { type: "remove", days: [day], auto: before.auto.map((l) => l.day) }), { type: "optimize" });
    const after = arrange(st, groundFor(st, pools, [], 13, edits.pins, edits.guards), "annual", 13, edits.held);
    expect(after.plan.leave.some((l) => l.day === day)).toBe(false);
  });

  /** Small calendars: the plan around the pins against every possible choice of the remaining dates. */
  for (let seed = 1; seed <= 12; seed++) {
    it(`finds the most days away around fixed dates, like an exhaustive search (#${seed})`, () => {
      const r = rng(seed * 31);
      const from = dayOf(2027, 3, 1) + Math.floor(r() * 7);
      const to = from + 16;
      const holidays: Holiday[] = [];
      for (let day = from - 3; day <= to + 3; day++) if (r() < 0.1) holidays.push(hol(fromDay(day)));
      const rules: CalendarRules = { workdays: MON_TO_FRI, holidays };
      const k = 1 + Math.floor(r() * 3);
      const pools = [vac(k, from, to, k + 1)];
      const st = setup(rules, from, to, pools, k);
      const working = st.days.filter((x) => x.day >= from && x.day <= to && !x.off).map((x) => x.day);
      const pin = working[Math.floor(r() * working.length)];
      const pins = new Map<number, Category>([[pin, "vacation"]]);
      const ground = groundFor(st, pools, [], k, pins, new Set());
      const plan = arrange(st, ground, "annual", k, null).plan;
      // the reference: every set of at most the remaining credits, on the real calendar, pin included
      const value = (leave: Set<number>) => breaksOf(st.days, leave, from, to, true).filter((b) => b.full >= LONG).reduce((n, b) => n + b.length, 0);
      const rest = working.filter((x) => x !== pin);
      const left = ground.k;
      let best = 0;
      const walk = (i: number, chosen: number[]) => {
        best = Math.max(best, value(new Set([pin, ...chosen])));
        if (chosen.length === left) return;
        for (let j = i; j < rest.length; j++) walk(j + 1, [...chosen, rest[j]]);
      };
      walk(0, []);
      expect(value(new Set(plan.leave.map((l) => l.day)))).toBe(best);
      expect(plan.leave.some((l) => l.day === pin)).toBe(true);
    });
  }
});

describe("which grant a saved date draws on", () => {
  // five days in hand that never lapse, and fifteen more on 1 January
  const now: Pool = { category: "vacation", count: 5, total: 5, first: d("2026-12-23"), last: TO, primary: true };
  const january: Pool = { category: "vacation", count: 15, total: 15, first: FROM, last: TO, year: 2027 };
  const take = (...days: string[]) => days.map((iso) => ({ day: d(iso), category: "vacation" as const }));

  it("leaves December's days for December when January brings its own", () => {
    const { used, short } = allocate(take("2027-02-12", "2027-02-15"), [now, january], []);
    expect(short).toEqual([]);
    expect([used.get(now) ?? 0, used.get(january) ?? 0]).toEqual([0, 2]);
  });

  it("moves dates between grants so that every date that can be covered is", () => {
    // the first grant covers both dates, the second only the later one: neither order of asking may leave one short
    const wide: Pool = { category: "vacation", count: 1, total: 1, first: FROM, last: TO, primary: true };
    const narrow: Pool = { category: "vacation", count: 1, total: 1, first: FROM, last: d("2027-03-31"), year: 2027 };
    for (const days of [["2027-02-12", "2027-03-15"], ["2027-02-12", "2027-08-02"]]) expect(allocate(take(...days), [wide, narrow], []).short, days.join()).toEqual([]);
    expect(allocate(take("2027-02-12", "2027-08-02", "2027-08-03"), [wide, narrow], []).short).toEqual([{ day: d("2027-08-03"), category: "vacation", why: "balance" }]);
  });

  it("never turns a saved date away because less may be suggested now than when it was saved", () => {
    const kept: Pool = { ...now, count: 0 };
    const pins = take("2027-02-12", "2027-02-15");
    const { short, used } = allocate(pins, [kept], [], new Set(pins.map((l) => l.day)));
    expect(short).toEqual([]);
    expect(used.get(kept)).toBe(2);
  });
});

describe("the playground's arithmetic", () => {
  const { st } = year();
  const r = rng(7);
  const leave = new Set(st.days.filter((x) => !x.off && x.day >= FROM && x.day <= TO && r() < 0.06).map((x) => x.day));
  const base = awayOf(st, leave);

  it("says what taking or giving back a date does, the same as counting the whole year again", () => {
    for (const x of st.days.filter((y) => y.day >= FROM && y.day <= TO && !y.off)) {
      if (leave.has(x.day)) {
        const without = new Set(leave);
        without.delete(x.day);
        expect(lossOf(st, leave, x.day).away).toBe(base - awayOf(st, without));
      } else expect(gainOf(st, leave, x.day).away).toBe(awayOf(st, new Set(leave).add(x.day)) - base);
    }
  });

  it("counts a break over New Year to its real end, past where leave can be filed", () => {
    const st = setup(PH, FROM, d("2027-12-30"), [vac(5, FROM, d("2027-12-30"))], 5);
    const leave = new Set([d("2027-12-29")]);
    const run = everyBreak(st, leave).find((b) => b.leave.length > 0)!;
    expect(run.end).toBeGreaterThan(st.to);
    expect(look(st, leave, new Set(), d("2027-12-29"), FROM).run).toMatchObject({ start: run.start, end: run.end, length: run.length });
    expect(awayOf(st, leave)).toBe(awayOf(st, new Set()) + gainOf(st, new Set(), d("2027-12-29")).away);
  });

  it("costs a range the same way", () => {
    for (let i = 0; i < 40; i++) {
      const a = FROM + Math.floor(r() * 340);
      const b = a + Math.floor(r() * 14);
      const range = lookRange(st, leave, a, b, FROM);
      const next = new Set([...leave, ...range.work]);
      expect(range.away).toBe(awayOf(st, next) - base);
      expect(range.work.length + range.planned.length + range.rest + range.holidays.length + range.company + range.closed.length).toBe(range.days);
    }
  });

  it("offers only a few clusters of dates that return well, the best first, never overlapping", () => {
    const found = opportunities(st, new Set(), new Set(), FROM, 8);
    const each = [...new Set(found.values())];
    expect(each.length).toBeGreaterThan(0);
    expect(each.length).toBeLessThanOrEqual(8);
    for (const o of each) {
      expect(o.cost).toBe(o.days.length);
      expect(o.away).toBeGreaterThanOrEqual(2.5 * o.cost);
      // the gain is the same as counting the whole year again
      expect(o.away).toBe(awayOf(st, new Set(o.days)) - awayOf(st, new Set()));
    }
    const ratios = each.map((o) => o.away / o.cost);
    expect([...ratios].sort((a, b) => b - a)).toEqual(ratios);
    for (let i = 0; i < each.length; i++) for (let j = i + 1; j < each.length; j++) expect(each[i].run.start > each[j].run.end || each[i].run.end < each[j].run.start).toBe(true);
  });

  it("looks at a day off and finds the dates that would stretch it", () => {
    // Holy Week 2027: Maundy Thursday 25 March to Black Saturday, then Sunday
    const l = look(st, new Set(), new Set(), d("2027-03-26"), FROM);
    expect(l.state).toBe("off");
    expect(l.run).toEqual({ start: d("2027-03-25"), end: d("2027-03-28"), length: 4 });
    expect(l.edges.map((e) => fromDay(e.day))).toEqual(["2027-03-24", "2027-03-29"]);
  });

  it("splits a range over expiring credits first and sick leave last, and finds what fits when short", () => {
    const pools: Pool[] = [vac(2, FROM, TO), { category: "compensatory", count: 1, first: FROM, last: d("2027-03-31") }, { category: "sick", count: 0, total: 5, first: FROM, last: TO }];
    const days = st.days.filter((x) => !x.off && x.day >= d("2027-03-01")).slice(0, 4).map((x) => x.day);
    const split = autoSplit(days, pools, new Map(), new Set<Category>(["sick", "emergency"]));
    expect(split.leave.map((l) => l.category)).toEqual(["compensatory", "vacation", "vacation", "sick"]);
    const tight = autoSplit(days, [vac(2, FROM, TO)], new Map(), new Set());
    expect(tight.missing).toHaveLength(2);
    const range = lookRange(st, new Set(), days[0], days[3], FROM);
    const ok = (ds: number[]) => autoSplit(ds, [vac(2, FROM, TO)], new Map(), new Set()).missing.length === 0;
    const alt = fits(range, ok);
    expect(alt.shorter).toEqual([days[0], days[2] - 1]);
  });
});

describe("the numbers on the page", () => {
  it("count each date once, and what leave adds over what the calendar gives anyway", () => {
    const { st } = year();
    const leave = new Set([d("2027-03-24"), d("2027-03-29")]);
    const breaks = everyBreak(st, leave);
    const l = ledger({ breaks, credits: 2 }, st.days, baselineOf(st));
    expect(l.total).toBe(awayOf(st, leave));
    // Wednesday before Holy Week and Easter Monday stretch 25–28 March into 24–29 March
    expect(l.unlocked).toBe(2);
    expect(l.perCredit).toBe(1);
    expect(l.baseline).toBe(awayOf(st, new Set()));
  });
});

describe("the edit history", () => {
  it("undoes and redoes, and survives being saved", () => {
    let h = historyOf(NO_EDITS);
    h = record(h, { type: "assign", leave: [{ day: 100, category: "sick" }], auto: [5, 6] });
    h = record(h, { type: "remove", days: [100], auto: [5, 6] });
    expect(h.present.pins.size).toBe(0);
    expect([...h.present.guards]).toEqual([100]);
    h = undo(h);
    expect(h.present.pins.get(100)).toBe("sick");
    h = redo(h);
    expect(h.present.pins.size).toBe(0);
    const again = fromStored(JSON.parse(JSON.stringify(toStored(h.present))));
    expect([...again.guards]).toEqual([100]);
    expect(release(h).present.held).toBeNull();
  });

  it("ignores stored nonsense instead of guessing", () => {
    expect(fromStored({ pins: [["2027-02-30", "vacation"], ["2027-03-01", "bonus"], ["2027-03-02", "sick"], "x"], guards: [42, "2027-03-02"] }).pins.size).toBe(1);
    expect(fromStored("nope")).toEqual(NO_EDITS);
  });

  it("records nothing for an edit that changes nothing", () => {
    expect(record(historyOf(NO_EDITS), { type: "optimize" }).past).toHaveLength(0);
  });
});


describe("regressions", () => {
  it("never calls a scheduled birthday credit unused, even when the pools were made after the plan", async () => {
    const { rescue } = await import("./intel");
    const { solve } = await import("./optimize");
    const birthday = (count: number): Pool => ({ category: "birthday", count, total: count, first: d("2027-06-01"), last: d("2027-06-30"), year: 2027 });
    const st = setup(PH, FROM, TO, [vac(5, FROM, TO), birthday(1)], 5);
    const plan = solve(st, "annual", 5);
    expect(plan.byCategory.birthday).toBe(1);
    // the view rebuilds its pools on every balance change; the plan's own objects are not these
    const fresh = [vac(5, FROM, TO), birthday(1)];
    expect(rescue(st, plan, 5, fresh, {}, FROM).filter((r) => r.category === "birthday")).toEqual([]);
  });

  it("doesn't call a break that hasn't started 'under way', wherever the plan starts counting it", async () => {
    const { distance } = await import("./tally");
    // a plan for next year: its first break began in December, after today
    const w = { start: d("2027-01-01"), end: d("2027-01-03"), begun: d("2026-12-30") };
    expect(distance(d("2026-12-16"), w)).toBe("in 2 weeks");
    expect(distance(d("2026-12-30"), w)).toBe("starts today");
    expect(distance(d("2026-12-31"), w)).toBe("under way");
  });
});
