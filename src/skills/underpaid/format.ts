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
  const [n, unit] = abs >= 1e9 ? [abs / 1e9, "B"] : abs >= 1e6 ? [abs / 1e6, "M"] : abs >= 1e4 ? [abs / 1e3, "k"] : [abs, ""];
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

/** "May 2025", "June 2024", "2024". */
export function periodName(period: string): string {
  const [y, m] = period.split("-");
  if (!m) return y;
  return `${new Date(Date.UTC(2000, Number(m) - 1, 1)).toLocaleString("en-US", { month: "long", timeZone: "UTC" })} ${y}`;
}
