import { RICE } from "../capitalism/prices";
import { ORDER, delta, spread, type Comparison, type Elsewhere, type Located, type Row } from "./compare";
import type { MarketId, Measure } from "./data";

/**
 * Things HR didn't mention: one calculated observation at a time, each
 * about the salary as it is or the published figures as they are, restated
 * in something a person can feel (a time of day, a date, kilos of rice, a
 * head count). Never a projection of past earnings, money owed or what
 * anyone should be paid. Words and pictures are the view's (Fact.tsx); this
 * only measures.
 */

/** Which way the difference runs: the salary below the benchmark or above it. */
export type Side = "below" | "above";

/** The illustrative working day the clock fact is told on: 9 to 5, eight hours. */
export const DAY = { start: 9 * 60, minutes: 8 * 60 };

/** Under this share of the benchmark, a difference is too small to restate as a time or a date. */
export const NOTICEABLE = 0.02;

export type Fact =
  /** When, on a 9-to-5, the benchmark's day has earned the salary's day (below), or the salary has earned the benchmark's (above). */
  | { kind: "clock"; side: Side; at: number; measure: "median" | "mean" }
  /** The day of the year by which one year's pay has earned the other's; `times` is how often the larger year covers the smaller. */
  | { kind: "calendar"; side: Side; day: number; times: number; yearly: number; measure: "median" | "mean" }
  /** The monthly difference in kilos of rice at the PSA's national retail price. */
  | { kind: "rice"; side: Side; kg: number; monthly: number; price: number; period: string }
  /** The share of the job known to be paid more (below) or less (above), from the published percentile the salary is past. */
  | { kind: "rank"; side: Side; share: 0.5 | 0.75 | 0.9; boundary: Measure; value: number; points: { measure: Measure; value: number }[]; salary: number; jobs: number | null }
  /** The same job across a market's industries or regions; `more` is how far the best of them is above the salary. */
  | { kind: "spread"; of: "industries" | "regions"; ratio: number; low: Row; high: Row; points: number[]; salary: number | null; more: number | null }
  /** How far apart the published percentiles are. */
  | { kind: "percentiles"; ratio: number; low: Measure; high: Measure; points: { measure: Measure; value: number }[]; salary: number | null }
  /** How many jobs or people the figure describes. */
  | { kind: "crowd"; n: number; of: "employment" | "sample"; title: string }
  /** The best-paid other country at exchange rates: how many of the salary's years one of its years is, and the same at purchasing power. */
  | { kind: "abroad"; market: MarketId; home: number; salaryYear: number; years: number; ppp: number | null; rateYear: number }
  /** How many other countries' figures are above the salary at purchasing power, and the closest. */
  | { kind: "countries"; more: number; of: number; closest: { market: MarketId; home: number }; points: { market: MarketId; home: number }[]; salaryYear: number };

/** The published percentile a salary is past, and the share of the job that says is on the other side of it. */
function rankOf(salary: number, v: Partial<Record<Measure, number>>): { side: Side; share: 0.5 | 0.75 | 0.9; boundary: Measure } | null {
  const below: [Measure, 0.5 | 0.75 | 0.9][] = [
    ["p10", 0.9],
    ["p25", 0.75],
    ["median", 0.5],
  ];
  for (const [m, share] of below) if (v[m] !== undefined && delta(salary, v[m]!) < 0) return { side: "below", share, boundary: m };
  const above: [Measure, 0.5 | 0.75 | 0.9][] = [
    ["p90", 0.9],
    ["p75", 0.75],
    ["median", 0.5],
  ];
  for (const [m, share] of above) if (v[m] !== undefined && delta(salary, v[m]!) > 0) return { side: "above", share, boundary: m };
  return null;
}

