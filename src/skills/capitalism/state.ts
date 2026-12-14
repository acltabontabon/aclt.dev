import { isRecord } from "../lib/storage";
import { parseAmount } from "./money";
import { DEFAULT_WEEK, type Workweek } from "./pay";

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
  previousTaxable: string;
  previousWithheld: string;
  oldAmount: string;
  oldPeriod: string;
  price: string;
  essentials: string;
  proposed: string;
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
  previousTaxable: "",
  previousWithheld: "",
  oldAmount: "",
  oldPeriod: "",
  price: "",
  essentials: "",
  proposed: "",
};

const text = (v: unknown, max = 24) => (typeof v === "string" ? v.slice(0, max) : "");

/** What a stored value may be: anything else is dropped field by field. */
export function cleanInputs(raw: unknown): Inputs | undefined {
  if (!isRecord(raw)) return undefined;
  const week = isRecord(raw.week) ? raw.week : {};
  const hours = typeof week.hours === "number" && week.hours >= 1 && week.hours <= 16 ? Math.round(week.hours) : DEFAULT_WEEK.hours;
  const earlier = Array.isArray(raw.earlier)
    ? raw.earlier
        .filter(isRecord)
        .slice(0, 6)
        .map((e) => ({ until: typeof e.until === "number" && e.until >= 2 && e.until <= 12 ? Math.round(e.until) : 7, amount: text(e.amount) }))
    : [];
  return {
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
    previousTaxable: text(raw.previousTaxable),
    previousWithheld: text(raw.previousWithheld),
    oldAmount: text(raw.oldAmount),
    oldPeriod: /^\d{4}-\d{2}$/.test(text(raw.oldPeriod)) ? text(raw.oldPeriod) : "",
    price: text(raw.price),
    essentials: text(raw.essentials),
    proposed: text(raw.proposed),
  };
}

/** An amount if one was typed and it reads; otherwise null (empty and invalid are both "not given"). */
export function amountOf(value: string): number | null {
  const p = parseAmount(value);
  return p.kind === "ok" ? p.value : null;
}

/** A count of days: whole or half days, never negative. */
export function daysOf(value: string): number {
  const n = Number(value.trim());
  return Number.isFinite(n) && n > 0 ? Math.min(366, Math.round(n * 2) / 2) : 0;
}
