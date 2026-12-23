import { describe, expect, it } from "vitest";
import { duration, parseAmount, peso, r2, tidyTyping } from "./money";
import { bracketTax, grossFor, marginalRate, pagibig, payslip, philhealth, ratesOf, sss, workdaysPerYear } from "./pay";
import { rulesOn, TAX } from "./rules";

const R = rulesOn("2026-12-14");

describe("rules by date", () => {
  it("picks the set in force on the day", () => {
    expect(rulesOn("2022-06-30").tax.from).toBe("2018-01-01");
    expect(rulesOn("2023-01-01").tax.from).toBe("2023-01-01");
    expect(R.sss.from).toBe("2025-01-01");
    expect(R.sss.mscMax).toBe(35_000);
    expect(R.philhealth.rate).toBe(0.05);
    expect(R.pagibig.maxCompensation).toBe(10_000);
    expect(R.tax.benefitsCap).toBe(90_000);
  });

  it("keeps every table continuous at its break points", () => {
    for (const tax of TAX) {
      for (const table of [tax.annual]) {
        for (let i = 1; i < table.length; i++) {
          const prev = table[i - 1];
          const at = prev.base + prev.rate * (table[i].over - prev.over);
          expect(Math.abs(at - table[i].base)).toBeLessThan(0.01);
        }
      }
    }
  });
});

describe("income tax", () => {
  it("rounds half-centavo tax ties up even at the top of the input range", () => {
    expect(bracketTax(999_999_999.30, R.tax.monthly)).toBe(349_950_208.11);
    expect(bracketTax(11_999_999_999.90, R.tax.annual)).toBe(4_199_402_499.97);
  });

  it("applies the 2023 annual table at its boundaries", () => {
    const t = R.tax.annual;
    expect(bracketTax(250_000, t)).toBe(0);
    expect(bracketTax(250_001, t)).toBe(0.15);
    expect(bracketTax(400_000, t)).toBe(22_500);
    expect(bracketTax(800_000, t)).toBe(102_500);
    expect(bracketTax(1_000_000, t)).toBe(152_500);
    expect(bracketTax(2_000_000, t)).toBe(402_500);
    expect(bracketTax(8_000_000, t)).toBe(2_202_500);
    expect(bracketTax(10_000_000, t)).toBe(2_902_500);
    expect(bracketTax(0, t)).toBe(0);
    expect(bracketTax(-5, t)).toBe(0);
  });

  it("applies the 2018–2022 table to those years", () => {
    const t = rulesOn("2020-05-01").tax.annual;
    expect(bracketTax(400_000, t)).toBe(30_000);
    expect(bracketTax(800_000, t)).toBe(130_000);
  });

  it("uses BIR's published monthly withholding table", () => {
    const t = R.tax.monthly;
    expect(bracketTax(20_833, t)).toBe(0);
    expect(bracketTax(33_332, t)).toBe(1_874.85);
    expect(bracketTax(33_333, t)).toBe(1_875);
    expect(bracketTax(66_667, t)).toBe(8_541.8);
    expect(bracketTax(166_667, t)).toBe(33_541.8);
    expect(bracketTax(700_000, t)).toBe(r2(183_541.8 + 0.35 * 33_333));
    expect(marginalRate(41_925, t)).toBe(0.2);
    expect(marginalRate(15_000, t)).toBe(0);
  });
});

describe("contributions", () => {
  it("puts SSS compensation in its ₱500 credit bracket", () => {
    expect(sss(1_000, R.sss).msc).toBe(5_000);
    expect(sss(5_249.99, R.sss).msc).toBe(5_000);
    expect(sss(5_250, R.sss).msc).toBe(5_500);
    expect(sss(19_749.99, R.sss).msc).toBe(19_500);
    expect(sss(19_750, R.sss).msc).toBe(20_000);
    expect(sss(34_749.99, R.sss).msc).toBe(34_500);
    expect(sss(34_750, R.sss).msc).toBe(35_000);
    expect(sss(500_000, R.sss).msc).toBe(35_000);
  });

  it("splits the employee's SSS share between regular SS and the provident fund", () => {
    expect(sss(45_000, R.sss)).toMatchObject({ employee: 1_750, regular: 1_000, mpf: 750, employer: 3_500 });
    expect(sss(20_000, R.sss)).toMatchObject({ employee: 1_000, regular: 1_000, mpf: 0 });
    expect(sss(0, R.sss).employee).toBe(250);
  });

  it("holds PhilHealth between its floor and ceiling", () => {
    expect(philhealth(8_000, R.philhealth).employee).toBe(250);
    expect(philhealth(45_000, R.philhealth).employee).toBe(1_125);
    expect(philhealth(100_000, R.philhealth).employee).toBe(2_500);
    expect(philhealth(250_000, R.philhealth).employee).toBe(2_500);
    expect(philhealth(33_333.33, R.philhealth).employee).toBe(833.33);
  });

  it("charges Pag-IBIG's lower rate at ₱1,500 and caps the fund salary", () => {
    expect(pagibig(1_500, R.pagibig).employee).toBe(15);
    expect(pagibig(1_500.01, R.pagibig).employee).toBe(30);
    expect(pagibig(9_000, R.pagibig).employee).toBe(180);
    expect(pagibig(50_000, R.pagibig).employee).toBe(200);
  });
});

