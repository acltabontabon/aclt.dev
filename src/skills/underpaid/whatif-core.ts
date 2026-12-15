import { convertPer, type Comparison } from "./compare";

/**
 * What a hypothetical raise or offer comes to, beside the real salary and
 * the same benchmark: arithmetic only, never a forecast. Pure; tested in
 * underpaid.test.ts. Words are WhatIf.tsx's.
 */

/** Estimated days on a five-day week before holidays, as in /capitalism. */
export const WORKDAYS = 261;

/** Under this, a raise that still falls short is "tiny". */
export const TINY = 0.03;

export interface Outcome {
  /** The offer less the salary, per period, and as a share of the salary. */
  change: number;
  share: number;
  /** The offer against the benchmark: positive while still below it. */
  gap: number;
  /** While still below: the further raise, as a share of the offer, that would reach the benchmark. */
  rest: number;
  /** The raise, as a share of the real salary, that would just reach the benchmark (0 when already there). */
  needed: number;
  /** While still below: the day of the year by which someone on the benchmark has made the offer's year. */
  day: number | null;
  /** The change over a year and per working day. */
  yearly: number;
  perDay: number;
  /** The year's price rise, when known, and what the raise is worth against it. */
  prices: { rise: number; real: number; to: string } | null;
}

export function outcome(actual: Comparison, offer: Comparison, prices: { rise: number; to: string } | null): Outcome {
  const change = offer.salary - actual.salary;
  const share = change / actual.salary;
  const yearly = convertPer(change, actual.per, "year");
  return {
    change,
    share,
    gap: offer.difference,
    rest: offer.raise,
    needed: actual.raise,
    day: offer.difference > 0 ? Math.max(1, Math.ceil((365 * offer.salary) / offer.benchmark)) : null,
    yearly,
    perDay: yearly / WORKDAYS,
    prices: prices && share > 0 ? { rise: prices.rise, real: (1 + share) / (1 + prices.rise) - 1, to: prices.to } : null,
  };
}

/** The installer bar: where the salary, the offer and the benchmark end, on one scale from zero. */
export interface Install {
  max: number;
  now: number;
  offer: number;
  benchmark: number;
  /** The offer in what a year-ago amount bought, when prices are known. */
  bought: number | null;
  /** How much of the benchmark the offer is (passes 1 above it). */
  progress: number;
}

export function install(now: number, offer: number, benchmark: number, rise: number | null): Install {
  const bought = rise !== null && rise > -1 && rise !== 0 ? offer / (1 + rise) : null;
  return { max: Math.max(now, offer, benchmark) * 1.02, now, offer, benchmark, bought, progress: offer / benchmark };
}

/** Where a value sits along the bar, as a percentage of its length. */
export function along(value: number, max: number): number {
  return max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0;
}
