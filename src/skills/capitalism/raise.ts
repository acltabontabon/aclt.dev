import { CPI, cpiAt, lastYear, type Period } from "./inflation";
import { r2 } from "./money";
import { payslip, type Payslip } from "./pay";
import type { Rules } from "./rules";

/**
 * A proposed salary against the current one, through the same payslip: how
 * much of the raise is left after tax and contributions, and how it compares
 * with prices over a stated period.
 */

export interface Raise {
  now: Payslip;
  next: Payslip;
  gross: number;
  grossRate: number;
  takeHome: number;
  takeHomeRate: number;
  tax: number;
  contributions: number;
  /** Of each extra peso of gross, how much is kept. */
  kept: number;
  annual: number;
  /** Against prices over the period: the real change in take-home. */
  prices?: { from: Period; to: Period; rise: number; real: number };
}

export function compare(current: number, proposed: number, rules: Rules, since?: Period | null): Raise | null {
  if (!(current > 0) || !(proposed > 0)) return null;
  const now = payslip(current, rules);
  const next = payslip(proposed, rules);
  const gross = r2(next.gross - now.gross);
  const takeHome = r2(next.takeHome - now.takeHome);
  let prices: Raise["prices"];
  const period = since ? { from: since, to: CPI.latest } : lastYear();
  if (period) {
    const a = cpiAt(period.from);
    const b = cpiAt(period.to);
    if (a !== undefined && b !== undefined && now.takeHome > 0) {
      const rise = b / a - 1;
      prices = { from: period.from, to: period.to, rise, real: next.takeHome / now.takeHome / (1 + rise) - 1 };
    }
  }
  return {
    now,
    next,
    gross,
    grossRate: gross / now.gross,
    takeHome,
    takeHomeRate: now.takeHome > 0 ? takeHome / now.takeHome : 0,
    tax: r2(next.tax - now.tax),
    contributions: r2(next.contributions - now.contributions),
    kept: gross !== 0 ? takeHome / gross : 0,
    annual: r2(takeHome * 12),
    prices,
  };
}