describe("payslip", () => {
  it("works out ₱45,000 the way a payslip does", () => {
    const p = payslip(45_000, R);
    expect(p).toMatchObject({ gross: 45_000, philhealth: 1_125, pagibig: 200, contributions: 3_075, taxable: 41_925, tax: 3_593.4, takeHome: 38_331.6 });
    expect(p.sss.employee).toBe(1_750);
  });

  it("leaves ₱20,000 untaxed", () => {
    expect(payslip(20_000, R)).toMatchObject({ contributions: 1_700, tax: 0, takeHome: 18_300 });
  });

  it("handles a salary in the first bracket", () => {
    expect(payslip(25_000, R)).toMatchObject({ contributions: 2_075, tax: 313.8, takeHome: 22_611.2 });
  });

  it("stays sane at the extremes", () => {
    expect(payslip(0, R).gross).toBe(0);
    const tiny = payslip(300, R);
    expect(tiny.takeHome).toBeLessThan(0); // the floors are real: SSS counts ₱5,000, PhilHealth ₱10,000
    const huge = payslip(5_000_000, R);
    expect(huge.contributions).toBe(1_750 + 2_500 + 200);
    expect(huge.marginal).toBe(0.35);
  });

  it("assigns odd premium centavos to the employer after rounding the premium", () => {
    expect(philhealth(20_000.21, R.philhealth)).toMatchObject({ premium: 1000.01, employee: 500 });
    expect(philhealth(20_000.30, R.philhealth)).toMatchObject({ premium: 1000.02, employee: 500.01 });
    expect(philhealth(20_000.69, R.philhealth)).toMatchObject({ premium: 1000.03, employee: 500.01 });
  });

  it("charges Employees’ Compensation only to the employer at the salary credit boundary", () => {
    expect(sss(14_749.99, R.sss)).toMatchObject({ msc: 14_500, ec: 10, employee: 725 });
    expect(sss(14_750, R.sss)).toMatchObject({ msc: 15_000, ec: 30, employee: 750 });
    expect(payslip(45_000, R).sss).toMatchObject({ employer: 3500, ec: 30 });
  });

  it("finds the gross a take-home would come from", () => {
    expect(Math.abs((grossFor(38_331.6, R) ?? 0) - 45_000)).toBeLessThanOrEqual(0.01);
    expect(grossFor(18_300, R)).toBe(20_000);
    expect(grossFor(0, R)).toBeNull();
    expect(grossFor(1_000_000_000, R)).toBeNull();
    expect(grossFor(payslip(1_000_000_000, R).takeHome, R)).toBeLessThanOrEqual(1_000_000_000);
    const g = grossFor(123_456.78, R)!;
    expect(payslip(g, R).takeHome).toBeGreaterThanOrEqual(123_456.78);
    expect(payslip(g - 0.02, R).takeHome).toBeLessThan(123_456.78);
  });

  it("finds the smallest gross, not a later one, where take-home dips at a new SSS bracket", () => {
    // ₱5,743.76 keeps ₱5,103.88; at ₱5,750 the next credit costs ₱25 more, and the take-home is only reached again at ₱5,769.27
    expect(payslip(5_743.76, R).takeHome).toBe(5_103.88);
    expect(payslip(5_760, R).takeHome).toBeLessThan(5_103.88);
    expect(grossFor(5_103.88, R)).toBe(5_743.76);
  });

  it("round-trips every take-home to the smallest gross that reaches it", () => {
    for (let g = 600; g <= 700_000; g += 37.13) {
      const t = payslip(g, R).takeHome;
      const back = grossFor(t, R)!;
      expect(back, String(g)).toBeLessThanOrEqual(g + 0.0001);
      expect(payslip(back, R).takeHome, String(g)).toBeGreaterThanOrEqual(t);
      // nothing smaller gets there
      expect(payslip(Math.max(0, back - 0.01), R).takeHome, String(g)).toBeLessThan(t);
    }
  });

  it("only lets take-home fall at the bracket edges the law sets", () => {
    let prev = payslip(0, R).takeHome;
    for (let g = 0.25; g <= 1_000_000; g += 0.25) {
      const now = payslip(g, R).takeHome;
      if (now < prev - 1e-9) {
        const sssEdge = g >= 5_250 && g <= 34_750 && Math.abs((g - 5_250) % 500) < 0.26;
        const pagibigEdge = g > 1_500 && g < 1_500.5;
        expect(sssEdge || pagibigEdge, `take-home fell at ${g}`).toBe(true);
        expect(prev - now).toBeLessThanOrEqual(25);
      }
      prev = now;
    }
  });

  it("divides by the estimated scheduled days", () => {
    expect(workdaysPerYear({ days: 5, hours: 8 })).toBe(261);
    expect(workdaysPerYear({ days: 6, hours: 8 })).toBe(313);
    const r = ratesOf(26_100, { days: 5, hours: 8 });
    expect(r.day).toBeCloseTo(1_200, 6);
    expect(r.hour).toBeCloseTo(150, 6);
    expect(r.minute).toBeCloseTo(2.5, 6);
  });
});

