import { describe, expect, it } from "vitest";
import { HOLIDAYS, holidaysIn, type Holiday } from "../holidays/data";
import { dayOf, fromDay, toDay, weekday } from "../lib/days";
import { rng } from "@/terminal/lib/seed";
import { birthdayIn, birthdayWindow, cleanArsenal, defaultArsenal, poolsFor, wholeCredits, withPreset, type BirthdayConfig, type Pool, type Preset } from "./leave";
import { breaksOf, classify, LONG, MON_TO_FRI, type CalendarRules, type DayInfo } from "./plan";
import { drought } from "./review";
import { curve, setup, solve, STRATEGIES, weeksOf, type Plan, type StrategyId } from "./optimize";

const d = (iso: string) => toDay(iso);
const iso = (day: number) => fromDay(day);
const hol = (date: string, type: Holiday["type"] = "regular"): Holiday => ({ date, name: `H ${date}`, type, status: "confirmed", source: "test" });
const vac = (count: number, from: number, to: number): Pool => ({ category: "vacation", count, first: from, last: to, conditional: false, primary: true });

/** A plan on a made-up calendar. */
function planOn(holidays: Holiday[], from: string, to: string, pools: Pool[], strategy: StrategyId, k?: number, extra: Partial<CalendarRules> = {}) {
  const rules: CalendarRules = { workdays: MON_TO_FRI, holidays, ...extra };
  const primary = pools.find((p) => p.primary)?.count ?? 0;
  const st = setup(rules, d(from), d(to), pools, Math.max(primary, k ?? 0));
  return { st, plan: solve(st, strategy, k ?? primary) };
}

const spans = (plan: Plan) => plan.breaks.map((b) => `${iso(b.start)}..${iso(b.end)}`);

describe("the basic arithmetic", () => {
  // March 2027: Mon 1, Fri 5, Sat 6, Sun 7, Mon 8
  const one = () => [vac(1, d("2027-03-01"), d("2027-03-12"))];

  it("one Friday of leave before a weekend is a three-day break", () => {
    const { plan } = planOn([], "2027-03-05", "2027-03-05", one(), "witness");
    expect(spans(plan)).toEqual(["2027-03-05..2027-03-07"]);
    expect(plan.credits).toBe(1);
    expect(plan.days).toBe(3);
  });

  it("one Monday of leave after a weekend is a three-day break", () => {
    const { plan } = planOn([], "2027-03-08", "2027-03-08", one(), "witness");
    // the weekend before the plan isn't counted: only Monday is in it
    expect(plan.breaks[0].begun).toBe(d("2027-03-06"));
    expect(plan.breaks[0].full).toBe(3);
    expect(plan.days).toBe(1);
    const whole = planOn([], "2027-03-06", "2027-03-08", one(), "witness").plan;
    expect(spans(whole)).toEqual(["2027-03-06..2027-03-08"]);
    expect(whole.days).toBe(3);
  });

  it("Thursday and Friday before a weekend make four days; Monday and Tuesday after one, four", () => {
    const pools = [vac(2, d("2027-03-01"), d("2027-03-31"))];
    const a = planOn([], "2027-03-04", "2027-03-07", pools, "witness").plan;
    expect(spans(a)).toEqual(["2027-03-04..2027-03-07"]);
    expect(a.days).toBe(4);
    const b = planOn([], "2027-03-06", "2027-03-09", pools, "witness").plan;
    expect(spans(b)).toEqual(["2027-03-06..2027-03-09"]);
    expect(b.leave.map((l) => iso(l.day))).toEqual(["2027-03-08", "2027-03-09"]);
  });

  it("a Wednesday holiday between Tuesday and Thursday leave is three days for two credits", () => {
    const pools = [vac(2, d("2027-03-09"), d("2027-03-11"))];
    const { plan } = planOn([hol("2027-03-10")], "2027-03-09", "2027-03-11", pools, "annual");
    expect(spans(plan)).toEqual(["2027-03-09..2027-03-11"]);
    expect(plan.credits).toBe(2);
    expect(plan.days).toBe(3);
  });

  it("a Friday or Monday holiday next to a weekend is a free three-day break", () => {
    const fri = planOn([hol("2027-03-05")], "2027-03-01", "2027-03-07", [vac(0, d("2027-03-01"), d("2027-03-07"))], "government").plan;
    expect(spans(fri)).toEqual(["2027-03-05..2027-03-07"]);
    expect(fri.credits).toBe(0);
    const mon = planOn([hol("2027-03-08")], "2027-03-06", "2027-03-12", [vac(0, d("2027-03-06"), d("2027-03-12"))], "government").plan;
    expect(spans(mon)).toEqual(["2027-03-06..2027-03-08"]);
  });

  it("says a Friday of leave adds one day off to two that were already off", () => {
    const { plan, st } = planOn([], "2027-03-05", "2027-03-07", one(), "witness");
    const b = plan.breaks[0];
    const rest = st.days.filter((x) => x.day >= b.start && x.day <= b.end && x.kind === "rest").length;
    expect({ leave: b.leave.length, rest, total: b.length }).toEqual({ leave: 1, rest: 2, total: 3 });
  });
});

