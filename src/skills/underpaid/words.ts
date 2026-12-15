import type { MarketId } from "./data";
export const NOTHING = "We could lie to you, but that would make us a recruitment platform.";

export const basis: Record<MarketId, string> = {
  PH: "Basic + regular cash allowances. No overtime, bonuses or 13th month.",
  US: "Straight-time pay including tips, commissions and production bonuses. Excludes overtime.",
  AU: "Weekly cash earnings including overtime and regular bonuses. Full-time, non-managerial adults.",
  SG: "Resident gross pay including overtime, allowances and commissions. Excludes bonuses.",
  CA: "Hourly wages including tips and commissions. Assumes 40 hours a week for 52 weeks.",
  GB: "Full-time gross pay including overtime, commissions and bonuses. Provisional figures.",
  JP: "Scheduled pay including regular allowances. Excludes overtime and bonuses.",
};

export const agency: Record<MarketId, string> = { PH: "PSA", US: "BLS", CA: "Job Bank", GB: "ONS", AU: "ABS", JP: "MHLW", SG: "MOM" };
export const sections = { market: "My market", industries: "Industries", regions: "Regions", world: "Around the world" };
export type Section = keyof typeof sections;
export const titles = { industries: "Same Job. Different Corporate Overlord.", regions: "Same job, different postcode.", world: "Alternate Corporate Timelines" };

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
