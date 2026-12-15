import type { Definition, MarketData, MarketId, Measure, Per, Rates, SalaryRecord, Source } from "./data";

/**
 * The Loyalty Tax's arithmetic: a salary against published pay for the same
 * occupation, and the same occupation elsewhere. Pure functions over the
 * data as published; nothing here rounds for display, invents a figure the
 * source didn't publish, or interpolates a percentile between two that it
 * did. Words live in words.ts.
 */

/**
 * How many of each unit make a year, for comparing figures published per
 * hour, week, month or year. 2,080 hours is 52 weeks of 40 hours, the
 * convention BLS uses for its own annual figures; it is said wherever an
 * hourly figure is turned into a year.
 */
export const PER_YEAR: Record<Per, number> = { hour: 2080, week: 52, month: 12, year: 1 };

export const ORDER: Measure[] = ["p10", "p25", "median", "p75", "p90"];

/** A figure published per one unit, as the same pay per another. */
export function convertPer(value: number, from: Per, to: Per): number {
  return from === to ? value : (value * PER_YEAR[from]) / PER_YEAR[to];
}

/** Remove binary noise at equality, keeping genuine sub-cent differences. */
export function delta(a: number, b: number) {
  return Math.abs(a - b) <= 4 * Number.EPSILON * Math.max(Math.abs(a), Math.abs(b)) ? 0 : a - b;
}

export interface Located {
  record: SalaryRecord;
  source: Source;
  definition: Definition;
}

/** The definition a market's benchmarks use: the first one its source lists. Others are context. */
export function primary(source: Source): Definition {
  return source.definitions[0];
}

function locate(data: MarketData, record: SalaryRecord): Located | null {
  const source = data.sources.find((s) => s.id === record.source);
  const definition = source?.definitions.find((d) => d.id === record.definition);
  return source && definition ? { record, source, definition } : null;
}

// The bundled market snapshots are immutable. Resolve sources and group
// rows once, so sorting the picker never rescans a whole survey per comparison.
const byOccupation = new WeakMap<MarketData, Map<string, Located[]>>();

function locatedFor(data: MarketData | undefined, occupation: string): Located[] {
  if (!data) return [];
  let index = byOccupation.get(data);
  if (!index) {
    index = new Map();
    for (const record of data.records) {
      const item = locate(data, record);
      if (!item) continue;
      const list = index.get(record.occupation);
      if (list) list.push(item);
      else index.set(record.occupation, [item]);
    }
    byOccupation.set(data, index);
  }
  return index.get(occupation) ?? [];
}

/** An occupation's records in a market under its primary definition, split by what they cover. */
export function recordsFor(data: MarketData | undefined, occupation: string) {
  const all = locatedFor(data, occupation).filter((x) => x.definition.id === primary(x.source).id);
  return {
    // across all industries; else the one industry a source's figure stands in for it (the Philippines)
    national: all.find((x) => x.record.area.level === "national" && x.record.industry === null) ?? all.find((x) => x.record.benchmark) ?? null,
    regions: all.filter((x) => x.record.area.level === "region" && x.record.industry === null),
    industries: all.filter((x) => x.record.area.level === "national" && x.record.industry !== null),
  };
}

/** Records of the same occupation under the market's other definitions (Japan's bonus, Singapore's basic wage). */
export function extrasFor(data: MarketData | undefined, occupation: string): Located[] {
  return locatedFor(data, occupation).filter(({ record, definition, source }) =>
    record.area.level === "national" && record.industry === null && definition.id !== primary(source).id);
}

/** The figure a comparison is made against: the median when published, else the mean. */
export function central(values: SalaryRecord["values"]): { measure: "median" | "mean"; value: number } | null {
  const measure = values.median !== undefined ? "median" : "mean";
  const value = values[measure];
  if (value !== undefined && value > 0 && Number.isFinite(value)) return { measure, value };
  return null;
}

/** The published percentiles the salary falls between: never a percentile of its own. */
export function between(salary: number, values: SalaryRecord["values"]): { over: Measure | null; under: Measure | null } {
  let over: Measure | null = null;
  let under: Measure | null = null;
  for (const m of ORDER) {
    const v = values[m];
    if (v === undefined) continue;
    if (delta(v, salary) <= 0) over = m;
    else if (under === null) under = m;
  }
  return { over, under };
}

export type Standing = "well-below" | "below" | "level" | "within" | "above" | "well-above";

export interface Comparison {
  /** The salary and the benchmark, both per `per`. */
  salary: number;
  benchmark: number;
  measure: "median" | "mean";
  per: Per;
  /** Benchmark less salary: positive when the salary is below. */
  difference: number;
  /** How far below the benchmark, as a share of the benchmark (0 when not below). */
  below: number;
  /** The raise that reaches the benchmark, as a share of the salary (0 when not below). */
  raise: number;
  /** How far above, as a share of the benchmark (0 when not above). */
  above: number;
  /** The difference over a year. */
  yearly: number;
  /** The published range, per `per`, when the source publishes one. */
  range: { low: number; high: number; lowMeasure: Measure; highMeasure: Measure } | null;
  /** All published measures, per `per`. */
  values: Partial<Record<Measure, number>>;
  position: { over: Measure | null; under: Measure | null };
  standing: Standing;
}