describe("collisions", () => {
  it("does not make a holiday on a weekend into another day off", () => {
    const days = classify({ workdays: MON_TO_FRI, holidays: [hol("2027-03-06")] }, d("2027-03-05"), d("2027-03-08"));
    expect(days.map((x) => x.off)).toEqual([false, true, true, false]);
    expect(days[1].kind).toBe("rest");
  });

  it("keeps every holiday on a date, but counts the date once", () => {
    const days = classify({ workdays: MON_TO_FRI, holidays: [hol("2027-03-10"), { ...hol("2027-03-10", "special-non-working"), name: "Other" }] }, d("2027-03-10"), d("2027-03-10"));
    expect(days[0].holidays).toHaveLength(2);
    const { plan } = planOn([hol("2027-03-10"), { ...hol("2027-03-10"), name: "Other" }], "2027-03-09", "2027-03-11", [vac(2, d("2027-03-09"), d("2027-03-11"))], "annual");
    expect(plan.days).toBe(3);
  });

  it("never files leave on a rest day, a holiday or a blocked day", () => {
    const { plan, st } = planOn([hol("2027-03-10")], "2027-03-01", "2027-03-31", [vac(6, d("2027-03-01"), d("2027-03-31"))], "annual", undefined, { blocked: [d("2027-03-12")] });
    for (const l of plan.leave) {
      const info = st.days.find((x) => x.day === l.day)!;
      expect(info.off).toBe(false);
      expect(info.blocked).toBe(false);
    }
  });

  it("merges leave next to a break into one break, never two", () => {
    const { plan } = planOn([hol("2027-03-05")], "2027-03-01", "2027-03-14", [vac(1, d("2027-03-01"), d("2027-03-14"))], "witness");
    // Thursday 4 + holiday Friday + weekend: one break of four
    expect(plan.breaks).toHaveLength(1);
    expect(plan.breaks[0].length).toBe(4);
  });

  it("uses the more constrained credits first when several kinds could cover a day", () => {
    const pools: Pool[] = [vac(2, d("2027-03-01"), d("2027-03-31")), { category: "wellness", count: 1, first: d("2027-03-01"), last: d("2027-03-31"), conditional: false }];
    const { plan } = planOn([], "2027-03-01", "2027-03-31", pools, "witness", 2);
    expect(plan.byCategory.wellness).toBe(1);
    expect(plan.credits).toBe(3);
  });

  it("never uses a credit outside its window, even when it would be the better day", () => {
    // birthday leave only on Wednesday 10: the Friday it would rather be is out of reach
    const pools: Pool[] = [vac(0, d("2027-03-01"), d("2027-03-31")), { category: "birthday", count: 1, first: d("2027-03-10"), last: d("2027-03-10"), conditional: false, year: 2027 }];
    const { plan } = planOn([hol("2027-03-11"), hol("2027-03-12")], "2027-03-01", "2027-03-31", pools, "annual", 0);
    expect(plan.leave).toEqual([{ day: d("2027-03-10"), category: "birthday" }]);
    expect(spans(plan)).toContain("2027-03-10..2027-03-14");
  });
});

describe("calendar edges", () => {
  it("sees a December–January break whole", () => {
    const rules: CalendarRules = { workdays: MON_TO_FRI, holidays: HOLIDAYS };
    const st = setup(rules, d("2026-12-15"), d("2027-12-31"), [vac(2, d("2026-12-15"), d("2027-12-31"))], 2);
    const plan = solve(st, "witness", 2);
    expect(spans(plan)).toEqual(["2026-12-24..2027-01-03"]);
    expect(plan.leave.map((l) => iso(l.day))).toEqual(["2026-12-28", "2026-12-29"]);
    expect(plan.days).toBe(11);
  });

  it("counts a break already under way from the day the plan starts", () => {
    // today is Saturday 26 Dec 2026: Christmas Eve and Day are behind
    const rules: CalendarRules = { workdays: MON_TO_FRI, holidays: HOLIDAYS };
    const st = setup(rules, d("2026-12-26"), d("2027-12-31"), [vac(2, d("2026-12-26"), d("2027-12-31"))], 2);
    const plan = solve(st, "witness", 2);
    expect(plan.breaks[0].start).toBe(d("2026-12-26"));
    expect(plan.breaks[0].begun).toBe(d("2026-12-24"));
    expect(plan.breaks[0].length).toBe(9);
    expect(plan.leave.every((l) => l.day >= d("2026-12-26"))).toBe(true);
  });

  it("never files leave before the plan starts or after it ends", () => {
    const { plan } = planOn([], "2027-03-03", "2027-03-17", [vac(5, d("2027-03-03"), d("2027-03-17"))], "annual");
    for (const l of plan.leave) expect(l.day >= d("2027-03-03") && l.day <= d("2027-03-17")).toBe(true);
  });

  it("never spends a credit after it expires", () => {
    const pools = [vac(3, d("2027-03-01"), d("2027-03-10"))];
    const { plan } = planOn([], "2027-03-01", "2027-03-31", pools, "annual");
    expect(plan.leave.every((l) => l.day <= d("2027-03-10"))).toBe(true);
  });

  it("only counts whole weeks inside the plan as shortened weeks", () => {
    const rules: CalendarRules = { workdays: MON_TO_FRI, holidays: [] };
    const st = setup(rules, d("2027-03-03"), d("2027-03-24"), [vac(0, d("2027-03-03"), d("2027-03-24"))], 0);
    // Wed 3 .. Wed 24: whole weeks are 8–14 and 15–21 only
    expect(weeksOf(st).map((w) => iso(w.start))).toEqual(["2027-03-08", "2027-03-15"]);
  });

  it("handles 29 February birthdays in every year: in other years, the 28th or 1 March, whichever the plan likes", () => {
    const working = (day: number) => weekday(day) !== 0 && weekday(day) !== 6;
    const b: BirthdayConfig = { month: 2, day: 29, policy: "day" };
    expect(iso(birthdayIn(b, 2028))).toBe("2028-02-29");
    expect(iso(birthdayIn(b, 2027))).toBe("2027-02-28");
    // 2028: a Tuesday, the day itself
    expect(birthdayWindow(b, 2028, working)).toEqual({ first: d("2028-02-29"), last: d("2028-02-29") });
    // 2030: Thursday 28 February and Friday 1 March, both on offer
    const w = birthdayWindow(b, 2030, working);
    expect([iso(w.first!), iso((w as { last: number }).last)]).toEqual(["2030-02-28", "2030-03-01"]);
  });

  it("never loses birthday leave to a weekend: the working day on either side, for the plan to choose", () => {
    const working = (day: number) => weekday(day) !== 0 && weekday(day) !== 6;
    const b: BirthdayConfig = { month: 3, day: 6, policy: "day" }; // Saturday 6 March 2027
    const w = birthdayWindow(b, 2027, working);
    expect([iso(w.first!), iso((w as { last: number }).last)]).toEqual(["2027-03-05", "2027-03-08"]);
    // a working day is just itself
    expect(birthdayWindow({ ...b, day: 4 }, 2027, working)).toEqual({ first: d("2027-03-04"), last: d("2027-03-04") });
    const week = birthdayWindow({ ...b, policy: "week" }, 2027, working);
    expect([iso(week.first!), iso((week as { last: number }).last)]).toEqual(["2027-03-01", "2027-03-07"]);
  });

  it("reads birthdays saved with the old fallback and leap answers, and drops them", () => {
    const arsenal = cleanArsenal({ leave: { birthday: { on: true, credits: 1 } }, birthday: { month: 3, day: 6, policy: "day", fallback: "none", leap: "mar1" } });
    expect(arsenal.birthday).toEqual({ month: 3, day: 6, policy: "day" });
  });

  it("puts a weekend birthday where it joins a weekend: Friday before a Saturday birthday", () => {
    const arsenal = cleanArsenal({ leave: { vacation: { on: true, credits: 0 }, birthday: { on: true, credits: 1 } }, birthday: { month: 3, day: 6, policy: "day" } });
    const working = (day: number) => weekday(day) !== 0 && weekday(day) !== 6;
    const { pools } = poolsFor(arsenal, d("2027-03-01"), d("2027-03-31"), working);
    const birthday = pools.find((p) => p.category === "birthday")!;
    expect([iso(birthday.first), iso(birthday.last)]).toEqual(["2027-03-05", "2027-03-08"]);
  });

  it("gives one birthday credit per year, so a plan across two years can use two and never two in one", () => {
    const arsenal = cleanArsenal({ leave: { vacation: { on: true, credits: 0 }, birthday: { on: true, credits: 1 } }, birthday: { month: 12, day: 21, policy: "day" } });
    const working = (day: number) => weekday(day) !== 0 && weekday(day) !== 6;
    const { pools } = poolsFor(arsenal, d("2026-12-15"), d("2027-12-31"), working);
    const birthday = pools.filter((p) => p.category === "birthday");
    expect(birthday.map((p) => [p.year, p.count, iso(p.first)])).toEqual([
      [2026, 1, "2026-12-21"],
      [2027, 1, "2027-12-21"],
    ]);
  });
});

