import { useId, type CSSProperties } from "react";
import { delta } from "./compare";
import { marketInfo, type MarketId } from "./data";
import { cash, short } from "./format";
import type { Reference } from "./instrument";
import type { Period } from "./state";
import { MEASURE_WORD, titles } from "./words";
import u from "./underpaid.module.css";

interface Props {
  rows: Reference[];
  target: Reference | null;
  section: "industries" | "regions";
  market: MarketId;
  occupation: string;
  per: Period;
  amount: number | null;
  hypothetical: boolean;
  choose: (row: Reference) => void;
}

/**
 * The same job across a market's industries or regions, on one shared scale
 * from zero, with the salary as one line down every row. Choosing a row makes
 * it the benchmark everywhere above.
 */
export function Ranks({ rows, target, section, market, occupation, per, amount, hypothetical, choose }: Props) {
  const id = useId();
  const { currency, inName } = marketInfo(market);
  const max = Math.max(...rows.map((r) => r.value), amount ?? 0) * 1.04;
  const at = (n: number) => (n / max) * 100 + "%";
  const lowest = rows[rows.length - 1];
  return (
    <section aria-labelledby={id} className={u.explore}>
      <header className={u.exploreHead}>
        <h2 id={id}>{titles[section]}</h2>
        <p>
          {section === "industries" ? (
            <>
              {occupation}s don’t only work for companies in their own line. {rows.length} {rows.length === 1 ? "industry publishes" : "industries publish"} a
              figure in {inName}: choose your employer’s to compare with it.
            </>
          ) : (
            <>
              {rows.length} published {rows.length === 1 ? "region" : "regions"} in {inName}. Choose one to compare with it.
            </>
          )}
        </p>
      </header>
      <div className={u.board} style={{ "--you": amount === null ? "-10%" : at(amount) } as CSSProperties}>
        <div className={u.boardHead} aria-hidden="true">
          <span>{section === "industries" ? "Employer industry" : "Region"}</span>
          <span className={u.boardScale}>
            <span style={{ left: 0 }}>{short(0, currency)}</span>
            <span style={{ right: 0 }}>{short(max, currency)}</span>
          </span>
          <span>
            {MEASURE_WORD[lowest?.measure ?? "mean"]} · {amount === null ? `a ${per}` : hypothetical ? "vs. what if" : "vs. you"}
          </span>
        </div>
        {rows.map((r) => {
          const { record, located } = r;
          const selected = target?.located.record === located.record;
          const diff = amount === null ? null : delta(amount, r.value);
          const official = record.industry?.name ?? record.area.name;
          return (
            <button
              key={record.industry?.code ?? record.area.code}
              aria-pressed={selected}
              className={u.row}
              onClick={() => choose(r)}
              title={official !== r.name ? official : undefined}
            >
              <span className={u.rowName}>
                {r.name}
                {(record.benchmark || record.match !== "exact" || record.flags.length > 0) && (
                  <small>
                    {[record.benchmark && "default: the job’s own industry", record.match !== "exact" && `${record.match} occupation group`, record.flags.length > 0 && "use with caution"]
                      .filter(Boolean)
                      .join(" · ")}
                  </small>
                )}
              </span>
              <span className={u.bar} aria-hidden="true">
                <i style={{ width: at(r.value) }} />
              </span>
              <span className={u.rowValue}>
                {cash(r.value, currency)}
                {diff !== null && <small data-tone={Math.sign(diff)}>{diff === 0 ? "match" : cash(diff, currency, { sign: true })}</small>}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
