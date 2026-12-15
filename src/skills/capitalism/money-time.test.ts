import { describe, expect, it } from "vitest";
import { cost, tierOf } from "./afford";
import { CPI, cpiAt, growth, history, lastYear, lookback, restate, type CpiData } from "./inflation";
import { dayLabel, nthWorkday, realities, type Context } from "./insights";
import { DEFAULT_WEEK, payslip } from "./pay";
import { compare } from "./raise";
import { rulesOn } from "./rules";
import { monthlyEquivalent, nextRate, rateOn, region, REGIONS } from "./wages";
import { computeYear, reconcile } from "./year";

const R = rulesOn("2026-12-14");

describe("the CPI dataset", () => {
  it("is the PSA series it claims to be", () => {
    expect(CPI.latest).toBe("2026-11");
    expect(cpiAt("2018")).toBe(100);
    expect(cpiAt("2026-11")).toBe(138.5);
    // PSA release 2026-390, table A.
    expect((lastYear()!.rise * 100).toFixed(1)).toBe("7.4");
    expect(cpiAt("2016-11")).toBe(93.4);
    expect(cpiAt("2025")).toBe(128.192);
    // no month is missing between the first and the latest
    const months = Object.keys(CPI.monthly).sort();
    expect(months[0]).toBe("2010-01");
    expect(months.length).toBe((2026 - 2010) * 12 + 11);
    for (const v of Object.values(CPI.monthly)) expect(v).toBeGreaterThan(50);
  });

  it("matches PSA's published annual inflation to a tenth", () => {
    const published: Record<string, number> = { 2019: 2.4, 2020: 2.4, 2021: 3.9, 2022: 5.8, 2023: 6.0, 2024: 3.2, 2025: 1.7 };
    for (const [year, rate] of Object.entries(published)) {
      const rise = (cpiAt(year)! / cpiAt(String(Number(year) - 1))! - 1) * 100;
      expect(Math.abs(rise - rate), year).toBeLessThanOrEqual(0.06);
    }
  });
});

describe("purchasing power", () => {
  it("compares the same month across years", () => {
    const ten = lookback(45_000, 10)!;
    expect(ten.then).toBe("2016-11");
    expect(ten.equivalent).toBeCloseTo((45_000 * 93.4) / 138.5, 6);
    expect(ten.rise).toBeCloseTo(138.5 / 93.4 - 1, 10);
    expect(ten.power).toBeCloseTo(93.4 / 138.5, 10);
    expect(lookback(45_000, 5)!.then).toBe("2021-11");
    // before the data begins there's nothing to say
    expect(lookback(45_000, 40)).toBeNull();
  });

  it("restates money between periods, or refuses", () => {
    expect(restate(100, "2018", "2018")).toBe(100);
    expect(restate(100, "2016-11", "2026-11")).toBeCloseTo(148.29, 2);
    expect(restate(100, "1990-01", "2026-11")).toBeNull();
    expect(restate(100, "2026-12", "2026-11")).toBeNull(); // not released: never projected
  });

  it("separates nominal growth from real growth", () => {
    const g = growth(30_000, "2021-11", 45_000)!;
    expect(g.nominal).toBeCloseTo(0.5, 10);
    expect(g.needed).toBeCloseTo(138.5 / 110.2 - 1, 10);
    expect(g.real).toBeCloseTo(1.5 / (138.5 / 110.2) - 1, 10);
    expect(g.oldInToday).toBeCloseTo((30_000 * 138.5) / 110.2, 6);
    const behind = growth(40_000, "2016-11", 45_000)!;
    expect(behind.nominal).toBeGreaterThan(0);
    expect(behind.real).toBeLessThan(0);
    expect(growth(0, "2021-11", 45_000)).toBeNull();
  });

  it("reads the last twelve months and the annual history", () => {
    expect(lastYear()!.rise).toBeCloseTo(138.5 / 128.9 - 1, 10);
    const h = history(45_000);
    expect(h[0].year).toBe("2010");
    expect(h.find((p) => p.year === "2018")!.equivalent).toBeCloseTo((45_000 * 100) / 138.5, 6);
  });

  it("copes with missing reference data", () => {
    const empty: CpiData = { ...CPI, latest: "2030-01", monthly: {}, annual: {} };
    expect(lookback(45_000, 5, empty)).toBeNull();
    expect(lastYear(empty)).toBeNull();
    expect(history(45_000, empty)).toEqual([]);
    expect(growth(1, "2020-01", 2, "2030-01", empty)).toBeNull();
  });
});