describe("balances", () => {
  it("plans nothing with no credits, and never divides by zero", () => {
    const { plan } = planOn([], "2027-03-01", "2027-03-31", [vac(0, d("2027-03-01"), d("2027-03-31"))], "witness");
    expect(plan.credits).toBe(0);
    expect(plan.ratio).toBeNull();
    for (const s of STRATEGIES) {
      const p = planOn([], "2027-03-01", "2027-03-31", [vac(0, d("2027-03-01"), d("2027-03-31"))], s.id).plan;
      expect(Number.isFinite(p.days)).toBe(true);
    }
  });

  it("keeps reserved credits out of the plan", () => {
    const arsenal = cleanArsenal({ leave: { vacation: { on: true, credits: 5, reserved: 3 } } });
    const { pools } = poolsFor(arsenal, d("2027-03-01"), d("2027-03-31"), () => true);
    expect(pools.find((p) => p.primary)?.count).toBe(2);
  });

  it("copes with more credits than there are working days", () => {
    const { plan } = planOn([], "2027-03-01", "2027-03-07", [vac(20, d("2027-03-01"), d("2027-03-07"))], "annual");
    expect(plan.credits).toBe(5);
    expect(plan.days).toBe(7);
  });

  it("never plans with nothing eligible", () => {
    const pools: Pool[] = [vac(0, d("2027-03-01"), d("2027-03-31")), { category: "birthday", count: 1, first: d("2027-03-06"), last: d("2027-03-07"), conditional: false }];
    const { plan } = planOn([], "2027-03-01", "2027-03-31", pools, "annual", 0);
    expect(plan.credits).toBe(0);
  });

  it("reads whole credits without rounding quietly", () => {
    expect(wholeCredits("7.5")).toMatchObject({ value: 7 });
    expect(wholeCredits("7.5").note).toMatch(/Half days/);
    expect(wholeCredits("-3")).toMatchObject({ value: 0 });
    expect(wholeCredits("999").value).toBe(60);
    expect(wholeCredits("lots").value).toBe(0);
  });

  it("migrates what older visits stored and survives garbage", () => {
    expect(cleanArsenal(undefined, 12).leave.vacation.credits).toBe(12);
    expect(cleanArsenal("nope").leave.vacation.credits).toBe(5);
    const odd = cleanArsenal({ leave: { vacation: { credits: -4 }, sick: { on: true, credits: 1.5 } }, birthday: { month: 13, day: 40 } });
    expect(odd.leave.vacation.credits).toBe(5);
    expect(odd.leave.sick.credits).toBe(0);
    expect(odd.birthday).toBeNull();
    expect(cleanArsenal({ birthday: { month: 2, day: 29 } }).birthday?.day).toBe(29);
  });
});

/* ------------------------------------------------ exhaustive reference */

interface Reference {
  witness: [number, number];
  return: [number, number, number, number];
  annual: [number, number];
  intermittent: [number, number, number];
  fourday: [number, number];
}

