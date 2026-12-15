import { MARKETS, type Measure } from "./data";

/**
 * Money and shares the way this page says them: whole units (published pay
 * isn't more precise than that), the market's own sign, and a short form
 * for axis labels. Rounding happens here and only here.
 */

const SIGNS: Record<string, string> = Object.fromEntries(MARKETS.map((m) => [m.currency, m.sign]));
const whole = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });

export function signOf(currency: string): string {
  return SIGNS[currency] ?? currency + " ";
}

/** ₱45,000, −₱1,200, +$3,400. Rounded to `round` units first (10 by default for amounts over 10,000: survey figures aren't exact to the peso). */
export function money(value: number, currency: string, opts: { sign?: boolean; round?: number } = {}): string {
  const abs = Math.abs(value);
  const step = opts.round ?? (abs >= 10_000 ? 10 : 1);
  const body = whole.format(Math.round(abs / step) * step);
  const sign = value < 0 && Math.round(abs / step) > 0 ? "−" : opts.sign && value > 0 ? "+" : "";
  return `${sign}${signOf(currency)}${body}`;
}

/** ₱150k, $1.2M: for scales and tight rows. */
export function short(value: number, currency: string): string {
  const abs = Math.abs(value);
  const [n, unit] = abs >= 1e6 ? [abs / 1e6, "M"] : abs >= 1e4 ? [abs / 1e3, "k"] : [abs, ""];
  const digits = unit && n < 10 ? 1 : 0;
  const body = unit ? (Math.round(n * 10 ** digits) / 10 ** digits).toString() : whole.format(Math.round(n));
  return `${value < 0 ? "−" : ""}${signOf(currency)}${body}${unit}`;
}

/** 21.6%; whole numbers from 100% up; never "0.0%" for something that isn't zero. */
export function pct(share: number): string {
  const p = share * 100;
  if (p !== 0 && Math.abs(p) < 0.1) return p > 0 ? "<0.1%" : "−<0.1%";
  return `${Math.abs(p) >= 100 ? Math.round(p) : (Math.round(p * 10) / 10).toFixed(1)}%`;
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

export const MEASURE_SHORT: Record<Measure, string> = { p10: "p10", p25: "p25", median: "median", p75: "p75", p90: "p90", mean: "avg" };

/** "May 2025", "June 2024", "2024". */
export function periodName(period: string): string {
  const [y, m] = period.split("-");
  if (!m) return y;
  return `${new Date(Date.UTC(2000, Number(m) - 1, 1)).toLocaleString("en-US", { month: "long", timeZone: "UTC" })} ${y}`;
}

export function count(n: number): string {
  if (n >= 1e6) return `${(Math.round(n / 1e5) / 10).toString()} million`;
  return whole.format(n);
}
