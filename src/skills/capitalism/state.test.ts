import { describe, expect, it } from "vitest";
import { annualError, cleanInputs, EMPTY_INPUTS, payrollDate, type Inputs } from "./state";

describe("payroll inputs", () => {
  const error = (patch: Partial<Inputs>) => annualError({ ...EMPTY_INPUTS, ...patch }, 2026, 90_000);

  it("changes years at midnight in Manila and retires only year-specific figures", () => {
    expect(payrollDate(Date.parse("2026-12-31T15:59:59Z"))).toBe("2026-12-31");
    expect(payrollDate(Date.parse("2026-12-31T16:00:00Z"))).toBe("2027-01-01");
    const saved = { taxYear: 2026, amount: "50000", start: "2026-07-01", previousExempt: "80000", withheld: "40000" };
    expect(cleanInputs(saved, 2026)).toMatchObject({ start: saved.start, withheld: saved.withheld });
    expect(cleanInputs(saved, 2027)).toMatchObject({ amount: saved.amount, start: "", previousExempt: "", withheld: "" });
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
    expect(error({ start: "2025-12-01" })).toBeTruthy();
    const change = { until: 7, amount: "40000" };
    expect(error({ earlier: [change, change] })).toBeTruthy();
    expect(error({ earlier: [change], start: "2026-07-02" })).toBeTruthy();
    expect(error({ earlier: [{ until: 7, amount: "" }] })).toBeTruthy();
    expect(error({ unpaidDays: "1.25" })).toBeTruthy();
    expect(error({ unpaidDays: ".5" })).toBeNull();
  });
});
