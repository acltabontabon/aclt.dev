import markets from "../../../generated/underpaid.json";
import type { MarketData, MarketId, Rates } from "./data";
import rates from "./data/rates.json";

/**
 * Every market's salary data, bundled with /underpaid's own lazy chunk
 * (never the terminal's), so the page works offline and asks no salary
 * provider anything. The complete files are data/<market>.json (written by
 * scripts/salaries.mjs); this is what the page uses of them (compact.ts,
 * written to generated/ by npm run content).
 */
export const DATA = markets as MarketData[];
export const RATES = rates as Rates;

export function dataFor(market: MarketId): MarketData | undefined {
  return DATA.find((d) => d.market === market);
}
