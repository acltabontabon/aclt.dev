import { describe, expect, it } from "vitest";
import type { Holiday } from "../holidays/data";
import { fromDay, toDay, weekday } from "../lib/days";
import { arrange, groundFor } from "./around";
import { APPETITE, chances, restContext, verify, type Chance, type ChanceInput } from "./chances";
import { apply, fromStored, NO_EDITS, toStored, type Edits } from "./edits";
import { cleanArsenal, type Category, type Pool, type Preset } from "./leave";
import { setup, type LeaveDay, type StrategyId } from "./optimize";
import { lossOf } from "./playground";
import { MON_TO_FRI, type CalendarRules } from "./plan";
import { awayOf } from "./tally";
import type { Forecast } from "./weather/forecast";
import { dayView } from "./weather/model";
import type { Activity, DayWeather } from "./weather/suitability";

/* ------------------------------------------------------------ fixtures */

const d = (iso: string) => toDay(iso);
const hol = (date: string, local?: string): Holiday => ({ date, name: local ? `Founding of ${local}` : `Holiday ${date}`, type: local ? "special" : "regular", status: "confirmed", source: "test", ...(local ? { local } : {}) }) as Holiday;

/** A cool, gently rainy, grey day. */
const drizzle = (day: number): DayWeather => ({ day, rain: 6, rainHours: 6, tmax: 23, feelsMax: 24, sun: 1, gusts: 18, code: 61 });
/** A sunny, dry, warm, calm day. */
const sunny = (day: number): DayWeather => ({ day, rain: 0, rainHours: 0, tmax: 30, feelsMax: 32, sun: 9, gusts: 20, code: 1 });
const storm = (day: number): DayWeather => ({ ...drizzle(day), code: 95 });

interface World {
  today: string;
  pools: Pool[];
  k: number;
  activity: Activity;
  weather: (day: number) => DayWeather;
  holidays?: Holiday[];
  workdays?: readonly number[];
  preset?: Preset;
  edits?: Edits;
  recovery?: boolean;
  fresh?: boolean;
  strategy?: StrategyId;
  dest?: string;
  to?: string;
}

function world(w: World) {
  const today = d(w.today);
  const from = today;
  const to = w.to ? d(w.to) : d("2027-12-31");
  const rules: CalendarRules = { workdays: w.workdays ?? MON_TO_FRI, holidays: w.holidays ?? [] };
  const st = setup(rules, from, to, w.pools, w.k);
  const edits = w.edits ?? NO_EDITS;
  const strategy = w.strategy ?? "annual";
  const run = (e: Edits) => {
    const ground = groundFor(st, w.pools, [], w.k, e.pins, e.guards, undefined, e.capped);
    return { ground, a: arrange(st, ground, strategy, w.k, e.held) };
  };
  const { ground, a } = run(edits);
  const forecast: Forecast = { key: "test", at: 0, days: Array.from({ length: 16 }, (_, i) => w.weather(today + i)) };
  const input: ChanceInput = {
    st,
    ground,
    leave: new Map(a.plan.leave.map((l) => [l.day, l.category])),
    auto: a.auto,
    pins: new Set(edits.pins.keys()),
    guards: edits.guards,
    today,
    view: (day) => dayView(w.dest ?? "manila", w.activity, day, today, forecast),
    fresh: w.fresh ?? true,
    activity: w.activity,
    preset: w.preset ?? "strategic",
    recovery: w.recovery ?? false,
  };
  const result = chances(input);
  /** Commit a suggestion the way the page does: apply → groundFor → arrange. */
  const accept = (c: Chance, e: Edits = edits) => apply(e, { type: "accept", take: c.take, release: c.release.map((r) => r.day), auto: a.auto.map((l) => l.day) });
  const simulate = (take: readonly LeaveDay[], release: readonly number[]) => {
    const next = apply(edits, { type: "accept", take, release, auto: a.auto.map((l) => l.day) });
    const r = run(next);
    return { leave: r.a.plan.leave, gaveWay: r.a.gaveWay, conflicts: r.ground.conflicts.length };
  };
  return { st, ground, a, input, today, result, list: result.list, accept, simulate, run };
}

