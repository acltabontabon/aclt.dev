import { convertPer, type Comparison } from "./compare";

/**
 * What a hypothetical raise or offer comes to, beside the real salary and
 * the same benchmark: arithmetic only, never a forecast. Pure; tested in
 * underpaid.test.ts. Words are WhatIf.tsx's.
 */

/** Working days in a year on a five-day week (DOLE's factor, also /capitalism's). */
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
