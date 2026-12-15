import type { Standing } from "./compare";

/**
 * What The Loyalty Tax says, kept apart from what it calculates. The joke
 * is aimed at corporate absurdity and economic circumstance, never at the
 * person, their job, their country or what they earn; it never stands in
 * for a label or a number; and it shrinks when the evidence does: a remark
 * that sounds certain is only made when the comparison is exact.
 */

export const NAME = "The Loyalty Tax";
export const TAGLINE = "Your employer knows your market value. Do you?";

/** One remark per standing: the strong one when the match is exact and current, the humble one otherwise. */
export const VERDICT: Record<Standing, { strong: string; weak: string }> = {
  "well-below": {
    strong: "Your loyalty appears to have a substantial monetary value. Just not to you.",
    weak: "Below the published range. Your optimism has been adjusted for available data.",
  },
  below: {
    strong: "Your employer appreciates your generosity.",
    weak: "Below the closest published figure. The spreadsheet is hedging.",
  },
  level: {
    strong: "Suspiciously reasonable.",
    weak: "About level with the closest published figure. Suspiciously reasonable, give or take a classification.",
  },
  within: {
    strong: "Suspiciously reasonable.",
    weak: "Inside the published range. Suspiciously reasonable, probably.",
  },
  above: {
    strong: "Capitalism has experienced an unexpected malfunction.",
    weak: "Above the closest published figure. Capitalism may have malfunctioned. Unconfirmed.",
  },
  "well-above": {
    strong: "Capitalism has experienced an unexpected malfunction. Please don't report it.",
    weak: "Above the published range. A malfunction, or a different job with the same name.",
  },
};

/** When the market publishes nothing for the occupation. */
export const NOTHING = "We could lie to you, but that would make us a recruitment platform.";
export const NOTHING_ANYWHERE = "Insufficient evidence to ruin your morning.";

/** Before a salary is typed: the market figure stands alone. */
export const WAITING = [
  "Type your salary to compare. Or don't. Ignorance is also a compensation strategy.",
  "Add your salary for the uncomfortable part. It stays in this tab.",
];

/** The sections, by what they are about, and what they're called. */
export const SECTIONS = {
  regions: { title: "Location, Location, Financial Disappointment.", aside: "Apparently, geography was part of the compensation package." },
  industries: { title: "Same Job. Different Corporate Overlord.", aside: "Apparently, the industry you chose was also a financial decision." },
  world: { title: "Alternate Corporate Timelines", aside: "What this job pays where you didn't spawn." },
  method: { title: "The Fine Print" },
} as const;

export const PRIVACY = "Your salary never leaves this tab.";
export const PRIVACY_LINE = "Benchmarks are bundled with the page; the comparison happens here. Nothing about your pay is sent, logged or put in a link.";

export const NOT_ADVICE =
  "Published statistics for understanding, not a valuation of anyone, an offer, or advice to negotiate, resign or move. A benchmark describes many people's jobs; yours is one.";

export function pick<T>(list: readonly T[], seed: number): T {
  return list[Math.abs(seed) % list.length];
}
