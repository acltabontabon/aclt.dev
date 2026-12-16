import type { Preset } from "./leave";
import { monthsWithBreaks, type Plan, type Setup } from "./optimize";
import { breaksOf, LONG } from "./plan";
import { rating, type ReviewFacts } from "./flavor";

/**
 * The Annual Performance Review's real half: facts about a plan, read off
 * its dates. The jokes (flavor.ts) are chosen from these and never add to them.
 */

export interface Review extends ReviewFacts {
  /** Credits left over after the plan. */
  preserved: number;
  /** Days in the average break. */
  average: number;
  months: number;
  weeksShort: number;
  weeksBase: number;
}

/** The longest stretch of the plan with no break of three days or more in it, edges included. */
export function drought(st: Pick<Setup, "days" | "from" | "to">, plan: Pick<Plan, "leave">): number {
  const set = new Set(plan.leave.map((l) => l.day));
  const long = breaksOf(st.days, set, st.from, st.to, true).filter((b) => b.full >= LONG);
  if (long.length === 0) return st.to - st.from + 1;
  let max = Math.max(0, long[0].start - st.from);
  for (let i = 1; i < long.length; i++) max = Math.max(max, long[i].start - long[i - 1].end - 1);
  return Math.max(max, Math.max(0, st.to - long[long.length - 1].end));
}

/**
 * `available` is every credit the visitor has; `fixed` the dates they placed by
 * hand. Days away and breaks are the plan's own (every break, free ones too).
 */
export function review(st: Setup, plan: Plan, preset: Preset, available: number, fixed = 0): Review {
  const longest = plan.breaks.reduce((m, b) => Math.max(m, b.length), 0);
  const engineered = plan.breaks.filter((b) => b.leave.length > 0 && b.length >= LONG && b.length <= 4).length;
  return {
    credits: plan.credits,
    available,
    preserved: Math.max(0, available - plan.credits),
    days: plan.days,
    breaks: plan.breaks.length,
    longest,
    ratio: plan.ratio ? plan.ratio.num / plan.ratio.den : null,
    engineered,
    weeksAdded: plan.weeks.total - plan.weeks.base,
    weeksShort: plan.weeks.total,
    weeksBase: plan.weeks.base,
    drought: drought(st, plan),
    birthday: (plan.byCategory.birthday ?? 0) > 0,
    average: plan.breaks.length ? Math.round((plan.days / plan.breaks.length) * 10) / 10 : 0,
    months: monthsWithBreaks(plan),
    preset,
    strategy: plan.strategy,
    kept: Math.max(0, available - plan.credits),
    fixed,
    byCategory: plan.byCategory,
  };
}

/** The review as plain text: the measured lines, the made-up ones labelled, no dates and no workplace. */
export function reviewText(data: Review, real: [string, string][], made: [string, string][], comment: string): string {
  return [
    "ANNUAL PERFORMANCE REVIEW (satire)",
    `Overall rating: ${rating(data)}`,
    "",
    "Measured",
    ...real.map(([k, v]) => `  ${k}: ${v}`),
    "",
    "Observed (made up)",
    ...made.map(([k, v]) => `  ${k}: ${v}`),
    "",
    `Reviewer's comment: "${comment}"`,
  ].join("\n");
}