const vac = (count: number, from: string, to = "2027-12-31", total = count): Pool => ({ category: "vacation", count, total, first: d(from), last: d(to), primary: true });
const kind = (category: Category, count: number, from: string, to = "2027-12-31", total = count): Pool => ({ category, count, total, first: d(from), last: d(to) });
const dates = (c: Chance) => c.take.map((t) => fromDay(t.day));

/** Every suggestion must survive the real commit path, with the numbers it showed. */
function checked(w: ReturnType<typeof world>) {
  for (const c of w.list) expect(verify(c, w.st, w.a.plan.leave, w.simulate), c.id).not.toBeNull();
}

/* ------------------------------------------------------ a rainy Wednesday */

describe("a day on its own, for staying in", () => {
  // Mon 8 March 2027; nothing planned in the next two weeks; Wednesday 10 is grey and drizzling, everything else bright
  const base = (over: Partial<World> = {}) =>
    world({
      today: "2027-03-08",
      pools: [vac(0, "2027-03-08"), kind("wellness", 2, "2027-03-08")],
      k: 0,
      activity: "bedrot",
      weather: (day) => (day === d("2027-03-10") ? drizzle(day) : sunny(day)),
      ...over,
    });

  it("suggests the rainy Wednesday, paid with wellness leave, when it interrupts a long stretch", () => {
    const w = base({ strategy: "government" });
    const c = w.list.find((x) => x.kind === "standalone");
    expect(c).toBeDefined();
    expect(dates(c!)).toEqual(["2027-03-10"]);
    expect(c!.take[0].category).toBe("wellness");
    expect(c!.run.length).toBe(1);
    expect(c!.away).toBe(1);
    expect(c!.credits).toBe(1);
    expect(c!.release).toEqual([]);
    expect(c!.funding).toEqual(["spare"]);
    expect(c!.level).toBe("excellent");
    expect(c!.context!.since).toBeGreaterThanOrEqual(3);
    checked(w);
  });

  it("doesn't suggest the same Wednesday right after a break", () => {
    // a long weekend ending on Monday 8: Wednesday 10 is only one working day later
    const w = base({ strategy: "government", holidays: [hol("2027-03-08")] });
    expect(w.list.some((x) => x.kind === "standalone")).toBe(false);
  });

  it("ranks a day that breaks a long stretch above one that doesn't", () => {
    const w = base({ strategy: "government" });
    // right after a long weekend (Saturday 6 to Monday 8) against the same weekday a week later
    const leave = new Set<number>();
    const st = world({ today: "2027-03-08", pools: [kind("wellness", 2, "2027-03-08")], k: 0, activity: "bedrot", weather: drizzle, strategy: "government", holidays: [hol("2027-03-08")] }).st;
    const early = restContext(st, leave, d("2027-03-10"));
    const later = restContext(st, leave, d("2027-03-17"));
    expect(early.since).toBe(1);
    expect(later.since).toBe(6);
    expect(early.sinceDays).toBe(1);
    void w;
  });

  it("is a model employee's business only when it costs nothing: never a day on its own", () => {
    expect(base({ strategy: "government", preset: "model" }).list.some((x) => x.kind === "standalone")).toBe(false);
  });

  it("uses sick leave only when allowed for recovery days, and never emergency leave", () => {
    const pools = [vac(0, "2027-03-08"), kind("sick", 3, "2027-03-08", "2027-12-31", 10), kind("emergency", 2, "2027-03-08")];
    expect(base({ strategy: "government", pools }).list.some((x) => x.kind === "standalone")).toBe(false);
    const allowed = base({ strategy: "government", pools, recovery: true });
    const c = allowed.list.find((x) => x.kind === "standalone");
    expect(c?.take[0].category).toBe("sick");
    for (const x of allowed.list) for (const t of x.take) expect(t.category).not.toBe("emergency");
    // with no sick leave the preset lets the plan place, nothing: the kept-back ones are never reached
    const none = base({ strategy: "government", pools: [vac(0, "2027-03-08"), kind("sick", 0, "2027-03-08", "2027-12-31", 10)], recovery: true });
    expect(none.list.some((x) => x.kind === "standalone")).toBe(false);
  });

  it("rests only on the forecast itself: no average, no stale copy, no storm", () => {
    // the forecast is missing the rain on that Wednesday: the average must not stand in for it
    expect(base({ strategy: "government", weather: (day) => (day === d("2027-03-10") ? { day, tmax: 23, feelsMax: 24, sun: 1 } : sunny(day)) }).list).toEqual([]);
    expect(base({ strategy: "government", fresh: false }).list).toEqual([]);
    expect(base({ strategy: "government", weather: (day) => (day === d("2027-03-10") ? storm(day) : sunny(day)) }).list).toEqual([]);
  });

  it("never touches a past, blocked or kept-free date", () => {
    const guards = new Set([d("2027-03-10")]);
    const w = base({ strategy: "government", edits: { ...NO_EDITS, guards } });
    expect(w.list.flatMap(dates)).not.toContain("2027-03-10");
    const blocked = world({ today: "2027-03-08", pools: [kind("wellness", 2, "2027-03-08")], k: 0, activity: "bedrot", weather: drizzle, strategy: "government" });
    for (const c of blocked.list) for (const t of c.take) expect(t.day).toBeGreaterThan(blocked.today);
  });
});