export function realities(c: {
  comparison: Comparison | null;
  located: Located | null;
  industries: Row[];
  regions: Row[];
  /** Every market's figure for the occupation at purchasing power, home currency, a year. */
  world: Elsewhere[];
  /** The same at exchange rates. */
  fx?: Elsewhere[];
  market: MarketId;
  salaryYear: number | null;
}): Fact[] {
  const out: Fact[] = [];
  const gap = c.comparison;

  // The difference, restated as a time of day, a date and (in the Philippines) rice.
  if (gap && Math.abs(gap.difference) >= gap.benchmark * NOTICEABLE) {
    const side: Side = gap.difference > 0 ? "below" : "above";
    const small = Math.min(gap.salary, gap.benchmark);
    const large = Math.max(gap.salary, gap.benchmark);
    const r = small / large;
    out.push({ kind: "clock", side, at: Math.round(DAY.start + DAY.minutes * r), measure: gap.measure });
    out.push({ kind: "calendar", side, day: Math.max(1, Math.ceil(365 * r)), times: large / small, yearly: Math.abs(gap.yearly), measure: gap.measure });
    if (c.market === "PH") {
      const monthly = Math.abs(gap.yearly) / 12;
      const kg = monthly / RICE.amount;
      if (kg >= 1) out.push({ kind: "rice", side, kg, monthly, price: RICE.amount, period: RICE.source.period });
    }
  }

  // Where the salary sits among the published percentiles.
  const v = gap?.values ?? c.located?.record.values;
  const points = v ? ORDER.filter((m) => v[m] !== undefined).map((measure) => ({ measure, value: v[measure]! })) : [];
  if (gap && points.length >= 2) {
    const at = rankOf(gap.salary, gap.values);
    if (at) {
      const count = c.located?.record.count;
      const jobs = count?.of === "employment" && count.n > 0 ? Math.floor(count.n * at.share) : null;
      out.push({ kind: "rank", ...at, value: gap.values[at.boundary]!, points, salary: gap.salary, jobs });
    }
  }

  // The same job elsewhere in the market.
  for (const [of, rows] of [
    ["industries", c.industries],
    ["regions", c.regions],
  ] as const) {
    const ratio = spread(rows);
    if (ratio && ratio >= 1.05) {
      const salary = gap?.salary ?? null;
      const more = salary !== null && delta(rows[0].value, salary) > 0 ? rows[0].value - salary : null;
      out.push({ kind: "spread", of, ratio, high: rows[0], low: rows[rows.length - 1], points: rows.map((r) => r.value), salary, more });
    }
  }

  // Other countries.
  const salary = c.salaryYear;
  const others = c.world.filter((w) => w.market !== c.market);
  const abroad = (c.fx ?? []).filter((w) => w.market !== c.market);
  if (salary && abroad.length) {
    const top = abroad.reduce((a, b) => (b.home > a.home ? b : a));
    const years = top.home / salary;
    if (years >= 1.5) {
      const atPrices = others.find((w) => w.market === top.market);
      out.push({ kind: "abroad", market: top.market, home: top.home, salaryYear: salary, years, ppp: atPrices ? atPrices.home / salary : null, rateYear: top.rateYear });
    }
  }
  if (salary && others.length > 1) {
    const closest = others.reduce((a, b) => (Math.abs(a.home - salary) <= Math.abs(b.home - salary) ? a : b));
    out.push({
      kind: "countries",
      more: others.filter((w) => delta(w.home, salary) > 0).length,
      of: others.length,
      closest: { market: closest.market, home: closest.home },
      points: others.map((w) => ({ market: w.market, home: w.home })),
      salaryYear: salary,
    });
  }

  // What the published figure is made of.
  if (points.length >= 2) {
    const low = points[0];
    const high = points[points.length - 1];
    if (low.value > 0 && (low.measure === "p10" || low.measure === "p25") && (high.measure === "p90" || high.measure === "p75"))
      out.push({ kind: "percentiles", ratio: high.value / low.value, low: low.measure, high: high.measure, points, salary: gap?.salary ?? null });
  }
  const count = c.located?.record.count;
  if (count && count.n > 0) out.push({ kind: "crowd", n: count.n, of: count.of, title: c.located!.record.code.title });
  return out;
}
