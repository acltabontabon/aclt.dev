// The shape of /underpaid's salary data (src/skills/underpaid/data/<market>.json),
// checked whenever scripts/salaries.mjs writes a market and by the tests.
// One file per market; every record says where it came from, what it
// measures and how well it matches the occupation it is filed under.
// Node only: zod never reaches the client bundle.
import { z } from "zod";

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "date must be YYYY-MM-DD");
const httpsUrl = z.string().url().refine((u) => u.startsWith("https://"), "https URLs only");

/** Markets: ISO 3166-1 alpha-2, and the currency their figures are published in. */
export const MARKETS = {
  PH: "PHP",
  SG: "SGD",
  US: "USD",
  GB: "GBP",
  AU: "AUD",
  CA: "CAD",
  JP: "JPY",
};

/**
 * What a figure is the pay *for*: the definitions a source publishes. Every
 * source declares its own in `definitions`, by id; records point at one.
 */
const definition = z.strictObject({
  id: z.string().regex(/^[a-z0-9-]+$/),
  /** Plain words: what is in it and what is left out, as the source defines it. */
  says: z.string().min(20),
  /**
   * Base pay only, base plus regular allowances, all cash including overtime, …
   * "bonus-only": a separately published figure of bonuses and special payments alone
   * (Japan's annual special earnings): never a benchmark, only shown on top of one.
   */
  includes: z.enum(["base", "base-allowances", "gross-cash", "total-cash", "bonus-only"]),
  /** Whether bonuses (13th month, AWS, annual bonuses) are inside the figure. */
  bonuses: z.boolean(),
  /** Whether overtime pay is inside the figure. */
  overtime: z.boolean(),
  /** Who is counted: full-time employees, all employees, time-rate workers… */
  who: z.string().min(10),
});

export const source = z.strictObject({
  /** stable id, e.g. "bls-oews-2025" */
  id: z.string().regex(/^[a-z0-9-]+$/),
  /** Its own name, as the publisher titles it. */
  title: z.string().min(5),
  publisher: z.string().min(3),
  /** The page a person can read it on. */
  url: httpsUrl,
  /** Where the adapter reads the data from (a download, an API). */
  data: z.array(httpsUrl).min(1),
  licence: z.string().min(3),
  licenceUrl: httpsUrl,
  /** The attribution the licence asks for, word for word where it gives one. */
  attribution: z.string().min(10),
  /** When the pay was observed: "2025-05", "2024", "2024-06". */
  period: z.string().regex(/^\d{4}(-\d{2})?$/),
  /** When it was published. */
  published: isoDate,
  /** When this copy was read. */
  retrieved: isoDate,
  /** The occupational classification the records' codes are in. */
  classification: z.string().min(3),
  definitions: z.array(definition).min(1),
  /** Anything a reader must know to read it right (suppression, sampling, who is left out). */
  notes: z.array(z.string()).default([]),
});

const money = z.number().positive().finite();

export const record = z.strictObject({
  /** An id from src/skills/underpaid/occupations.ts. */
  occupation: z.string(),
  source: z.string(),
  /** The source's own occupation code and title. */
  code: z.strictObject({ code: z.string().min(1), title: z.string().min(2) }),
  /**
   * exact: the source's category is this occupation.
   * broader: it is a wider group that contains this occupation (say what else is in it).
   * related: the closest published category, which overlaps but isn't the same job.
   */
  match: z.enum(["exact", "broader", "related"]),
  /** Required unless exact: what the category covers, in a sentence. */
  matchNote: z.string().optional(),
  /** Where: the whole country, or one region (state, province, region) of it. */
  area: z.strictObject({ level: z.enum(["national", "region"]), code: z.string(), name: z.string() }),
  /** Only when the source publishes the occupation within an industry. */
  industry: z.strictObject({ code: z.string(), name: z.string() }).nullable(),
  /** A definition id of the record's source. */
  definition: z.string(),
  /** What one figure is a payment for. */
  per: z.enum(["hour", "week", "month", "year"]),
  /** As published, in the market's currency, per `per`. Only measures the source publishes. */
  values: z
    .strictObject({ mean: money, median: money, p10: money, p25: money, p75: money, p90: money })
    .partial()
    .refine((v) => Object.keys(v).length > 0, "a record needs at least one published measure"),
  /** How many: the estimated employment, or the number of employees sampled, when published. */
  count: z.strictObject({ n: z.number().int().positive(), of: z.enum(["employment", "sample"]) }).optional(),
  /** Flags the source attaches (imprecise estimate, top-coded, …), in plain words. */
  flags: z.array(z.string()).default([]),
  /**
   * Only where a source publishes an occupation within industries and never
   * across all of them (the Philippines' OWS): this industry record is the
   * benchmark, because the industry's activity is the occupation's own (nurses
   * in human health activities). A person's choice, said on the page; at most
   * one per occupation, and never beside a cross-industry record.
   */
  benchmark: z.literal(true).optional(),
});

