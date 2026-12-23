import { describe, expect, it } from "vitest";
import { annualError, cleanInputs, EMPTY_INPUTS, payrollDate, taxYearOf, type Inputs } from "./state";

describe("payroll inputs", () => {
  const error = (patch: Partial<Inputs>) => annualError({ ...EMPTY_INPUTS, ...patch }, 2026, 90_000);

  it("changes years at midnight in Manila, and keeps last year's figures with last year", () => {
    expect(payrollDate(Date.parse("2026-12-31T15:59:59Z"))).toBe("2026-12-31");
    expect(payrollDate(Date.parse("2026-12-31T16:00:00Z"))).toBe("2027-01-01");
    const saved = { taxYear: 2026, amount: "50000", start: "2026-07-01", previousExempt: "80000", withheld: "40000" };
    expect(cleanInputs(saved, 2026)).toMatchObject({ start: saved.start, withheld: saved.withheld, taxYear: null });
    // in January the 2316 being read is about the year before
    const january = cleanInputs(saved, 2027)!;
    expect(january).toMatchObject({ amount: saved.amount, start: saved.start, withheld: saved.withheld, taxYear: 2026 });
    expect(taxYearOf(january, 2027)).toBe(2026);
    // a year later they're nobody's business
    expect(cleanInputs(january, 2028)).toMatchObject({ amount: saved.amount, start: "", previousExempt: "", withheld: "", taxYear: null });
    // with nothing typed for a year there is nothing to keep: the new year it is
    expect(cleanInputs({ taxYear: 2026, amount: "50000" }, 2027)).toMatchObject({ amount: "50000", taxYear: null });
    expect(taxYearOf({ taxYear: null }, 2027)).toBe(2027);
    expect(taxYearOf({ taxYear: 2024 }, 2027)).toBe(2027);
  });

  it("keeps missing information distinct from a reported zero", () => {
    expect(error({ previousTaxable: "0" })).toMatch(/2316/);
    expect(error({ previousTaxable: "0", previousWithheld: "0", previousExempt: "0" })).toBeNull();
    expect(error({ previousTaxable: "0", previousWithheld: "0", previousExempt: "90000.01" })).toMatch(/exemption/);
    expect(error({ additional: "2..5" })).toBeTruthy();
    expect(error({ withheld: "2..5" })).toBeTruthy();
    expect(error({ withheld: "0" })).toBeNull();
  });

  it("rejects impossible dates, ambiguous changes and unsupported leave fractions", () => {
    expect(error({ start: "2026-02-29" })).toBeTruthy();
    expect(error({ start: "2027-01-04" })).toBeTruthy();
    // before the year: a full year of it, not a mistake
    expect(error({ start: "2025-12-01" })).toBeNull();
    expect(error({ start: "2025-12-01", earlier: [{ until: 7, amount: "40000" }] })).toBeNull();
    const change = { until: 7, amount: "40000" };
    expect(error({ earlier: [change, change] })).toBeTruthy();
    expect(error({ earlier: [change], start: "2026-07-02" })).toBeTruthy();
    expect(error({ earlier: [{ until: 7, amount: "" }] })).toBeTruthy();
    expect(error({ unpaidDays: "1.25" })).toBeTruthy();
    expect(error({ unpaidDays: ".5" })).toBeNull();
  });
});
