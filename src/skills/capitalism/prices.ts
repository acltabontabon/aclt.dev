/**
 * What money is turned into in the insights. Two kinds, never mixed up:
 * official prices, measured and published (with their source and month), and
 * illustrative ones, round numbers this tool assumes and says it assumes.
 * An insight that needs an official price it doesn't have is left out.
 */

export interface Price {
  id: string;
  /** "a ₱200 lunch" */
  thing: string;
  /** plural, for counts: "lunches" */
  things: string;
  amount: number;
  unit?: string;
  kind: "official" | "illustrative";
  /** For official prices: where, and for when. */
  source?: { label: string; url: string; period: string; read: string };
}

export const RICE: Price = {
  id: "rice",
  thing: "a kilo of well-milled rice",
  things: "kilos of well-milled rice",
  amount: 55.61,
  unit: "kg",
  kind: "official",
  source: {
    label: "PSA, retail prices of cereals (OpenSTAT 0042M4ARN01): well-milled rice, Philippines, November 2026",
    url: "https://openstat.psa.gov.ph/PXWeb/api/v1/en/DB/2M/2018NEW/0042M4ARN01.px",
    period: "November 2026",
    read: "2026-12-14",
  },
};

export const LUNCH: Price = { id: "lunch", thing: "a ₱200 lunch", things: "₱200 lunches", amount: 200, kind: "illustrative" };
export const COFFEE: Price = { id: "coffee", thing: "a ₱180 café coffee", things: "₱180 coffees", amount: 180, kind: "illustrative" };
/** A day of ordinary spending, as a yardstick only: nobody's actual expenses. */
export const DAY: Price = { id: "day", thing: "a ₱1,000 day", things: "days at ₱1,000 a day", amount: 1000, kind: "illustrative" };

export const PRICES: Price[] = [RICE, LUNCH, COFFEE, DAY];