/** Within this share of a lone average or median, a salary is said to be at it: the figures themselves aren't more precise. */
export const LEVEL = 0.05;

/**
 * A salary (per `per`) against one published record. The standing comes
 * from the published distribution when there is one (below the 25th
 * percentile, the middle half, above the 75th); against a lone figure it is
 * only below, level with, or above it.
 */
export function compare(salary: number, per: Per, record: SalaryRecord): Comparison | null {
  const c = central(record.values);
  if (!c || !(salary > 0) || !Number.isFinite(salary)) return null;
  const to = (v: number) => convertPer(v, record.per, per);
  const values: Partial<Record<Measure, number>> = {};
  for (const [m, v] of Object.entries(record.values) as [Measure, number][]) values[m] = to(v);
  const benchmark = to(c.value);
  const difference = delta(benchmark, salary);
  const low: Measure | null = values.p25 !== undefined ? "p25" : values.p10 !== undefined ? "p10" : null;
  const high: Measure | null = values.p75 !== undefined ? "p75" : values.p90 !== undefined ? "p90" : null;
  const range = low && high ? { low: values[low]!, high: values[high]!, lowMeasure: low, highMeasure: high } : null;
  let standing: Standing;
  if (values.p25 !== undefined && values.p75 !== undefined) {
    if (delta(salary, values.p25) < 0) standing = "well-below";
    else if (delta(salary, values.p75) <= 0) standing = "within";
    else standing = values.p90 !== undefined && delta(salary, values.p90) > 0 ? "well-above" : "above";
  } else if (Math.abs(difference) <= benchmark * LEVEL) standing = "level";
  else standing = difference > 0 ? "below" : "above";
  return {
    salary,
    benchmark,
    measure: c.measure,
    per,
    difference,
    below: difference > 0 ? difference / benchmark : 0,
    raise: difference > 0 ? difference / salary : 0,
    above: difference < 0 ? -difference / benchmark : 0,
    yearly: convertPer(difference, per, "year"),
    range,
    values,
    position: between(salary, values),
    standing,
  };
}

// --- what the comparison is worth ------------------------------------------

export type Evidence =
  | { id: "match"; match: SalaryRecord["match"]; note?: string }
  | { id: "area"; level: "national" | "region"; name: string; industry?: string }
  | { id: "measure"; measure: "median" | "mean"; range: boolean }
  | { id: "definition"; definition: Definition; like: boolean }
  | { id: "age"; period: string; years: number; old: boolean }
  | { id: "flags"; flags: string[] };

/** Years from a published period ("2025-05", "2024") to a day. */
export function ageOf(period: string, today: string): number {
  const [y, m] = period.split("-").map(Number);
  const [ty, tm] = today.split("-").map(Number);
  return ty - y + ((tm || 6) - (m || 6)) / 12;
}

/** Older than this, a benchmark is said to be limited or outdated. */
export const OLD_YEARS = 3;

/**
 * Plain facts about how good a comparison is, in the order a reader needs
 * them. `weak` is true when any of them should temper what is said: a
 * category that isn't exactly the job, a definition that includes pay a
 * base salary doesn't, old data, or the source's own warnings.
 */
export function evidence(x: Located, today: string): { facts: Evidence[]; weak: boolean } {
  const v = x.record.values;
  const c = central(v);
  const years = ageOf(x.source.period, today);
  const like = !x.definition.bonuses && !x.definition.overtime;
  const facts: Evidence[] = [
    { id: "match", match: x.record.match, note: x.record.matchNote },
    { id: "area", level: x.record.area.level, name: x.record.area.name, industry: x.record.industry?.name },
    { id: "measure", measure: c?.measure ?? "mean", range: (v.p25 !== undefined && v.p75 !== undefined) || (v.p10 !== undefined && v.p90 !== undefined) },
    { id: "definition", definition: x.definition, like },
    { id: "age", period: x.source.period, years, old: years > OLD_YEARS },
  ];
  if (x.record.flags.length) facts.push({ id: "flags", flags: x.record.flags });
  const weak = x.record.match !== "exact" || !like || years > OLD_YEARS || x.record.flags.length > 0 || x.record.industry !== null;
  return { facts, weak };
}

// --- money between markets --------------------------------------------------

export type Lens = "fx" | "ppp";

/** The rate for a currency in a year, or the nearest year before it (then after it); null when there is none. */
export function rateIn(table: Record<string, number> | undefined, year: number): { value: number; year: number } | null {
  if (!table) return null;
  const years = Object.keys(table).map(Number).sort((a, b) => a - b);
  if (!years.length) return null;
  const at = years.filter((y) => y <= year).pop() ?? years[0];
  return { value: table[String(at)], year: at };
}

