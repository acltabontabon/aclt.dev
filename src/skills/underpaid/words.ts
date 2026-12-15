import { marketInfo, type MarketId, type SalaryRecord } from "./data";
import type { Lens } from "./compare";

/**
 * The Loyalty Tax's words. Plain where they describe a number; the jokes are
 * only ever about the situation the numbers describe, never about what an
 * employer thinks, what anyone should earn, or what anyone is owed.
 */

export const NOTHING = "We could lie to you, but that would make us a recruitment platform.";

/** What each market's benchmark counts, in one line. */
export const basis: Record<MarketId, string> = {
  PH: "Basic pay + regular allowances. No overtime, bonuses or 13th month.",
  US: "Straight-time pay incl. commissions and tips. No overtime.",
  AU: "Weekly cash earnings incl. overtime and regular bonuses. Full-time adults.",
  SG: "Gross monthly wage incl. overtime and allowances. No bonuses.",
  CA: "Hourly wages incl. tips and commissions, × 40 hours × 52 weeks.",
  GB: "Gross annual pay incl. overtime and bonuses. Provisional.",
  JP: "Scheduled monthly pay with regular allowances. No overtime or bonuses.",
};

export const agency: Record<MarketId, string> = { PH: "PSA", US: "BLS", CA: "Job Bank", GB: "ONS", AU: "ABS", JP: "MHLW", SG: "MOM" };
export const sections = { market: "My market", industries: "Industries", regions: "Regions", world: "Around the world" };
export type Section = keyof typeof sections;
export const titles = { industries: "Same Job. Different Corporate Overlord.", regions: "Same Job. Different Postcode.", world: "Alternate Corporate Timelines" };

/** Explicit invitations to change roles. Never feed these matches into a calculation. */
export const related: Record<string, string[]> = {
  "qa-tester": ["software-developer", "systems-analyst"],
  "data-analyst": ["systems-analyst", "database-administrator"],
  "data-scientist": ["data-analyst", "systems-analyst"],
  "project-manager": ["it-manager", "systems-analyst"],
  "security-analyst": ["network-engineer", "systems-administrator"],
  "ux-designer": ["graphic-designer", "web-developer"],
  bookkeeper: ["accountant", "office-clerk"],
  "administrative-assistant": ["office-clerk", "receptionist"],
};

export const MEASURE_WORD = { mean: "average", median: "median" } as const;

/**
 * What a benchmark is, said the way it was published: "industry average",
 * "national median", "Ontario median". An industry figure is never called
 * national, and a median never an average.
 */
export function scopeOf(record: Pick<SalaryRecord, "industry" | "area">, measure: "mean" | "median"): string {
  const word = MEASURE_WORD[measure];
  if (record.industry) return `industry ${word}`;
  if (record.area.level === "region") return `${record.area.name} ${word}`;
  return `national ${word}`;
}

/** "the published industry average", "the United States' national median". */
export function benchmarkName(t: { record: Pick<SalaryRecord, "industry" | "area">; measure: "mean" | "median"; market: MarketId }, home: MarketId): string {
  const scope = scopeOf(t.record, t.measure);
  if (t.market === home) return `the published ${scope}`;
  const name = marketInfo(t.market).name;
  return `${name}${name.endsWith("s") ? "’" : "’s"} ${scope}`;
}

export function lensPhrase(lens: Lens, year: number): string {
  return lens === "fx" ? `converted at ${year} exchange rates` : `at ${year} purchasing power`;
}

// --- remarks -----------------------------------------------------------------

/**
 * One remark for each moment, picked by a hash of what is being compared
 * (never the amount, so it doesn't change with every keystroke). `{year}` is
 * the survey's year.
 */
export const REMARKS = {
  none: ["Your employer has a number in mind. Now so do you."],
  below: [
    "Apparently, “competitive salary” was open to interpretation.",
    "The budget appears to have experienced other priorities.",
    "Your annual performance review has entered the conversation.",
    "There appears to be room for a conversation.",
  ],
  "far-below": [
    "Less of a gap, more of a scenic overlook.",
    "The published figure and your payslip appear never to have met.",
    "There appears to be room for several conversations.",
  ],
  level: ["We have successfully achieved average.", "Statistically indistinguishable from typical. Congratulations, or condolences."],
  above: [
    "An unexpectedly pleasant encounter with mathematics.",
    "The spreadsheet has no further questions.",
    "You appear to have negotiated successfully with capitalism.",
    "A rare moment of statistical peace.",
  ],
  "caught-up": ["Congratulations. You have caught up with {year}.", "Ahead of {year}. The present has not reported back yet."],
  "offer-short": [
    "Thank you for your continued commitment to the organization.",
    "A meaningful increase in morale has been scheduled.",
    "The pizza party remains financially insufficient.",
    "Progress. Of a kind.",
  ],
  "offer-reached": [
    "The budget has mysteriously materialized.",
    "A historic breakthrough in employee appreciation.",
    "Apparently, it was within range after all.",
  ],
  "offer-cut": ["A bold counteroffer. In the wrong direction.", "Negotiating against yourself is still negotiating, technically."],
  "offer-beyond": ["Now you’re just showing off.", "Ambition, quantified."],
} as const;

export type Moment = keyof typeof REMARKS;

/** Lines for the comparison between countries, one per occupation. */
export const WORLD = [
  "Same occupation. Different spawn point.",
  "Geography has entered the compensation discussion.",
  "Your passport has requested a performance review.",
  "Capitalism, geographically distributed.",
];

/** When purchasing power changes the picture. */
export const PRICES = {
  narrower: ["Rent has entered the chat.", "The exchange rate was telling a particularly optimistic story.", "Unfortunately, numbers also have to pay rent."],
  wider: ["Prices made it worse. Of course they did."],
};

/** For a benchmark older than a year and a half. */
export const STALE = [
  "The latest available evidence has a complicated relationship with the present.",
  "Your salary is being compared with a previous season of the economy.",
];

/** FNV-1a: a stable choice from a seed. */
export function pick<T>(list: readonly T[], seed: string): T {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return list[(h >>> 0) % list.length];
}
