import { describe, expect, it } from "vitest";
import { HOLIDAYS } from "../holidays/data";
import { toDay } from "../lib/days";
import { arrange, balances, deadlineOf, groundFor, placeable, spareKinds, type Ground } from "./around";
import { apply, fromStored, historyOf, NO_EDITS, record, redo, release, toStored, undo, type Edits } from "./edits";
import type { Category, Pool } from "./leave";
import { setup, type LeaveDay, type Setup } from "./optimize";
import { MON_TO_FRI, type CalendarRules } from "./plan";

/**
 * The credit accounting behind accepting a suggestion: what is spare, what a
 * fixed date may draw on, and what survives a reload. Every check runs the
 * same functions the page commits with (apply → groundFor → arrange).
 */

const d = (iso: string) => toDay(iso);
const PH: CalendarRules = { workdays: MON_TO_FRI, holidays: HOLIDAYS };
const FROM = d("2027-01-04");
const TO = d("2027-12-31");
const vac = (count: number, total = count, first = FROM, last = TO): Pool => ({ category: "vacation", count, total, first, last, primary: true });

function plan(pools: Pool[], k: number, edits: Edits = NO_EDITS) {
  const st = setup(PH, FROM, TO, pools, k);
  const ground = groundFor(st, pools, [], k, edits.pins, edits.guards, undefined, edits.capped);
  const a = arrange(st, ground, "annual", k, edits.held);
  return { st, ground, a, leave: a.plan.leave, count: (c: Category) => a.plan.leave.filter((l) => l.category === c).length };
}

const reload = (e: Edits) => fromStored(JSON.parse(JSON.stringify(toStored(e))));

describe("fixing the plan's own dates", () => {
  it("never unlocks credits kept back, not even after a reload or optimizing the rest", () => {
    // 15 vacation credits, 2 kept back: the plan may place 13
    const pools = [vac(13, 15)];
    const first = plan(pools, 13);
    expect(first.count("vacation")).toBeLessThanOrEqual(13);
    const auto = first.a.auto.map((l) => l.day);
    const fixed = apply(NO_EDITS, { type: "assign", leave: first.a.auto.slice(0, 3), auto, capped: true });
    for (const e of [fixed, reload(fixed), apply(fixed, { type: "optimize" })]) {
      const after = plan(pools, 13, e);
      expect(after.count("vacation")).toBeLessThanOrEqual(13);
      for (const l of first.a.auto.slice(0, 3)) expect(after.leave).toContainEqual(l);
      const b = balances(pools, [], 13, after.a.fixed, after.a.auto, after.ground.capped).vacation!;
      expect(b.fixed + b.auto + b.unallocated).toBeLessThanOrEqual(13);
      expect(b.kept).toBeGreaterThanOrEqual(2);
    }
  });

  it("still lets a date picked by hand use a kept-back credit, as before", () => {
    const pools = [vac(13, 15)];
    const first = plan(pools, 13);
    const day = first.st.days.find((x) => !x.off && x.day > d("2027-10-04") && !first.leave.some((l) => l.day === x.day))!.day;
    const e = reload(apply(NO_EDITS, { type: "assign", leave: [{ day, category: "vacation" }], auto: first.a.auto.map((l) => l.day) }));
    expect(e.capped.size).toBe(0);
    const after = plan(pools, 13, e);
    expect(after.leave.some((l) => l.day === day)).toBe(true);
    expect(after.count("vacation")).toBeLessThanOrEqual(14);
  });
});

describe("accepting a suggestion", () => {
  const pools = [vac(10)];

  function setupAccept() {
    const first = plan(pools, 10);
    const auto = first.a.auto.map((l) => l.day);
    // move the plan's last vacation day to a free working day: one credit out, one in
    const source = first.a.auto.at(-1)!;
    const target = first.st.days.find((x) => !x.off && x.day > d("2027-02-01") && !auto.includes(x.day))!.day;
    const edit = { type: "accept" as const, take: [{ day: target, category: "vacation" as Category }], release: [source.day], auto };
    return { first, auto, source, target, edit };
  }

  it("is one step: the new date fixed with its kind, the old one free, everything else where it was", () => {
    const { first, auto, source, target, edit } = setupAccept();
    const e = apply(NO_EDITS, edit);
    expect(e.pins.get(target)).toBe("vacation");
    expect(e.capped.has(target)).toBe(true);
    expect(e.guards.has(source.day)).toBe(true);
    expect(e.held).toEqual(auto.filter((x) => x !== source.day));
    const after = plan(pools, 10, e);
    expect(after.a.gaveWay).toEqual([]);
    expect(after.ground.conflicts).toEqual([]);
    expect(after.leave.map((l) => l.day).sort((a, b) => a - b)).toEqual([...auto.filter((x) => x !== source.day), target].sort((a, b) => a - b));
    expect(after.leave.length).toBe(first.leave.length);
  });

  it("survives a reload, optimizing the rest, and a new question", () => {
    const { source, target, edit } = setupAccept();
    const e = apply(NO_EDITS, edit);
    for (const later of [reload(e), apply(e, { type: "optimize" }), release(historyOf(e)).present]) {
      const after = plan(pools, 10, later);
      expect(after.leave).toContainEqual({ day: target, category: "vacation" });
      expect(after.leave.some((l) => l.day === source.day)).toBe(false);
      expect(after.count("vacation")).toBeLessThanOrEqual(10);
    }
  });

  it("undoes and redoes as one step, and a second click changes nothing", () => {
    const { edit } = setupAccept();
    const h1 = record(historyOf(NO_EDITS), edit);
    expect(record(h1, edit)).toBe(h1);
    expect(undo(h1).present).toEqual(NO_EDITS);
    expect(redo(undo(h1)).present).toEqual(h1.present);
  });

  it("loads what older visits stored", () => {
    const old = fromStored({ pins: [["2027-03-03", "vacation"]], guards: ["2027-03-04"] });
    expect(old.pins.get(d("2027-03-03"))).toBe("vacation");
    expect(old.capped.size).toBe(0);
    const capped = fromStored({ pins: [["2027-03-03", "wellness", "c"], ["2027-03-05", "nonsense", "c"]], guards: [] });
    expect([...capped.capped]).toEqual([d("2027-03-03")]);
    expect(capped.pins.size).toBe(1);
  });
});

