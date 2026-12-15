import { useId } from "react";
import { convertPer, delta, type Lens } from "./compare";
import { marketInfo, type MarketId } from "./data";
import { MEASURE_NAME, money, periodName } from "./format";
import type { Reference } from "./instrument";
import type { Period } from "./state";
import { titles, type Section } from "./words";
import u from "./underpaid.module.css";

interface Props {
  rows: Reference[];
  target: Reference | null;
  section: Exclude<Section, "market">;
  market: MarketId;
  per: Period;
  amount: number | null;
  hypothetical: boolean;
  choose: (row: Reference) => void;
  lens: Lens;
  setLens: (l: Lens) => void;
}

/** A shared zero and the same pay marker down every row. Linear even where
 * countries are far apart. Selecting a row also moves the main instrument. */
export function Ranks({ rows, target, section, market, per, amount, hypothetical, choose, lens, setLens }: Props) {
  const id = useId();
  const { currency } = marketInfo(market);
  const max = Math.max(...rows.map((r) => r.value), amount ?? 0);
  const at = (n: number) => (n / max) * 100;
  return (
    <section aria-labelledby={id} className={u.explore}>
      <div className={u.actions}>
        <h2 id={id}>{titles[section]}</h2>
        {section === "world" && (
          <span className={u.switch}>
            <button aria-pressed={lens === "fx"} onClick={() => setLens("fx")}>
              Converted pay
            </button>
            <button aria-pressed={lens === "ppp"} onClick={() => setLens("ppp")}>
              Purchasing power
            </button>
          </span>
        )}
      </div>
      <p className={u.small}>
        {section === "world"
          ? (lens === "fx" ? "Annual average exchange rates, not live quotes." : "Adjusted for national household prices. Your expenses and taxes will differ.") +
            " Pay definitions and years vary."
          : section === "industries"
            ? "Only industries with published figures appear. Choose one to change the comparison."
            : "Choose a published region to compare."}
      </p>
      <div className={u.listHead}>
        <span>
          {currency} per {per}
        </span>
        <span>{amount === null ? "Published" : hypothetical ? "Offer vs. published" : "Your pay vs. published"}</span>
      </div>
      {rows.map((r) => {
        const { record, located, world } = r;
        const selected = target?.located.record === located.record;
        const diff = amount === null ? null : delta(amount, r.value);
        return (
          <button key={r.market + (record.industry?.code ?? record.area.code)} aria-pressed={selected} className={u.row} onClick={() => choose(r)}>
            <span className={u.rowName}>
              <span>
                {r.name}
                {record.benchmark && !world && " · default"}
              </span>
              <small>
                {world && r.market !== market && <>{money(convertPer(world.local, "year", per), world.currency)} · </>}
                {MEASURE_NAME[r.measure]}
                {world && " · " + (r.market === "CA" && located.source.period === "2025" ? "2024–25" : periodName(located.source.period))}
                {world && record.industry && " · one industry"}
                {record.match !== "exact" && " · " + record.match + " group"}
                {record.flags.length > 0 && " · caution"}
              </small>
            </span>
            <span className={u.mini} aria-hidden="true">
              <i style={{ width: at(r.value) + "%" }} />
              {amount !== null && <b style={{ left: at(amount) + "%" }} />}
            </span>
            <span className={u.rowValue}>
              {money(r.value, currency)}
              {diff !== null && <small data-tone={Math.sign(diff)}>{diff === 0 ? "match" : money(diff, currency, { sign: true })}</small>}
            </span>
          </button>
        );
      })}
    </section>
  );
}
