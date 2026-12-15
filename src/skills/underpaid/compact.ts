import type { MarketData, SalaryRecord } from "./data";

/**
 * What the page needs of the committed market files, written to
 * generated/underpaid.json by scripts/build-content.mjs. The committed files
 * keep everything a person needs to check them; the page only ever compares
 * against a source's first (benchmark) definition, and shows a bonus-only
 * figure on top of the national one. Regional and industry rows lose what
 * the page shows only for the national record (codes, notes, counts).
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
      if (national) records.push(r);
      else {
        // the page shows a region or an industry by its name and its values only
        const { matchNote: _note, count: _count, ...rest } = r;
        void _note;
        void _count;
        records.push({ ...rest, code: { code: r.code.code, title: "" } });
      }
    }
    return { ...data, sources: data.sources.map((s) => ({ ...s, data: [] })), records };
  });
}
