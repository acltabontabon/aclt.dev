import { convertPer, spread, type Comparison, type Elsewhere, type Row } from "./compare";
import { marketInfo, type MarketId, type SalaryRecord } from "./data";
import { money, times } from "./format";

/**
 * The unsolicited observations: a few true sentences the numbers make
 * possible, scored by how much they'd surprise someone, so only the best
 * one or two are said. Each says what it assumes; none treats a difference
 * as money owed, lost or coming.
 */

export interface Reality {
  id: string;
  score: number;
  text: string;
}

export interface Context {
  occupation: string;
  market: MarketId;
  currency: string;
  /** The national record's published values, in its own unit. */
  national: SalaryRecord | null;
  comparison: Comparison | null;
  regions: Row[];
  industries: Row[];
  /** Every market's figure through purchasing power, home included. */
  world: Elsewhere[];
  /** The salary over a year, in the home currency; null without one. */
  salaryYear: number | null;
}

export function realities(c: Context): Reality[] {
  const out: Reality[] = [];
  const here = marketInfo(c.market);

  if (c.comparison && c.comparison.difference > 0) {
    const y = c.comparison.yearly;
    out.push({
      id: "two-years",
      score: 50,
      text: `At the current difference, two years come to ${money(2 * y, c.currency)} of hypothetical gross pay: before tax, assuming neither figure moves, and not money anyone owes you.`,
    });
  }

  const v = c.national?.values;
  if (v?.p10 !== undefined && v.p90 !== undefined && v.p10 > 0) {
    const r = v.p90 / v.p10;
    out.push({
      id: "spread",
      score: r >= 2.5 ? 62 : r >= 1.8 ? 45 : 20,
      text: `In ${here.inName}, the best-paid tenth of this job's published pay starts at ${times(r)} where the lowest-paid tenth ends. Same job title.`,
    });
  } else if (v?.p25 !== undefined && v.p75 !== undefined && v.p25 > 0) {
    const r = v.p75 / v.p25;
    out.push({
      id: "spread",
      score: r >= 1.8 ? 50 : r >= 1.4 ? 35 : 15,
      text: `The middle half of this job's published pay in ${here.inName} runs from ${money(convertPer(v.p25, c.national!.per, "month"), c.currency)} to ${money(convertPer(v.p75, c.national!.per, "month"), c.currency)} a month: ${times(r)} apart. Same job title.`,
    });
  }

  const ind = spread(c.industries);
  if (ind !== null && ind >= 1.15 && c.industries.length >= 3) {
    const top = c.industries[0];
    const bottom = c.industries[c.industries.length - 1];
    out.push({
      id: "industries",
      score: ind >= 1.5 ? 72 : ind >= 1.3 ? 58 : 30,
      text: `Published pay for this job varies ${times(ind)} between industries, from ${bottom.name.toLowerCase()} to ${top.name.toLowerCase()}.`,
    });
  }

  const reg = spread(c.regions);
  if (reg !== null && reg >= 1.15 && c.regions.length >= 2) {
    out.push({
      id: "regions",
      score: reg >= 1.4 ? 55 : 35,
      text: `Within ${here.inName}, the same job's published pay varies ${times(reg)} between ${c.regions[c.regions.length - 1].name} and ${c.regions[0].name}.`,
    });
  }

  const others = c.world.filter((w) => w.market !== c.market);
  if (others.length >= 2) {
    if (c.salaryYear !== null) {
      const above = others.filter((w) => c.salaryYear! > w.home).length;
      out.push({
        id: "world",
        score: above > 0 ? 66 : 40,
        text:
          above > 0
            ? `At purchasing power, your salary is above this job's published figure in ${above} of the ${others.length} other markets here. Capitalism, geographically distributed.`
            : `At purchasing power, this job's published figure is higher than your salary in all ${others.length} other markets here. Capitalism, geographically distributed.`,
      });
    } else {
      const home = c.world.find((w) => w.market === c.market);
      const top = others[0];
      if (home && top.home > home.home * 1.25)
        out.push({
          id: "world",
          score: 48,
          text: `At purchasing power, the same job's published figure in ${marketInfo(top.market).name} buys about ${times(top.home / home.home)} what it buys in ${here.name}.`,
        });
    }
  }

  return out.sort((a, b) => b.score - a.score);
}

/** The two worth saying: never two about the same thing. */
export function bestOf(list: Reality[], n: number): Reality[] {
  return list.slice(0, n);
}

