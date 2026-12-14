import { useId } from "react";
import { Amount, AmountError } from "./Amount";
import { Anatomy, type AnatomyPart } from "./Anatomy";
import { shortPeriod } from "./inflation";
import { count, peso, percent, share } from "./money";
import { ratesOf, type Workweek } from "./pay";
import { DEDUCTIONS, LABELS } from "./parts";
import type { Raise } from "./raise";
import type { Inputs } from "./state";
import type { Year } from "./year";
import { raiseLine } from "./words";
import c from "./capitalism.module.css";

/**
 * Suffering, But Better Compensated. A new salary through the same payslip:
 * the difference drawn as its own cross-section (where the extra pesos go),
 * then the two months side by side, line by line, and the year. It shows
 * what changes; whether to take the job is not a sum.
 */

function signed(v: number, cents = true): string {
  return peso(v, { cents, sign: true });
}

function rate(v: number): string {
  return `${v > 0 ? "+" : v < 0 ? "−" : ""}${percent(Math.abs(v))}`;
}

export function Offer({
  raise,
  current,
  inputs,
  set,
  week,
  year,
  nextYear,
}: {
  raise: Raise | null;
  current: number;
  inputs: Inputs;
  set: (patch: Partial<Inputs>) => void;
  week: Workweek;
  year: Year | null;
  nextYear: Year | null;
}) {
  const id = useId();
  const diff = (a: number, b: number) => b - a;
  const parts: AnatomyPart[] = raise
    ? [
        { id: "tax", name: LABELS.tax, look: "taken", value: Math.abs(raise.tax) },
        { id: "sss", name: LABELS.sss, look: "taken", value: Math.abs(diff(raise.now.sss.employee, raise.next.sss.employee)) },
        { id: "philhealth", name: LABELS.philhealth, look: "taken", value: Math.abs(diff(raise.now.philhealth, raise.next.philhealth)) },
        { id: "pagibig", name: LABELS.pagibig, look: "taken", value: Math.abs(diff(raise.now.pagibig, raise.next.pagibig)) },
        { id: "kept", name: LABELS.kept, look: "kept", value: Math.abs(raise.takeHome) },
      ]
    : [];
  const cut = raise !== null && raise.gross < 0;
  const perDay = (v: number) => ratesOf(v, week).day;
  const rows: [string, number, number, boolean][] = raise
    ? [
        ["Basic pay, gross", raise.now.gross, raise.next.gross, false],
        [LABELS.tax, raise.now.tax, raise.next.tax, true],
        ["SSS, PhilHealth, Pag-IBIG", raise.now.contributions, raise.next.contributions, true],
        [LABELS.kept, raise.now.takeHome, raise.next.takeHome, false],
        ["a working day, kept", perDay(raise.now.takeHome), perDay(raise.next.takeHome), false],
        ["an hour, kept", ratesOf(raise.now.takeHome, week).hour, ratesOf(raise.next.takeHome, week).hour, false],
      ]
    : [];

  return (
    <div className={c.lens}>
      <p className={c.ask}>
        <span className={c.askWords}>From {peso(current, { cents: false })} to</span>{" "}
        <Amount value={inputs.proposed} onChange={(v) => set({ proposed: v })} label="The new gross basic, a month" placeholder="60,000" size="large" step={1000} describedBy={`${id}-offer`} />{" "}
        <span className={c.askWords}>a month</span>
        <AmountError value={inputs.proposed} id={`${id}-offer`} />
      </p>

      {raise && raise.gross !== 0 ? (
        <div className={c.stack} role="status">
          <p className={c.lead}>
            <span className={c.leadPair}>
              <strong>{signed(raise.gross)}</strong> gross.
            </span>{" "}
            <span className={c.leadPair}>
              <strong className={c.leadFigure}>{signed(raise.takeHome)}</strong> take-home.
            </span>
          </p>
          {raise.kept < 0 || raise.kept > 1 ? (
            <p className={c.say}>A contribution step changes the direction of this comparison. See the monthly amounts below.</p>
          ) : (
            <>
              <p className={c.remark}>{raiseLine(raise.kept, raise.gross)}</p>
              <Anatomy
                parts={parts}
                total={<>{cut ? "the cut" : "the raise"}, {peso(Math.abs(raise.gross))} a month</>}
                focus={{ id: "kept", label: <>{cut ? "less" : "more"} take-home, {peso(Math.abs(raise.takeHome))}</> }}
                callout={DEDUCTIONS.filter((d) => parts.find((p) => p.id === d)!.value > 0)}
                height={44}
                label={`Of the ${peso(Math.abs(raise.gross))} difference, ${peso(Math.abs(raise.takeHome))} reaches the take-home, ${peso(Math.abs(raise.tax))} goes to tax and ${peso(Math.abs(raise.contributions))} to contributions.`}
              />
            </>
          )}

          {!cut && raise.kept >= 0 && raise.kept <= 1 && (
            <p className={c.say}>
              Of every extra ₱100 on paper, <strong>₱{count(raise.kept * 100)}</strong> reaches you.{" "}
              {raise.next.marginal > 0 ? (
                <>
                  The extra pesos are taxed at {percent(raise.next.marginal, 0)}
                  {raise.next.marginal > raise.now.marginal ? `, the next bracket up` : ""}, the rate on the top slice; the whole gross loses {share(raise.next.tax / raise.next.gross)} to tax, up from{" "}
                  {share(raise.now.tax / raise.now.gross)}. Only the slice above a bracket's line pays its rate.
                </>
              ) : (
                <>The new salary still sits under the first tax bracket; only the contributions notice.</>
              )}
            </p>
          )}

          <div className={c.tableScroll} role="region" aria-label="Monthly pay comparison" tabIndex={0}>
          <table className={c.compare}>
            <caption className="visually-hidden">The current and the new salary, a month</caption>
            <thead>
              <tr>
                <th scope="col">a month</th>
                <th scope="col">now</th>
                <th scope="col">new</th>
                <th scope="col">difference</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(([what, a, b, minus]) => (
                <tr key={what} data-strong={what === LABELS.kept || undefined}>
                  <th scope="row">{what}</th>
                  <td>{peso(minus ? -a : a)}</td>
                  <td>{peso(minus ? -b : b)}</td>
                  <td data-sign={b - a > 0 ? (minus ? "down" : "up") : b - a < 0 ? (minus ? "up" : "down") : undefined}>
                    {signed(minus ? a - b : b - a)}
                    {!minus && a > 0 && <span className={c.dim}> {rate(b / a - 1)}</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>

          {year && nextYear && (
            <p className={c.say}>
              Over a year, with {year.pay === 13 ? "the 13th month" : `${year.pay} months of pay`}{year.otherBenefits > 0 ? " and the same bonuses" : ""}: {peso(year.gross, { cents: false })} becomes {peso(nextYear.gross, { cents: false })} on paper, and{" "}
              <strong>{peso(Math.abs(nextYear.kept - year.kept), { cents: false })}</strong> {nextYear.kept >= year.kept ? "more" : "less"} is kept after the year's tax and contributions.
            </p>
          )}
          {raise.prices && (
            <p className={c.say}>
              Prices rose {percent(raise.prices.rise)} from {shortPeriod(raise.prices.from)} to {shortPeriod(raise.prices.to)}. Against that, the new take-home is{" "}
              <strong>{rate(raise.prices.real)}</strong> in what it buys{raise.prices.real <= 0 && raise.gross > 0 ? ": a raise on paper, a cut at the market." : "."}
            </p>
          )}
          <p className={c.small}>Pay is one of the things that changes with a job. The others aren't on a payslip.</p>
        </div>
      ) : (
        <p className={c.say}>A promotion, an offer, a counter-offer: type its gross basic, and it goes through the same payslip as yours.</p>
      )}
    </div>
  );
}
