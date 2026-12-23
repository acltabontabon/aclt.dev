import { cash, pct } from "./format";
import type { Period } from "./state";
import { along, type Install, type Outcome } from "./whatif-core";
import { INSTALL } from "./words";
import u from "./underpaid.module.css";

/**
 * The what-if as a software install: the salary is what's already there, the
 * raise is new (sage), and the benchmark is 100%. In the Philippines, what a
 * year of prices took back is hatched over the end of the bar, so a raise
 * that doesn't keep up visibly loses ground. One scale from zero.
 */
export function Installer({
  bar,
  result,
  name,
  currency,
  per,
  difference,
}: {
  bar: Install;
  result: Outcome;
  name: string;
  currency: string;
  per: Period;
  /** The rounded difference from the benchmark, as the headline says it. */
  difference: string;
}) {
  const at = (v: number) => along(v, bar.max);
  const cut = result.change < 0;
  const state = cut ? "cut" : result.needed <= 0 ? "above" : result.gap > 0 ? "short" : result.gap === 0 ? "exact" : "beyond";
  const took = bar.bought !== null && bar.bought < bar.offer ? bar.offer - bar.bought : null;
  const tone = cut || result.gap > 0 ? -1 : 1;
  return (
    <div className={u.installer} data-tone={tone}>
      <p className={u.installHead}>
        <span>{INSTALL[state]}</span>
        <strong>{cut ? `−${pct(-result.share)}` : pct(bar.progress)}</strong>
      </p>
      <div className={u.installBar} role="img" aria-label={`${cut ? "A pay cut" : "A raise"} to ${cash(bar.offer, currency)} a ${per}, ${pct(bar.progress)} of the ${name} (${cash(bar.benchmark, currency)}).`}>
        <i className={u.installed} style={{ width: at(Math.min(bar.now, bar.offer)) + "%" }} />
        {bar.offer > bar.now && <i className={u.added} style={{ left: at(bar.now) + "%", width: at(bar.offer) - at(bar.now) + "%" }} />}
        {cut && <i className={u.removed} style={{ left: at(bar.offer) + "%", width: at(bar.now) - at(bar.offer) + "%" }} />}
        {took !== null && <i className={u.eaten} style={{ left: at(bar.bought!) + "%", width: at(bar.offer) - at(bar.bought!) + "%" }} />}
        {bar.offer < bar.benchmark && <i className={u.togo} style={{ left: at(bar.offer) + "%", width: at(bar.benchmark) - at(bar.offer) + "%" }} />}
        <b className={u.cursor} style={{ left: at(bar.offer) + "%" }} />
        <span className={u.hundred} style={{ left: at(bar.benchmark) + "%" }} data-end={at(bar.benchmark) > 70 || undefined}>
          100% · the {name}
        </span>
      </div>
      <ul className={u.legend}>
        <li data-k="paid">now {cash(bar.now, currency)}</li>
        {!cut && result.change > 0 && <li data-k="added">raise {cash(result.change, currency, { sign: true })}</li>}
        {cut && <li data-k="removed">cut {cash(result.change, currency, { sign: true })}</li>}
        {took !== null && <li data-k="eaten">prices took {cash(took, currency)}</li>}
        {result.gap > 0 && <li data-k="togo">still to go {difference}</li>}
        {result.gap < 0 && <li data-k="past">past the {name} by {difference}</li>}
      </ul>
      <p className={u.status}>
        {state === "short" && `Time remaining: another ${pct(result.rest)} raise.`}
        {state === "exact" && `Exactly the ${name}. Payroll can put the confetti away.`}
        {state === "beyond" && `${pct(result.needed)} would have done it. This is ${pct(result.share)}.`}
        {state === "above" && "You were already past it. This is just more."}
        {state === "cut" && `${pct(-result.share)} less than now.`}
        {result.prices && (
          <span data-warn={result.prices.real < 0 || undefined}>
            {result.prices.real < 0 ? " warning: " : " "}prices rose {pct(result.prices.rise)} in the year to {result.prices.to}. In what it buys, this raise is {pct(Math.abs(result.prices.real))}{" "}
            {result.prices.real < 0 ? "behind" : "ahead"}.
          </span>
        )}
      </p>
    </div>
  );
}