/** Can these pools cover exactly these days? EDF on the pools themselves. */
function feasible(pools: readonly Pool[], days: readonly number[]): boolean {
  const left = pools.map((p) => p.count);
  for (const day of days) {
    let best = -1;
    pools.forEach((p, i) => {
      if (left[i] > 0 && day >= p.first && day <= p.last && (best < 0 || p.last < pools[best].last)) best = i;
    });
    if (best < 0) return false;
    left[best]--;
  }
  return true;
}

const month = (day: number) => fromDay(day).slice(0, 7);

/** Every feasible set of at most `most` leave days, scored by each strategy's definition, straight from the dates. */
function reference(days: DayInfo[], from: number, to: number, pools: Pool[], workdays: readonly number[], most = Infinity): Reference {
  const filable = days.filter((x) => !x.off && !x.blocked && x.day >= from && x.day <= to).map((x) => x.day);
  const best: Reference = { witness: [0, 0], return: [0, 1, 0, 0], annual: [0, 0], intermittent: [0, 0, 0], fourday: [0, 0] };
  const better = (a: number[], b: number[]) => {
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] > b[i];
    return false;
  };
  const st = { days, from, to, rules: { workdays, holidays: [] } };
  for (let mask = 0; mask < 1 << filable.length; mask++) {
    const leave = filable.filter((_, i) => mask & (1 << i));
    if (leave.length > most || !feasible(pools, leave)) continue;
    const set = new Set(leave);
    const runs = breaksOf(days, set, from, to, true);
    const paid = runs.filter((b) => b.leave.length > 0);
    const long = runs.filter((b) => b.full >= LONG);
    const n = leave.length;
    const longest = paid.reduce((m, b) => Math.max(m, b.length), 0);
    if (n > 0 && better([longest, -n], [best.witness[0], -best.witness[1]])) best.witness = [longest, n];
    const paidDays = paid.reduce((s, b) => s + b.length, 0);
    if (n > 0) {
      const [num, den, bd, bn] = best.return;
      const cmp = paidDays * den - num * n;
      if (best.return[3] === 0 || cmp > 0 || (cmp === 0 && better([paidDays, -n], [bd, -bn]))) best.return = [paidDays, n, paidDays, n];
    }
    const annual = long.reduce((s, b) => s + b.length, 0);
    if (better([annual, -n], [best.annual[0], -best.annual[1]])) best.annual = [annual, n];
    const months = new Set(long.map((b) => month(b.start))).size;
    if (better([months, annual, -n], [best.intermittent[0], best.intermittent[1], -best.intermittent[2]])) best.intermittent = [months, annual, n];
    const weeks = weeksOf(st, set).filter((w) => w.short).length;
    if (better([weeks, -n], [best.fourday[0], -best.fourday[1]])) best.fourday = [weeks, n];
  }
  return best;
}

function randomCase(seed: number) {
  const r = rng(seed);
  const from = dayOf(2027, 3, 1) + Math.floor(r() * 7);
  const to = from + 13 + Math.floor(r() * 6);
  const holidays: Holiday[] = [];
  for (let day = from - 3; day <= to + 3; day++) if (r() < 0.12) holidays.push(hol(fromDay(day), r() < 0.15 ? "special-working" : "regular"));
  const blocked: number[] = [];
  for (let day = from; day <= to; day++) if (r() < 0.06) blocked.push(day);
  const pools: Pool[] = [vac(Math.floor(r() * 4), from, to)];
  if (r() < 0.6) {
    const a = from + Math.floor(r() * 12);
    pools.push({ category: "birthday", count: 1, first: a, last: a + Math.floor(r() * 5), conditional: false });
  }
  if (r() < 0.5) pools.push({ category: "compensatory", count: 1 + Math.floor(r() * 2), first: from, last: from + 4 + Math.floor(r() * 8), conditional: false });
  const workdays = r() < 0.2 ? [1, 2, 3, 4, 5, 6] : [...MON_TO_FRI];
  return { from, to, holidays, blocked, pools, workdays };
}

describe("against an exhaustive search", () => {
  // every small calendar twice: with all of its credits, and with a limit on how many may be spent whoever pays for them
  const cases = Array.from({ length: 16 }, (_, i) => i + 1).flatMap((seed) => [
    { seed, most: Infinity, name: `agrees on every strategy for small calendar #${seed}` },
    { seed, most: seed % 4, name: `spends at most ${seed % 4} in all, and spends them best, for small calendar #${seed}` },
  ]);
  for (const { seed, most, name } of cases) {
    it(name, () => {
      const c = randomCase(seed);
      const rules: CalendarRules = { workdays: c.workdays, holidays: c.holidays, blocked: c.blocked };
      const primary = c.pools[0].count;
      const st = setup(rules, c.from, c.to, c.pools, primary);
      const ref = reference(st.days, c.from, c.to, c.pools, c.workdays, most);
      const plan = (id: StrategyId) => solve(st, id, primary, most);
      const w = plan("witness");
      expect([w.breaks.reduce((m, b) => Math.max(m, b.length), 0), w.credits]).toEqual(ref.witness);
      const ret = plan("return");
      if (ref.return[3] === 0) expect(ret.credits).toBe(0);
      else expect([ret.paid.days, ret.credits]).toEqual([ref.return[2], ref.return[3]]);
      const a = plan("annual");
      expect([a.days, a.credits]).toEqual(ref.annual);
      const im = plan("intermittent");
      expect([new Set(im.breaks.filter((b) => b.full >= LONG).map((b) => month(b.start))).size, im.days, im.credits]).toEqual(ref.intermittent);
      const fd = plan("fourday");
      expect([fd.weeks.total, fd.credits]).toEqual(ref.fourday);
      for (const p of [w, ret, a, im, fd]) {
        expect(feasible(c.pools, p.leave.map((l) => l.day))).toBe(true);
        expect(p.credits).toBeLessThanOrEqual(most);
      }
    });
  }
});

/* --------------------------------------------------------- invariants */

