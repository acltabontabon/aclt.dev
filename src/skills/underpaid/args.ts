import { recordsFor } from "./compare";
import type { MarketId } from "./data";
import { DATA } from "./data-files";
import { OCCUPATIONS, type Occupation } from "./occupations";
import { payIn, type PayWords } from "./pay-words";
import { settle, type Found } from "./search";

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

/** Words around a job in a question about its pay, which name no job themselves. */
const FILLER = /^(in|at|on|with|a|an|as|the|for|salary|salaries|wages?|pay|paid|earn|earning|make|making|get|getting|job|jobs|role|position|average|median|underpaid|fair|good|ok|okay|enough|am|is|are|be|being|i|i'm|im|my|of|per|month|monthly|year|years|yrs|yearly|experience|exp|ng|sa|ang|mga|\d+)$/;

/** Whose money an amount is in, when its sign or code says so. A bare "$" could be five countries'. */
const CURRENCY_WORDS: [RegExp, MarketId][] = [
  [/₱|php|pesos?\b|^p\s?\d/i, "PH"],
  [/s\$|sgd/i, "SG"],
  [/us\$|usd/i, "US"],
  [/£|gbp/i, "GB"],
  [/a\$|aud/i, "AU"],
  [/c\$|cad/i, "CA"],
  [/¥|jpy|yen/i, "JP"],
];

export interface Asked {
  occupation: Occupation | null;
  market: MarketId | null;
  via: Found | null;
  /** What was typed, when it isn't one clear job here, and the few it could be. */
  unmatched?: { text: string; could: Found[] };
  /** The pay they typed with it. */
  pay?: PayWords;
}

/** `/underpaid nurse singapore S$4,500`: a market word and an amount anywhere, the rest searched as an occupation. */
export function readArgs(args: string[]): Asked {
  const { pay, rest: asked } = payIn(args.join(" "));
  const words = asked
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
  if (pay && !market) market = CURRENCY_WORDS.find(([re]) => re.test(pay.text))?.[1] ?? null;
  const text = rest.filter((w) => !FILLER.test(w)).join(" ");
  const { found, could } = text ? settle(OFFERED, text) : { found: null, could: [] };
  return { ...(pay && { pay }), ...(text && !found ? { unmatched: { text, could } } : {}), occupation: found?.occupation ?? null, market, via: found?.via ? found : null };
}
