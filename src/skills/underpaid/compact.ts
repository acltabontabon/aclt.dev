import type { MarketData, SalaryRecord } from "./data";

/**
 * What the page needs of the committed market files, written to
 * generated/underpaid.json by scripts/build-content.mjs. The committed files
 * keep everything a person needs to check them; the page only ever compares
 * against a source's first (benchmark) definition, and shows a bonus-only
 * figure on top of the national one. All selectable rows keep the source title,
 * match notes and counts for their receipts.
 * Nothing is recomputed: every value passes through as published.
 *
 * Node runs this file directly (type stripping): erasable syntax only.
 */
export function compact(list: MarketData[]): MarketData[] {
  return list.map((data) => {
    const benchmark = new Map(data.sources.map((s) => [s.id, s.definitions[0].id]));
    const bonus = new Set(data.sources.flatMap((s) => s.definitions.filter((d) => d.includes === "bonus-only").map((d) => `${s.id}|${d.id}`)));
    const records: SalaryRecord[] = [];
    for (const r of data.records) {
      const national = (r.area.level === "national" && r.industry === null) || r.benchmark === true;
      const isBenchmark = benchmark.get(r.source) === r.definition;
      if (!isBenchmark && !(national && bonus.has(`${r.source}|${r.definition}`))) continue;
      records.push(r);
    }
    return { ...data, records };
  });
}
