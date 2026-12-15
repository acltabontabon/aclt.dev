/**
 * The shape of the salary data in data/*.json (written and validated by
 * scripts/salaries.mjs against scripts/underpaid/schema.mjs) and of the
 * World Bank rates beside it. Types only, plus the markets' fixed facts;
 * the files themselves are imported by data-files.ts.
 */

export type MarketId = "PH" | "SG" | "US" | "GB" | "AU" | "CA" | "JP";
export type Per = "hour" | "week" | "month" | "year";
export type Measure = "p10" | "p25" | "median" | "p75" | "p90" | "mean";

export interface Definition {
  id: string;
  says: string;
  includes: "base" | "base-allowances" | "gross-cash" | "total-cash" | "bonus-only";
  bonuses: boolean;
  overtime: boolean;
  who: string;
}

export interface Source {
  id: string;
  title: string;
  publisher: string;
  url: string;
  data: string[];
  licence: string;
  licenceUrl: string;
  attribution: string;
  period: string;
  published: string;
  retrieved: string;
  classification: string;
  definitions: Definition[];
  notes: string[];
}

export interface SalaryRecord {
  occupation: string;
  source: string;
  code: { code: string; title: string };
  match: "exact" | "broader" | "related";
  matchNote?: string;
  area: { level: "national" | "region"; code: string; name: string };
  industry: { code: string; name: string } | null;
  definition: string;
  per: Per;
  values: Partial<Record<Measure, number>>;
  count?: { n: number; of: "employment" | "sample" };
  flags: string[];
  /** An industry record standing in as the national benchmark (scripts/underpaid/schema.mjs). */
  benchmark?: true;
}

export interface MarketData {
  market: MarketId;
  currency: string;
  sources: Source[];
  records: SalaryRecord[];
}

export interface RateSource {
  id: string;
  title: string;
  says: string;
  publisher: string;
  url: string;
  licence: string;
  licenceUrl: string;
  updated: string | null;
  retrieved: string;
}

export interface Rates {
  sources: RateSource[];
  /** Local currency per US dollar, annual average, by currency and year. */
  fx: Record<string, Record<string, number>>;
  /** Local currency per international dollar (private consumption), by currency and year. */
  ppp: Record<string, Record<string, number>>;
}

export interface MarketInfo {
  id: MarketId;
  name: string;
  /** "in the Philippines": the name inside a sentence. */
  inName: string;
  currency: string;
  /** How its money is written before an amount. */
  sign: string;
  /** How people there usually say a salary. */
  says: "month" | "year";
  /** Decimal places worth showing in a salary. */
  digits: number;
}

export const MARKETS: MarketInfo[] = [
  { id: "PH", name: "Philippines", inName: "the Philippines", currency: "PHP", sign: "₱", says: "month", digits: 0 },
  { id: "SG", name: "Singapore", inName: "Singapore", currency: "SGD", sign: "S$", says: "month", digits: 0 },
  { id: "JP", name: "Japan", inName: "Japan", currency: "JPY", sign: "¥", says: "month", digits: 0 },
  { id: "AU", name: "Australia", inName: "Australia", currency: "AUD", sign: "A$", says: "year", digits: 0 },
  { id: "CA", name: "Canada", inName: "Canada", currency: "CAD", sign: "C$", says: "year", digits: 0 },
  { id: "GB", name: "United Kingdom", inName: "the United Kingdom", currency: "GBP", sign: "£", says: "year", digits: 0 },
  { id: "US", name: "United States", inName: "the United States", currency: "USD", sign: "$", says: "year", digits: 0 },
];

export function marketInfo(id: MarketId): MarketInfo {
  return MARKETS.find((m) => m.id === id)!;
}

export const isMarket = (v: unknown): v is MarketId => typeof v === "string" && MARKETS.some((m) => m.id === v);
