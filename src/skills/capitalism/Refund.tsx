import { peso } from "./money";
import { MATERIAL, type Outcome, type Year } from "./year";
import { Line, MoneyField } from "./fields";
import type { Inputs } from "./state";
import { DEFICIENCY, EVEN, REFUND } from "./words";
import c from "./capitalism.module.css";

/**
 * Government-Sponsored Subtraction: the year's income tax against what was
 * withheld. Without the amount actually withheld it says so, and gives the
 * tax due alone: a refund can't be worked out from a monthly salary.
 */

export function Refund({ year, outcome, inputs, set, calendarYear }: { year: Year; outcome: Outcome; inputs: Inputs; set: (patch: Partial<Inputs>) => void; calendarYear: number }) {
  return (
    <div className={c.panel}>
      <dl className={c.lines}>
        <Line label="Taxable compensation for the year" value={peso(year.taxable, { cents: false })} tone="dim" />
        <Line label={`Income tax due for ${calendarYear}, estimated`} value={peso(year.taxDue)} strong />
      </dl>

      <div className={c.fields}>
        <MoneyField
          label="Tax withheld this year"
          value={inputs.withheld}
          onChange={(v) => set({ withheld: v })}
          hint="On BIR Form 2316, the total tax withheld by this employer; or the withholding tax line of every payslip this year, added up."
        />
        <MoneyField
          label="Other taxable pay this year"
          value={inputs.additional}
          onChange={(v) => set({ additional: v })}
          hint="Overtime, holiday and night pay, commissions, taxable allowances, back pay. Not the 13th month: it's counted already."
        />
        <MoneyField label="Previous employer this year: taxable pay" value={inputs.previousTaxable} onChange={(v) => set({ previousTaxable: v })} hint="From the 2316 they gave you when you left." />
        <MoneyField label="Previous employer: tax withheld" value={inputs.previousWithheld} onChange={(v) => set({ previousWithheld: v })} />
      </div>

      <Verdict outcome={outcome} />

      <p className={c.fine}>
        Estimated as the employer's year-end adjustment works it out: basic less contributions and unpaid days, plus benefits over the exemption and any other
        taxable pay, at the annual rates. An excess is refunded by January 25 of the next year; a shortfall comes out of the last pay of the year. With two
        employers in one year, or tax that wasn't withheld right, you file your own return (BIR Form 1700) instead of relying on the 2316.
      </p>
    </div>
  );
}

function Verdict({ outcome }: { outcome: Outcome }) {
  if (outcome.kind === "unknown")
    return (
      <p className={c.verdict} data-kind="unknown" role="status">
        <span className={c.verdictWord}>Not enough to say.</span> Whether there's a refund depends on what was actually withheld, and that isn't something a monthly
        salary can tell. Add it above and the answer appears here.
      </p>
    );
  if (outcome.kind === "even")
    return (
      <p className={c.verdict} data-kind="even" role="status">
        <span className={c.verdictWord}>No material difference.</span> Withheld {peso(outcome.withheld)}, owed {peso(outcome.taxDue)}: within ₱{MATERIAL}. {EVEN}
      </p>
    );
  if (outcome.kind === "refund")
    return (
      <p className={c.verdict} data-kind="refund" role="status">
        <span className={c.verdictWord}>Estimated refund {peso(outcome.difference)}.</span> {REFUND}{" "}
        <span className={c.dim}>
          Withheld {peso(outcome.withheld)} against {peso(outcome.taxDue)} owed.
        </span>
      </p>
    );
  return (
    <p className={c.verdict} data-kind="deficiency" role="status">
      <span className={c.verdictWord}>Estimated shortfall {peso(-outcome.difference)}.</span> {DEFICIENCY}{" "}
      <span className={c.dim}>
        Withheld {peso(outcome.withheld)} against {peso(outcome.taxDue)} owed.
      </span>
    </p>
  );
}
