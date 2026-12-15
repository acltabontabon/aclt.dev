import type { Elsewhere } from "./compare";
import type { MarketId } from "./data";

/**
 * What changes between converted pay and purchasing power, for the same
 * occupation in every market: how far apart the highest and lowest figures
 * are, how each market's place in the order changes, and which market's
 * figure moves most relative to the home market. Pure; only ratios of the
 * figures as converted.
 */

export interface Shift {
  /** Highest over lowest, converted and at purchasing power. */
  fx: number;
  ppp: number;
  /** Markets whose place in the order changes, with both places (1 = highest). */
  moved: { market: MarketId; fx: number; ppp: number }[];
  /** The home market's place, both ways. */
  home: { fx: number; ppp: number } | null;
  /** The foreign market whose figure changes most relative to home's, and by what factor (ppp / fx). */
  largest: { market: MarketId; factor: number } | null;
}

const ratio = (rows: Elsewhere[]) => (rows.length > 1 && rows[rows.length - 1].home > 0 ? rows[0].home / rows[rows.length - 1].home : 1);
const placeIn = (rows: Elsewhere[], m: MarketId) => rows.findIndex((r) => r.market === m) + 1;

export function shift(fxRows: Elsewhere[], pppRows: Elsewhere[], home: MarketId): Shift | null {
  const fx = [...fxRows].sort((a, b) => b.home - a.home);
  const ppp = [...pppRows].sort((a, b) => b.home - a.home);
  if (fx.length < 2 || ppp.length !== fx.length) return null;
  const moved = fx
    .map((r) => ({ market: r.market, fx: placeIn(fx, r.market), ppp: placeIn(ppp, r.market) }))
    .filter((m) => m.ppp > 0 && m.fx !== m.ppp);
  const largest = fx
    .filter((r) => r.market !== home)
    .map((r) => {
      const p = ppp.find((x) => x.market === r.market);
      return { market: r.market, factor: p && r.home > 0 ? p.home / r.home : 1 };
    })
    .sort((a, b) => Math.abs(Math.log(b.factor)) - Math.abs(Math.log(a.factor)))[0];
  const h = fx.some((r) => r.market === home) ? { fx: placeIn(fx, home), ppp: placeIn(ppp, home) } : null;
  return { fx: ratio(fx), ppp: ratio(ppp), moved, home: h, largest: largest ?? null };
}
