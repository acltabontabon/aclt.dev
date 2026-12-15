import { ORDER, spread, type Comparison, type Elsewhere, type Located, type Row } from "./compare";
import type { MarketId, Measure } from "./data";

/**
 * Things HR didn't mention: one calculated observation at a time, each
 * about the salary as it is or the published figures as they are. Never a
 * projection of past earnings, money owed or what anyone should be paid.
 * Words and pictures are the view's (Fact.tsx); this only measures.
 */

export type Fact =
  /** The year's difference, counted in months of the salary. */
  | { kind: "months"; months: number; yearly: number; above: boolean }
  /** The same job across a market's industries or regions. */
  | { kind: "spread"; of: "industries" | "regions"; ratio: number; low: Row; high: Row; points: number[]; salary: number | null }
  /** How far apart the published percentiles are. */
  | { kind: "percentiles"; ratio: number; low: Measure; high: Measure; points: { measure: Measure; value: number }[]; salary: number | null }
  /** How many jobs or people the figure describes. */
  | { kind: "crowd"; n: number; of: "employment" | "sample"; title: string }
  /** The other market whose figure, at purchasing power, comes closest to the salary. */
  | { kind: "closest"; market: MarketId; home: number; salaryYear: number; others: number };

export function realities(c: {
  comparison: Comparison | null;
  located: Located | null;
  industries: Row[];
  regions: Row[];
  /** Every market's figure for the occupation at purchasing power, home currency, a year. */
  world: Elsewhere[];
  market: MarketId;
  salaryYear: number | null;
}): Fact[] {
  const out: Fact[] = [];
  const gap = c.comparison;
  if (gap && Math.abs(gap.yearly) >= 0.01) {
    const monthly = gap.salary * (gap.per === "month" ? 1 : 1 / 12);
    out.push({ kind: "months", months: Math.abs(gap.yearly) / monthly, yearly: Math.abs(gap.yearly), above: gap.difference < 0 });
  }
  for (const [of, rows] of [
    ["industries", c.industries],
    ["regions", c.regions],
  ] as const) {
    const ratio = spread(rows);
    if (ratio && ratio >= 1.05)
      out.push({ kind: "spread", of, ratio, high: rows[0], low: rows[rows.length - 1], points: rows.map((r) => r.value), salary: gap?.salary ?? null });
  }
  const v = gap?.values ?? c.located?.record.values;
  if (v) {
    const points = ORDER.filter((m) => v[m] !== undefined).map((measure) => ({ measure, value: v[measure]! }));
    const low = points[0];
    const high = points[points.length - 1];
    if (points.length >= 2 && low.value > 0 && (low.measure === "p10" || low.measure === "p25") && (high.measure === "p90" || high.measure === "p75"))
      out.push({ kind: "percentiles", ratio: high.value / low.value, low: low.measure, high: high.measure, points, salary: gap?.salary ?? null });
  }
  const count = c.located?.record.count;
  if (count && count.n > 0) out.push({ kind: "crowd", n: count.n, of: count.of, title: c.located!.record.code.title });
  const salary = c.salaryYear;
  const others = c.world.filter((w) => w.market !== c.market);
  if (salary && others.length > 1) {
    const closest = others.reduce((a, b) => (Math.abs(a.home - salary) <= Math.abs(b.home - salary) ? a : b));
    out.push({ kind: "closest", market: closest.market, home: closest.home, salaryYear: salary, others: others.length });
  }
  return out;
}
