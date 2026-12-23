import { describe, expect, it } from "vitest";
import { DEFAULT_WEEK } from "./pay";
import { rulesOn } from "./rules";
import { basicByMonth, computeYear, monthsOf, reconcile, workedByMonth } from "./year";

const R = rulesOn("2026-12-14");
const base = { year: 2026, week: DEFAULT_WEEK };

describe("the 13th month", () => {
  it("is a twelfth of a full year's basic, and tax-free under the cap", () => {
    const y = computeYear({ ...base, basic: 45_000 }, R);
    expect(y.basicEarned).toBe(540_000);
    expect(y.thirteenth).toBe(45_000);
    expect(y.exempt13).toBe(45_000);
    expect(y.taxable13).toBe(0);
    expect(y.taxOn13).toBe(0);
    expect(y.net13).toBe(45_000);
  });

  it("taxes only what goes past ₱90,000", () => {
    const y = computeYear({ ...base, basic: 100_000 }, R);
    expect(y.thirteenth).toBe(100_000);
    expect(y.taxable13).toBe(10_000);
    // 1,146,600 regular taxable + 10,000 → the 25% bracket
    expect(y.taxable).toBe(1_156_600);
    expect(y.taxDue).toBe(191_650);
    expect(y.taxOn13).toBe(2_500);
    expect(y.net13).toBe(97_500);
  });

  it("shares the cap with other benefits", () => {
    const y = computeYear({ ...base, basic: 100_000, otherBenefits: 20_000 }, R);
    expect(y.taxableBenefits).toBe(30_000);
    expect(y.taxable13).toBe(10_000);
    // the excess costs 25% × 30,000; the 13th month's third of it is its own
    expect(y.taxOn13).toBe(2_500);
    const small = computeYear({ ...base, basic: 30_000, otherBenefits: 60_000 }, R);
    expect(small.taxableBenefits).toBe(0);
    const over = computeYear({ ...base, basic: 30_000, otherBenefits: 70_000 }, R);
    expect(over.taxableBenefits).toBe(10_000);
    expect(over.taxable13).toBe(0); // the exemption covers the 13th month first
    expect(over.taxOn13).toBe(0);
  });

  it("prorates a start during the year", () => {
    expect(workedByMonth(2026, "2026-07-01")).toEqual([0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1]);
    expect(workedByMonth(2026, "2025-03-15").every((w) => w === 1)).toBe(true);
    expect(workedByMonth(2026, "2027-01-01").every((w) => w === 0)).toBe(true);
    expect(workedByMonth(2026, "not a date").every((w) => w === 1)).toBe(true);
    expect(computeYear({ ...base, basic: 30_000, start: "2026-07-01" }, R).thirteenth).toBe(15_000);
    const mid = computeYear({ ...base, basic: 30_000, start: "2026-07-16" }, R);
    expect(mid.months[6].worked).toBeCloseTo(16 / 31, 10);
    expect(mid.basicEarned).toBe(165_483.87);
    expect(mid.thirteenth).toBe(13_790.32);
  });

  it("checks one month of service before projecting a statutory payment", () => {
    expect(computeYear({ ...base, basic: 50_000, start: "2026-12-01" }, R).thirteenth).toBe(4_166.67);
    expect(computeYear({ ...base, basic: 50_000, start: "2026-12-02" }, R).thirteenth).toBe(0);
  });

  it("combines two employers once and shares one benefits cap", () => {
    const tax = { previousTaxable: 300_000, previousExempt: 80_000, previousWithheld: 7_500, additional: 20_000, withheld: 40_000 };
    const y = computeYear({ ...base, basic: 50_000, start: "2026-07-01" }, R, tax);
    // Six months less 6 × 3,200, plus 15,000 excess benefits, 20,000 extra pay and 300,000 prior taxable.
    expect(y).toMatchObject({ taxable: 615_800, thirteenth: 25_000, exempt13: 10_000, taxDue: 65_660, ownTax: 58_160, kept: 267_640 });
    expect(reconcile(y, tax)).toMatchObject({ kind: "deficiency", difference: -18_160 });
  });

  it("follows raises during the year", () => {
    expect(basicByMonth(50_000, [{ until: 7, basic: 40_000 }])).toEqual([40, 40, 40, 40, 40, 40, 50, 50, 50, 50, 50, 50].map((k) => k * 1000));
    expect(basicByMonth(50_000, [{ until: 4, basic: 30_000 }, { until: 9, basic: 40_000 }])).toEqual([30, 30, 30, 40, 40, 40, 40, 40, 50, 50, 50, 50].map((k) => k * 1000));
    // nonsense months are ignored, not guessed at
    expect(basicByMonth(50_000, [{ until: 1, basic: 1 }, { until: 14, basic: 1 }])).toEqual(Array(12).fill(50_000));
    // a raise that came the January after: the whole year was at the old basic
    expect(basicByMonth(50_000, [{ until: 13, basic: 40_000 }])).toEqual(Array(12).fill(40_000));
    expect(computeYear({ ...base, basic: 50_000, earlier: [{ until: 7, basic: 40_000 }] }, R).thirteenth).toBe(45_000);
  });

  it("takes unpaid days out of the basic earned", () => {
    const y = computeYear({ ...base, basic: 30_000, unpaidDays: 3 }, R);
    expect(y.unpaid).toBe(4_137.93);
    expect(y.basicEarned).toBe(355_862.07);
    expect(y.thirteenth).toBe(29_655.17);
    // never below nothing
    expect(computeYear({ ...base, basic: 30_000, unpaidDays: 10_000 }, R).thirteenth).toBe(0);
  });

  it("adds up the year", () => {
    const y = computeYear({ ...base, basic: 45_000 }, R);
    expect(y.contributions).toBe(36_900);
    expect(y.taxable).toBe(503_100);
    expect(y.taxDue).toBe(43_120);
    expect(y.gross).toBe(585_000);
    expect(y.kept).toBe(504_980);
  });
});

