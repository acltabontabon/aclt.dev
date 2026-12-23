import { describe, expect, it } from "vitest";
import { international, simulate } from "./instrument";
import { MARKETS as SCHEMA_MARKETS, problems } from "../../../scripts/underpaid/schema.mjs";
import { OFFERED, readArgs } from "./args";
import { among, amongMood, between, central, compare, convert, convertPer, elsewhere, evidence, rank, rateIn, recordsFor, spread, type Elsewhere, type Located, type Row } from "./compare";
import { MARKETS, type MarketData, type Rates, type SalaryRecord, type Source } from "./data";
import { compact } from "./compact";
import { DATA, RATES } from "./data-files";
import { ago, cash, money, pct, short, trio } from "./format";
import { OCCUPATIONS } from "./occupations";
import { realities } from "./realities";
import { along, install, outcome } from "./whatif-core";
import { niceStep, placeTags } from "./scale";
import { scaleFor, stack } from "./ruler-core";
import { direction, marketNote, moment, remark } from "./verdict";
import { heightOf, lineup, silhouette, stampAge, VIEW } from "./lineup-core";
import { lit, SKY, skyline, yOf } from "./skyline-core";
import { shift } from "./atlas";
import { REMARKS, benchmarkName, lensPhraseFor, pick } from "./words";
import { payIn } from "./pay-words";
import { search, settle } from "./search";
import { borrow, cleanStored, guessMarket, readAmount, toStore } from "./state";

const source = (over: Partial<Source> = {}): Source => ({
  id: "s",
  title: "A survey",
  publisher: "A statistics office",
  url: "https://example.org",
  data: ["https://example.org/data"],
  licence: "CC BY 4.0",
  licenceUrl: "https://creativecommons.org/licenses/by/4.0/",
  attribution: "Source: a statistics office",
  period: "2025-05",
  published: "2026-01-01",
  retrieved: "2026-12-15",
  classification: "ISCO-08",
  definitions: [{ id: "base", says: "Base pay before tax, nothing else.", includes: "base", bonuses: false, overtime: false, who: "Full-time employees." }],
  notes: [],
  ...over,
});

const record = (values: SalaryRecord["values"], over: Partial<SalaryRecord> = {}): SalaryRecord => ({
  occupation: "accountant",
  source: "s",
  code: { code: "2411", title: "Accountants" },
  match: "exact",
  area: { level: "national", code: "XX", name: "Somewhere" },
  industry: null,
  definition: "base",
  per: "month",
  values,
  flags: [],
  ...over,
});

describe("compare", () => {
  const quartiles = record({ p10: 20_000, p25: 30_000, median: 40_000, p75: 55_000, p90: 80_000, mean: 45_000 });

  it("separates how far below from the raise that closes it", () => {
    const c = compare(30_000, "month", record({ median: 40_000 }))!;
    expect(c.difference).toBe(10_000);
    expect(c.below).toBeCloseTo(0.25); // 10k of 40k
    expect(c.raise).toBeCloseTo(1 / 3); // 10k on 30k
    expect(c.raise).toBeGreaterThan(c.below);
    expect(c.yearly).toBe(120_000);
    expect(c.above).toBe(0);
  });

  it("uses the median when published, the mean otherwise, and never invents a range", () => {
    expect(central({ median: 1, mean: 2 })).toEqual({ measure: "median", value: 1 });
    expect(central({ mean: 2 })).toEqual({ measure: "mean", value: 2 });
    expect(central({ p25: 1 })).toBeNull();
    const c = compare(10, "month", record({ mean: 12 }))!;
    expect(c.measure).toBe("mean");
    expect(c.range).toBeNull();
    expect(c.position).toEqual({ over: null, under: null });
  });

  it("reads standing from the published distribution", () => {
    expect(compare(25_000, "month", quartiles)!.standing).toBe("well-below");
    expect(compare(35_000, "month", quartiles)!.standing).toBe("within");
    expect(compare(50_000, "month", quartiles)!.standing).toBe("within");
    expect(compare(60_000, "month", quartiles)!.standing).toBe("above");
    expect(compare(90_000, "month", quartiles)!.standing).toBe("well-above");
  });

  it("against a lone figure says only below, level or above", () => {
    const lone = record({ mean: 40_000 });
    expect(compare(37_000, "month", lone)!.standing).toBe("below");
    expect(compare(38_500, "month", lone)!.standing).toBe("level");
    expect(compare(41_500, "month", lone)!.standing).toBe("level");
    expect(compare(43_000, "month", lone)!.standing).toBe("above");
  });

  it("names the published percentiles around a salary, never one of its own", () => {
    expect(between(35_000, quartiles.values)).toEqual({ over: "p25", under: "median" });
    expect(between(10_000, quartiles.values)).toEqual({ over: null, under: "p10" });
    expect(between(99_000, quartiles.values)).toEqual({ over: "p90", under: null });
    // a published value equal to the salary counts as reached
    expect(between(40_000, quartiles.values)).toEqual({ over: "median", under: "p75" });
  });

  it("converts the record to the salary's unit, not the other way round", () => {
    const yearly = record({ median: 120_000 }, { per: "year" });
    const c = compare(9_000, "month", yearly)!;
    expect(c.benchmark).toBe(10_000);
    expect(c.yearly).toBe(12_000);
    expect(convertPer(25, "hour", "year")).toBe(52_000);
    expect(convertPer(1_000, "week", "month")).toBeCloseTo(4_333.33, 2);
  });

  it("refuses nonsense salaries", () => {
    expect(compare(0, "month", quartiles)).toBeNull();
    expect(compare(-5, "month", quartiles)).toBeNull();
    expect(compare(Number.NaN, "month", quartiles)).toBeNull();
    expect(compare(Infinity, "month", quartiles)).toBeNull();
  });

  it("keeps percentages honest at the edges", () => {
    expect(pct(0.25)).toBe("25.0%");
    expect(pct(1 / 3)).toBe("33.3%");
    expect(pct(2.5)).toBe("250%");
    expect(pct(0.0004)).toBe("<0.1%");
    expect(money(12_345, "PHP")).toBe("₱12,345");
    expect(money(-12_344, "USD")).toBe("−$12,344");
    expect(money(4, "PHP")).toBe("₱4");
    expect(short(4_638, "SGD")).toBe("S$4.6k");
    expect(short(640, "SGD")).toBe("S$640");
    expect(short(150_000, "PHP")).toBe("₱150k");
    expect(short(3_954_000, "JPY")).toBe("¥4M");
  });
});