const PH: CalendarRules = { workdays: MON_TO_FRI, holidays: HOLIDAYS };

function realSetup(credits = 15, extra: Pool[] = []) {
  const from = d("2026-12-15");
  const to = d("2027-12-31");
  return setup(PH, from, to, [vac(credits, from, to), ...extra], Math.max(credits, 15));
}

describe("invariants on the real calendar", () => {
  const extra: Pool[] = [
    { category: "birthday", count: 1, first: d("2027-06-01"), last: d("2027-06-30"), conditional: false, year: 2027 },
    { category: "wellness", count: 2, first: d("2026-12-15"), last: d("2027-12-31"), conditional: false },
    { category: "compensatory", count: 1, first: d("2026-12-15"), last: d("2027-01-31"), conditional: false },
  ];
  const st = realSetup(15, extra);

  for (const s of STRATEGIES) {
    it(`${s.name}: valid dates, no date twice, contiguous breaks, totals that reconcile`, () => {
      const plan = solve(st, s.id, 15);
      const days = new Map(st.days.map((x) => [x.day, x]));
      const seen = new Set<number>();
      for (const l of plan.leave) {
        const info = days.get(l.day)!;
        expect(info.off).toBe(false);
        expect(l.day >= st.from && l.day <= st.to).toBe(true);
        expect(seen.has(l.day)).toBe(false);
        seen.add(l.day);
      }
      const byKind = Object.values(plan.byCategory).reduce((a, b) => a + (b ?? 0), 0);
      expect(byKind).toBe(plan.credits);
      expect((plan.byCategory.birthday ?? 0) <= 1).toBe(true);
      for (const l of plan.leave.filter((x) => x.category === "birthday")) expect(fromDay(l.day).slice(0, 7)).toBe("2027-06");
      for (const l of plan.leave.filter((x) => x.category === "compensatory")) expect(l.day <= d("2027-01-31")).toBe(true);
      const dates = new Set<number>();
      let total = 0;
      for (const b of plan.breaks) {
        for (let day = b.start; day <= b.end; day++) {
          expect(dates.has(day)).toBe(false);
          dates.add(day);
          expect(days.get(day)!.off || seen.has(day)).toBe(true);
        }
        total += b.length;
        expect(b.length).toBe(b.end - b.start + 1);
      }
      expect(total).toBe(plan.days);
      expect(plan.breaks.flatMap((b) => b.leave).length).toBe(plan.credits);
    });
  }

  it("gives the same plan every time", () => {
    const again = realSetup(15, extra);
    for (const s of STRATEGIES) expect(solve(again, s.id, 15).leave).toEqual(solve(st, s.id, 15).leave);
  });

  it("never gets worse with more credits when the old plan is still possible", () => {
    const annual = curve(st, "annual");
    const witness = curve(st, "witness");
    for (let k = 1; k < annual.length; k++) {
      expect(annual[k].days).toBeGreaterThanOrEqual(annual[k - 1].days);
      expect(witness[k].days).toBeGreaterThanOrEqual(witness[k - 1].days);
    }
  });

  it("never gets worse when a restriction is lifted", () => {
    const narrow = setup(PH, st.from, st.to, [vac(5, st.from, d("2027-03-31"))], 5);
    const wide = setup(PH, st.from, st.to, [vac(5, st.from, st.to)], 5);
    for (const id of ["annual", "witness", "intermittent", "fourday"] as StrategyId[]) {
      const a = solve(narrow, id, 5);
      const b = solve(wide, id, 5);
      if (id === "fourday") expect(b.weeks.total).toBeGreaterThanOrEqual(a.weeks.total);
      else if (id === "witness") expect(b.days).toBeGreaterThanOrEqual(a.days);
      else expect(b.days).toBeGreaterThanOrEqual(a.days);
    }
  });

  it("finds the best return between Christmas and New Year: one credit, six days", () => {
    // Tue 29 Dec 2026 joins Rizal Day, the last day of the year, New Year's Day and a weekend
    const plan = solve(realSetup(2), "return", 2);
    expect(plan.leave.map((l) => iso(l.day))).toEqual(["2026-12-29"]);
    expect(plan.ratio).toEqual({ num: 6, den: 1 });
    // and the longest break for the same two credits is the whole bridge
    expect(solve(realSetup(2), "witness", 2).days).toBe(11);
  });

  it("doesn't pad a free long weekend to look efficient", () => {
    // one credit: a new long weekend is worth more days away than a fourth day on an existing one
    const one = solve(realSetup(1), "annual", 1);
    const zero = solve(realSetup(1), "annual", 0);
    expect(one.days - zero.days).toBeGreaterThanOrEqual(3);
  });

  it("spreads equally good long weekends across the year instead of front-loading them", () => {
    const plain = realSetup(15);
    const plan = solve(plain, "annual", 15);
    const months = new Set(plan.breaks.filter((b) => b.full >= LONG).map((b) => fromDay(b.start).slice(0, 7)));
    expect(months.size).toBeGreaterThanOrEqual(12);
    expect(drought(plain, plan)).toBeLessThan(60);
  });

  it("never spends credits on a week that is already short", () => {
    const plan = solve(st, "fourday", 15);
    const base = new Set(weeksOf(st).filter((w) => w.short).map((w) => w.start));
    for (const l of plan.leave) {
      const monday = l.day - ((weekday(l.day) + 6) % 7);
      expect(base.has(monday)).toBe(false);
    }
    expect(plan.weeks.total - plan.weeks.base).toBe(plan.credits);
  });
});

