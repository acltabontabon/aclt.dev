import type { Evidence as Fact, Located } from "./compare";
import type { Definition, MarketId } from "./data";
import { count, periodName } from "./format";
import u from "./underpaid.module.css";

/**
 * How good the comparison is, as plain facts in a line: what the figure is
 * a figure of, where, which measure, what pay it counts, and how old it is.
 * The ones that should temper the verdict are marked. No scores, no
 * confidence percentages: only what the source says about itself.
 */

const COUNTS: Record<Definition["includes"], string> = {
  base: "base pay only",
  "base-allowances": "base pay and regular allowances",
  "gross-cash": "all regular cash pay",
  "total-cash": "all cash pay",
  "bonus-only": "bonuses only",
};

function counts(d: Definition): string {
  const out = [COUNTS[d.includes]];
  out.push(d.overtime ? "with overtime" : "no overtime");
  out.push(d.bonuses ? "with bonuses" : "no bonuses");
  return out.join(", ");
}

export function Evidence({
  located,
  quality,
  salary,
  market,
}: {
  located: Located;
  today: string;
  quality: { facts: Fact[]; weak: boolean };
  salary: boolean;
  market: MarketId;
}) {
  const r = located.record;
  const items = quality.facts.map((f) => {
    switch (f.id) {
      case "match":
        return {
          key: "match",
          weak: f.match !== "exact",
          text:
            f.match === "exact" ? (
              <>
                Matched occupation: <em>{r.code.title}</em>
              </>
            ) : (
              <>
                {f.match === "broader" ? "Broader occupational category" : "Closest published category"}: <em>{r.code.title}</em>
              </>
            ),
          note: f.note,
        };
      case "area":
        return f.industry
          ? { key: "area", weak: true, text: <>Within one industry: <em>{f.industry}</em></> }
          : { key: "area", weak: false, text: f.level === "national" ? "National figure" : `${f.name} only` };
      case "measure":
        return {
          key: "measure",
          weak: !f.range,
          text: (
            <>
              {f.measure === "median" ? "Median" : "Average"}
              {r.count ? ` of ${count(r.count.n)} ${r.count.of === "employment" ? "jobs" : "people sampled"}` : ""}
              {f.range ? "" : f.measure === "median" ? ", no published range" : " only, no median or range published"}
            </>
          ),
        };
      case "definition":
        return {
          key: "definition",
          weak: !f.like,
          text: (
            <>
              Counts {counts(f.definition)}
              {!f.like && salary ? ": more than a base salary" : ""}
            </>
          ),
          note:
            market === "PH" && f.definition.includes === "base-allowances" && salary
              ? "It includes regular allowances. If yours are paid on top of your basic, add them to compare like with like."
              : undefined,
        };
      case "age":
        return { key: "age", weak: f.old, text: <>{f.old ? `Observed ${periodName(f.period)}: limited or outdated data` : `Observed ${periodName(f.period)}`}</> };
      case "flags":
        return { key: "flags", weak: true, text: <>{f.flags.join("; ")}</> };
    }
  });
  const notes = items.flatMap((i) => (i.note ? [i.note] : []));
  return (
    <div className={u.evidence}>
      <ul className={u.facts} aria-label="How good this comparison is">
        {items.map((i) => (
          <li key={i.key} data-weak={i.weak || undefined}>
            {i.text}
          </li>
        ))}
      </ul>
      {notes.length > 0 && <p className={u.small}>{notes.join(" ")}</p>}
    </div>
  );
}