export const market = z.strictObject({
  market: z.enum(Object.keys(MARKETS)),
  currency: z.string().length(3),
  sources: z.array(source).min(1),
  records: z.array(record),
});

/**
 * Everything zod can't say alone: ids resolve, currencies match, percentiles
 * are in order, nothing is listed twice, and the numbers are plausible for
 * what they claim to be. Returns the problems, never fixes them.
 */
export function problems(data, { occupations }) {
  const out = [];
  const parsed = market.safeParse(data);
  if (!parsed.success) return parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`);
  const m = parsed.data;
  if (MARKETS[m.market] !== m.currency) out.push(`${m.market} is published in ${MARKETS[m.market]}, not ${m.currency}`);
  const sources = new Map(m.sources.map((s) => [s.id, s]));
  if (sources.size !== m.sources.length) out.push("a source id is listed twice");
  const seen = new Set();
  for (const [i, r] of m.records.entries()) {
    const at = `records[${i}] (${r.occupation}, ${r.area.name}${r.industry ? ", " + r.industry.name : ""})`;
    const s = sources.get(r.source);
    if (!s) out.push(`${at}: unknown source ${r.source}`);
    else if (!s.definitions.some((d) => d.id === r.definition)) out.push(`${at}: ${r.source} has no definition ${r.definition}`);
    if (!occupations.has(r.occupation)) out.push(`${at}: unknown occupation`);
    if (r.match !== "exact" && !r.matchNote) out.push(`${at}: a ${r.match} match needs a matchNote`);
    const key = [r.occupation, r.source, r.area.code, r.industry?.code ?? "", r.definition, r.per, r.code.code].join("|");
    if (seen.has(key)) out.push(`${at}: listed twice`);
    seen.add(key);
    if (r.benchmark) {
      if (!r.industry || r.area.level !== "national") out.push(`${at}: only a national industry record can stand in as the benchmark`);
      const rivals = m.records.filter((o) => o !== r && o.occupation === r.occupation && o.source === r.source && o.definition === r.definition && o.area.level === "national" && (o.industry === null || o.benchmark));
      if (rivals.length) out.push(`${at}: a benchmark industry beside ${rivals[0].industry ? "another benchmark" : "a cross-industry record"}`);
    }
    const v = r.values;
    const order = [v.p10, v.p25, v.median, v.p75, v.p90].filter((x) => x !== undefined);
    for (let k = 1; k < order.length; k++) if (order[k] < order[k - 1]) out.push(`${at}: percentiles out of order`);
    const b = PLAUSIBLE_YEAR[m.currency];
    const part = s?.definitions.find((d) => d.id === r.definition)?.includes === "bonus-only";
    if (part && s.definitions[0].id === r.definition) out.push(`${at}: a bonus-only definition can't be the source's benchmark (its first)`);
    for (const [name, x] of Object.entries(v)) {
      // roughly a year's pay in the market's currency, at its plausible extremes
      const yearly = x * { hour: 2080, week: 52, month: 12, year: 1 }[r.per];
      // a bonus alone can be small, never absurdly large
      if (!b || (!part && yearly < b[0]) || yearly > b[1]) out.push(`${at}: ${name} ${x} a ${r.per} is implausible for ${m.currency}`);
    }
  }
  return out;
}

/** Plausible yearly pay in each currency, lowest to highest: a typo guard, not a judgement. */
export const PLAUSIBLE_YEAR = {
  PHP: [40_000, 30_000_000],
  SGD: [6_000, 3_000_000],
  USD: [8_000, 3_000_000],
  GBP: [6_000, 2_000_000],
  AUD: [10_000, 3_000_000],
  CAD: [10_000, 3_000_000],
  JPY: [1_000_000, 300_000_000],
};