describe("evidence", () => {
  const located = (r: SalaryRecord, s: Source = source()): Located => ({ record: r, source: s, definition: s.definitions[0] });

  it("is strong only for an exact, current, like-for-like figure", () => {
    expect(evidence(located(record({ median: 1 })), "2026-12-15").weak).toBe(false);
    expect(evidence(located(record({ median: 1 }, { match: "broader", matchNote: "wider" })), "2026-12-15").weak).toBe(true);
    expect(evidence(located(record({ median: 1 }, { flags: ["imprecise"] })), "2026-12-15").weak).toBe(true);
    const bonuses = source({
      definitions: [{ id: "base", says: "Everything, bonuses included.", includes: "total-cash", bonuses: true, overtime: true, who: "Full-time employees." }],
    });
    expect(evidence(located(record({ median: 1 }), bonuses), "2026-12-15").weak).toBe(true);
  });

  it("calls data older than three years outdated", () => {
    const old = located(record({ median: 1 }), source({ period: "2022-06" }));
    const fact = evidence(old, "2026-12-15").facts.find((f) => f.id === "age");
    expect(fact).toMatchObject({ old: true });
    expect(evidence(located(record({ median: 1 }), source({ period: "2024-08" })), "2026-12-15").weak).toBe(false);
  });
});

describe("money between markets", () => {
  const rates: Rates = {
    sources: [],
    fx: { USD: { 2024: 1, 2025: 1 }, PHP: { 2024: 57, 2025: 58 }, JPY: { 2024: 150 } },
    ppp: { USD: { 2024: 1, 2025: 1 }, PHP: { 2024: 20, 2025: 20.5 }, JPY: { 2024: 100 } },
  };

  it("converts at the source year's rates, on one year for both sides", () => {
    expect(convert(1_000, "USD", "PHP", 2025, rates, "fx")).toEqual({ value: 58_000, year: 2025 });
    expect(convert(58_000, "PHP", "USD", 2025, rates, "fx")!.value).toBeCloseTo(1_000);
    expect(convert(1_000, "USD", "PHP", 2025, rates, "ppp")).toEqual({ value: 20_500, year: 2025 });
    // Japan has no 2025 yet: both sides use 2024
    expect(convert(150_000, "JPY", "PHP", 2025, rates, "fx")).toEqual({ value: 57_000, year: 2024 });
    expect(convert(5, "PHP", "PHP", 2025, rates, "ppp")).toEqual({ value: 5, year: 2025 });
    expect(convert(5, "PHP", "EUR", 2025, rates, "ppp")).toBeNull();
  });

  it("falls back to the nearest earlier year, then the first", () => {
    expect(rateIn({ 2020: 1, 2022: 2 }, 2021)).toEqual({ value: 1, year: 2020 });
    expect(rateIn({ 2020: 1, 2022: 2 }, 2019)).toEqual({ value: 1, year: 2020 });
    expect(rateIn({}, 2021)).toBeNull();
  });

  it("puts a published bonus on top, never into the benchmark", () => {
    const jp: MarketData = {
      market: "JP",
      currency: "JPY",
      sources: [
        source({
          definitions: [
            { id: "base", says: "Scheduled monthly earnings.", includes: "base-allowances", bonuses: false, overtime: false, who: "Ordinary workers." },
            { id: "bonus", says: "Last year's bonuses only.", includes: "bonus-only", bonuses: true, overtime: false, who: "Ordinary workers." },
          ],
          period: "2024-06",
        }),
      ],
      records: [record({ median: 300_000 }), record({ mean: 900_000 }, { definition: "bonus", per: "year" })],
    };
    const [row] = elsewhere([jp], "accountant", "USD", rates, "fx");
    expect(row.local).toBe(3_600_000);
    expect(row.home).toBe(24_000);
    expect(row.extra).toMatchObject({ local: 900_000, home: 6_000 });
    expect(recordsFor(jp, "accountant").national!.definition.id).toBe("base");
  });
});

describe("an industry standing in for the nation", () => {
  it("is the benchmark only where no cross-industry figure exists, and says so", () => {
    const s = source();
    const data: MarketData = {
      market: "PH",
      currency: "PHP",
      sources: [s],
      records: [
        record({ mean: 24_000 }, { industry: { code: "Q86", name: "Human Health" }, benchmark: true }),
        record({ mean: 30_000 }, { industry: { code: "K65", name: "Insurance" } }),
      ],
    };
    const found = recordsFor(data, "accountant");
    expect(found.national?.record.industry?.code).toBe("Q86");
    expect(found.industries).toHaveLength(2);
    const e = evidence(found.national!, "2026-12-15");
    expect(e.weak).toBe(true);
    expect(e.facts.find((f) => f.id === "area")).toMatchObject({ industry: "Human Health" });
    // a cross-industry record wins, and the schema forbids the pair
    const both = { ...data, records: [...data.records, record({ mean: 20_000 })] };
    expect(recordsFor(both, "accountant").national?.record.industry).toBeNull();
    expect(problems(both, { occupations: new Set(["accountant"]) }).join()).toMatch(/benchmark industry beside a cross-industry record/);
  });
});

