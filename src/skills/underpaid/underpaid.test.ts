import { describe, expect, it } from "vitest";
import { international, simulate } from "./instrument";
import { MARKETS as SCHEMA_MARKETS, problems } from "../../../scripts/underpaid/schema.mjs";
import { OFFERED, readArgs } from "./args";
import { between, central, compare, convert, convertPer, elsewhere, evidence, rank, rateIn, recordsFor, spread, type Located } from "./compare";
import { MARKETS, type MarketData, type Rates, type SalaryRecord, type Source } from "./data";
import { compact } from "./compact";
import { DATA, RATES } from "./data-files";
import { money, pct, short } from "./format";
import { OCCUPATIONS } from "./occupations";
import { realities } from "./realities";
import { niceStep, placeTags } from "./scale";
import { search } from "./search";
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
    expect(short(4_638, "SGD")).toBe("S$4,638");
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
  it("never calls a gap money owed and never reports more than what is there", () => {
    const r = realities({
      market: "PH",

      comparison: compare(30_000, "month", record({ median: 40_000 })),
      regions: [],
      industries: [],
      world: [],
      salaryYear: 360_000,
    });
    expect(r).toHaveLength(2);
    expect(r[0]).toContain("₱120,000");
    expect(r[0]).toContain("4 months");
    expect(r[1]).toContain("17.5% below");
    expect(r.join(" ")).not.toMatch(/owed|withheld|stolen/);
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
  });

  it("reads an occupation and a market from the arguments", () => {
    expect(readArgs(["nurse", "singapore"])).toMatchObject({ occupation: { id: "registered-nurse" }, market: "SG" });
    expect(readArgs(["accountant in the UK"])).toMatchObject({ occupation: { id: "accountant" }, market: "GB" });
    expect(readArgs([])).toEqual({ occupation: null, market: null, via: null });
    expect(readArgs(["japan"])).toMatchObject({ occupation: null, market: "JP" });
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
    expect(readAmount("12,000,000,000", "year", "JP")).toEqual({ kind: "ok", value: 12e9 });
    expect(readAmount("12,000,000,001", "year", "JP").kind).toBe("invalid");
    expect(money(-0.001, "GBP")).toBe("−<£0.01");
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
