import { useState } from "react";
import { cost, tierOf } from "./afford";
import { count, duration, peso, percent } from "./money";
import type { Workweek } from "./pay";
import { amountOf, type Inputs } from "./state";
import { Adjust, Line, MoneyField } from "./fields";
import { AFFORD } from "./words";
import c from "./capitalism.module.css";

/**
 * Was It Worth the Meetings? One more number, a price, in working time and
 * shares of take-home. With essential expenses it can also say what's left;
 * without them it never says whether something is affordable.
 */

export function Meetings({ takeHome, week, inputs, set }: { takeHome: number; week: Workweek; inputs: Inputs; set: (patch: Partial<Inputs>) => void }) {
  const price = amountOf(inputs.price);
  const essentials = amountOf(inputs.essentials);
  const [open, setOpen] = useState(Boolean(inputs.essentials));
  const result = price !== null ? cost(price, takeHome, week, essentials) : null;

  return (
    <div className={c.panel}>
      <div className={c.fields}>
        <MoneyField label="The price of the thing" value={inputs.price} onChange={(v) => set({ price: v })} placeholder="a phone, a trip, a sofa" />
      </div>

      {result && (
        <div role="status">
          <p className={c.costBig}>
            <span className={c.realityBig}>{duration(result.minutes, week.hours)}</span>
            <span className={c.realityUnit}>at your take-home</span>
          </p>
          <dl className={c.lines}>
            <Line label="Working minutes" value={count(result.minutes)} tone="dim" />
            <Line label="Working hours" value={count(result.hours, 1)} tone="dim" />
            <Line label="Working days" value={count(result.days, 1)} tone="dim" />
            {result.months >= 1 && <Line label="Months of take-home" value={count(result.months, 1)} tone="dim" />}
            <Line label="Of a month's take-home" value={percent(result.ofMonth)} />
            <Line label="Of a year's take-home" value={percent(result.ofYear)} />
          </dl>
          <p className={c.say}>
            {essentials === null
              ? "A cost next to your pay, not a judgement on whether you can afford it: that depends on what the rest of the month already asks for."
              : result.left !== undefined && result.left > 0
                ? `After ${peso(essentials, { cents: false })} of essentials, ${peso(result.left, { cents: false })} is left each month; this takes ${count(result.monthsOfLeft ?? 0, 1)} month${(result.monthsOfLeft ?? 0) === 1 ? "" : "s"} of it, if nothing else claims it first.`
                : "Your essentials already ask for all of the take-home, so nothing is left over in a normal month to set against it. That's a fact about prices, not about you."}{" "}
            <span className={c.dim}>{AFFORD[tierOf(result)]}</span>
          </p>
        </div>
      )}

      <Adjust label="add essential monthly expenses, for a better answer" open={open} onToggle={() => setOpen((o) => !o)}>
        <div className={c.fields}>
          <MoneyField label="Essential expenses, a month" value={inputs.essentials} onChange={(v) => set({ essentials: v })} hint="Rent, food, bills, transport, debts: whatever can't wait. A total is enough." />
        </div>
      </Adjust>
    </div>
  );
}
