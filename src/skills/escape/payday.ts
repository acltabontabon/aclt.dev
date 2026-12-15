import { adjustDay, nominalDays, type Payday, type Rule } from "../payday/schedule";

/**
 * Paydays, as /escape sees them: context, never a reason to spend a credit.
 * The schedule is /payday's own rule when the visitor set one there (the
 * same key, act.payday, so it is never asked twice); otherwise one of a few
 * common schedules, or none. A preset says nothing about what an employer
 * does when payday lands on a weekend or holiday, so its days are only ever
 * *scheduled* paydays, never moved. A payday is a calculated date, never a
 * deposit.
 */

export type PayChoice = "auto" | "off" | "15-last" | "10-25" | "last";

export const PAY_CHOICES: { id: PayChoice; label: string }[] = [
  { id: "auto", label: "from /payday" },
  { id: "15-last", label: "15th and end of month" },
  { id: "10-25", label: "10th and 25th" },
  { id: "last", label: "end of month" },
  { id: "off", label: "ignore payday" },
];

export interface PayBasis {
  rule: Rule;
  /** "payday": the visitor's own /payday rule, adjustments and all. "preset": scheduled dates only. */
  source: "payday" | "preset";
}

const preset = (schedule: Rule["schedule"]): Rule => ({ schedule, adjust: "none", restDays: [0, 6], holidays: false, hour: 0 });

/** The rule to use, or null: "auto" without a /payday rule is no payday at all. */
export function payBasis(choice: PayChoice, stored: Rule | null): PayBasis | null {
  switch (choice) {
    case "off":
      return null;
    case "auto":
      return stored ? { rule: stored, source: "payday" } : null;
    case "15-last":
      return { rule: preset({ kind: "semi-monthly", first: 15, second: "last" }), source: "preset" };
    case "10-25":
      return { rule: preset({ kind: "semi-monthly", first: 10, second: 25 }), source: "preset" };
    case "last":
      return { rule: preset({ kind: "monthly", day: "last" }), source: "preset" };
  }
}

/** Every payday that lands between `from` and `to` (inclusive), whichever month it was nominally for. */
export function paydaysIn(rule: Rule, from: number, to: number): Payday[] {
  // a payday can move across a month or a year end: look a little beyond both edges
  const out = nominalDays(rule.schedule, from - 20, to + 20)
    .map((day) => adjustDay(day, rule))
    .filter((p) => p.day >= from && p.day <= to);
  const seen = new Set<number>();
  return out.filter((p) => (seen.has(p.day) ? false : (seen.add(p.day), true))).sort((a, b) => a.day - b.day);
}

/** How close after a payday a break has to start for the money to still be there, in days. */
export const LIQUID = 3;

/** The payday a break starts soon after (0 to LIQUID days before its first day), if any. */
export function liquidity(start: number, paydays: readonly Payday[]): { payday: Payday; gap: number } | null {
  let best: Payday | undefined;
  for (const p of paydays) if (p.day <= start && start - p.day <= LIQUID) best = p;
  return best ? { payday: best, gap: start - best.day } : null;
}
