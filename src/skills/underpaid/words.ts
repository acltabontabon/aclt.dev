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

/** The same for several countries at once: one year when they share it, else each its own survey's. */
export function lensPhraseFor(lens: Lens, years: readonly (number | undefined)[]): string {
  const known = [...new Set(years.filter((y): y is number => y !== undefined))];
  if (known.length === 1) return lensPhrase(lens, known[0]);
  return lens === "fx" ? "converted at each survey year’s exchange rate" : "at each survey year’s purchasing power";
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
  "offer-tiny": [
    "A raise, technically.",
    "Your appreciation has been rounded down.",
    "Visible under a microscope. Barely.",
    "Congratulations on your new rounding error.",
  ],
  "offer-short": [
    "Thank you for your continued commitment to the organization.",
    "A meaningful increase in morale has been scheduled.",
    "The pizza party remains financially insufficient.",
    "Progress. Of a kind.",
    "Closer. The published figure remains unbothered.",
    "A step in the right direction. The direction is very long.",
  ],
  "offer-reached": [
    "The budget has mysteriously materialized.",
    "A historic breakthrough in employee appreciation.",
    "Apparently, it was within range after all.",
    "Typical, at last. Try not to let it go to your head.",
  ],
  "offer-cut": [
    "A bold counteroffer. In the wrong direction.",
    "Negotiating against yourself is still negotiating, technically.",
    "Exposure is not legal tender.",
  ],
  "offer-beyond": ["Now you’re just showing off.", "Ambition, quantified.", "Already past it. The spreadsheet is impressed and slightly concerned."],
} as const;

export type Moment = keyof typeof REMARKS;

/**
 * Around the world: one remark, chosen by the lens and by how many other
 * countries publish more for the job than the salary (`amongMood`). About
 * the situation only.
 */
export const WORLD = {
  fx: {
    most: [
      "Same job. Different spawn point.",
      "Your passport has requested a performance review.",
      "Converted at the official rate. The pain is unofficial.",
      "Capitalism, geographically distributed.",
    ],
    some: ["Mid-table, internationally. Your passport is doing an adequate job.", "Not the worst spawn point. Not the best."],
    none: ["Converted, the rest of the world is a pay cut. Enjoy it before prices weigh in.", "Every border crossing, a pay cut. On paper."],
    unknown: ["Same occupation. Different spawn point.", "Geography has entered the compensation discussion.", "Capitalism, geographically distributed."],
  },
  ppp: {
    most: [
      "Even after prices, the map is unkind.",
      "Rent has entered the chat. It didn’t help much.",
      "Adjusted for prices: the one discount that didn’t apply to you.",
      "Prices made it worse. Of course they did.",
    ],
    some: ["Prices did most of the heavy lifting here.", "Rent has entered the chat.", "The exchange rate was telling a particularly optimistic story."],
    none: ["Even adjusted for prices, the map is on your side.", "Purchasing power: finally, a ranking you win."],
    unknown: ["Unfortunately, numbers also have to pay rent.", "Same job, priced in local reality."],
  },
} as const;

/**
 * Under My market's published figure: one remark, by what matters most about
 * the figure itself (`marketNote`): its age, a lone number, an average pulled
 * up by the top end, or none of those.
 */
export const MARKET = {
  stale: [
    "The latest available evidence has a complicated relationship with the present.",
    "Your salary is being compared with a previous season of the economy.",
    "Your rent is from this year. The benchmark is not.",
    "Statistics take their time. Prices don’t.",
    "Official, sourced, and slightly vintage.",
  ],
  lone: [
    "One number, doing the job of a whole bell curve.",
    "Everyone in this job, blended into one figure. You included.",
    "No range, no percentiles. Just one average and a lot of trust.",
    "The whole job, summarised in a single digit string.",
  ],
  skewed: [
    "A few big salaries are doing a lot of work for that average.",
    "The average has been hanging out with the top earners.",
    "Averages are easily impressed.",
    "A very large salary can move an average. It can’t move a median.",
  ],
  fresh: [
    "Recent, official and unbothered.",
    "Fresh numbers. Same feelings.",
    "As current as official statistics get.",
  ],
} as const;

/**
 * One line under each uncomfortable fact, by kind and by which way the
 * difference runs. The fact itself is plain; this is the face the page makes
 * at it. About the situation only: never what an employer thinks, what anyone
 * deserves, or what to do about it.
 */
