import raw from "./data/cpi.json";

/**
 * Purchasing power from the PSA's Consumer Price Index (2018=100). Every
 * figure here is a ratio of two published index values for comparable
 * periods: a month against the same month, a year's average against another
 * year's. Nothing is projected; a period the data doesn't have is null.
 */

export interface CpiData {
  series: string;
  publisher: string;
  sources: { label: string; url: string; read: string }[];
  notes: string;
  latest: string;
  monthly: Record<string, number>;
  annual: Record<string, number>;
}

export const CPI = raw as CpiData;

/** "2026-11" or "2016" (an annual average). */
export type Period = string;

export function cpiAt(period: Period, data: CpiData = CPI): number | undefined {
  return /^\d{4}$/.test(period) ? data.annual[period] : data.monthly[period];
}

/** The same month, `years` earlier. */
function yearsBefore(period: Period, years: number): Period {
  const [y, m] = period.split("-");
  return m ? `${Number(y) - years}-${m}` : String(Number(y) - years);
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export function periodLabel(period: Period): string {
  const [y, m] = period.split("-");
  return m ? `${MONTHS[Number(m) - 1]} ${y}` : `${y} (average)`;
}

export function shortPeriod(period: Period): string {
  const [y, m] = period.split("-");
  return m ? `${MONTHS[Number(m) - 1].slice(0, 3)} ${y}` : y;
}

/** What `amount` at `from` prices is worth at `to` prices. */
export function restate(amount: number, from: Period, to: Period, data: CpiData = CPI): number | null {
  const a = cpiAt(from, data);
  const b = cpiAt(to, data);
  if (a === undefined || b === undefined || a <= 0) return null;
  return (amount * b) / a;
}

export interface Lookback {
  then: Period;
  now: Period;
  /** Today's amount, in the money of `then`. */
  equivalent: number;
  /** How much prices rose: 0.48 = 48%. */
  rise: number;
  /** What a peso of `then` buys now, as a share: 0.68 = 68 centavos' worth. */
  power: number;
}

/** Today's amount (at the latest released month's prices) seen from `years` back. */
export function lookback(amount: number, years: number, data: CpiData = CPI): Lookback | null {
  const now = data.latest;
  const then = yearsBefore(now, years);
  const a = cpiAt(then, data);
  const b = cpiAt(now, data);
  if (a === undefined || b === undefined) return null;
  return { then, now, equivalent: (amount * a) / b, rise: b / a - 1, power: a / b };
}

/** Today's amount seen from any month the index has: the same as `lookback`, by month instead of by years. */
export function since(amount: number, then: Period, data: CpiData = CPI): Lookback | null {
  const now = data.latest;
  const a = cpiAt(then, data);
  const b = cpiAt(now, data);
  if (a === undefined || b === undefined || a <= 0) return null;
  return { then, now, equivalent: (amount * a) / b, rise: b / a - 1, power: a / b };
}

/** Five years before the latest month: a sensible place to start looking back. */
export function defaultPeriod(data: CpiData = CPI): Period {
  const [y, m] = data.latest.split("-");
  return `${Number(y) - 5}-${m}`;
}

/** Every month the index has, oldest first. */
export function series(data: CpiData = CPI): { period: Period; cpi: number }[] {
  return Object.entries(data.monthly)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([period, cpi]) => ({ period, cpi }));
}

/** Annual averages, oldest first, with today's amount in each year's money. */
export function history(amount: number, data: CpiData = CPI): { year: string; cpi: number; equivalent: number }[] {
  const latest = cpiAt(data.latest, data);
  if (latest === undefined) return [];
  return Object.entries(data.annual)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([year, cpi]) => ({ year, cpi, equivalent: (amount * cpi) / latest }));
}

export interface Growth {
  from: Period;
  to: Period;
  /** Salary growth in pesos: 0.25 = 25%. */
  nominal: number;
  /** Growth after prices: positive means it buys more than it used to. */
  real: number;
  /** The raise that would only have kept up. */
  needed: number;
  /** The old salary in today's money. */
  oldInToday: number;
}

/** Whether a salary grew faster than prices between two periods. */
export function growth(oldSalary: number, from: Period, newSalary: number, to: Period = CPI.latest, data: CpiData = CPI): Growth | null {
  const a = cpiAt(from, data);
  const b = cpiAt(to, data);
  if (a === undefined || b === undefined || oldSalary <= 0) return null;
  const prices = b / a;
  return { from, to, nominal: newSalary / oldSalary - 1, real: newSalary / oldSalary / prices - 1, needed: prices - 1, oldInToday: oldSalary * prices };
}

/** Prices over the last year: the latest month against the same month a year before. */
export function lastYear(data: CpiData = CPI): { from: Period; to: Period; rise: number } | null {
  const to = data.latest;
  const from = yearsBefore(to, 1);
  const a = cpiAt(from, data);
  const b = cpiAt(to, data);
  if (a === undefined || b === undefined) return null;
  return { from, to, rise: b / a - 1 };
}

/** Months a visitor can name for an old salary: every month the data has, newest first. */
export function months(data: CpiData = CPI): Period[] {
  return Object.keys(data.monthly).sort().reverse();
}

