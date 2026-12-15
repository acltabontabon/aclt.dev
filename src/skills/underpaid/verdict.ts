import type { Comparison } from "./compare";
import { TINY } from "./whatif-core";
import { REMARKS, pick, type Moment } from "./words";

/**
 * What the page says first, from the comparison alone: which way the
 * salary sits from the benchmark, and which moment the remark is for. Pure;
 * tested in underpaid.test.ts.
 */

/** Within this share of the benchmark, the headline says "right around" instead of a number. */
export const NEAR = 0.01;

export type Direction = "none" | "exact" | "near" | "below" | "above";

export function direction(c: Comparison | null): Direction {
  if (!c) return "none";
  if (c.difference === 0) return "exact";
  if (Math.abs(c.difference) <= c.benchmark * NEAR) return "near";
  return c.difference > 0 ? "below" : "above";
}

/**
 * The moment a remark is for. An offer being tried takes precedence over the
 * real salary; a benchmark older than a year and a half turns "above" into
 * "caught up with {year}" (true of any figure from that year).
 */
export function moment(actual: Comparison | null, offer: Comparison | null, stale: boolean): Moment {
  if (!actual) return "none";
  if (offer && offer.salary !== actual.salary) {
    if (offer.salary < actual.salary) return "offer-cut";
    if (actual.difference <= 0) return "offer-beyond";
    if (offer.difference > 0) return offer.salary / actual.salary - 1 < TINY ? "offer-tiny" : "offer-short";
    return "offer-reached";
  }
  const d = direction(actual);
  if (d === "exact" || d === "near") return "level";
  if (d === "above") return stale ? "caught-up" : "above";
  return actual.below >= 0.25 ? "far-below" : "below";
}

/** An average this far above the median is called pulled up. */
export const SKEWED = 0.1;

export type MarketNote = "stale" | "lone" | "skewed" | "fresh";

/**
 * What My market's one remark is about: the benchmark's age first, then what
 * a lone figure can't say, then an average pulled up by the top end.
 * Never the salary, so the remark stays put while an amount is typed.
 */
export function marketNote(years: number, lone: boolean, meanOverMedian: number | null): MarketNote {
  if (years >= 1.5) return "stale";
  if (lone) return "lone";
  if (meanOverMedian !== null && meanOverMedian >= SKEWED) return "skewed";
  return "fresh";
}

export function remark(m: Moment, seed: string, year: string): string {
  return pick(REMARKS[m], seed + "|" + m).replace("{year}", year);
}
