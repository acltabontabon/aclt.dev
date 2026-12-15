import { type ReactNode } from "react";
import { central, convertPer, PER_YEAR, type Comparison, type Lens } from "./compare";
import { marketInfo, type Source } from "./data";
import { DATA, RATES } from "./data-files";
import { money, pct, periodName } from "./format";
import type { Reference } from "./instrument";
import { scopeOf } from "./words";
import u from "./underpaid.module.css";

function Link({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  );
}

function Credit({ s }: { s: Source }) {
  return (
    <>
      <Link href={s.licenceUrl}>{s.licence}</Link> · {s.attribution}
    </>
  );
}

const UNIT = { hour: "an hour", week: "a week", month: "a month", year: "a year" } as const;
const MANY = { hour: "hours (40 × 52)", week: "weeks", month: "months", year: "" } as const;

/** Only the steps that change something: a unit, a currency, then the comparison itself. */
function steps(target: Reference, currency: string, lens: Lens, comparison: Comparison | null): { convert: string[]; compare: string[] } {
  const { located, world, record: shown } = target;
  const r = located.record;
  const local = marketInfo(target.market).currency;
  const original = central(r.values)!.value;
  const out: string[] = [];
  let at = original;
  if (r.per !== shown.per) {
    const year = convertPer(original, r.per, "year");
    if (r.per !== "year") out.push(`${money(original, local)} ${UNIT[r.per]} × ${PER_YEAR[r.per].toLocaleString("en-US")} ${MANY[r.per]} = ${money(year, local)} a year`);
    at = year;
    if (shown.per !== "year") {
      at = convertPer(year, "year", shown.per);
      out.push(`${money(year, local)} ÷ ${PER_YEAR[shown.per]} = ${money(at, local)} ${UNIT[shown.per]}`);
    }
  }
  if (world && local !== currency) {
    const table = RATES[lens];
    const a = table[local][world.rateYear];
    const b = table[currency][world.rateYear];
    out.push(
      `${money(at, local)} ÷ ${a} ${local} × ${b} ${currency} = ${money(target.value, currency)} (World Bank ${world.rateYear} ${lens === "fx" ? "average exchange rates, per US dollar" : "purchasing power parities for household consumption"})`,
    );
  }
  const convert = out.splice(0);
  if (comparison && comparison.difference !== 0) {
    const d = Math.abs(comparison.difference);
    const b = money(comparison.benchmark, currency);
    const s = money(comparison.salary, currency);
    out.push(`${comparison.difference > 0 ? `${b} − ${s}` : `${s} − ${b}`} = ${money(d, currency)}`);
    out.push(`${money(d, currency)} ÷ ${b} = ${pct(d / comparison.benchmark)} ${comparison.difference > 0 ? "below" : "above"}`);
    if (comparison.difference > 0) out.push(`${money(d, currency)} ÷ ${s} = ${pct(comparison.raise)}, the raise that would match it`);
  }
  return { convert, compare: out };
}

/**
 * Show me the receipts, in three levels: the number as published, the
 * arithmetic that turned it into what the page shows (only the steps that
 * did something), and the research behind every source, folded away.
 */
export function Receipts({ target, currency, lens, comparison }: { target: Reference | null; currency: string; lens: Lens; comparison: Comparison | null }) {
  const work = target ? steps(target, currency, lens, comparison) : { convert: [], compare: [] };
  const r = target?.located.record;
  const s = target?.located.source;
  const def = target?.located.definition;
  const original = r && central(r.values);
  const local = target && marketInfo(target.market).currency;
  return (
    <details className={u.receipts}>
      <summary>Show me the receipts</summary>
      {target && r && s && def && original && local && (
        <div className={u.slip}>
          <section>
            <h4>1 · The number</h4>
            <p className={u.slipFigure}>
              {money(original.value, local)} <span>{UNIT[r.per]}</span>
            </p>
            <p>
              The {scopeOf(r, original.measure)} for <strong>{r.code.title}</strong> ({r.code.code}
              {r.match !== "exact" && `, a ${r.match} match`}){r.industry && <> in {r.industry.name}</>}
              {r.area.level === "region" && <>, {r.area.name}</>}. {s.publisher}, {s.title}, {target.market === "CA" && s.period === "2025" ? "2024–25" : periodName(s.period)}.
            </p>
            <p>{def.says}</p>
            {r.matchNote && <p>{r.matchNote}</p>}
          </section>
          <section>
            <h4>2 · The calculation</h4>
            {work.convert.length ? (
              <ol>
                {work.convert.map((w) => (
                  <li key={w}>{w}</li>
                ))}
              </ol>
            ) : (
              <p>Published directly as {r.per === "year" ? "a yearly" : "a monthly"} figure in {local}. Nothing to convert.</p>
            )}
            {work.compare.length > 0 && (
              <ol>
                {work.compare.map((w) => (
                  <li key={w}>{w}</li>
                ))}
              </ol>
            )}
            <p className={u.small}>Unrounded throughout; the page rounds to whole units for reading. Exact figures are the ones here.</p>
          </section>
          <details className={u.research}>
            <summary>3 · The research: methods, every source and licence</summary>
            <p>
              The published median is compared when there is one, otherwise the average. Nothing is inferred: no percentiles between published ones, no seniority
              adjustments, no ranges around a lone figure. Hourly pay assumes 40 hours × 52 weeks; weekly pay 52 weeks; monthly pay 12 months.
            </p>
            <p>
              “Below” divides the difference by the published figure; the raise divides the same difference by your pay. Neither measures fairness, or the cost of
              loyalty. Currency conversions use the survey’s year or the latest earlier year both currencies have, and don’t adjust for inflation between surveys.
            </p>
            <p>
              <Credit s={s} />
            </p>
            {DATA.map((d) =>
              d.sources.map((src) => (
                <details key={src.id} className={u.research}>
                  <summary>
                    {marketInfo(d.market).name} · {src.title}
                  </summary>
                  <p>
                    <Link href={src.url}>{src.publisher}</Link> · observed {periodName(src.period)} · published {src.published} · read {src.retrieved}
                  </p>
                  <p>{src.classification}</p>
                  {src.definitions.map((x) => (
                    <p key={x.id}>
                      {x.says} {x.who}
                    </p>
                  ))}
                  <ul>
                    {src.notes.map((n) => (
                      <li key={n}>{n}</li>
                    ))}
                  </ul>
                  <p>
                    <Credit s={src} />
                  </p>
                  {src.data.map((href, i) => (
                    <Link key={href} href={href}>
                      Data {i + 1} ↗{" "}
                    </Link>
                  ))}
                </details>
              )),
            )}
            {RATES.sources.map((x) => (
              <p key={x.id}>
                {x.publisher} · <Link href={x.url}>{x.title}</Link> ({x.id}). {x.says} Updated {x.updated}, read {x.retrieved}. <Link href={x.licenceUrl}>{x.licence}</Link>
              </p>
            ))}
            <p>No publisher endorses this page. Trust Me Bro Mode remains permanently disabled.</p>
          </details>
        </div>
      )}
    </details>
  );
}