describe("months past the 13th, and bonuses", () => {
  it("counts each extra month like the 13th, all sharing one exemption", () => {
    const y = computeYear({ ...base, basic: 45_000, months: 15 }, R);
    expect(y.pay).toBe(15);
    expect(y.thirteenth).toBe(45_000);
    expect(y.extraMonths).toBe(90_000);
    expect(y.benefits).toBe(135_000);
    expect(y.exempt13).toBe(45_000);
    expect(y.taxableBenefits).toBe(45_000);
    // 503,100 regular taxable + 45,000 over the cap = 548,100: 22,500 + 20% × 148,100
    expect(y.taxable).toBe(548_100);
    expect(y.taxDue).toBe(52_120);
    expect(y.taxOnBenefits).toBe(9_000);
    expect(y.taxOn13).toBe(0); // the 13th month took the exemption first
    expect(y.netBenefits).toBe(126_000);
    expect(y.gross).toBe(675_000);
    expect(y.kept).toBe(675_000 - 36_900 - 52_120);
  });

  it("puts extra months and other bonuses under the same cap", () => {
    const a = computeYear({ ...base, basic: 30_000, months: 14, otherBenefits: 20_000 }, R);
    expect(a.benefits).toBe(80_000);
    expect(a.taxableBenefits).toBe(0);
    expect(a.taxOnBenefits).toBe(0);
    const b = computeYear({ ...base, basic: 30_000, months: 14, otherBenefits: 40_000 }, R);
    expect(b.taxableBenefits).toBe(10_000);
    // same total as typing the 14th month in as a bonus
    expect(b.taxDue).toBe(computeYear({ ...base, basic: 30_000, otherBenefits: 70_000 }, R).taxDue);
  });

  it("prorates the extra months the way it prorates the 13th", () => {
    const y = computeYear({ ...base, basic: 30_000, start: "2026-07-01", months: 14 }, R);
    expect(y.thirteenth).toBe(15_000);
    expect(y.extraMonths).toBe(15_000);
  });

  it("can go without a 13th month, and keeps bonuses taxed right", () => {
    const y = computeYear({ ...base, basic: 100_000, months: 12, otherBenefits: 100_000 }, R);
    expect(y.thirteenth).toBe(0);
    expect(y.net13).toBe(0);
    expect(y.taxableBenefits).toBe(10_000);
    expect(y.taxOn13).toBe(0);
    expect(y.gross).toBe(1_300_000);
  });

  it("only takes months it knows", () => {
    expect(monthsOf(15)).toBe(15);
    expect(monthsOf(40)).toBe(16);
    expect(monthsOf(3)).toBe(12);
    expect(monthsOf("15")).toBe(13);
    expect(computeYear({ ...base, basic: 45_000 }, R).pay).toBe(13);
  });
});

