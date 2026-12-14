import type { Tier } from "./afford";

/**
 * What The Cost of Existing says, kept apart from what it calculates. One
 * remark at a time, chosen by what happened (or by the block's seed where
 * nothing distinguishes one moment from another), never instead of a number
 * and never about the person's circumstances.
 */

export const TAGLINE = "Being alive is a recurring expense.";

/** Under the cross-section, once there's a salary. */
export const RECEIPT = [
  "Your consciousness has been successfully monetized.",
  "Gross salary is a work of fiction.",
  "The government has entered the chat.",
  "Financially operational. Existentially pending.",
  "Capitalism appreciates your continued participation.",
];

export const TAKE_HOME_ONLY = "Take-home is the part that survived. What it survived is between your payslip and HR.";

export const EMPTY = ["The meter is running either way.", "Type a number. It's only a number. That's the problem."];
export const ZERO = "Zero. The cheapest way to exist, and not yet available.";

/** The lenses: a plain name to find it by, and the one it goes by. */
export const LENSES = {
  receipt: { tab: "the receipt", title: "What Survived" },
  time: { tab: "your time", title: "What Your Time Is Worth" },
  year: { tab: "the year", title: "The Annual Corporate Apology" },
  inflation: { tab: "inflation", title: "The Slow Death of Money" },
  price: { tab: "a price", title: "Was It Worth the Meetings?" },
  raise: { tab: "a raise", title: "Suffering, But Better Compensated" },
  sources: { tab: "sources", title: "The Fine Print" },
} as const;

export const SUBTRACTION = "Government-Sponsored Subtraction";

export const TIME = ["Every minute is billable. To you, mostly.", "Time is money. Here's the exchange rate."];

export const INFLATION = ["Inflation: the subscription you never agreed to.", "Unfortunately, inflation doesn't require your consent.", "Your purchasing power has left the group chat."];

export const KEPT_UP = "It kept up. A raise that was a raise. Frame it.";
export const FELL_BEHIND = "Congratulations on your nominal promotion.";
export const EXACTLY = "Exactly level with prices: you ran very hard to stay in the same place.";

export const AFFORD: Record<Tier, string> = {
  trivial: "Barely a rounding error in your day. Capitalism appreciates your enthusiasm.",
  small: "Less than a day. Was it worth all those stand-ups?",
  day: "A few days of your life, in exchange for a thing. Was it worth all those stand-ups?",
  week: "Weeks of meetings, distilled into one checkout button.",
  month: "That's not a purchase. That's a commitment.",
  months: "That's not a purchase. That's a relationship.",
  year: "Your future self would like a word.",
  years: "Years. Your future self would like several words.",
};

export const SUBSCRIPTION = "Small monthly amounts are how big yearly amounts stay out of sight.";

/** By how much of the raise survives: chosen by the arithmetic, never by the person. */
export function raiseLine(kept: number, gross: number): string {
  if (gross < 0) return "A smaller number. Sometimes the right move costs money; the math doesn't judge.";
  if (gross === 0) return "The same number. A lateral move, financially speaking.";
  if (kept >= 0.85) return "Most of it survives. The brackets were looking the other way.";
  if (kept >= 0.72) return "More responsibilities. Marginally more ramen.";
  return "The number went up. The government noticed first.";
}

export const REFUND = "Congratulations. You've won your own money.";
export const DEFICIENCY = "The BIR would like a little more of you, please.";
export const EVEN = "Withheld and owed agree. The rarest outcome in taxation: nothing.";

export const THIRTEENTH = ["The annual ritual of receiving money you already earned.", "Not a bonus. A twelfth of what you already earned, paid late on purpose."];

export const PRIVACY = "Your salary is none of my business.";
export const PRIVACY_LINE = "Worked out in this tab. Nothing is sent, logged or put in the address bar.";

/** One of a few lines, the same one for as long as a block lives. */
export function pickLine(lines: readonly string[], seed: number): string {
  return lines[Math.abs(Math.floor(seed)) % lines.length];
}