/* ------------------------------------------------------ joining days off */

describe("joining days off", () => {
  it("turns a sunny Friday into a long weekend, and says what it adds", () => {
    const w = world({ today: "2027-03-08", pools: [vac(2, "2027-03-08")], k: 2, activity: "beach", weather: sunny, strategy: "government", preset: "boss" });
    const c = w.list.find((x) => x.kind === "extend");
    expect(c).toBeDefined();
    // the dates touch a weekend: the run reaches a Saturday or a Sunday
    expect(Array.from({ length: c!.run.length }, (_, i) => weekday(c!.run.start + i)).some((x) => x === 0 || x === 6)).toBe(true);
    expect(c!.run.length).toBeGreaterThanOrEqual(3);
    expect(c!.away).toBe(c!.run.length);
    expect(c!.reasons).toContain("weekend");
    checked(w);
  });

  it("bridges a national holiday and a local one", () => {
    // Thursday 18 March is a holiday: Friday 19 makes four days
    const national = world({ today: "2027-03-08", pools: [vac(2, "2027-03-08")], k: 2, activity: "beach", weather: sunny, strategy: "government", holidays: [hol("2027-03-18")] });
    const bridge = national.list.find((c) => dates(c).includes("2027-03-19"));
    expect(bridge?.run.length).toBe(4);
    expect(bridge?.reasons).toContain("holiday");
    // a long weekend already counted: only the new days are added
    expect(bridge!.away).toBe(4);
    const local = world({ today: "2027-03-08", pools: [vac(2, "2027-03-08")], k: 2, activity: "beach", weather: sunny, strategy: "government", holidays: [hol("2027-03-18", "Makati")] });
    expect(local.list.find((c) => dates(c).includes("2027-03-19"))?.reasons).toContain("local");
  });

  it("counts a weekend that was already a long one as days already away", () => {
    // Friday 12 is a holiday, so 12–14 is already three days away; Monday 15 adds one
    // only that weekend and the Monday after are sunny (and Thursday has a storm), so Monday is the one to look at
    const weather = (day: number) => (day === d("2027-03-11") ? storm(day) : day >= d("2027-03-12") && day <= d("2027-03-15") ? sunny(day) : drizzle(day));
    const w = world({ today: "2027-03-08", pools: [vac(2, "2027-03-08")], k: 2, activity: "beach", weather, strategy: "government", holidays: [hol("2027-03-12")], preset: "boss" });
    const c = w.list.find((x) => dates(x).includes("2027-03-15"));
    expect(c).toBeDefined();
    expect(c!.run.length).toBe(4);
    expect(c!.away).toBe(1);
  });

  it("works on a six-day week and across the new year", () => {
    const six = world({ today: "2027-03-08", pools: [vac(2, "2027-03-08")], k: 2, activity: "beach", weather: sunny, strategy: "government", workdays: [1, 2, 3, 4, 5, 6], holidays: [hol("2027-03-15")], preset: "boss" });
    for (const c of six.list) expect(c.run.length).toBeGreaterThanOrEqual(c.kind === "extend" ? 3 : 1);
    checked(six);
    const nye = world({
      today: "2027-12-20",
      to: "2028-03-31",
      pools: [vac(2, "2027-12-20", "2027-12-31"), { category: "vacation", count: 3, total: 3, first: d("2028-01-01"), last: d("2028-03-31"), year: 2028 }],
      k: 2,
      activity: "beach",
      weather: sunny,
      strategy: "government",
      holidays: [hol("2027-12-24"), hol("2027-12-25"), hol("2027-12-30"), hol("2027-12-31"), hol("2028-01-01")],
      preset: "boss",
    });
    checked(nye);
    for (const c of nye.list) for (const t of c.take) {
      // a 2028 date never uses a 2027 credit, nor the other way round
      if (t.day >= d("2028-01-01")) expect(nye.ground.pools.some((p) => p.first >= d("2028-01-01") && p.category === t.category)).toBe(true);
    }
  });
});