describe("reconciliation", () => {
  const year = computeYear({ ...base, basic: 45_000 }, R);

  it("has no answer without what was withheld", () => {
    expect(reconcile(year, {})).toEqual({ kind: "unknown", taxDue: 43_120, missing: "withheld" });
    expect(reconcile(year, { withheld: null })).toMatchObject({ kind: "unknown" });
    expect(reconcile(year, { withheld: Number.NaN })).toMatchObject({ kind: "unknown" });
  });

  it("distinguishes even a centavo from an exact match", () => {
    expect(reconcile(year, { withheld: 43_120 })).toMatchObject({ kind: "even", difference: 0 });
    expect(reconcile(year, { withheld: 43_120.01 })).toMatchObject({ kind: "refund", difference: 0.01 });
    expect(reconcile(year, { withheld: 40_000, previousTaxable: 1 })).toMatchObject({ kind: "unknown" });
    expect(reconcile(year, { withheld: 43_020 })).toMatchObject({ kind: "deficiency", difference: -100 });
  });

  it("says refund or deficiency, by how much", () => {
    expect(reconcile(year, { withheld: 50_000 })).toMatchObject({ kind: "refund", difference: 6_880 });
    expect(reconcile(year, { withheld: 40_000 })).toMatchObject({ kind: "deficiency", difference: -3_120 });
  });

  it("counts a previous employer and extra pay", () => {
    const tax = { withheld: 40_000, additional: 20_000, previousTaxable: 100_000, previousWithheld: 15_000 };
    const y = computeYear({ ...base, basic: 45_000, start: "2026-03-01" }, R, tax);
    // ten months here: 450,000 less 30,750 contributions, plus 120,000 from elsewhere
    expect(y.taxable).toBe(539_250);
    expect(y.taxDue).toBe(50_350);
    expect(reconcile(y, tax)).toMatchObject({ kind: "refund", withheld: 55_000, difference: 4_650 });
    // what this job alone keeps doesn't include the other employer's tax
    expect(y.gross).toBe(507_500);
    expect(y.kept).toBe(426_400);
  });
});

describe("across salaries", () => {
  it("never lowers the year's tax as the basic rises, and keeps the 13th month's parts whole", () => {
    let prev = 0;
    for (let basic = 1_000; basic <= 1_000_000; basic += 997) {
      const y = computeYear({ ...base, basic }, R);
      expect(y.taxDue, String(basic)).toBeGreaterThanOrEqual(prev);
      prev = y.taxDue;
      expect(Math.abs(y.thirteenth - basic), String(basic)).toBeLessThan(0.01);
      expect(Math.abs(y.exempt13 + y.taxable13 - y.thirteenth), String(basic)).toBeLessThan(0.011);
      expect(y.kept, String(basic)).toBeLessThanOrEqual(y.gross);
    }
  });

  it("never reports a refund or shortfall without the amount withheld", () => {
    for (const basic of [5_000, 45_000, 250_000]) {
      const y = computeYear({ ...base, basic }, R);
      for (const withheld of [undefined, null, -1, Number.NaN]) expect(reconcile(y, { withheld }).kind).toBe("unknown");
      expect(reconcile(y, { withheld: 0 }).kind).toBe(y.taxDue > 0 ? "deficiency" : "even");
    }
  });
});
