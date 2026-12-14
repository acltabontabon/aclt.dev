import type { Tier } from "./afford";

/**
 * What The Cost of Existing says, kept apart from what it calculates. One
 * remark at a time, chosen by what happened (or by the block's seed where
 * nothing distinguishes one moment from another), never instead of a number
 * and never about the person's circumstances.
 */

export const RECEIPT = ["Gross salary is a work of fiction.", "Congratulations. You've monetized your consciousness.", "The government has entered the chat."];

export const TAKE_HOME_ONLY = "Take-home is the part that survived. What it survived is between your payslip and HR.";

export const EMPTY = ["The meter is running either way.", "Type a number. It's only a number. That's the problem."];

export const INFLATION = ["Unfortunately, inflation doesn't require your consent.", "Your purchasing power has left the group chat."];

export const KEPT_UP = "It kept up. A raise that was a raise. Frame it.";
export const FELL_BEHIND = "Was that a promotion or just an inflation adjustment?";
export const EXACTLY = "Exactly level with prices: you ran very hard to stay in the same place.";

export const AFFORD: Record<Tier, string> = {
  trivial: "Barely a rounding error in your day. Capitalism appreciates your enthusiasm.",
  small: "Less than a day. Was it worth all those stand-ups?",
  day: "A few days of your life, in exchange for a thing. Was it worth all those stand-ups?",
  week: "Weeks of meetings, distilled into one checkout button.",
  month: "That's not a purchase. That's a commitment.",
  months: "That's not a purchase. That's a commitment.",
  year: "Your future self would like a word.",
  years: "Years. Your future self would like several words.",
};

export const RAISE = "Congratulations on your promotion. Let's see how much of it survived.";
export const RAISE_CUT = "A smaller number. Sometimes the right move costs money; the math doesn't judge.";

export const REFUND = "Congratulations. You've won your own money.";
export const DEFICIENCY = "The BIR would like a little more of you, please.";
export const EVEN = "Withheld and owed agree. The rarest outcome in taxation: nothing.";

export const THIRTEENTH = ["The annual corporate apology, legally required.", "Not a bonus. A twelfth of what you already earned, paid late on purpose."];

export const PRIVACY = "Your salary is none of my business.";
export const PRIVACY_LINE = "No accounts. No tracking. Your suffering stays local.";

/** One of a few lines, the same one for as long as a block lives. */
export function pickLine(lines: readonly string[], seed: number): string {
  return lines[Math.abs(Math.floor(seed)) % lines.length];
}