/* ---------------------------------------------- a fully allocated plan */

describe("a calendar with every credit already placed", () => {
  // five vacation credits for the rest of the year, all placed by the optimizer; Wednesday is perfect for staying in
  const full = (over: Partial<World> = {}) =>
    world({
      today: "2027-03-08",
      pools: [vac(5, "2027-03-08")],
      k: 5,
      activity: "bedrot",
      weather: (day) => (day === d("2027-03-10") ? drizzle(day) : sunny(day)),
      ...over,
    });

  it("is really full: nothing spare", () => {
    const w = full();
    expect(w.a.auto).toHaveLength(5);
  });

  it("still finds the rainy Wednesday, paid by moving the plan's cheapest date, with the whole trade-off", () => {
    const w = full();
    const c = w.list.find((x) => x.kind === "standalone")!;
    expect(c).toBeDefined();
    expect(dates(c)).toEqual(["2027-03-10"]);
    expect(c.release).toHaveLength(1);
    expect(c.credits).toBe(0);
    expect(c.take[0].category).toBe(c.release[0].category);
    // the source is the optimizer's own and the cheapest to give up
    expect(w.a.auto.map((l) => l.day)).toContain(c.release[0].day);
    const leave = new Set(w.a.plan.leave.map((l) => l.day));
    const cheapest = Math.min(...w.a.auto.filter((l) => l.day > w.today).map((l) => lossOf(w.st, leave, l.day).away));
    expect(c.losses[0]).toBe(cheapest);
    // days away: what the move really does to the plan
    const after = new Set(leave);
    after.delete(c.release[0].day);
    after.add(d("2027-03-10"));
    expect(c.away).toBe(awayOf(w.st, after) - awayOf(w.st, leave));
    expect(c.tradeoff?.lost ?? 0).toBe(Math.max(0, -c.away));
    checked(w);
  });

  it("never moves a date the visitor fixed, nor spends a kept-back credit", () => {
    const first = full();
    const fixedAll: Edits = apply(NO_EDITS, { type: "assign", leave: first.a.auto, auto: first.a.auto.map((l) => l.day), capped: true });
    const w = full({ edits: fixedAll });
    expect(w.list.some((c) => c.release.length > 0)).toBe(false);
    // two more credits exist but are kept back: still nothing spare
    const kept = full({ pools: [vac(5, "2027-03-08", "2027-12-31", 7)], edits: fixedAll });
    expect(kept.list.filter((c) => c.kind !== "rescue")).toEqual([]);
  });

  it("prefers a date whose removal splits nothing over one that breaks up a long break", () => {
    // a nine-day break in May (five credits) and nothing else: the cheapest credit to move is at its edge, not its middle
    const w = full({ pools: [vac(5, "2027-03-08")], strategy: "witness" });
    const c = w.list.find((x) => x.release.length > 0);
    expect(c).toBeDefined();
    const leave = new Set(w.a.plan.leave.map((l) => l.day));
    const losses = w.a.auto.map((l) => lossOf(w.st, leave, l.day).away);
    expect(c!.losses[0]).toBe(Math.min(...losses));
    expect(c!.losses[0]).toBeLessThan(Math.max(...losses));
  });

  it("asks more of the weather the more days away a move gives up, by preset", () => {
    expect(full({ preset: "model" }).list.filter((c) => c.release.length > 0 && c.away < 0)).toEqual([]);
    const boss = full({ preset: "boss" }).list.filter((c) => c.tradeoff);
    for (const c of boss) expect(c.tradeoff!.lost).toBeLessThanOrEqual(Math.max(...APPETITE.boss.trade.map((t) => t.lost)));
    const strategic = full({ preset: "strategic" }).list.filter((c) => c.tradeoff);
    for (const c of strategic) expect(c.tradeoff!.lost).toBeLessThanOrEqual(3);
  });

  it("pays for two suggestions from two different dates, so both can be taken", () => {
    const rainy = new Set([d("2027-03-09"), d("2027-03-11")]);
    const w = full({ preset: "boss", weather: (day) => (rainy.has(day) ? drizzle(day) : sunny(day)) });
    const singles = w.list.filter((c) => c.kind === "standalone");
    expect(singles.map((c) => dates(c)[0]).sort()).toEqual(["2027-03-09", "2027-03-11"]);
    const sources = singles.flatMap((c) => c.release.map((r) => r.day));
    expect(new Set(sources).size).toBe(sources.length);
    checked(w);
    // taking both, one after the other: they fit together, nothing gives way, still five credits
    const one = w.accept(singles[0]);
    // the second edit sees the plan as the first left it, as the page does
    const two = apply(one, { type: "accept", take: singles[1].take, release: singles[1].release.map((r) => r.day), auto: one.held! });
    const both = w.run(two).a;
    expect(both.gaveWay).toEqual([]);
    expect(both.plan.leave.length).toBe(5);
    for (const c of singles) expect(both.plan.leave).toContainEqual(c.take[0]);
    // and once one is taken, the other day no longer interrupts a long stretch: it isn't pushed again
    const after = full({ preset: "boss", weather: (day) => (rainy.has(day) ? drizzle(day) : sunny(day)), edits: w.accept(singles[0]) });
    expect(after.list.some((c) => c.kind === "standalone" && Math.abs(c.take[0].day - singles[0].take[0].day) <= 2)).toBe(false);
  });

  it("stays accepted through a reload, optimizing the rest and a forecast that changed its mind", () => {
    const w = full();
    const c = w.list.find((x) => x.kind === "standalone")!;
    const accepted = w.accept(c);
    const reloaded = fromStored(JSON.parse(JSON.stringify(toStored(accepted))));
    for (const e of [accepted, reloaded, apply(reloaded, { type: "optimize" })]) {
      const after = w.run(e).a;
      expect(after.plan.leave).toContainEqual(c.take[0]);
      expect(after.plan.leave.some((l) => l.day === c.release[0].day)).toBe(false);
      expect(after.plan.leave.length).toBeLessThanOrEqual(5);
    }
    // the next forecast hates Wednesdays: the accepted date stays, and isn't suggested again
    const later = full({ edits: reloaded, weather: sunny });
    expect(later.a.plan.leave).toContainEqual(c.take[0]);
    expect(later.list.some((x) => x.release.some((r) => r.day === c.take[0].day))).toBe(false);
  });

  it("is checked against the whole committed plan, and a stale suggestion fails the check", () => {
    const w = full();
    const c = w.list.find((x) => x.kind === "standalone")!;
    expect(verify(c, w.st, w.a.plan.leave, w.simulate)).toEqual({ away: c.away });
    // the plan moved under it: its source isn't the optimizer's any more
    const moved = { ...c, release: [{ day: c.release[0].day + 1, category: c.release[0].category }] };
    expect(verify(moved, w.st, w.a.plan.leave, w.simulate)).toBeNull();
  });
});