describe("spreads", () => {
  it("ranks highest first and measures the spread", () => {
    const s = source();
    const rows = rank(
      [
        { record: record({ median: 10 }, { industry: { code: "A", name: "Retail" } }), source: s, definition: s.definitions[0] },
        { record: record({ median: 25 }, { industry: { code: "B", name: "Finance" } }), source: s, definition: s.definitions[0] },
      ],
      "month",
      (x) => x.record.industry!.name,
    );
    expect(rows.map((r) => r.name)).toEqual(["Finance", "Retail"]);
    expect(spread(rows)).toBe(2.5);
    expect(spread(rows.slice(0, 1))).toBeNull();
  });
});

describe("realities", () => {
  const none = { located: null, industries: [] as Row[], regions: [] as Row[], world: [] as Elsewhere[] };

  it("restates the difference as a time of day, a date and rice, never as money owed", () => {
    const comparison = compare(30_000, "month", record({ median: 40_000 }));
    const facts = realities({ comparison, ...none, market: "PH", salaryYear: 360_000 });
    expect(facts.map((f) => f.kind)).toEqual(["clock", "calendar", "rice"]);
    // three quarters of an eight-hour day from 9: 3 pm
    expect(facts[0]).toMatchObject({ kind: "clock", side: "below", at: 15 * 60 });
    // three quarters of 365 days, rounded up: day 274
    expect(facts[1]).toMatchObject({ kind: "calendar", side: "below", day: 274, yearly: 120_000 });
    expect(facts[1].kind === "calendar" && facts[1].times).toBeCloseTo(4 / 3, 10);
    expect(facts[2].kind === "rice" && facts[2].kg).toBeCloseTo(10_000 / 55.61, 6);
    expect(JSON.stringify(facts)).not.toMatch(/owed|withheld|stolen/);

    const above = realities({ comparison: compare(50_000, "month", record({ median: 40_000 })), ...none, market: "US", salaryYear: 600_000 });
    expect(above[0]).toMatchObject({ kind: "clock", side: "above", at: 9 * 60 + 384 });
    expect(above.some((f) => f.kind === "rice")).toBe(false);
  });

  it("says nothing about a difference too small to feel", () => {
    const close = realities({ comparison: compare(39_800, "month", record({ mean: 40_000 })), ...none, market: "PH", salaryYear: 477_600 });
    expect(close).toEqual([]);
  });

  it("ranks a salary only against percentiles the source published", () => {
    const wide = compare(22_000, "month", record({ p10: 20_000, p25: 25_000, median: 30_000, p75: 40_000, p90: 60_000 }));
    const located = { record: record({ p10: 20_000, p25: 25_000, median: 30_000, p75: 40_000, p90: 60_000 }, { count: { n: 1_000_000, of: "employment" } }) } as never;
    const f = realities({ comparison: wide, ...none, located, market: "US", salaryYear: 264_000 });
    expect(f.find((x) => x.kind === "rank")).toMatchObject({ side: "below", share: 0.75, boundary: "p25", jobs: 750_000 });
    expect(f.find((x) => x.kind === "percentiles")).toMatchObject({ ratio: 3, low: "p10", high: "p90" });
    const top = compare(70_000, "month", record({ p10: 20_000, median: 30_000, p90: 60_000 }));
    expect(realities({ comparison: top, ...none, market: "US", salaryYear: 840_000 }).find((x) => x.kind === "rank")).toMatchObject({ side: "above", share: 0.9 });
    const lone = compare(30_000, "month", record({ mean: 40_000 }));
    const plain = realities({ comparison: lone, ...none, market: "US", salaryYear: 360_000 });
    expect(plain.some((x) => x.kind === "percentiles" || x.kind === "rank")).toBe(false);
  });

  it("compares with other countries at exchange rates and at purchasing power", () => {
    const at = (market: string, home: number) => ({ market, home, rateYear: 2024 }) as never;
    const f = realities({
      comparison: null,
      ...none,
      world: [at("PH", 500_000), at("US", 1_500_000), at("JP", 700_000), at("SG", 450_000)],
      fx: [at("PH", 500_000), at("US", 4_000_000), at("JP", 900_000), at("SG", 1_200_000)],
      market: "PH",
      salaryYear: 500_000,
    });
    expect(f.find((x) => x.kind === "abroad")).toMatchObject({ market: "US", years: 8, ppp: 3 });
    expect(f.find((x) => x.kind === "countries")).toMatchObject({ more: 2, of: 3, closest: { market: "SG" } });
  });
});

describe("what a raise comes to", () => {
  const bench = record({ mean: 50_000 });
  it("says how far it still falls short, by when the benchmark has made the new year, and what prices make of it", () => {
    const o = outcome(compare(40_000, "month", bench)!, compare(44_000, "month", bench)!, { rise: 0.04, to: "November 2026" });
    expect(o).toMatchObject({ change: 4_000, gap: 6_000, yearly: 48_000, day: 322 });
    expect(o.share).toBeCloseTo(0.1, 10);
    expect(o.rest).toBeCloseTo(6_000 / 44_000, 10);
    expect(o.needed).toBeCloseTo(0.25, 10);
    expect(o.perDay).toBeCloseTo(48_000 / 261, 10);
    expect(o.prices!.real).toBeCloseTo(1.1 / 1.04 - 1, 10);
    const behind = outcome(compare(40_000, "month", bench)!, compare(40_800, "month", bench)!, { rise: 0.04, to: "November 2026" });
    expect(behind.prices!.real).toBeLessThan(0);
    const past = outcome(compare(40_000, "month", bench)!, compare(55_000, "month", bench)!, null);
    expect(past).toMatchObject({ gap: -5_000, day: null, prices: null });
    // a cut says nothing about prices
    expect(outcome(compare(40_000, "month", bench)!, compare(36_000, "month", bench)!, { rise: 0.04, to: "x" }).prices).toBeNull();
  });
});

