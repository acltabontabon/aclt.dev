import raw from "./data/wages.json";

/**
 * Regional daily minimum wages (NWPC), and their monthly equivalent for
 * comparing with a monthly salary. The equivalent is daily × working days a
 * year ÷ 12, the factor said wherever it's shown; it's a comparison, not
 * how any wage order defines a monthly rate.
 */

export interface WageRate {
  from: string | null;
  daily: number;
  order: string;
}

export interface Region {
  id: string;
  name: string;
  long: string;
  rates: WageRate[];
  note?: string;
}

export const WAGES = raw as { what: string; sources: { label: string; url: string; read: string }[]; regions: Region[] };

export const REGIONS: Region[] = WAGES.regions;

export function region(id: string): Region | undefined {
  return REGIONS.find((r) => r.id === id);
}

/** The rate in force on a day (ISO date); the earliest one when the day comes before every known date. */
export function rateOn(r: Region, day: string): WageRate {
  let current = r.rates[0];
  for (const rate of r.rates) if (rate.from === null || rate.from <= day) current = rate;
  return current;
}

/** The next change already set by a wage order, if any. */
export function nextRate(r: Region, day: string): WageRate | undefined {
  return r.rates.find((rate) => rate.from !== null && rate.from > day);
}

export function monthlyEquivalent(daily: number, workdays: number): number {
  return (daily * workdays) / 12;
}
