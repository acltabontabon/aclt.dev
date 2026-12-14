import type { Payslip } from "./pay";

/**
 * The parts a month's gross is divided into, in the order a payslip takes
 * them, with the names they go by: on a receipt line, and as who a stretch
 * of the working day is for.
 */

export type PartId = "tax" | "sss" | "philhealth" | "pagibig" | "kept";

export const LABELS: Record<PartId, string> = {
  tax: "Withholding tax",
  sss: "SSS",
  philhealth: "PhilHealth",
  pagibig: "Pag-IBIG",
  kept: "Take-home",
};

/** Who a stretch of the day goes to. */
export const NAMES: Record<string, string> = {
  tax: "the BIR",
  sss: "SSS",
  philhealth: "PhilHealth",
  pagibig: "Pag-IBIG",
};

export const DEDUCTIONS: PartId[] = ["tax", "sss", "philhealth", "pagibig"];

export function partsOf(slip: Payslip): { id: PartId; value: number }[] {
  return [
    { id: "tax", value: slip.tax },
    { id: "sss", value: slip.sss.employee },
    { id: "philhealth", value: slip.philhealth },
    { id: "pagibig", value: slip.pagibig },
    { id: "kept", value: Math.max(0, slip.takeHome) },
  ];
}