describe("a salary among industries or regions", () => {
  const rows = [{ value: 60 }, { value: 50 }, { value: 40 }, { value: 30 }];
  it("counts the published figures above it and picks the remark that fits", () => {
    expect(among(rows, 45)).toMatchObject({ of: 4, more: 2, best: { value: 60 }, worst: { value: 30 } });
    expect(amongMood(among(rows, 35)!)).toBe("most");
    expect(amongMood(among(rows, 45)!)).toBe("some");
    expect(amongMood(among(rows, 55)!)).toBe("some");
    expect(amongMood(among(rows, 60)!)).toBe("none");
    expect(amongMood(among(rows, null)!)).toBe("unknown");
    expect(among([{ value: 1 }], 1)).toBeNull();
  });
});

describe("what the page says first", () => {
  const bench = record({ mean: 52_980.51 });
  it("rounds the salary, the benchmark and the difference so they add up", () => {
    const t = trio(45_000, 52_980.51, "PHP");
    expect(t).toMatchObject({ digits: 0, salary: "₱45,000", benchmark: "₱52,981", difference: "₱7,981" });
    // a small difference keeps its cents, for all three
    expect(trio(52_980.5, 52_980.51, "PHP")).toMatchObject({ digits: 2, difference: "₱0.01", benchmark: "₱52,980.51" });
    expect(trio(45_000.4, 52_980.51, "PHP").difference).toBe("₱7,981");
    expect(trio(1_000_000, 1_000_050, "JPY")).toMatchObject({ digits: 0, difference: "¥50" });
    expect(cash(0.3, "USD")).toBe("$0.30");
    expect(cash(-1234.5, "USD")).toBe("−$1,235");
    expect(cash(1234, "USD", { sign: true })).toBe("+$1,234");
  });

  it("follows the user's example: a 10% raise and a 20% raise against ₱52,980.51", () => {
    const ten = simulate(45_000, "month", "PH", { unit: "month", percent: "10" });
    expect(ten.value).toBe(49_500);
    expect(compare(ten.value!, "month", bench)!.difference).toBeCloseTo(3_480.51, 6);
    const twenty = simulate(45_000, "month", "PH", { unit: "month", percent: "20" });
    expect(twenty.value).toBe(54_000);
    expect(-compare(twenty.value!, "month", bench)!.difference).toBeCloseTo(1_019.49, 6);
    const actual = compare(45_000, "month", bench)!;
    expect(pct(actual.raise)).toBe("17.7%");
    expect(pct(actual.below)).toBe("15.1%");
  });

  it("says exact, near, below or above, and picks the moment for a remark", () => {
    expect(direction(null)).toBe("none");
    expect(direction(compare(52_980.51, "month", bench))).toBe("exact");
    expect(direction(compare(52_600, "month", bench))).toBe("near");
    expect(direction(compare(45_000, "month", bench))).toBe("below");
    expect(direction(compare(60_000, "month", bench))).toBe("above");
    const actual = compare(45_000, "month", bench);
    expect(moment(actual, null, false)).toBe("below");
    expect(moment(compare(30_000, "month", bench), null, false)).toBe("far-below");
    expect(moment(compare(60_000, "month", bench), null, true)).toBe("caught-up");
    expect(moment(actual, compare(49_500, "month", bench), false)).toBe("offer-short");
    expect(moment(actual, compare(46_000, "month", bench), false)).toBe("offer-tiny");
    expect(moment(actual, compare(54_000, "month", bench), false)).toBe("offer-reached");
    expect(moment(actual, compare(40_000, "month", bench), false)).toBe("offer-cut");
    expect(moment(compare(60_000, "month", bench), compare(70_000, "month", bench), false)).toBe("offer-beyond");
  });

  it("says what matters most about the published figure itself, never the salary", () => {
    expect(marketNote(2, false, 0.3)).toBe("stale");
    expect(marketNote(1, true, null)).toBe("lone");
    expect(marketNote(1, false, 0.18)).toBe("skewed");
    expect(marketNote(1, false, -0.18)).toBe("fresh");
    expect(marketNote(0.5, false, 0.04)).toBe("fresh");
  });

  it("keeps a remark still while the situation is the same, and true to it", () => {
    expect(remark("below", "seed", "2024")).toBe(remark("below", "seed", "2024"));
    expect(REMARKS.below).toContain(remark("below", "a", "2024") as never);
    expect(remark("caught-up", "x", "2024")).toContain("2024");
    for (const lines of Object.values(REMARKS)) for (const line of lines) expect(line).not.toMatch(/owed|stolen|you should|your employer thinks/i);
    expect(pick(["a", "b", "c"], "same")).toBe(pick(["a", "b", "c"], "same"));
  });

  it("names a benchmark as it was published", () => {
    expect(benchmarkName({ record: record({}, { industry: { code: "J62", name: "Programming" } }), measure: "mean", market: "PH" }, "PH")).toBe(
      "the published industry average",
    );
    expect(benchmarkName({ record: record({}), measure: "median", market: "US" }, "PH")).toBe("United States’ national median");
    expect(benchmarkName({ record: record({}, { area: { level: "region", code: "ON", name: "Ontario" } }), measure: "median", market: "CA" }, "CA")).toBe(
      "the published Ontario median",
    );
  });

  it("says how old a survey is in words", () => {
    expect(ago(0.3)).toBe("4 months");
    expect(ago(1.1)).toBe("a year");
    expect(ago(1.6)).toBe("a year and a half");
    expect(ago(2.35)).toBe("2 years");
    expect(ago(3.6)).toBe("3½ years");
  });
});