describe("pools from the arsenal", () => {
  const withSick = () => {
    const arsenal = defaultArsenal(15);
    arsenal.leave.wellness = { ...arsenal.leave.wellness, on: true, credits: 2 };
    arsenal.leave.sick = { ...arsenal.leave.sick, on: true, credits: 10 };
    arsenal.leave.emergency = { ...arsenal.leave.emergency, on: true, credits: 5 };
    return arsenal;
  };
  const caps = (preset: Preset) => {
    const { pools } = poolsFor(withSick(), d("2027-01-01"), d("2027-12-31"), () => true, preset);
    return Object.fromEntries(pools.map((p) => [p.category, [p.count, p.total]]));
  };

  it("lets each preset plan a share of sick and emergency leave, rounded down, and never more than exists", () => {
    expect(caps("model")).toEqual({ vacation: [15, 15], wellness: [2, 2], sick: [0, 10], emergency: [0, 5] });
    expect(caps("strategic")).toEqual({ vacation: [15, 15], wellness: [2, 2], sick: [3, 10], emergency: [0, 5] });
    expect(caps("boss")).toEqual({ vacation: [15, 15], wellness: [2, 2], sick: [7, 10], emergency: [2, 5] });
  });

  it("uses the visitor's own numbers when Custom, and a preset written out changes nothing", () => {
    const arsenal = withSick();
    arsenal.leave.sick.reserved = 6;
    arsenal.leave.vacation.reserved = 3;
    const { pools } = poolsFor(arsenal, d("2027-01-01"), d("2027-12-31"), () => true, "custom");
    expect(pools.find((p) => p.category === "sick")!.count).toBe(4);
    expect(pools.find((p) => p.category === "vacation")!.count).toBe(12);
    for (const preset of ["model", "strategic", "boss"] as const) {
      const written = withPreset(withSick(), preset);
      expect(caps(preset)).toEqual(Object.fromEntries(poolsFor(written, d("2027-01-01"), d("2027-12-31"), () => true, "custom").pools.map((p) => [p.category, [p.count, p.total]])));
    }
  });

  it("keeps sick leave that shares vacation leave's balance out of the pools", () => {
    const arsenal = withSick();
    arsenal.leave.sick.shared = true;
    const out = poolsFor(arsenal, d("2027-01-01"), d("2027-12-31"), () => true, "boss");
    expect(out.pools.some((p) => p.category === "sick")).toBe(false);
    expect(out.shared).toEqual(["sick"]);
  });

  it("turns leave an older visit marked 'only when something happens' into leave kept back", () => {
    const raw = { leave: { vacation: { on: true, credits: 5 }, wellness: { on: true, credits: 3, conditional: true } } };
    expect(cleanArsenal(raw).leave.wellness).toMatchObject({ on: true, credits: 3, reserved: 3 });
  });

  it("adds a year's renewal only from its 1 January", () => {
    const arsenal = defaultArsenal(5);
    arsenal.leave.vacation.renews = 15;
    const { pools } = poolsFor(arsenal, d("2026-12-15"), d("2027-12-31"), () => true);
    const renewal = pools.find((p) => p.year === 2027)!;
    expect([iso(renewal.first), renewal.count]).toEqual(["2027-01-01", 15]);
  });

  it("counts the renewal of a plan that starts on 1 January, so planning next year in December keeps its new credits", () => {
    const arsenal = defaultArsenal(5);
    arsenal.leave.vacation.renews = 15;
    arsenal.leave.vacation.expires = "2026-12-31";
    // /escape 2027, asked in December 2026: this year's balance has lapsed by then, next year's grant hasn't
    const { pools, notes } = poolsFor(arsenal, d("2027-01-01"), d("2027-12-31"), () => true);
    expect(pools.filter((p) => p.category === "vacation" && p.count > 0).map((p) => [p.year, iso(p.first), p.count])).toEqual([[2027, "2027-01-01", 15]]);
    expect(notes.map((n) => n.text)).toEqual(["expires before the plan starts"]);
    // the next 12 months from mid-December count the same grant
    const across = poolsFor(arsenal, d("2026-12-18"), d("2027-12-17"), () => true).pools.find((p) => p.year === 2027)!;
    expect([iso(across.first), across.count]).toEqual(["2027-01-01", 15]);
  });

  it("gives a plan that starts on 1 January that year's birthday leave, whatever this year's balance says", () => {
    const arsenal = cleanArsenal({ leave: { vacation: { on: true, credits: 0 }, birthday: { on: true, credits: 0 } }, birthday: { month: 3, day: 9, policy: "day" } });
    expect(poolsFor(arsenal, d("2027-01-01"), d("2027-12-31"), () => true).pools.filter((p) => p.category === "birthday").map((p) => [p.year, p.count])).toEqual([[2027, 1]]);
    // a plan that starts during the year still trusts the balance: this year's may be used already
    expect(poolsFor(arsenal, d("2027-02-01"), d("2027-12-31"), () => true).pools.some((p) => p.category === "birthday")).toBe(false);
  });
});

/* ------------------------------------------------------------- weather */

import { betterWindows, fairOf, planOf, tradeOffs, type WeatherInput } from "./optimize";
import { isFair, MAX_SCORE, RANK, SCORE, type Level } from "./weather/suitability";

const LEVELS: Level[] = ["excellent", "favorable", "mixed", "unfavorable", "poor", "unknown"];

function weatherFor(seed: number, from: number, to: number): WeatherInput & { table: Map<number, Level> } {
  const r = rng(seed * 7919);
  const table = new Map<number, Level>();
  for (let d = from - 60; d <= to + 60; d++) table.set(d, LEVELS[Math.floor(r() * LEVELS.length)]);
  return { id: `w${seed}`, levelOf: (day) => table.get(day) ?? "unknown", table };
}

const scoreOf = (w: WeatherInput, breaks: { start: number; end: number }[]) => breaks.reduce((s, b) => { for (let d = b.start; d <= b.end; d++) s += SCORE[w.levelOf(d)]; return s; }, 0);
const fairDays = (w: WeatherInput, breaks: { start: number; end: number }[]) => breaks.reduce((s, b) => { for (let d = b.start; d <= b.end; d++) s += isFair(w.levelOf(d)) ? 1 : 0; return s; }, 0);

