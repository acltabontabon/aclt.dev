import { delta } from "./compare";
import { MARKETS, type Measure } from "./data";

const SIGNS: Record<string, string> = Object.fromEntries(MARKETS.map((m) => [m.currency, m.sign]));
const cents = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const whole = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });

export function signOf(currency: string): string {
  return SIGNS[currency] ?? currency + " ";
}

export const numerals = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });

/** Preserve published cents. A converted non-zero sliver must never read as zero. */
export function money(value: number, currency: string, opts: { sign?: boolean } = {}): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? "−" : opts.sign && value > 0 ? "+" : "";
  const body =
    abs > 0 && abs < 0.005 ? "<" + signOf(currency) + "0.01" : signOf(currency) + (Number.isInteger(Math.round(abs * 100) / 100) ? whole : cents).format(abs);
  return sign + body;
}

/** ₱150k, $1.2M: for scales and tight rows. */
export function short(value: number, currency: string): string {
  const abs = Math.abs(value);
  const [n, unit] = abs >= 1e9 ? [abs / 1e9, "B"] : abs >= 1e6 ? [abs / 1e6, "M"] : abs >= 1e3 ? [abs / 1e3, "k"] : [abs, ""];
  const digits = unit && n < 10 ? 1 : 0;
  const body = unit ? (Math.round(n * 10 ** digits) / 10 ** digits).toString() : whole.format(Math.round(n));
  return `${value < 0 ? "−" : ""}${signOf(currency)}${body}${unit}`;
}

/** 21.6%; whole numbers from 100% up; never "0.0%" for something that isn't zero. */
export function pct(share: number): string {
  const p = share * 100;
  if (p < 100 && p >= 99.95) return "<100%";
  if (p !== 0 && Math.abs(p) < 0.1) return p > 0 ? "<0.1%" : "−<0.1%";
  return `${Math.abs(p) >= 100 ? whole.format(p) : (Math.round(p * 10) / 10).toFixed(1)}%`;
}

/** 2.4×, 1.15× */
export function times(ratio: number): string {
  return `${ratio >= 10 ? Math.round(ratio) : (Math.round(ratio * 10) / 10).toFixed(1)}×`;
}

export const MEASURE_NAME: Record<Measure, string> = {
  p10: "10th percentile",
  p25: "25th percentile",
  median: "median",
  p75: "75th percentile",
  p90: "90th percentile",
  mean: "average",
};

/** Spelled by hand, never by Intl: the page is prerendered in Node and hydrated in the browser, and both must say the same. */
export const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"] as const;

/** "May 2025", "June 2024", "2024". */
export function periodName(period: string): string {
  const [y, m] = period.split("-");
  if (!m) return y;
  return `${MONTH_NAMES[Number(m) - 1]} ${y}`;
}

/**
 * Whole currency units, for reading: cents only when whole units would hide
 * an amount that isn't zero, or when asked for. Exact figures stay in the
 * receipts (`money`).
 */
export function cash(value: number, currency: string, opts: { sign?: boolean; digits?: 0 | 2 } = {}): string {
  const abs = Math.abs(value);
  if (opts.digits === 2 || (abs > 0 && abs < 0.5)) return money(value, currency, opts);
  const sign = value < 0 && Math.round(abs) > 0 ? "−" : opts.sign && value > 0 ? "+" : "";
  return sign + signOf(currency) + whole.format(Math.round(abs));
}

/**
 * A salary, a benchmark and the difference between them, rounded the same
 * way so the three always add up on the page: whole units, unless the
 * difference is small enough that whole units would blur it (under 100 of a
 * currency with cents, or under one of anything), then cents for all three.
 */
export function trio(salary: number, benchmark: number, currency: string) {
  const exact = Math.abs(delta(benchmark, salary));
  const rounded = Math.abs(Math.round(benchmark) - Math.round(salary));
  const digits: 0 | 2 = exact > 0 && (rounded === 0 || (currency !== "JPY" && exact < 100)) ? 2 : 0;
  const difference = digits ? Math.abs(Math.round(benchmark * 100) - Math.round(salary * 100)) / 100 : rounded;
  return {
    digits,
    salary: cash(salary, currency, { digits }),
    benchmark: cash(benchmark, currency, { digits }),
    difference: digits && difference === 0 && exact > 0 ? `<${signOf(currency)}0.01` : cash(difference, currency, { digits }),
    value: difference || exact,
  };
}

/** "2 years", "7 months": how long ago a survey's reference period was. */
export function ago(years: number): string {
  const months = Math.max(0, Math.round(years * 12));
  if (months < 12) return months <= 1 ? "a month" : `${months} months`;
  const y = Math.floor(months / 12);
  const rest = months - y * 12;
  if (y === 1) return rest >= 6 ? "a year and a half" : "a year";
  return `${y}${rest >= 6 ? "½" : ""} years`;
}
