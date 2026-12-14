import { useId, type CSSProperties } from "react";
import { CPI, growth, history, lookback, months, periodLabel, shortPeriod } from "./inflation";
import { peso, percent } from "./money";
import { amountOf, type Inputs } from "./state";
import { MoneyField } from "./fields";
import { EXACTLY, FELL_BEHIND, INFLATION, KEPT_UP, pickLine } from "./words";
import c from "./capitalism.module.css";

/**
 * The Slow Death of Money: today's amount in the money of earlier years
 * (PSA CPI, comparable periods only), and, if asked, whether an old salary
 * grew faster than prices.
 */

const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function Decay({ amount, label, inputs, set, seed }: { amount: number; label: string; inputs: Inputs; set: (patch: Partial<Inputs>) => void; seed: number }) {
  const id = useId();
  const five = lookback(amount, 5);
  const ten = lookback(amount, 10);
  const past = history(amount);
  const max = amount;
  const old = amountOf(inputs.oldAmount);
  const period = inputs.oldPeriod || defaultPeriod();
  const g = old !== null && old > 0 ? growth(old, period, amount) : null;
  const available = months();
  const years = [...new Set(available.map((p) => p.slice(0, 4)))];
  const [py, pm] = period.split("-");

  return (
    <div className={c.panel}>
      <p className={c.say}>
        {ten ? (
          <>
            {peso(amount, { cents: false })} today buys what <strong>{peso(ten.equivalent, { cents: false })}</strong> did in {periodLabel(ten.then)}
            {five && (
              <>
                , and {peso(five.equivalent, { cents: false })} in {periodLabel(five.then)}
              </>
            )}
            . Prices rose {percent(ten.rise)} in ten years, so a salary from then needed a raise that size just to stay put.{" "}
            <span className={c.dim}>{pickLine(INFLATION, seed)}</span>
          </>
        ) : (
          "The price index doesn't reach back far enough to say."
        )}
      </p>

      {past.length > 1 && (
        <figure className={c.decay}>
          <div
            className={c.columns}
            role="img"
            aria-label={`${peso(amount, { cents: false })} in each year's money: ${past.map((p) => `${p.year} ${peso(p.equivalent, { cents: false })}`).join(", ")}; ${shortPeriod(CPI.latest)}, the full amount.`}
          >
            {past.map((p) => (
              <span key={p.year} className={c.column} style={{ "--h": p.equivalent / max } as CSSProperties} title={`${p.year}: ${peso(p.equivalent, { cents: false })}`}>
                <span className={c.columnYear}>{p.year.slice(2)}</span>
              </span>
            ))}
            <span className={c.column} data-now style={{ "--h": 1 } as CSSProperties} title={`${shortPeriod(CPI.latest)}: ${peso(amount, { cents: false })}`}>
              <span className={c.columnYear}>now</span>
            </span>
          </div>
          <figcaption className={c.fine}>
            The same {peso(amount, { cents: false })} in each year's money, by its average consumer price index; "now" is {periodLabel(CPI.latest)}, the latest the PSA has released.
          </figcaption>
        </figure>
      )}

      <div className={c.fields}>
        <div className={c.money}>
          <span className={c.moneyLabel} id={`${id}-when`}>
            Back in
          </span>
          <div className={c.when} role="group" aria-labelledby={`${id}-when`}>
            <select className={c.select} aria-label="Month" value={pm} onChange={(e) => set({ oldPeriod: pick(available, py, e.target.value) })}>
              {MONTH_NAMES.map((m, i) => {
                const mm = String(i + 1).padStart(2, "0");
                return (
                  <option key={m} value={mm} disabled={!available.includes(`${py}-${mm}`)}>
                    {m}
                  </option>
                );
              })}
            </select>
            <select className={c.select} aria-label="Year" value={py} onChange={(e) => set({ oldPeriod: pick(available, e.target.value, pm) })}>
              {years.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </div>
        </div>
        <MoneyField label={`my ${label === "take-home" ? "take-home" : "basic salary"} was`} value={inputs.oldAmount} onChange={(v) => set({ oldAmount: v })} />
      </div>

      {g && (
        <div className={c.growth} role="status">
          <dl className={c.lines}>
            <div className={c.line}>
              <dt>In pesos</dt>
              <dd>{signed(g.nominal)}</dd>
            </div>
            <div className={c.line}>
              <dt>Prices since {shortPeriod(g.from)}</dt>
              <dd>{signed(g.needed)}</dd>
            </div>
            <div className={c.line} data-strong>
              <dt>In what it buys</dt>
              <dd data-sign={g.real > 0.0005 ? "up" : g.real < -0.0005 ? "down" : undefined}>{signed(g.real)}</dd>
            </div>
          </dl>
          <p className={c.say}>
            {peso(old!, { cents: false })} then is {peso(g.oldInToday, { cents: false })} in today's money.{" "}
            {Math.abs(g.real) <= 0.0005 ? EXACTLY : g.real > 0 ? KEPT_UP : FELL_BEHIND}
          </p>
        </div>
      )}
    </div>
  );
}

function signed(v: number): string {
  return `${v > 0 ? "+" : v < 0 ? "−" : ""}${percent(Math.abs(v))}`;
}

/** Five years before the latest month: a sensible place for "back in". */
function defaultPeriod(): string {
  const [y, m] = CPI.latest.split("-");
  return `${Number(y) - 5}-${m}`;
}

/** A month the data has, as near as possible to the one chosen. */
function pick(available: string[], year: string, month: string): string {
  const want = `${year}-${month}`;
  if (available.includes(want)) return want;
  const inYear = available.filter((p) => p.startsWith(`${year}-`)).sort();
  return inYear.length ? (want < inYear[0] ? inYear[0] : inYear[inYear.length - 1]) : want;
}