describe("affordability", () => {
  const week = DEFAULT_WEEK;

  it("turns a price into working time and shares of pay", () => {
    const c = cost(26_100, 26_100, week)!;
    expect(c.days).toBeCloseTo(21.75, 6);
    expect(c.hours).toBeCloseTo(174, 6);
    expect(c.minutes).toBeCloseTo(10_440, 6);
    expect(c.months).toBe(1);
    expect(c.ofYear).toBeCloseTo(1 / 12, 10);
    expect(c.left).toBeUndefined();
  });

  it("only speaks of what's left when essentials were given", () => {
    expect(cost(10_000, 30_000, week, 20_000)).toMatchObject({ left: 10_000, monthsOfLeft: 1 });
    expect(cost(10_000, 30_000, week, 35_000)).toMatchObject({ left: -5_000, monthsOfLeft: null });
    expect(cost(10_000, 30_000, week, 0)).toMatchObject({ left: 30_000 });
  });

  it("has nothing to say about nothing", () => {
    expect(cost(0, 30_000, week)).toBeNull();
    expect(cost(100, 0, week)).toBeNull();
  });

  it("sizes a price against pay, not against the person", () => {
    expect(tierOf(cost(100, 30_000, week)!)).toBe("trivial");
    expect(tierOf(cost(1_000, 30_000, week)!)).toBe("small");
    expect(tierOf(cost(5_000, 30_000, week)!)).toBe("day");
    expect(tierOf(cost(20_000, 30_000, week)!)).toBe("week");
    expect(tierOf(cost(60_000, 30_000, week)!)).toBe("month");
    expect(tierOf(cost(200_000, 30_000, week)!)).toBe("months");
    expect(tierOf(cost(600_000, 30_000, week)!)).toBe("year");
    expect(tierOf(cost(5_000_000, 30_000, week)!)).toBe("years");
  });

});

describe("a new salary", () => {
  it("shows how much of a raise survives", () => {
    const r = compare(45_000, 55_000, R)!;
    expect(r.gross).toBe(10_000);
    expect(r.contributions).toBe(250); // PhilHealth's half of 5%; SSS and Pag-IBIG are already capped
    expect(r.tax).toBe(1_950); // 20% of the 9,750 left
    expect(r.takeHome).toBe(7_800);
    expect(r.kept).toBeCloseTo(0.78, 10);
    expect(r.annual).toBe(93_600);
    expect(r.prices!.from).toBe("2025-11");
  });

  it("measures it against a period that was asked for", () => {
    const r = compare(45_000, 47_000, R, "2016-11")!;
    expect(r.prices!.from).toBe("2016-11");
    expect(r.prices!.real).toBeLessThan(0);
  });

  it("handles a pay cut and refuses nonsense", () => {
    expect(compare(45_000, 40_000, R)!.takeHome).toBeLessThan(0);
    expect(compare(0, 40_000, R)).toBeNull();
    expect(compare(45_000, 0, R)).toBeNull();
  });
});

describe("minimum wages", () => {
  it("has every region, each with a rate", () => {
    expect(REGIONS).toHaveLength(17);
    for (const r of REGIONS) {
      expect(r.rates.length, r.id).toBeGreaterThan(0);
      for (const rate of r.rates) expect(rate.daily, r.id).toBeGreaterThan(300);
    }
  });

  it("picks the rate in force on the day", () => {
    const ii = region("ii")!;
    expect(rateOn(ii, "2026-12-14").daily).toBe(500);
    expect(rateOn(ii, "2026-12-16").daily).toBe(530);
    expect(rateOn(ii, "2027-04-30").daily).toBe(530);
    expect(rateOn(ii, "2027-05-01").daily).toBe(540);
    expect(nextRate(ii, "2026-12-14")!.daily).toBe(530);
    expect(rateOn(region("i")!, "2026-12-14").daily).toBe(545);
    expect(rateOn(region("ncr")!, "2026-12-14").daily).toBe(755);
    expect(monthlyEquivalent(755, 261)).toBeCloseTo(16_421.25, 6);
  });
});