/**
 * An amount in one currency as another, observed in `year`: at that year's
 * average exchange rate ("fx"), or at that year's purchasing power parities
 * for household consumption ("ppp"). Both rates come from the same year; the
 * year actually used is returned, because a source's year may not be out yet.
 */
export function convert(amount: number, from: string, to: string, year: number, rates: Rates, lens: Lens): { value: number; year: number } | null {
  if (!Number.isFinite(amount)) return null;
  if (from === to) return { value: amount, year };
  const table = lens === "fx" ? rates.fx : rates.ppp;
  const src = table[from], dst = table[to];
  if (!src || !dst) return null;
  // Missing years need not line up. Choose from the intersection, never
  // independently backfill either currency with a different year's rate.
  const common = Object.fromEntries(Object.entries(src).filter(([y, v]) =>
    Number.isFinite(v) && v > 0 && Number.isFinite(dst[y]) && dst[y] > 0));
  const rate = rateIn(common, year);
  if (!rate) return null;
  return { value: (amount / rate.value) * dst[rate.year], year: rate.year };
}

export const yearOf = (period: string) => Number(period.slice(0, 4));

export interface Elsewhere {
  market: MarketId;
  located: Located;
  measure: "median" | "mean";
  /** A year of the central figure, in the market's own currency. */
  local: number;
  currency: string;
  /** The same in the home currency, through the lens. */
  home: number;
  /** The year of the rates used. */
  rateYear: number;
  /** A published extra on top (Japan's annual bonus), in the home currency, when there is one. */
  extra: { label: string; home: number; local: number } | null;
}

/** The occupation's national central figure in each market that has one, as a year, in the home currency. */
export function elsewhere(all: MarketData[], occupation: string, homeCurrency: string, rates: Rates, lens: Lens): Elsewhere[] {
  const rows: Elsewhere[] = [];
  for (const data of all) {
    const x = recordsFor(data, occupation).national;
    const c = x && central(x.record.values);
    if (!x || !c) continue;
    const local = convertPer(c.value, x.record.per, "year");
    const year = yearOf(x.source.period);
    const home = convert(local, data.currency, homeCurrency, year, rates, lens);
    if (!home) continue;
    const bonus = extrasFor(data, occupation).find((e) => e.definition.includes === "bonus-only" && !primary(e.source).bonuses);
    const b = bonus && central(bonus.record.values);
    rows.push({
      market: data.market,
      located: x,
      measure: c.measure,
      local,
      currency: data.currency,
      home: home.value,
      rateYear: home.year,
      extra: b ? { label: bonus.definition.says, local: convertPer(b.value, bonus.record.per, "year"), home: convert(convertPer(b.value, bonus.record.per, "year"), data.currency, homeCurrency, year, rates, lens)!.value } : null,
    });
  }
  return rows.sort((a, b) => b.home - a.home);
}

// --- spreads ----------------------------------------------------------------

export interface Row {
  located: Located;
  name: string;
  /** The central figure, per the record's own unit, and per `per`. */
  value: number;
  measure: "median" | "mean";
}

/** Regions or industries, highest first, each at its central figure per `per`. */
export function rank(list: Located[], per: Per, name: (x: Located) => string): Row[] {
  return list
    .flatMap((x) => {
      const c = central(x.record.values);
      return c ? [{ located: x, name: name(x), value: convertPer(c.value, x.record.per, per), measure: c.measure }] : [];
    })
    .sort((a, b) => b.value - a.value || a.name.localeCompare(b.name));
}

/** Highest over lowest: how many times over the same job's pay varies across the rows. */
export function spread(rows: Row[]): number | null {
  if (rows.length < 2) return null;
  const hi = rows[0].value;
  const lo = rows[rows.length - 1].value;
  return lo > 0 ? hi / lo : null;
}

/**
 * A salary among a market's industries or regions (sorted highest first):
 * how many of them publish a figure above it, and the two ends. `more` is
 * null without a salary.
 */
export function among<T extends { value: number }>(rows: T[], amount: number | null): { of: number; more: number | null; best: T; worst: T } | null {
  if (rows.length < 2) return null;
  return { of: rows.length, more: amount === null ? null : rows.filter((r) => delta(r.value, amount) > 0).length, best: rows[0], worst: rows[rows.length - 1] };
}

/** Which remark an `among` calls for. */
export function amongMood(a: { of: number; more: number | null }): "unknown" | "none" | "most" | "some" {
  if (a.more === null) return "unknown";
  if (a.more === 0) return "none";
  return a.more / a.of > 0.5 ? "most" : "some";
}

// --- the salary someone types ------------------------------------------------

/** A year of the salary, from what was typed and how often it's paid. */
export function yearly(amount: number, per: "month" | "year"): number {
  return amount * PER_YEAR[per];
}