describe("weather in the optimizer", () => {
  for (let seed = 1; seed <= 10; seed++) {
    it(`never trades a day or a credit for weather, and breaks ties the way an exhaustive search does (#${seed})`, () => {
      const c = randomCase(seed);
      const rules: CalendarRules = { workdays: c.workdays, holidays: c.holidays, blocked: c.blocked };
      const k = c.pools[0].count;
      const weather = weatherFor(seed, c.from, c.to);
      const plain = setup(rules, c.from, c.to, c.pools, k);
      const sunny = setup(rules, c.from, c.to, c.pools, k, weather);
      // each strategy's own objective, unchanged by the weather
      const objective = (id: StrategyId, p: Plan) =>
        id === "witness" ? [p.breaks.reduce((m, x) => Math.max(m, x.length), 0), p.credits]
        : id === "return" ? [p.paid.days, p.credits]
        : id === "intermittent" ? [new Set(p.breaks.filter((x) => x.full >= LONG).map((x) => month(x.start))).size, p.days, p.credits]
        : id === "fourday" ? [p.weeks.total, p.credits]
        : [p.days, p.credits];
      for (const s of STRATEGIES.filter((x) => !x.weather)) {
        const a = solve(plain, s.id, k);
        const b = solve(sunny, s.id, k);
        expect(objective(s.id, b), s.id).toEqual(objective(s.id, a));
        expect(feasible(c.pools, b.leave.map((l) => l.day)), s.id).toBe(true);
      }
      // the reference: among plans with the most days for the fewest credits, the best seasonal score
      const filable = sunny.days.filter((x) => !x.off && !x.blocked && x.day >= c.from && x.day <= c.to).map((x) => x.day);
      let best = [-1, 0, -1];
      let fug = [-1, -1, 0, -1];
      for (let mask = 0; mask < 1 << filable.length; mask++) {
        const leave = filable.filter((_, i) => mask & (1 << i));
        if (!feasible(c.pools, leave)) continue;
        const long = breaksOf(sunny.days, new Set(leave), c.from, c.to, true).filter((b) => b.full >= LONG);
        const days = long.reduce((s, b) => s + b.length, 0);
        const cand = [days, -leave.length, scoreOf(weather, long)];
        if (cand[0] > best[0] || (cand[0] === best[0] && (cand[1] > best[1] || (cand[1] === best[1] && cand[2] > best[2])))) best = cand;
        const f = [fairDays(weather, long), days, -leave.length, scoreOf(weather, long)];
        for (let i = 0; i < f.length; i++) {
          if (f[i] === fug[i]) continue;
          if (f[i] > fug[i]) fug = f;
          break;
        }
      }
      const annual = solve(sunny, "annual", k);
      expect([annual.days, -annual.credits, scoreOf(weather, annual.breaks)]).toEqual(best);
      const fugitive = solve(sunny, "fugitive", k);
      // Excellent outweighs Favorable below the Fugitive's own keys
      expect([fugitive.fair, fugitive.days, -fugitive.credits, scoreOf(weather, fugitive.breaks.filter((b) => b.full >= LONG))]).toEqual(fug);
      expect(feasible(c.pools, fugitive.leave.map((l) => l.day))).toBe(true);
    });
  }

  it("packs the weather score below everything else even at its largest", () => {
    // a whole plan's weather is at most 451 days × MAX_SCORE: it must stay under the packing factor
    expect(451 * MAX_SCORE).toBeLessThan(4096);
    expect(SCORE.excellent).toBeGreaterThan(SCORE.favorable);
  });

  it("changes nothing at all when the weather is the same every day", () => {
    const from = d("2026-12-15");
    const to = d("2027-12-31");
    const flat = setup(PH, from, to, [vac(15, from, to)], 15, { id: "flat", levelOf: () => "mixed" });
    const none = setup(PH, from, to, [vac(15, from, to)], 15);
    for (const s of STRATEGIES.filter((x) => !x.weather)) expect(solve(flat, s.id, 15).leave, s.id).toEqual(solve(none, s.id, 15).leave);
  });

  it("is the Annual Vanishing when there is no weather to be fair about", () => {
    const st = realSetup(10);
    expect(solve(st, "fugitive", 10).leave).toEqual(solve(st, "annual", 10).leave);
    expect(tradeOffs(st, 10)).toEqual([]);
  });

  const from = d("2026-12-15");
  const to = d("2027-12-31");
  // June to September is a washout, December to April is fine
  const season: WeatherInput = { id: "season", levelOf: (day) => { const m = Number(fromDay(day).slice(5, 7)); return m >= 6 && m <= 9 ? "poor" : m >= 12 || m <= 4 ? "favorable" : "mixed"; } };

  it("offers Pareto alternatives between days away and days in fair weather, each with its two real numbers", () => {
    const st = setup(PH, from, to, [vac(15, from, to)], 15, season);
    const options = tradeOffs(st, 15);
    expect(options.length).toBeGreaterThanOrEqual(2);
    const calendar = options.find((o) => o.id === "calendar")!.plan;
    const weather = options.find((o) => o.id === "weather")!.plan;
    expect(calendar.days).toBeGreaterThanOrEqual(weather.days);
    expect(weather.fair!).toBeGreaterThanOrEqual(calendar.fair!);
    for (const o of options) {
      expect(o.plan.credits).toBeLessThanOrEqual(15);
      expect(o.plan.fair).toBe(o.plan.breaks.reduce((s, b) => s + fairOf(st, b.start, b.end), 0));
      // nothing dominates another
      for (const p of options) if (p !== o) expect(p.plan.days > o.plan.days && p.plan.fair! > o.plan.fair!).toBe(false);
    }
  });

  it("finds better windows that keep the leave budget and revalidate the whole plan", () => {
    const st = setup(PH, from, to, [vac(15, from, to)], 15, season);
    // a plan made without weather, which happily files leave in the washout
    const plan = solve(setup(PH, from, to, [vac(15, from, to)], 15), "annual", 15);
    const bad = plan.breaks.find((b) => b.leave.length > 0 && season.levelOf(b.start) === "poor")!;
    expect(bad).toBeDefined();
    const levelOf = (w: { start: number; end: number }) => { let worst: Level = "favorable"; for (let x = w.start; x <= w.end; x++) { const l = season.levelOf(x); if (RANK[l] < RANK[worst]) worst = l; } return worst; };
    const alternatives = betterWindows(st, plan, 15, bad, levelOf, (l) => RANK[l]);
    expect(alternatives.length).toBeGreaterThan(0);
    expect(alternatives.length).toBeLessThanOrEqual(3);
    for (const a of alternatives) {
      expect(RANK[a.level]).toBeGreaterThan(RANK[levelOf(bad)]);
      expect(a.plan.credits).toBeLessThanOrEqual(plan.credits);
      expect(a.w.length).toBeGreaterThanOrEqual(bad.length - 1);
      const days = a.plan.leave.map((l) => l.day);
      expect(new Set(days).size).toBe(days.length);
      for (const day of days) expect(st.days.find((x) => x.day === day)!.off).toBe(false);
      expect(days.some((x) => x >= bad.start && x <= bad.end)).toBe(false);
      // the rest of the plan is untouched, and no alternative leans on a break the plan already has
      for (const l of plan.leave) if (l.day < bad.start || l.day > bad.end) expect(days).toContain(l.day);
      for (const b of plan.breaks) if (b !== bad) expect(a.w.start > b.end + 1 || a.w.end < b.start - 1).toBe(true);
    }
    for (let i = 0; i < alternatives.length; i++) for (let j = i + 1; j < alternatives.length; j++) expect(Math.abs(alternatives[i].w.start - alternatives[j].w.start)).toBeGreaterThanOrEqual(14);
  });

  it("refuses a hand-made plan the credits can't cover or that files leave on a day off", () => {
    const st = setup(PH, from, to, [vac(2, from, to)], 2);
    expect(planOf(st, "annual", 2, [d("2027-01-04"), d("2027-01-05"), d("2027-01-06")])).toBeNull();
    expect(planOf(st, "annual", 2, [d("2027-01-02")])).toBeNull(); // a Saturday
    expect(planOf(st, "annual", 2, [d("2027-01-04")])?.credits).toBe(1);
  });
});