describe("unsolicited realities", () => {
  const today = "2026-12-14";
  const ctx = (gross: number, extra: Partial<Context> = {}): Context => {
    const slip = payslip(gross, R);
    const year = computeYear({ year: 2026, basic: gross, week: DEFAULT_WEEK }, R);
    return { slip, takeHome: slip.takeHome, week: DEFAULT_WEEK, rules: R, today, region: region("ncr")!, year, outcome: null, raise: null, ...extra };
  };

  it("counts working days from January 1", () => {
    expect(nthWorkday(2026, 1, DEFAULT_WEEK)).toBe("2026-01-01");
    expect(nthWorkday(2026, 2, DEFAULT_WEEK)).toBe("2026-01-02");
    expect(nthWorkday(2026, 3, DEFAULT_WEEK)).toBe("2026-01-05");
    expect(nthWorkday(2026, 3, { days: 6, hours: 8 })).toBe("2026-01-03");
    expect(nthWorkday(2026, 19.24, DEFAULT_WEEK)).toBe("2026-01-28");
    expect(dayLabel("2026-01-28")).toBe("January 28");
  });

  it("dates the tax freedom day from the year's tax", () => {
    const tf = realities(ctx(45_000)).find((r) => r.id === "tax-freedom")!;
    expect(tf.figure).toBe("January 28");
    expect(realities(ctx(20_000)).some((r) => r.id === "tax-freedom")).toBe(false);
  });

  it("draws a reality only from the numbers its words already say", () => {
    const all = realities(ctx(45_000));
    const pic = (id: string) => all.find((r) => r.id === id)?.picture;
    const year = pic("tax-freedom");
    expect(year?.type === "year" && year.taken).toBeCloseTo(19.24, 1);
    const stairs = pic("marginal");
    expect(stairs?.type === "stairs" && stairs.rates[stairs.at]).toBe(0.2);
    const month = pic("subtraction");
    expect(month?.type === "month" && month.taken > 0 && month.taken < month.of).toBe(true);
    const types = all.flatMap((r) => (r.picture ? [r.picture.type] : []));
    expect(new Set(types).size).toBe(types.length);
  });

  it("puts a salary under the minimum first, and never alongside 'above it'", () => {
    const low = realities(ctx(12_000));
    expect(low[0].id).toBe("below-minimum");
    expect(low.some((r) => r.id === "minimum")).toBe(false);
    const fine = realities(ctx(45_000));
    expect(fine.some((r) => r.id === "below-minimum")).toBe(false);
    expect(fine.find((r) => r.id === "minimum")!.figure).toBe("2.7×");
  });

  it("only uses gross where there is one", () => {
    const takeHomeOnly: Context = { slip: null, takeHome: 30_000, week: DEFAULT_WEEK, rules: R, today, region: region("ncr")!, year: null, outcome: null, raise: null };
    const ids = realities(takeHomeOnly).map((r) => r.id);
    for (const needsGross of ["tax-freedom", "below-minimum", "minimum", "marginal", "ceilings", "rice", "deadline"]) expect(ids).not.toContain(needsGross);
    expect(ids).toContain("meeting");
    expect(ids).toContain("existence");
  });

  it("is the same list for the same inputs, strongest first", () => {
    const a = realities(ctx(45_000)).map((r) => r.id);
    expect(realities(ctx(45_000)).map((r) => r.id)).toEqual(a);
    const weights = realities(ctx(45_000)).map((r) => r.weight);
    expect([...weights].sort((x, y) => y - x)).toEqual(weights);
    expect(new Set(a).size).toBe(a.length);
  });

  it("knows what day it is, and only in December", () => {
    expect(realities(ctx(45_000)).find((r) => r.id === "deadline")!.figure).toBe("10 days");
    expect(realities(ctx(45_000, { today: "2026-12-26" })).some((r) => r.id === "deadline")).toBe(false);
    expect(realities(ctx(45_000, { today: "2026-06-01" })).some((r) => r.id === "deadline")).toBe(false);
    const none = computeYear({ year: 2026, basic: 45_000, week: DEFAULT_WEEK, months: 12 }, R);
    expect(realities(ctx(45_000, { year: none })).some((r) => r.id === "deadline")).toBe(false);
  });

  it("turns extra money into things, preferring a refund", () => {
    const base = ctx(45_000);
    const extra = realities(base).find((r) => r.id === "extra")!;
    expect(extra.figure).toBe("₱45,000");
    const renewal = realities({ ...base, price: { amount: 500, recurring: true } }).find((r) => r.id === "extra")!;
    expect(renewal.rows![0]).toEqual(["90", "monthly payments at your price"]);
    const outcome = reconcile(base.year!, { withheld: 53_120 });
    const refund = realities({ ...base, outcome }).find((r) => r.id === "extra")!;
    expect(refund.text).toMatch(/refund/);
    expect(refund.figure).toBe("₱10,000");
    expect(refund.rows).toContainEqual(["₱833", "a month, spread over a year"]);
    const fifteen = computeYear({ year: 2026, basic: 45_000, week: DEFAULT_WEEK, months: 15 }, R);
    const extras = realities(ctx(45_000, { year: fifteen })).find((r) => r.id === "extra")!;
    expect(extras.figure).toBe("₱126,000");
    expect(extras.text).toMatch(/the rest/);
  });

  it("keeps a bonus distinct from a 13th month and links to the figures used", () => {
    const year = computeYear({ year: 2026, basic: 45_000, week: DEFAULT_WEEK, months: 12, otherBenefits: 5000 }, R);
    const bonus = realities(ctx(45_000, { year, raise: compare(45_000, 40_000, R) })).find((r) => r.id === "extra")!;
    expect(bonus.text).not.toContain("13th");
    expect(bonus.see).toBe("year");
    expect(bonus.figure).toBe("₱5,000");
  });

  it("prices rice from the PSA, and says so", () => {
    const rice = realities(ctx(45_000)).find((r) => r.id === "rice")!;
    expect(rice.basis).toBe("official");
    expect(rice.figure).toBe("809");
  });

  it("explains brackets instead of repeating the receipt", () => {
    expect(realities(ctx(20_000)).find((r) => r.id === "marginal")!.figure).toBe("0%");
    expect(realities(ctx(45_000)).find((r) => r.id === "marginal")!.figure).toBe("20%");
  });


});

