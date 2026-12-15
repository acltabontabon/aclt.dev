import { spread, type Comparison, type Elsewhere, type Row } from "./compare";
import { marketInfo, type MarketId } from "./data";
import { money, pct, times } from "./format";

/** Each item describes the real salary, never a projection of past earnings. */
export function realities(c: {
  market: MarketId;
  comparison: Comparison | null;
  regions: Row[];
  industries: Row[];
  world: Elsewhere[];
  salaryYear: number | null;
}): string[] {
  const out: string[] = [];
  const currency = marketInfo(c.market).currency;
  const gap = c.comparison;
  if (gap && Math.abs(gap.yearly) >= 0.01) {
    const months = Math.abs(gap.yearly) / (gap.salary * (gap.per === "month" ? 1 : 1 / 12));
    out.push(
      `The annual difference is ${money(Math.abs(gap.yearly), currency)} before deductions${months >= 0.1 ? `, about ${Number(months.toFixed(1)).toLocaleString("en-US")} months of your current pay` : ""}.`,
    );
    if (gap.raise > 0) {
      const after = gap.difference - gap.salary * 0.1;
      out.push(
        Math.abs(after) < 0.005
          ? "A 10% raise would close the gap to the nearest cent."
          : `A 10% raise would put you ${pct(Math.abs(after) / gap.benchmark)} ${after > 0 ? "below" : "above"} this figure.`,
      );
    }
  }
  for (const [name, rows] of [
    ["industries", c.industries],
    ["regions", c.regions],
  ] as const) {
    const ratio = spread(rows);
    if (ratio && ratio >= 1.05)
      out.push(`Across ${rows.length} published ${name} in ${marketInfo(c.market).inName}, the highest figure is ${times(ratio)} the lowest.`);
  }
  const v = gap?.values;
  if (v?.p10 && v.p90) out.push(`The published 90th percentile is ${times(v.p90 / v.p10)} the 10th for this occupation.`);
  const salary = c.salaryYear;
  const others = c.world.filter((w) => w.market !== c.market);
  if (salary && others.length > 1) {
    const closest = others.reduce((a, b) => (Math.abs(a.home - salary) <= Math.abs(b.home - salary) ? a : b));
    out.push(
      `Of ${others.length} other markets, ${marketInfo(closest.market).name} comes closest to your pay after adjusting for national price levels. Pay definitions vary.`,
    );
  }
  return out;
}