describe("the ruler", () => {
  it("marks round majors from zero, with room for every fine mark", () => {
    const s = scaleFor(52_980.51, 1180);
    expect(s.max).toBeGreaterThan(52_980.51);
    expect(s.ticks[0]).toEqual({ value: 0, size: 0 });
    expect(s.ticks.filter((t) => t.size === 0).every((t) => t.value % s.major === 0)).toBe(true);
    const fine = s.ticks.filter((t) => t.size === 2);
    const gap = fine.length > 1 ? ((fine[1].value - fine[0].value) / s.max) * 1180 : 99;
    expect(gap).toBeGreaterThanOrEqual(7);
    // narrow screens get fewer marks, never a barcode
    expect(scaleFor(52_980.51, 320).ticks.length).toBeLessThan(s.ticks.length);
    // zero, nothing and huge numbers still make a scale
    expect(scaleFor(0, 600).max).toBeGreaterThan(0);
    expect(scaleFor(12e9, 600).ticks.length).toBeLessThanOrEqual(400);
    // held while dragging
    expect(scaleFor(10, 600, 80_000).max).toBe(80_000);
  });

  it("keeps labels apart: a second row before dropping one, inside the width", () => {
    const placed = stack(
      [
        { id: "you", at: 100, width: 90, rank: 0 },
        { id: "now", at: 110, width: 90, rank: 1 },
        { id: "edge", at: 598, width: 60, rank: 2 },
      ],
      600,
      2,
    );
    expect(placed.find((p) => p.id === "you")).toMatchObject({ row: 0 });
    expect(placed.find((p) => p.id === "now")).toMatchObject({ row: 1 });
    expect(placed.find((p) => p.id === "edge")!.left).toBe(540);
    expect(stack([{ id: "a", at: 10, width: 50, rank: 0 }, { id: "b", at: 12, width: 50, rank: 1 }], 600, 1).map((p) => p.id)).toEqual(["a"]);
  });
});

describe("converted pay against purchasing power", () => {
  it("says how the spread and the order change, from the figures alone", () => {
    const fx = elsewhere(DATA, "software-developer", "PHP", RATES, "fx");
    const ppp = elsewhere(DATA, "software-developer", "PHP", RATES, "ppp");
    const s = shift(fx, ppp, "PH")!;
    expect(s.fx).toBeCloseTo(fx[0].home / fx[fx.length - 1].home, 10);
    expect(s.ppp).toBeLessThan(s.fx);
    expect(s.largest?.market).not.toBe("PH");
    // home's own figure doesn't move: it's already in its own prices
    expect(ppp.find((r) => r.market === "PH")!.home).toBeCloseTo(fx.find((r) => r.market === "PH")!.home, 6);
  });
});

describe("occupations and search", () => {
  it("has unique ids and names", () => {
    expect(new Set(OCCUPATIONS.map((o) => o.id)).size).toBe(OCCUPATIONS.length);
    expect(new Set(OCCUPATIONS.map((o) => o.name.toLowerCase())).size).toBe(OCCUPATIONS.length);
  });

  it("finds by name, by alias, and says when a narrower name found a broader job", () => {
    expect(search(OCCUPATIONS, "nurse")[0].occupation.id).toBe("registered-nurse");
    expect(search(OCCUPATIONS, "call center")[0]).toMatchObject({ occupation: { id: "customer-service" }, approximate: false });
    expect(search(OCCUPATIONS, "senior software engineer")[0]).toMatchObject({ occupation: { id: "software-developer" }, approximate: true });
    expect(search(OCCUPATIONS, "devops")[0]).toMatchObject({ occupation: { id: "systems-administrator" }, approximate: true });
    expect(search(OCCUPATIONS, "Médecin généraliste xyz")).toEqual([]);
    expect(search(OCCUPATIONS, "soft dev")[0].occupation.id).toBe("software-developer");
    expect(search(OCCUPATIONS, "java developer")[0]).toMatchObject({ occupation: { id: "software-developer" }, approximate: false, via: "java developer" });
    expect(search(OCCUPATIONS, "Senior Accountant")[0]).toMatchObject({ occupation: { id: "accountant" }, approximate: true, via: "senior accountant" });
    expect(search(OCCUPATIONS, "staff nurse")[0]).toMatchObject({ occupation: { id: "registered-nurse" }, approximate: false });
    expect(search(OCCUPATIONS, "sr swe")[0]).toMatchObject({ occupation: { id: "software-developer" }, approximate: true });
    expect(search(OCCUPATIONS, "acountant")[0].occupation.id).toBe("accountant");
    expect(search(OCCUPATIONS, "QA engineer")[0].occupation.id).toBe("qa-tester");
    expect(search(OCCUPATIONS, "software tester")[0].occupation.id).toBe("qa-tester");
    expect(search(OCCUPATIONS, "automation engineer")[0]).toMatchObject({ occupation: { id: "qa-tester" }, approximate: true });
    expect(search(OCCUPATIONS, "backend developer")[0].occupation.id).toBe("software-developer");
    expect(search(OCCUPATIONS, "data engineer")[0]).toMatchObject({ occupation: { id: "database-administrator" }, approximate: true });
    expect(search(OCCUPATIONS, "business analyst")[0]).toMatchObject({ occupation: { id: "systems-analyst" }, approximate: true });
    for (const q of ["teacher", "nurse", "accountant", "devops engineer"]) expect(search(OCCUPATIONS, q).length).toBeGreaterThan(0);
  });

  it("takes a clear name, and asks about anything it could only guess at", () => {
    const clear = (q: string) => settle(OFFERED, q).found?.occupation.id;
    const asks = (q: string) => settle(OFFERED, q).could.map((f) => f.occupation.id);
    expect(clear("nurses")).toBe("registered-nurse");
    expect(clear("secretaries")).toBe("administrative-assistant");
    expect(clear("waitresses")).toBe("waiter");
    expect(clear("front end developer")).toBe("software-developer");
    expect(clear("back-end engineer")).toBe("software-developer");
    expect(clear("call center")).toBe("customer-service");
    expect(clear("seller")).toBe("shop-salesperson");
    expect(settle(OFFERED, "teller").found).toMatchObject({ occupation: { id: "cashier" }, approximate: true });
    expect(settle(OFFERED, "service crew").found).toMatchObject({ occupation: { id: "waiter" }, approximate: true });
    // one letter off is not the same job: a writer is not a waiter, an actor is not an attorney
    for (const q of ["writer", "actor", "physicist", "staff", "engineer", "manager", "analyst", "seafarer", "chemist", "acountant"]) expect(clear(q), q).toBeUndefined();
    expect(asks("writer")).toEqual(["waiter"]);
    expect(asks("acountant")).toEqual(["accountant"]);
    expect(asks("actor")).toEqual([]);
    expect(asks("seafarer")).toEqual([]);
    expect(asks("engineer")).toEqual(expect.arrayContaining(["civil-engineer", "mechanical-engineer", "electrical-engineer", "software-developer"]));
    expect(asks("engineer")).not.toContain("it-manager");
  });

  it("reads an occupation and a market from the arguments", () => {
    expect(readArgs(["nurse", "singapore"])).toMatchObject({ occupation: { id: "registered-nurse" }, market: "SG" });
    expect(readArgs(["accountant in the UK"])).toMatchObject({ occupation: { id: "accountant" }, market: "GB" });
    expect(readArgs([])).toEqual({ occupation: null, market: null, via: null });
    expect(readArgs(["japan"])).toMatchObject({ occupation: null, market: "JP" });
    expect(readArgs(["writer in japan"])).toMatchObject({ occupation: null, market: "JP", unmatched: { text: "writer", could: [{ occupation: { id: "waiter" } }] } });
    expect(readArgs(["underpaid as a nurse"])).toMatchObject({ occupation: { id: "registered-nurse" } });
    expect(readArgs(["nurse with 5 years experience 2026"])).toMatchObject({ occupation: { id: "registered-nurse" } });
    expect(readArgs(["nurse with 5 years experience 2026"]).pay).toBeUndefined();
  });

  it("reads the pay typed with the question, and whose money it is", () => {
    expect(readArgs(["nurse", "45000"])).toMatchObject({ occupation: { id: "registered-nurse" }, market: null, pay: { text: "45000" } });
    expect(readArgs(["nurse singapore S$4,500 a month"])).toMatchObject({ market: "SG", pay: { text: "S$4,500", per: "month" } });
    expect(readArgs(["accountant £35k"])).toMatchObject({ occupation: { id: "accountant" }, market: "GB", pay: { text: "£35k" } });
    expect(readArgs(["us", "95000"])).toMatchObject({ market: "US", occupation: null, pay: { text: "95000" } });
    // a country that was named wins, and the field says the currencies don't match
    expect(readArgs(["nurse singapore ₱45,000"])).toMatchObject({ market: "SG", pay: { text: "₱45,000" } });
    expect(payIn("am I underpaid at only 45k as a nurse?")).toEqual({ pay: { text: "45k" }, rest: "am I underpaid as a nurse?" });
    expect(payIn("nurse salary 2026").pay).toBeNull();
    expect(payIn("nurse, 95,000/yr").pay).toEqual({ text: "95,000", per: "year" });
  });
});

