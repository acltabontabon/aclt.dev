import { ratesOf, type Workweek } from "./pay";
import type { Price } from "./prices";

/**
 * A price, in the currency people actually pay with: their working time.
 * Everything is relative to take-home pay; whether something is affordable
 * is only said when essential expenses were given, and even then as what's
 * left, never as a verdict.
 */

export interface Cost {
  price: number;
  minutes: number;
  hours: number;
  days: number;
  /** Months of take-home. */
  months: number;
  ofMonth: number;
  /** Of twelve months' take-home (the 13th month aside). */
  ofYear: number;
  /** With essential expenses: what's left each month, and how many of those it takes. */
  left?: number;
  monthsOfLeft?: number | null;
}

export function cost(price: number, takeHome: number, week: Workweek, essentials?: number | null): Cost | null {
  if (!(price > 0) || !(takeHome > 0)) return null;
  const rates = ratesOf(takeHome, week);
  const out: Cost = {
    price,
    minutes: price / rates.minute,
    hours: price / rates.hour,
    days: price / rates.day,
    months: price / takeHome,
    ofMonth: price / takeHome,
    ofYear: price / (takeHome * 12),
  };
  if (essentials !== undefined && essentials !== null && essentials >= 0) {
    const left = takeHome - essentials;
    out.left = left;
    out.monthsOfLeft = left > 0 ? price / left : null;
  }
  return out;
}

export type Tier = "trivial" | "small" | "day" | "week" | "month" | "months" | "year" | "years";

/** How big a price is next to pay: the remark is chosen by this, never by the person. */
export function tierOf(c: Cost): Tier {
  if (c.hours < 1) return "trivial";
  if (c.days < 1) return "small";
  if (c.days < 5) return "day";
  if (c.months < 1) return "week";
  if (c.months < 3) return "month";
  if (c.months < 12) return "months";
  if (c.months < 36) return "year";
  return "years";
}

export interface Equivalent {
  price: Price;
  count: number;
}

/**
 * What an extra amount comes to in things, as illustrations: whole things
 * only, and only where there's at least one of them and not absurdly many.
 */
export function equivalents(amount: number, prices: readonly Price[]): Equivalent[] {
  return prices.map((price) => ({ price, count: Math.floor(amount / price.amount) })).filter((e) => e.count >= 1 && e.count < 1_000_000);
}