describe("reading amounts", () => {
  it("reads what people type", () => {
    expect(parseAmount("45000")).toEqual({ kind: "ok", value: 45_000 });
    expect(parseAmount("45,000.50")).toEqual({ kind: "ok", value: 45_000.5 });
    expect(parseAmount("₱ 45,000")).toEqual({ kind: "ok", value: 45_000 });
    expect(parseAmount("PHP45000")).toEqual({ kind: "ok", value: 45_000 });
    expect(parseAmount("45k")).toEqual({ kind: "ok", value: 45_000 });
    expect(parseAmount("1.2m")).toEqual({ kind: "ok", value: 1_200_000 });
    expect(parseAmount("45 000")).toEqual({ kind: "ok", value: 45_000 });
    expect(parseAmount("0")).toEqual({ kind: "ok", value: 0 });
    for (const bad of ["45,", "45,0", "50,00", "1,23,400"]) expect(parseAmount(bad).kind).toBe("invalid");
    for (const good of ["₱50,000", "50,000", "50000", "PHP 50 000"]) expect(parseAmount(good)).toEqual({ kind: "ok", value: 50_000 });
    expect(parseAmount("45000.")).toEqual({ kind: "ok", value: 45_000 });
    // how often is said after the amount, the way people say it
    for (const said of ["45,000/month", "45k/mo", "₱45,000 a month", "45,000 pesos per month", "45000 monthly"]) expect(parseAmount(said), said).toEqual({ kind: "ok", value: 45_000 });
    for (const said of ["540,000 a year", "540k/yr", "₱540,000 annually"]) {
      expect(parseAmount(said, "year"), said).toEqual({ kind: "ok", value: 540_000 });
      expect(parseAmount(said), said).toEqual({ kind: "invalid", reason: expect.stringMatching(/by the year/) });
    }
    expect(parseAmount("45,000 a month", "year").kind).toBe("invalid");
    expect(parseAmount("")).toEqual({ kind: "empty" });
    expect(parseAmount("   ")).toEqual({ kind: "empty" });
  });

  it("refuses what isn't an amount", () => {
    for (const bad of ["-5000", "abc", "4.5.6", "45kk", "1e5", "2000000000", ",5", "45,,000"]) expect(parseAmount(bad).kind, bad).toBe("invalid");
  });

  it("writes pesos like a receipt", () => {
    expect(peso(38_331.6)).toBe("₱38,331.60");
    expect(peso(-3_075)).toBe("−₱3,075.00");
    expect(peso(1_234.5, { cents: false })).toBe("₱1,235");
    expect(tidyTyping("45000")).toBe("45,000");
    expect(tidyTyping("45000.")).toBe("45,000.");
    expect(tidyTyping("12k")).toBe("12k");
  });

  it("says durations in a readable unit", () => {
    expect(duration(30, 8)).toBe("30 minutes");
    expect(duration(150, 8)).toBe("2.5 hours");
    expect(duration(60 * 8 * 3, 8)).toBe("3 working days");
    expect(duration(0.5, 8)).toBe("30 seconds");
  });
});
