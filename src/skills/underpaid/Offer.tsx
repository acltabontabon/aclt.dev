import { Amount } from "../capitalism/Amount";
import { payslip } from "../capitalism/pay";
import { rulesOn } from "../capitalism/rules";
import { payrollDate } from "../capitalism/state";
import { convertPer, delta } from "./compare";
import { marketInfo, type MarketId } from "./data";
import { money, pct } from "./format";
import { simulate, type Scenario } from "./instrument";
import { readAmount, type Period } from "./state";
import u from "./underpaid.module.css";

export function Offer({
  market,
  per,
  salary,
  scenario,
  setScenario,
}: {
  market: MarketId;
  per: Period;
  salary: number;
  scenario: Scenario | null;
  setScenario: (s: Scenario | null) => void;
}) {
  const { sign, currency } = marketInfo(market);
  if (!scenario)
    return (
      <div className={u.actions}>
        <button className={u.action} onClick={() => setScenario({ unit: per, percent: "10" })}>
          Try a raise or offer ↗
        </button>
        <span>or drag your marker</span>
      </div>
    );
  const bid = simulate(salary, per, market, scenario);
  const rules = rulesOn(payrollDate(Date.now()));
  const basic = convertPer(salary, per, "month");
  const next = bid.value === null ? null : convertPer(bid.value, per, "month");
  const takeHome = market === "PH" && next && next >= 1000 && basic >= 1000 ? delta(payslip(next, rules).takeHome, payslip(basic, rules).takeHome) : null;
  return (
    <section className={u.offer} aria-label="Hypothetical offer">
      <div className={u.actions}>
        <strong>What if</strong>
        <label>
          <input
            className={u.percent}
            aria-label="Percentage change"
            type="text"
            inputMode="decimal"
            autoComplete="off"
            maxLength={18}
            value={bid.percent}
            onChange={(e) => setScenario({ unit: per, percent: e.target.value })}
            onKeyDown={(e) => {
              if (e.key === "ArrowUp" || e.key === "ArrowDown") {
                e.preventDefault();
                setScenario({ unit: per, percent: String((Number(bid.percent) || 0) + (e.key === "ArrowUp" ? 1 : -1)) });
              }
            }}
            style={{ width: Math.max(3, bid.percent.length + 1) + "ch" }}
          />
          %
        </label>
        <span>or</span>
        <Amount
          value={bid.text}
          prefix={sign}
          label="Proposed gross pay"
          parse={(v) => readAmount(v, per, market)}
          onChange={(text) => setScenario({ text, unit: per })}
        />
        <span>a {per}?</span>
        <button className={u.action} onClick={() => setScenario(null)}>
          Reset
        </button>
      </div>
      {bid.error && (
        <span role="alert" className={u.warning}>
          {bid.error}
        </span>
      )}
      {bid.monthly !== null && bid.annual !== null && (
        <div className={u.small}>
          Gross change <strong>{money(bid.monthly, currency, { sign: true })}/mo</strong> · {money(bid.annual, currency, { sign: true })}/yr
          {bid.change !== null && bid.change !== 0 && (
            <>
              {" "}
              · {pct(Math.abs(bid.change) / salary)} {bid.change > 0 ? "more" : "less"}
            </>
          )}
          {takeHome !== null && (
            <details>
              <summary>After deductions</summary>
              About <strong>{money(takeHome, currency, { sign: true })}/mo</strong> in take-home pay if both amounts are entirely basic pay. Uses /capitalism’s
              current monthly withholding and contributions.
            </details>
          )}
        </div>
      )}
    </section>
  );
}