describe("state", () => {
  it("keeps a salary only when asked to remember it", () => {
    expect(toStore({ occupation: "accountant", market: "PH", per: "month", amount: "45,000", remember: false })).toMatchObject({ amount: "", remember: false });
    expect(toStore({ occupation: "accountant", market: "PH", per: "month", amount: "45,000", remember: true })).toMatchObject({ amount: "45,000" });
    expect(cleanStored({ occupation: "accountant", market: "PH", amount: "45,000", remember: false })?.amount).toBe("");
    expect(cleanStored({ occupation: "<script>", market: "XX", per: "week", amount: "lots", remember: true })).toEqual({
      occupation: "",
      market: null,
      per: null,
      amount: "",
      remember: false,
    });
    expect(cleanStored("nope")).toBeUndefined();
  });

  it("borrows /capitalism's gross as it is and never passes a take-home off as gross", () => {
    expect(borrow({ mode: "gross", amount: "45,000" }, "2026-12-15")).toEqual({ kind: "gross", amount: 45_000 });
    const net = borrow({ mode: "net", amount: "38,000" }, "2026-12-15");
    expect(net?.kind).toBe("net");
    if (net?.kind !== "net") throw new Error("expected a take-home");
    expect(net.amount).toBe(38_000);
    expect(net.gross).toBeGreaterThan(38_000);
    expect(borrow({ mode: "gross", amount: "" }, "2026-12-15")).toBeNull();
    expect(borrow({ mode: "gross", amount: "-5" }, "2026-12-15")).toBeNull();
    expect(borrow(null, "2026-12-15")).toBeNull();
  });

  it("guesses a market from what the device already says, defaulting to the Philippines", () => {
    expect(guessMarket({ capitalism: true, sos: false, timeZone: "Asia/Tokyo" })).toBe("PH");
    expect(guessMarket({ capitalism: false, sos: false, timeZone: "Asia/Tokyo" })).toBe("JP");
    expect(guessMarket({ capitalism: false, sos: false, timeZone: "America/Toronto" })).toBe("CA");
    expect(guessMarket({ capitalism: false, sos: false, timeZone: "America/Chicago" })).toBe("US");
    expect(guessMarket({ capitalism: false, sos: false, timeZone: "America/Mexico_City" })).toBe("PH");
    expect(guessMarket({ capitalism: false, sos: false, timeZone: undefined })).toBe("PH");
  });

  it("reads amounts in any of the markets' currencies", () => {
    expect(readAmount("S$5,200")).toEqual({ kind: "ok", value: 5_200 });
    expect(readAmount("£45k")).toEqual({ kind: "ok", value: 45_000 });
    expect(readAmount("¥4,000,000")).toEqual({ kind: "ok", value: 4_000_000 });
    expect(readAmount("USD 120000")).toEqual({ kind: "ok", value: 120_000 });
    expect(readAmount("45,00").kind).toBe("invalid");
    expect(readAmount("").kind).toBe("empty");
    expect(readAmount("2000000000").kind).toBe("invalid");
  });
});