/* ---------------------------------------------- the plan's own breaks */

describe("breaks already in the plan", () => {
  // Friday 12 March is the plan's: the optimizer puts one credit there (government strategy has no leave, so use witness with one credit)
  it("notices a break the forecast already likes, and asks for nothing", () => {
    const w = world({ today: "2027-03-08", pools: [vac(1, "2027-03-08", "2027-03-19")], k: 1, activity: "beach", weather: sunny, strategy: "witness" });
    expect(w.a.auto).toHaveLength(1);
    expect(w.result.already?.kind).toBe("already");
    expect(w.result.already?.take).toEqual([]);
    // a break the visitor fixed on purpose isn't luck
    const fixed = apply(NO_EDITS, { type: "assign", leave: w.a.auto, auto: w.a.auto.map((l) => l.day), capped: true });
    expect(world({ today: "2027-03-08", pools: [vac(1, "2027-03-08", "2027-03-19")], k: 1, activity: "beach", weather: sunny, strategy: "witness", edits: fixed }).result.already).toBeUndefined();
  });

  it("offers better nearby dates for a break the forecast turned on, with the same leave", () => {
    const w0 = world({ today: "2027-03-08", pools: [vac(1, "2027-03-08", "2027-03-19")], k: 1, activity: "beach", weather: sunny, strategy: "witness" });
    const planned = w0.a.auto[0].day;
    const rainy = (day: number) => (Math.abs(day - planned) <= 3 ? drizzle(day) : sunny(day));
    const w = world({ today: "2027-03-08", pools: [vac(1, "2027-03-08", "2027-03-19")], k: 1, activity: "beach", weather: rainy, strategy: "witness" });
    const r = w.list.find((c) => c.kind === "rescue");
    expect(r).toBeDefined();
    expect(r!.before!.start).toBeLessThanOrEqual(planned);
    expect(r!.release.map((x) => x.day)).toEqual([planned]);
    expect(r!.take.every((t) => t.category === "vacation")).toBe(true);
    expect(r!.credits).toBe(0);
    expect(["excellent", "favorable"]).toContain(r!.level);
    checked(w);
  });

  it("never offers to move a break the visitor fixed", () => {
    const w0 = world({ today: "2027-03-08", pools: [vac(1, "2027-03-08", "2027-03-19")], k: 1, activity: "beach", weather: sunny, strategy: "witness" });
    const planned = w0.a.auto[0];
    const pinned = apply(NO_EDITS, { type: "assign", leave: [planned], auto: [planned.day] });
    const w = world({ today: "2027-03-08", pools: [vac(1, "2027-03-08", "2027-03-19")], k: 1, activity: "beach", weather: drizzle, strategy: "witness", edits: pinned });
    expect(w.list.some((c) => c.kind === "rescue")).toBe(false);
  });
});