describe("what is still spare", () => {
  const ground = (pools: Pool[], k: number, edits: Edits = NO_EDITS): { g: Ground; auto: LeaveDay[]; st: Setup } => {
    const p = plan(pools, k, edits);
    return { g: p.ground, auto: p.a.auto, st: p.st };
  };
  const wed = d("2027-03-10");

  it("is nothing once the plan has placed every credit it may, and never a kept-back one", () => {
    const { g, auto } = ground([vac(5, 8)], 5);
    expect(auto).toHaveLength(5);
    expect(spareKinds(wed, g.pools, auto)).toEqual([]);
    // releasing one of the plan's own dates frees exactly its credit
    expect(spareKinds(wed, g.pools, auto, new Set([auto[0].day]))).toEqual(["vacation"]);
  });

  it("is everything when nothing is placed, and nothing with no credits at all", () => {
    expect(spareKinds(wed, [vac(3)], [])).toEqual(["vacation"]);
    expect(spareKinds(wed, [vac(0, 4)], [])).toEqual([]);
    expect(placeable([vac(1)], [{ day: wed, category: "vacation" }], [{ day: wed + 1, category: "vacation" }])).toBe(false);
  });

  it("respects each grant's dates: expiry, renewal and the birthday window", () => {
    const pools: Pool[] = [
      vac(2, 2, FROM, d("2027-03-31")),
      { category: "vacation", count: 5, total: 5, first: d("2028-01-01"), last: d("2028-12-31"), year: 2028 },
      { category: "birthday", count: 1, total: 1, first: d("2027-05-03"), last: d("2027-05-09"), year: 2027 },
      { category: "wellness", count: 1, total: 3, first: FROM, last: TO },
    ];
    expect(spareKinds(wed, pools, [])).toEqual(["vacation", "wellness"]);
    expect(spareKinds(d("2027-04-14"), pools, [])).toEqual(["wellness"]);
    expect(spareKinds(d("2027-05-05"), pools, [])).toEqual(["birthday", "wellness"]);
    expect(spareKinds(d("2028-02-02"), pools, [])).toEqual(["vacation"]);
    expect(deadlineOf(wed, "vacation", pools)).toBe(d("2027-03-31"));
    // a credit already placed on an early date of the same grant is no longer spare
    expect(spareKinds(wed, pools, [{ day: d("2027-02-02"), category: "vacation" }, { day: d("2027-02-03"), category: "vacation" }])).toEqual(["wellness"]);
  });

  it("matches the plan's dates to grants the best way: a later spare credit isn't hidden by an early one", () => {
    const pools: Pool[] = [vac(1, 1, FROM, d("2027-02-28")), { category: "vacation", count: 1, total: 1, first: FROM, last: TO }];
    // the plan's date in February could use either grant; it must leave the longer one free for April
    expect(placeable(pools, [{ day: d("2027-02-10"), category: "vacation" }], [{ day: d("2027-04-14"), category: "vacation" }])).toBe(true);
  });

  it("never counts sick leave the preset keeps back, and shares vacation's credits when sick leave is shared", () => {
    const pools: Pool[] = [vac(2), { category: "sick", count: 0, total: 10, first: FROM, last: TO }];
    expect(spareKinds(wed, pools, [])).toEqual(["vacation"]);
    // a shared sick pin draws on vacation, so it leaves one fewer vacation credit spare
    const st = setup(PH, FROM, TO, [vac(2)], 2);
    const g = groundFor(st, [vac(2)], ["sick"], 2, new Map([[d("2027-03-11"), "sick"]]), new Set(), undefined, new Set([d("2027-03-11")]));
    expect(g.pools[0].count).toBe(1);
  });
});
