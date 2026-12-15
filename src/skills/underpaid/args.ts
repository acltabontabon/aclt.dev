import { recordsFor } from "./compare";
import type { MarketId } from "./data";
import { DATA } from "./data-files";
import { OCCUPATIONS, type Occupation } from "./occupations";
import { search, type Found } from "./search";

/** Occupations some market publishes, in the catalogue's order. */
export const OFFERED = OCCUPATIONS.filter((o) => DATA.some((d) => recordsFor(d, o.id).national));
export const DEFAULT = "software-developer";

export const MARKET_WORDS: [RegExp, MarketId][] = [
  [/^(ph|phl|philippines|pilipinas|manila|pinas)$/, "PH"],
  [/^(sg|sgp|singapore)$/, "SG"],
  [/^(us|usa|america|united states)$/, "US"],
  [/^(uk|gb|gbr|britain|england|united kingdom|london)$/, "GB"],
  [/^(au|aus|australia)$/, "AU"],
  [/^(ca|can|canada)$/, "CA"],
  [/^(jp|jpn|japan|tokyo)$/, "JP"],
];

/** `/underpaid nurse singapore`: a market word anywhere, the rest searched as an occupation. */
export function readArgs(args: string[]): { occupation: Occupation | null; market: MarketId | null; via: Found | null; unmatched?: boolean } {
  const words = args
    .join(" ")
    .toLowerCase()
    .replace(/united states/g, "usa")
    .replace(/united kingdom/g, "uk")
    .split(/[\s,]+/)
    .filter(Boolean);
  let market: MarketId | null = null;
  const rest = words.filter((w) => {
    const m = MARKET_WORDS.find(([re]) => re.test(w));
    if (m && !market) market = m[1];
    return !m;
  });
  const text = rest.filter((w) => !/^(in|a|an|as|the|for|salary|pay|am|i|i'm|im|my|of)$/.test(w)).join(" ");
  const found = text ? (search(OFFERED, text)[0] ?? null) : null;
  return { ...(text && !found ? { unmatched: true } : {}), occupation: found?.occupation ?? null, market, via: found?.via ? found : null };
}