describe("realities, read cold", () => {
  const today = "2026-12-14";
  const ctx = (gross: number, extra: Partial<Context> = {}): Context => {
    const slip = payslip(gross, R);
    const year = computeYear({ year: 2026, basic: gross, week: DEFAULT_WEEK }, R);
    return { slip, takeHome: slip.takeHome, week: DEFAULT_WEEK, rules: R, today, region: region("ncr")!, year, outcome: null, raise: null, ...extra };
  };
  const all = [
    ctx(12_000),
    ctx(45_000),
    ctx(250_000),
    ctx(45_000, { price: { amount: 549, recurring: true }, raise: compare(45_000, 60_000, R), growth: { ...growth(36_000, "2021-11", 45_000)!, old: 36_000, now: 45_000 } }),
    { slip: null, takeHome: 30_000, week: DEFAULT_WEEK, rules: R, today, region: region("ncr")!, year: null, outcome: null, raise: null },
  ];

  it("says each one in whole sentences, with a figure and what the figure is", () => {
    for (const c of all)
      for (const r of realities(c)) {
        expect(r.figure, r.id).toBeTruthy();
        expect(r.unit, r.id).toBeTruthy();
        expect(r.text, r.id).toMatch(/^[A-Z₱0-9]/);
        expect(r.text, r.id).toMatch(/[.:]$/);
        if (r.quip) expect(r.quip, r.id).toMatch(/^[A-Z].*[.!?]$/);
        expect(r.text, r.id).not.toMatch(/NaN|undefined|Infinity/);
      }
  });

  it("tells a different joke on another visit, never a different number", () => {
    const a = realities({ ...ctx(45_000), seed: 1 });
    const b = realities({ ...ctx(45_000), seed: 2 });
    const facts = (items: typeof a) => items.map((r) => [r.id, r.figure, r.text]).sort();
    expect(facts(a)).toEqual(facts(b));
    expect(a.map((r) => r.id)).not.toEqual(b.map((r) => r.id));
    expect(a).toEqual(realities({ ...ctx(45_000), seed: 1 }));
    expect(a.map((r) => r.quip)).not.toEqual(b.map((r) => r.quip));
  });

  it("never jokes about being under the minimum wage", () => {
    expect(realities(ctx(12_000)).find((r) => r.id === "below-minimum")!.quip).toBeUndefined();
  });

  it("works the week's deductions out on Monday morning", () => {
    const monday = realities(ctx(45_000)).find((r) => r.id === "monday")!;
    // 14.8% of a 40-hour week is 5.9 hours: Monday from 9:00
    expect(monday.figure).toBe("14:56");
    expect(monday.text).toMatch(/5\.9 working hours/);
    const rich = realities(ctx(1_000_000)).find((r) => r.id === "monday")!;
    expect(rich.figure).toMatch(/^Tue /);
  });

  it("says what the next round number in hand would take", () => {
    const m = realities(ctx(45_000)).find((r) => r.id === "milestone")!;
    expect(m.unit).toBe("gross, to take home ₱50,000");
    const needed = Number(m.figure.replace(/[₱,]/g, ""));
    expect(payslip(needed, R).takeHome).toBeGreaterThanOrEqual(50_000);
    expect(payslip(needed - 100, R).takeHome).toBeLessThan(50_000);
  });

  it("knows Pag-IBIG stops at ₱10,000, and links each to where it's shown", () => {
    expect(realities(ctx(45_000)).find((r) => r.id === "pagibig")!.figure).toBe("₱200");
    expect(realities(ctx(8_000)).some((r) => r.id === "pagibig")).toBe(false);
    const links = realities(ctx(45_000)).filter((r) => r.id !== "minimum").map((r) => r.see);
    expect(links.every(Boolean)).toBe(true);
  });
});
