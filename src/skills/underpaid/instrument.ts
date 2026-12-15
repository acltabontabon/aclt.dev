import { central, convertPer, delta, rank, type Elsewhere, type Located } from "./compare";
import { marketInfo, type MarketId, type SalaryRecord } from "./data";
import { numerals } from "./format";
import { readAmount, type Period } from "./state";
import { r2 } from "../capitalism/money";

export interface Entry {
  text: string;
  unit: Period;
}
export function reading(entry: Entry, per: Period, market: MarketId) {
  const parsed = readAmount(entry.text, entry.unit, market);
  const value = parsed.kind === "ok" && parsed.value > 0 ? convertPer(parsed.value, entry.unit, per) : null;
  return {
    value,
    converted: value !== null && per !== entry.unit && Math.abs(delta(value, r2(value))) > 0,
    text: value !== null && per !== entry.unit ? numerals.format(value) : entry.text,
    error: parsed.kind === "invalid" ? parsed.reason : parsed.kind === "ok" && !value ? "Enter more than zero or leave blank." : "",
  };
}

export type Scenario = Entry | { percent: string; unit: Period } | { matched: number; unit: Period };

/** A bid always derives from the real pay. A period flip never changes either input. */
export function simulate(base: number, per: Period, market: MarketId, scenario: Scenario) {
  const byRate = "percent" in scenario;
  const rate = byRate ? scenario.percent.trim() : "";
  const valid = /^[-+]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(rate) && Number(rate) > -100;
  const original = convertPer(base, per, scenario.unit);
  // A published annual figure may have no exact two-decimal monthly equivalent.
  // Retain the original comparison value across unit changes until the user edits it.
  const matched = "matched" in scenario ? convertPer(scenario.matched, scenario.unit, per) : null;
  const offer = matched !== null
    ? { value: matched, text: numerals.format(matched), converted: delta(matched, r2(matched)) !== 0, error: "" }
    : reading("text" in scenario ? scenario : {
        text: valid ? numerals.format(r2(original * (1 + Number(rate) / 100))) : "",
        unit: scenario.unit,
      }, per, market);
  const change = offer.value === null ? null : delta(offer.value, base);
  return {
    ...offer,
    error: byRate && !valid ? "Enter a change greater than −100%." : offer.error,
    percent: byRate ? rate : change === null ? "" : String(r2((change / base) * 100)),
    change,
    monthly: change === null ? null : convertPer(change, per, "month"),
    annual: change === null ? null : convertPer(change, per, "year"),
  };
}

export interface Reference {
  located: Located;
  market: MarketId;
  name: string;
  /** Converted to the current unit and currency, preserving only actual measures. */
  record: SalaryRecord;
  measure: "mean" | "median";
  value: number;
  world?: Elsewhere;
}

export function reference(located: Located, market: MarketId, name: string, per: Period, world?: Elsewhere): Reference | null {
  const raw = located.record;
  const factor = world ? world.home / world.local : 1;
  const values = Object.fromEntries(Object.entries(raw.values).map(([key, v]) => [key, convertPer(v, raw.per, per) * factor]));
  const c = central(values);
  return c && { located, market, name, record: { ...raw, values, per }, ...c, world };
}

export function international(world: Elsewhere[], per: Period) {
  return world.flatMap((w) => reference(w.located, w.market, marketInfo(w.market).name, per, w) ?? []);
}

export function local(list: Located[], market: MarketId, per: Period) {
  return rank(list, per, (x) => industryName(x.record.industry?.name ?? x.record.area.name)).flatMap((row) => reference(row.located, market, row.name, per) ?? []);
}

const labels: Record<string, string> = {
  "Computer Programming, Consultancy and Related Activities": "Programming & IT consulting",
  "Call Center Activities (Voice)": "Call centers · voice",
  "Back-Office Operations Activities (Non-Voice)": "Back office · non-voice",
  "Architecture and Engineering Activities; Technical Testing and Analysis": "Architecture, engineering & testing",
  "Human Health Activities except Public Health Activities": "Human health · excludes public health",
  "Motion Picture, Video and Television Programme Production, Sound Recording and Music Publishing Activities": "Film, TV, audio & music publishing",
  "Financial Service Activities except Insurance, Pension Funding and Central Banking": "Finance excl. insurance, pensions & central banking",
  "Insurance, Reinsurance and Pension Funding except Compulsory Social Security": "Insurance & pensions excl. social security",
  "Mining of Coal and Lignite; Extraction of Crude Petroleum and Natural Gas; and Other Mining and Quarrying": "Coal, oil, gas & other mining and quarrying",
};

export function industryName(name: string) {
  return (
    labels[name] ??
    name
      .replace(/ Activities$/, "")
      .replace(/^Manufacture of (.*)$/, "$1 manufacturing")
      .replaceAll(" and ", " & ")
  );
}