export const FACT_LINES = {
  clock: {
    below: [
      "Same afternoon. Different invoice.",
      "The afternoon slump now has a timestamp.",
      "Somewhere, a median is billing the same 4 pm at a better rate.",
      "Coffee break taken. Difference still there.",
    ],
    above: ["The rest of the day is a victory lap. A quiet one.", "After that, it’s all bonus round.", "Clocking out early, financially speaking."],
  },
  calendar: {
    below: [
      "The calendar has been informed. It did not care.",
      "Their year ends in December too. Financially, it ended sooner.",
      "Merry Christmas, statistically. Early.",
      "Happy New Year, statistically.",
    ],
    above: ["The rest of the year is, statistically, a flex.", "Ahead of schedule. The schedule has not been informed."],
  },
  rice: {
    below: ["Not a metaphor. Actual rice.", "Unli-rice, but in reverse.", "Sinangag for weeks. Someone else’s weeks.", "Measured in the only unit that matters."],
    above: ["Unli-rice, technically.", "Extra rice. Every month. Officially sourced."],
  },
  rank: {
    below: [
      "The bell curve has located you. It’s near the edge.",
      "Somebody has to make the median look good.",
      "Statistically, the lunch table is out-earning you.",
      "You are doing important work holding the average down.",
    ],
    above: ["The bell curve has located you. Favourably.", "Most of the people with your job title would like a word.", "Officially part of the upper tail."],
  },
  spread: {
    industries: [
      "Same spreadsheets. Different corporate overlord.",
      "Your skills didn’t change. The industry’s mood did.",
      "Loyalty to an industry is a surprisingly expensive hobby.",
    ],
    regions: ["Same job. Different postcode.", "Geography: the raise nobody puts in the job ad.", "Your commute has opinions about this."],
  },
  percentiles: ["Same title. Very different landlords.", "One job title, several economic classes.", "The job title is doing a lot of unpaid work."],
  crowd: {
    employment: ["Your career, summarised by a very large spreadsheet.", "One number. A lot of different employers.", "You are one row. Statistically, a small one."],
    sample: ["A few strangers with clipboards are setting your expectations.", "Small sample. Large feelings."],
  },
  abroad: ["Same job. Different spawn point.", "Your passport has requested a performance review.", "The exchange rate tells a story. Prices tell the sequel."],
  countries: {
    most: ["Even after adjusting for prices, the map is unkind.", "Adjusting for rent helped. Not that much.", "Geography has entered the compensation discussion."],
    some: ["Rent has entered the chat.", "Prices did most of the heavy lifting here."],
    none: ["Even adjusted for prices, the map is on your side.", "Every border crossing would be a pay cut. Congratulations, or condolences."],
  },
} as const;

/**
 * Under the industries and regions: one remark, chosen by how many of them
 * publish more than the salary (`amongMood`). About the situation only.
 */
export const RANKS = {
  industries: {
    most: [
      "Loyalty to an industry: a hobby with a monthly fee.",
      "The job is the same. The overlord’s budget is not.",
      "Most of the economy would pay this job more. It has not called.",
      "Your skills are portable. Your payslip, apparently, is not.",
    ],
    some: [
      "Mid-table. The industry equivalent of a participation medal.",
      "Not the worst overlord for this job. Not the best. Very on-brand.",
      "Statistically fine. Emotionally, a Tuesday.",
    ],
    none: [
      "Every industry here would be a pay cut. You found the overlord with the budget.",
      "The rest of the economy is, respectfully, below you.",
    ],
    unknown: [
      "The job description is identical. The pay is a matter of opinion.",
      "Same work. The industry decides how much it was worth.",
      "Pick an industry. Any industry. The spread is the punchline.",
    ],
  },
  regions: {
    most: ["Geography: the raise nobody puts in the job ad.", "The postcode is doing the negotiating.", "Your address appears to be underperforming."],
    some: ["Mid-table geography.", "Your postcode is doing an adequate job."],
    none: ["Every other region would be a pay cut. The map is on your side.", "Geography is on your side. Rent may disagree."],
    unknown: ["Same job. Different postcode. Different number.", "The map has opinions about this job."],
  },
} as const;

/** The what-if's installer, by what the offer does. */
export const INSTALL = {
  short: "Installing appreciation…",
  exact: "Appreciation installed.",
  beyond: "Appreciation installed. Overclocked.",
  above: "Appreciation already installed. Applying patch…",
  cut: "Uninstalling appreciation…",
} as const;

/** FNV-1a: a stable choice from a seed. */
export function pick<T>(list: readonly T[], seed: string): T {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return list[(h >>> 0) % list.length];
}
