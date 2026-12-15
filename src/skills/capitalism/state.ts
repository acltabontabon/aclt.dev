import { isISODate } from "../lib/days";
import { isRecord } from "../lib/storage";
import { parseAmount } from "./money";
import { DEFAULT_WEEK, workdaysPerYear, type Workweek } from "./pay";
import { monthsOf } from "./year";

/**
 * Everything the visitor has typed, as typed. Held in the view for the
 * session; written to this device only after "Remember on this device"
 * (act.capitalism), and gone with "forget".
 */

export interface Inputs {
  mode: "gross" | "net";
  amount: string;
  week: Workweek;
  region: string;
  start: string;
  earlier: { until: number; amount: string }[];
  unpaidDays: string;
  otherBenefits: string;
  withheld: string;
  additional: string;
  previousExempt: string;
  previousTaxable: string;
  previousWithheld: string;
  oldAmount: string;
  oldPeriod: string;
  price: string;
  /** Whether the price comes every month (a subscription) rather than once. */
  recurring: boolean;
  essentials: string;
  proposed: string;
  /** Months of pay a year, the 13th included (12–16). */
  months: number;
  /** When the working day starts, in minutes since midnight: only where the day is drawn as a clock. */
  dayStart: number;
}

export const STORE_KEY = "act.capitalism";

export const EMPTY_INPUTS: Inputs = {
  mode: "gross",
  amount: "",
  week: DEFAULT_WEEK,
  region: "ncr",
  start: "",
  earlier: [],
  unpaidDays: "",
  otherBenefits: "",
  withheld: "",
  additional: "",
  previousExempt: "",
  previousTaxable: "",
  previousWithheld: "",
  oldAmount: "",
  oldPeriod: "",
  price: "",
  recurring: false,
  essentials: "",
  proposed: "",
  months: 13,
  dayStart: 9 * 60,
};

const text = (v: unknown, max = 64) => (typeof v === "string" && v.length <= max ? v : "");

/** Philippine payroll follows Manila dates even when the visitor is abroad. */
export function payrollDate(now: number): string {
  return new Date(now + 8 * 3_600_000).toISOString().slice(0, 10);
}

/** What a stored value may be: anything else is dropped field by field. */
export function cleanInputs(raw: unknown, year?: number): Inputs | undefined {
  if (!isRecord(raw)) return undefined;
  const week = isRecord(raw.week) ? raw.week : {};
  const hours = typeof week.hours === "number" && week.hours >= 1 && week.hours <= 16 ? Math.round(week.hours) : DEFAULT_WEEK.hours;
  const earlier = Array.isArray(raw.earlier)
    ? raw.earlier
        .filter(isRecord)
        .slice(0, 6)
        .map((e) => ({ until: typeof e.until === "number" && e.until >= 2 && e.until <= 12 ? Math.round(e.until) : 7, amount: text(e.amount) }))
    : [];
  const inputs: Inputs = {
    mode: raw.mode === "net" ? "net" : "gross",
    amount: text(raw.amount),
    week: { days: week.days === 6 ? 6 : 5, hours },
    region: text(raw.region, 12) || "ncr",
    start: /^\d{4}-\d{2}-\d{2}$/.test(text(raw.start)) ? text(raw.start) : "",
    earlier,
    unpaidDays: text(raw.unpaidDays, 6),
    otherBenefits: text(raw.otherBenefits),
    withheld: text(raw.withheld),
    additional: text(raw.additional),
    previousExempt: text(raw.previousExempt),
    previousTaxable: text(raw.previousTaxable),
    previousWithheld: text(raw.previousWithheld),
    oldAmount: text(raw.oldAmount),
    oldPeriod: /^\d{4}-\d{2}$/.test(text(raw.oldPeriod)) ? text(raw.oldPeriod) : "",
    price: text(raw.price),
    recurring: raw.recurring === true,
    essentials: text(raw.essentials),
    proposed: text(raw.proposed),
    months: monthsOf(raw.months),
    dayStart: typeof raw.dayStart === "number" && raw.dayStart >= 0 && raw.dayStart <= 14 * 60 ? Math.round(raw.dayStart / 30) * 30 : EMPTY_INPUTS.dayStart,
  };
  // Unversioned entries were created by the 2026 calculator.
  if (year === undefined || (raw.taxYear ?? 2026) === year) return inputs;
  return {
    ...inputs,
    start: "", earlier: [], unpaidDays: "", otherBenefits: "", withheld: "", additional: "",
    previousExempt: "", previousTaxable: "", previousWithheld: "",
  };
}

/** An amount if one was typed and it reads; otherwise null (empty and invalid are both "not given"). */
export function amountOf(value: string): number | null {
  const p = parseAmount(value);
  return p.kind === "ok" ? p.value : null;
}

/** Blank optional fields mean none. An unfinished edit must never produce a tax verdict. */
export function annualError(i: Inputs, year: number, cap: number): string | null {
  if (i.start && (!isISODate(i.start) || !i.start.startsWith(year + "-"))) return `Choose a start date in ${year} or clear it for a full year.`;
  const days = i.unpaidDays.trim();
  if (days && (!/^(?:\d+(?:\.[05])?|\.5)$/.test(days) || Number(days) > workdaysPerYear(i.week)))
    return "Enter unpaid leave in whole or half working days, such as 2.5.";
  if (i.earlier.some((e) => !(Number(amountOf(e.amount)) > 0))) return "Enter each previous monthly basic or remove the unused change.";
  if (new Set(i.earlier.map((e) => e.until)).size !== i.earlier.length) return "Choose a different effective month for each salary change.";
  if (i.start && i.earlier.some((e) => e.until <= Number(i.start.slice(5, 7)))) return "Salary changes must follow your starting month.";
  if ([i.withheld, i.otherBenefits, i.additional, i.previousTaxable, i.previousWithheld, i.previousExempt].some((v) => parseAmount(v).kind === "invalid"))
    return "Check the highlighted amounts before using the annual figures.";
  if ([i.previousTaxable, i.previousWithheld, i.previousExempt].some((v) => v.trim()) &&
      [i.previousTaxable, i.previousWithheld, i.previousExempt].some((v) => !v.trim()))
    return "Enter all three previous-employer amounts from Form 2316. Use 0 for none.";
  if ((amountOf(i.previousExempt) ?? 0) > cap) return "Previous exempt benefits exceed the annual exemption.";
  return null;
}
