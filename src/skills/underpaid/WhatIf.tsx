import { Cmd } from "@/terminal/present";
import { Amount } from "../capitalism/Amount";
import { lastYear, periodLabel } from "../capitalism/inflation";
import { payslip } from "../capitalism/pay";
import { rulesOn } from "../capitalism/rules";
import { payrollDate } from "../capitalism/state";
import { useMounted } from "../hooks";
import type { Comparison } from "./compare";
import { Installer } from "./Installer";
import { install, outcome } from "./whatif-core";
import { convertPer, delta } from "./compare";
import { marketInfo, type MarketId } from "./data";
import { cash, pct, trio } from "./format";
import type { simulate, Scenario } from "./instrument";
import { readAmount, type Period } from "./state";
import u from "./underpaid.module.css";

/**
 * The hypothetical: a raise or another offer, always beside the real salary
 * and never in place of it. Typed as a percentage or an amount, or dragged
 * on the ruler; compared with the same benchmark; in the Philippines, also
 * seen through /capitalism's payslip, without writing anything there.
 */
export function WhatIf({
  market,
  per,
  salary,
  scenario,
  bid,
  setScenario,
  offered,
  actual,
  benchmark,
  name,
  remark,
}: {
  market: MarketId;
  per: Period;
  salary: number;
  scenario: Scenario | null;
  bid: ReturnType<typeof simulate> | null;
  setScenario: (s: Scenario | null) => void;
  /** The offer against the benchmark, when there is one. */
  offered: Comparison | null;
  /** The real salary against the same benchmark. */
  actual: Comparison | null;
  benchmark: number | null;
  /** "average", "median". */
  name: string;
  remark: string | null;
}) {
  const mounted = useMounted();
  const { sign, currency } = marketInfo(market);
  const below = benchmark !== null && delta(benchmark, salary) > 0;
  const active = bid !== null && bid.value !== null && bid.change !== 0;
  const takeHome = (() => {
    if (!active || market !== "PH" || !mounted) return null;
    const rules = rulesOn(payrollDate(Date.now()));
    const now = convertPer(salary, per, "month");
    const next = convertPer(bid.value!, per, "month");
    if (now < 1000 || next < 1000) return null;
    return { gross: delta(next, now), net: delta(payslip(next, rules).takeHome, payslip(now, rules).takeHome) };
  })();
  const percentText = !scenario || !bid ? "" : "percent" in scenario ? scenario.percent : bid.percent;
  const figures = active && offered ? trio(bid.value!, offered.benchmark, currency) : null;
  const year = market === "PH" ? lastYear() : null;
  const result = active && offered && actual ? outcome(actual, offered, year ? { rise: year.rise, to: periodLabel(year.to) } : null) : null;
  return (
    <section className={u.whatif} aria-label="A hypothetical raise or offer" data-active={active || undefined}>
      <h3>What if they finally appreciated you?</h3>
      <div className={u.controls}>
        <label className={u.field}>
          <span>A raise of</span>
          <input
            className={u.percent}
            aria-label="Percentage raise"
            type="text"
            inputMode="decimal"
            autoComplete="off"
            maxLength={8}
            placeholder="10"
            value={percentText}
            onChange={(e) => setScenario(e.target.value.trim() ? { unit: per, percent: e.target.value } : null)}
            onKeyDown={(e) => {
              if (e.key === "ArrowUp" || e.key === "ArrowDown") {
                e.preventDefault();
                const n = Math.round((Number(bid?.percent) || 0) + (e.key === "ArrowUp" ? 1 : -1) * (e.shiftKey ? 10 : 1));
                setScenario({ unit: per, percent: String(Math.max(-99, n)) });
              }
            }}
            style={{ width: Math.max(2.5, (percentText || "10").length + 0.6) + "ch" }}
          />
          <span>%</span>
        </label>
        <span className={u.or}>or an offer of</span>
        <span className={u.field}>
          <Amount
            value={bid ? bid.text : ""}
            prefix={sign}
            label="Proposed gross pay"
            placeholder="amount"
            step={market === "JP" ? 10000 : per === "month" ? 1000 : 5000}
            parse={(v) => readAmount(v, per, market)}
            onChange={(text) => setScenario(text.trim() ? { text, unit: per } : null)}
          />
          <span>a {per}</span>
        </span>
        <span className={u.shortcuts}>
          {!active && (
            <button className={u.chip} onClick={() => setScenario({ unit: per, percent: "10" })}>
              +10%
            </button>
          )}
          {below && benchmark !== null && (!active || offered?.difference !== 0) && (
            <button className={u.chip} onClick={() => setScenario({ unit: per, matched: benchmark })}>
              Match the {name}
            </button>
          )}
          {scenario && (
            <button className={u.chip} data-quiet onClick={() => setScenario(null)}>
              Back to reality
            </button>
          )}
        </span>
      </div>
      {bid?.converted && <p className={u.small}>Offer rounded for display. Comparisons use the unrounded amount.</p>}
      {bid?.error && (
        <p role="alert" className={u.warning}>
          {bid.error}
        </p>
      )}
      {active && (
        <div className={u.outcome} aria-live="polite">
          <p className={u.line}>
            <strong>{cash(bid.value!, currency)}</strong> a {per}
            <span data-tone={Math.sign(bid.change!)}>
              {cash(bid.change!, currency, { sign: true })} ({bid.change! > 0 ? "+" : bid.change! < 0 ? "−" : ""}
              {pct(Math.abs(bid.change!) / salary)})
            </span>
            <small>
              {per === "month" ? `${cash(bid.annual!, currency, { sign: true })} a year` : `${cash(bid.monthly!, currency, { sign: true })} a month`}, before deductions
            </small>
          </p>
          {result && figures && offered && (
            <Installer
              bar={install(salary, bid.value!, offered.benchmark, result.prices ? result.prices.rise : null)}
              result={result}
              name={name}
              currency={currency}
              per={per}
              difference={figures.difference}
            />
          )}
          {takeHome && takeHome.gross > 0 && (
            <div className={u.survives}>
              <span>What actually survives?</span>
              <dl>
                <dt>Gross</dt>
                <dd>{cash(takeHome.gross, currency, { sign: true })}/mo</dd>
                <dt>Take-home</dt>
                <dd>{cash(takeHome.net, currency, { sign: true })}/mo</dd>
              </dl>
              <small>
                {takeHome.gross > takeHome.net && `Deductions take ${cash(takeHome.gross - takeHome.net, currency)} of it first. `}<Cmd to="/capitalism">/capitalism</Cmd>’s payslip, if all of it is basic pay.
              </small>
            </div>
          )}
          {remark && <p className={u.remark}>{remark}</p>}
        </div>
      )}
    </section>
  );
}