describe("spreading equally good plans", () => {
  const from = d("2026-12-15");
  const to = d("2027-12-14");
  const st = setup(PH, from, to, [vac(15, from, to)], 15);
  const longest = (plan: Plan) => {
    const long = breaksOf(st.days, new Set(plan.leave.map((l) => l.day)), from, to, true).filter((b) => b.full >= LONG);
    let at = from;
    let max = 0;
    for (const b of long) {
      max = Math.max(max, b.start - at);
      at = b.end + 1;
    }
    return Math.max(max, to - at + 1);
  };

  it("keeps every exact objective and shortens the longest stretch without a break", () => {
    const plan = solve(st, "annual", 15);
    expect([plan.days, plan.credits, plan.breaks.length]).toEqual([69, 15, 21]);
    expect(longest(plan)).toBeLessThanOrEqual(30);
    // never more than two credits in any one month
    const perMonth = new Map<string, number>();
    for (const l of plan.leave) perMonth.set(fromDay(l.day).slice(0, 7), (perMonth.get(fromDay(l.day).slice(0, 7)) ?? 0) + 1);
    expect(Math.max(...perMonth.values())).toBeLessThanOrEqual(2);
  });

  it("spreads small budgets too, and stays deterministic", () => {
    for (const k of [3, 5, 10]) {
      const a = solve(setup(PH, from, to, [vac(15, from, to)], 15), "annual", k);
      expect(a.leave).toEqual(solve(st, "annual", k).leave);
      expect(new Set(a.leave.map((l) => fromDay(l.day).slice(0, 7))).size).toBeGreaterThanOrEqual(k - 1);
    }
  });
});

describe("sick leave across the year", () => {
  const sick = (count: number, from: number, to: number): Pool => ({ category: "sick", count, first: from, last: to, conditional: false });
  const year = holidaysIn(2027);

  it("spreads sick days across the plan instead of leaving them for its end", () => {
    const from = d("2027-01-01");
    const to = d("2027-12-31");
    const { plan } = planOn(year, "2027-01-01", "2027-12-31", [vac(10, from, to), sick(4, from, to)], "annual");
    const days = plan.leave.filter((l) => l.category === "sick").map((l) => l.day);
    expect(days).toHaveLength(4);
    const quarters = new Set(days.map((day) => Math.floor((Number(iso(day).slice(5, 7)) - 1) / 3)));
    expect(quarters.size).toBeGreaterThanOrEqual(3);
    // the same dates as before: only the labels moved
    const plain = planOn(year, "2027-01-01", "2027-12-31", [vac(14, from, to)], "annual").plan;
    expect(plan.leave.map((l) => l.day)).toEqual(plain.leave.map((l) => l.day));
  });

  it("takes whole short absences first, and leans on the likely days", async () => {
    const { scatter } = await import("./optimize");
    const together = (a: number, b: number) => b - a === 1;
    // a run of three, three single days
    const days = [10, 11, 12, 40, 70, 100];
    expect(scatter(days, 2, 0, 120, together)).toEqual([40, 70]);
    expect(scatter(days, 2, 0, 120, together, new Set([100]))).toContain(100);
    expect(scatter(days, 5, 0, 120, together)).toHaveLength(5);
  });
});