describe("drawing", () => {
  it("picks round steps", () => {
    expect(niceStep(250_000)).toBe(50_000);
    expect(niceStep(10_000)).toBe(2_000);
    expect(niceStep(7)).toBe(2);
  });

  it("drops labels that would collide, least important first", () => {
    const kept = placeTags(
      [
        { at: 50, rank: 0 },
        { at: 52, rank: 1 },
        { at: 70, rank: 1 },
      ],
      5,
    );
    expect(kept.map((k) => k.at)).toEqual([50, 70]);
  });
});

describe("the committed data", () => {
  const occupations = new Set(OCCUPATIONS.map((o) => o.id));
  const COMMITTED = Object.values(import.meta.glob<MarketData>("./data/[a-z][a-z].json", { eager: true, import: "default" }));

  it("passes the schema and its checks, every market", () => {
    expect(COMMITTED.length).toBeGreaterThanOrEqual(6);
    for (const d of COMMITTED) expect(problems(d, { occupations }), d.market).toEqual([]);
  });

  it("reaches the page whole: the bundle is the committed data, cut down, every value as published", () => {
    expect(DATA).toEqual(compact(COMMITTED.sort((a, b) => a.market.localeCompare(b.market))));
    for (const d of DATA) {
      const full = COMMITTED.find((c) => c.market === d.market)!;
      for (const r of d.records) {
        const same = full.records.find(
          (f) =>
            f.source === r.source &&
            f.definition === r.definition &&
            f.area.code === r.area.code &&
            (f.industry?.code ?? "") === (r.industry?.code ?? "") &&
            f.occupation === r.occupation,
        );
        expect(same?.values).toEqual(r.values);
      }
    }
  });

  it("is published in each market's own currency, and every market is known", () => {
    for (const d of DATA) {
      expect(MARKETS.find((m) => m.id === d.market)?.currency).toBe(d.currency);
      expect(SCHEMA_MARKETS[d.market]).toBe(d.currency);
    }
  });

  it("offers only occupations some market publishes, each with a national benchmark", () => {
    expect(OFFERED.length).toBeGreaterThan(30);
    for (const o of OFFERED) expect(DATA.some((d) => recordsFor(d, o.id).national)).toBe(true);
  });

  it("never benchmarks against a bonus-only figure", () => {
    for (const d of DATA) for (const s of d.sources) expect(s.definitions[0].includes).not.toBe("bonus-only");
  });

  it("has rates for every market's currency, and the dollar is one", () => {
    for (const m of MARKETS) {
      expect(Object.keys(RATES.fx[m.currency] ?? {}).length).toBeGreaterThan(0);
      expect(Object.keys(RATES.ppp[m.currency] ?? {}).length).toBeGreaterThan(0);
    }
    expect(Object.values(RATES.fx.USD).every((v) => v === 1)).toBe(true);
  });

  it("keeps the observation period apart from the day it was read, in that order", () => {
    for (const data of COMMITTED)
      for (const src of data.sources) {
        expect(src.period <= src.published.slice(0, src.period.length)).toBe(true);
        expect(src.published <= src.retrieved).toBe(true);
        expect(src.period).not.toBe(src.retrieved);
      }
  });

  it("maps every record to a known occupation and keeps narrower names from claiming another job", () => {
    for (const data of COMMITTED) for (const r of data.records) expect(occupations.has(r.occupation)).toBe(true);
    const names = new Map<string, string>();
    for (const o of OCCUPATIONS)
      for (const n of [o.name.toLowerCase(), ...o.aliases, ...(o.approximate ?? [])]) {
        expect(names.get(n) ?? o.id, n).toBe(o.id);
        names.set(n, o.id);
      }
  });

  it("names a licence, an attribution and https links for every source", () => {
    for (const d of DATA)
      for (const s of d.sources) {
        expect(s.licenceUrl).toMatch(/^https:\/\//);
        expect(s.url).toMatch(/^https:\/\//);
        expect(s.attribution.length).toBeGreaterThan(10);
      }
  });
});

describe("scenario and normalization safeguards", () => {
  it("rejects missing, zero or non-finite benchmarks", () => {
    for (const mean of [0, -1, NaN, Infinity]) expect(compare(10, "month", record({ mean }))).toBeNull();
    expect(compare(10, "month", record({}))).toBeNull();
  });
  it("uses a genuine shared rate year and rejects disjoint tables", () => {
    const rates: Rates = { sources: [], fx: { USD: { 2022: 1, 2024: 1 }, PHP: { 2022: 55, 2023: 60, 2024: 0 } }, ppp: { USD: { 2020: 1 }, PHP: { 2021: 20 } } };
    expect(convert(10, "USD", "PHP", 2024, rates, "fx")).toEqual({ value: 550, year: 2022 });
    expect(convert(10, "USD", "PHP", 2024, rates, "ppp")).toBeNull();
  });
  it("does not reinterpret another market's currency or lose a twelve-billion year", () => {
    expect(readAmount("USD 10,000", "month", "PH").kind).toBe("invalid");
    for (const bad of ["$45k PHP", "USD ₱45000", "P45000", "45000 pesos", "$50k CAD", "USD", "1".repeat(65)])
      expect(readAmount(bad, "month", "US").kind, bad).toBe("invalid");
    expect(readAmount("$45k USD", "month", "US")).toEqual({ kind: "ok", value: 45000 });
    expect(readAmount("45k pesos", "month", "PH")).toEqual({ kind: "ok", value: 45000 });
    expect(readAmount("12,000,000,000", "year", "JP")).toEqual({ kind: "ok", value: 12e9 });
    expect(readAmount("12,000,000,001", "year", "JP").kind).toBe("invalid");
    expect(money(-0.001, "GBP")).toBe("−<£0.01");
    expect(trio(11331.67, 135980 / 12, "USD").difference).toBe("<$0.01");
  });
  it("keeps a proposed salary separate and stable over a period flip", () => {
    const rate = { percent: "12.5", unit: "year" } as const;
    const year = simulate(100001, "year", "US", rate);
    const month = simulate(100001 / 12, "month", "US", rate);
    expect(year.value).toBe(112501.13);
    expect(year.annual).toBeCloseTo(month.annual!, 6);
    expect(simulate(30_000, "month", "PH", { unit: "year", text: "300,000" })).toMatchObject({ monthly: -5000, annual: -60000 });
    for (const percent of ["-100", "Infinity", "xyz", "1e9", ""]) expect(simulate(30_000, "month", "PH", { unit: "month", percent }).value).toBeNull();
  });
  it("keeps every selectable record traceable, with only its published statistics after conversion", () => {
    for (const data of DATA) {
      for (const item of data.records) expect(item.code.title).toBeTruthy();
      for (const lens of ["fx", "ppp"] as const) {
        const rows = international(elsewhere(DATA, "software-developer", data.currency, RATES, lens), "month");
        for (const row of rows) {
          expect(row.value * 12).toBeCloseTo(row.world!.home, 6);
          expect(Object.keys(row.record.values)).toEqual(Object.keys(row.located.record.values));
        }
      }
    }
  });
  it("keeps the industry survey, annualization and precision consistent", () => {
    const ph = DATA.find((d) => d.market === "PH")!;
    const row = recordsFor(ph, "software-developer").national!;
    expect(row.record.industry?.code).toBe("J62");
    expect(row.definition.bonuses).toBe(false);
    expect(compare(30_000, "month", row.record)?.yearly).toBeCloseTo(275_766.12, 2);
    expect(compare(635_766.12, "year", row.record)?.difference).toBe(0);
  });
});

describe("the line-up", () => {
  it("lines people up by pay, you before anyone paid the same, with heights linear from the floor", () => {
    const view = lineup([
      { id: "median", value: 50_000, main: true },
      { id: "p25", value: 40_000 },
      { id: "you", value: 40_000, you: true },
      { id: "p75", value: 60_000 },
    ])!;
    expect(view.figures.map((f) => f.id)).toEqual(["you", "p25", "median", "p75"]);
    expect(view.max).toBeGreaterThanOrEqual(60_000);
    const drop = (f: { top: number }) => VIEW.floor - f.top;
    expect(drop(view.figures[2]) / drop(view.figures[0])).toBeCloseTo(50_000 / 40_000, 6);
    expect(view.wall[0]).toEqual({ value: 0, y: VIEW.floor });
    expect(new Set(view.figures.map((f) => f.x)).size).toBe(4);
  });

  it("keeps a line on the wall in frame, ignores what can't be drawn, and stamps ages short", () => {
    const view = lineup([{ id: "mean", value: 50_000 }], [80_000])!;
    expect(view.max).toBeGreaterThanOrEqual(80_000);
    expect(heightOf(80_000, view.max)).toBeGreaterThanOrEqual(VIEW.top);
    expect(lineup([{ id: "mean", value: Number.NaN }])).toBeNull();
    expect(stampAge(0.4)).toBe("5 MO");
    expect(stampAge(1)).toBe("1 YR");
    expect(stampAge(1.5)).toBe("1½ YRS");
    expect(stampAge(2.1)).toBe("2 YRS");
  });

  it("draws a person who ends exactly at their height", () => {
    const s = silhouette(100, 80, 26);
    expect(s.head.cy - s.head.r).toBeCloseTo(80, 1);
    expect(s.body).toMatch(/^M.*Z$/);
  });
});

describe("the skyline and the installer", () => {
  it("raises towers linearly from the ground and floods them to the salary", () => {
    const view = skyline(
      [
        { key: "a", value: 66_000 },
        { key: "b", value: 44_000 },
      ],
      55_000,
    )!;
    const rise = (t: { top: number }) => SKY.ground - t.top;
    expect(rise(view.towers[0]) / rise(view.towers[1])).toBeCloseTo(66 / 44, 6);
    expect(view.water).toBeCloseTo(yOf(55_000, view.max), 6);
    expect(view.towers[0].top).toBeLessThan(view.water!);
    expect(view.towers[1].top).toBeGreaterThan(view.water!);
    expect(view.towers.every((t) => t.windows.every((w) => w.y > t.top))).toBe(true);
    expect(skyline([{ key: "a", value: 50 }], null)!.water).toBeNull();
    expect(lit("a", 3)).toBe(lit("a", 3));
  });

  it("names the year of a conversion only when every country shares it", () => {
    expect(lensPhraseFor("fx", [2025, 2025, undefined])).toBe("converted at 2025 exchange rates");
    expect(lensPhraseFor("ppp", [2024])).toBe("at 2024 purchasing power");
    expect(lensPhraseFor("fx", [2024, 2025])).toBe("converted at each survey year’s exchange rate");
    expect(lensPhraseFor("ppp", [2024, 2025])).toBe("at each survey year’s purchasing power");
  });

  it("puts the salary, the offer and the benchmark on one scale, with prices taken back", () => {
    const bar = install(45_000, 49_500, 52_981, 0.074);
    expect(bar.progress).toBeCloseTo(49_500 / 52_981, 9);
    expect(bar.bought).toBeCloseTo(49_500 / 1.074, 6);
    expect(along(bar.benchmark, bar.max)).toBeLessThan(100);
    expect(along(-5, bar.max)).toBe(0);
    expect(install(45_000, 49_500, 52_981, null).bought).toBeNull();
  });
});