/* ---------------------------------------------- the list as a whole */

describe("the list", () => {
  const busy = (preset: Preset) =>
    world({
      today: "2027-03-08",
      pools: [vac(6, "2027-03-08"), kind("wellness", 3, "2027-03-08")],
      k: 6,
      activity: "bedrot",
      weather: (day) => (weekday(day) === 3 || weekday(day) === 1 ? drizzle(day) : sunny(day)),
      holidays: [hol("2027-03-18")],
      preset,
      strategy: "government",
    });

  it("never repeats a date, a break or a source, and stays short", () => {
    for (const preset of ["model", "strategic", "boss"] as Preset[]) {
      const w = busy(preset);
      expect(w.list.length).toBeLessThanOrEqual(APPETITE[preset].limit);
      const taken = w.list.flatMap((c) => [...c.take.map((t) => t.day), ...c.release.map((r) => r.day)]);
      expect(new Set(taken).size).toBe(taken.length);
      for (let i = 0; i < w.list.length; i++)
        for (let j = i + 1; j < w.list.length; j++) {
          const a = w.list[i].run;
          const b = w.list[j].run;
          expect(a.end < b.start - 1 || b.end < a.start - 1).toBe(true);
        }
      checked(w);
    }
  });

  it("differs by preset on the same calendar", () => {
    const model = busy("model").list;
    const boss = busy("boss").list;
    expect(model.some((c) => c.kind === "standalone")).toBe(false);
    expect(boss.length).toBeGreaterThanOrEqual(model.length);
    expect(boss.map((c) => c.id)).not.toEqual(model.map((c) => c.id));
  });

  it("is the same every time for the same inputs", () => {
    expect(busy("boss").list.map((c) => c.id)).toEqual(busy("boss").list.map((c) => c.id));
  });
});

describe("recovery days in the stored arsenal", () => {
  it("are off unless said, and only for sick leave", () => {
    const a = cleanArsenal({ leave: { sick: { on: true, credits: 5, recovery: true }, vacation: { on: true, credits: 5, recovery: true }, wellness: { on: true, credits: 2 } } });
    expect(a.leave.sick.recovery).toBe(true);
    expect(a.leave.vacation.recovery).toBeUndefined();
    expect(cleanArsenal({ leave: { sick: { on: true, credits: 5 } } }).leave.sick.recovery).toBeUndefined();
  });
});
