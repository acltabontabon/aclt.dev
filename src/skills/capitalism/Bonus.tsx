import { useId, useState } from "react";
import { count, peso } from "./money";
import { ratesOf, type Workweek } from "./pay";
import { amountOf, type Inputs } from "./state";
import type { Year } from "./year";
import { Adjust, Line, MoneyField, NumberField } from "./fields";
import { pickLine, THIRTEENTH } from "./words";
import c from "./capitalism.module.css";

/** The Annual Corporate Apology: the 13th month, its exemption, and what it is in days of pay. */

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export function Bonus({
  year,
  takeHome,
  week,
  inputs,
  set,
  calendarYear,
  seed,
}: {
  year: Year;
  takeHome: number;
  week: Workweek;
  inputs: Inputs;
  set: (patch: Partial<Inputs>) => void;
  calendarYear: number;
  seed: number;
}) {
  const adjusted = Boolean(inputs.start || inputs.earlier.length || inputs.unpaidDays || inputs.otherBenefits);
  const [open, setOpen] = useState(adjusted);
  const id = useId();
  const daily = ratesOf(takeHome, week).day;
  const days = daily > 0 ? year.net13 / daily : 0;

  return (
    <div className={c.panel}>
      <dl className={c.lines}>
        <Line label="13th-month pay, gross" value={peso(year.thirteenth)} note={year.monthsWorked < 11.99 ? `(${count(year.monthsWorked, 1)} months worked)` : undefined} />
        <Line label={`Tax-exempt (up to ₱${count(year.cap)} with other benefits)`} value={peso(year.exempt13)} tone="dim" />
        <Line label="Taxable part" value={peso(year.taxable13)} tone="dim" />
        <Line label="Tax on it, estimated" value={peso(-year.taxOn13)} tone="minus" />
        <Line label="13th month, after tax" value={peso(year.net13)} strong />
      </dl>
      {year.net13 > 0 && (
        <p className={c.say}>
          That's <strong>{count(days, 1)} working days</strong> of regular take-home, arriving all at once. <span className={c.dim}>{pickLine(THIRTEENTH, seed)}</span>
        </p>
      )}
      {year.otherBenefits > 0 && year.taxableBenefits > year.taxable13 && (
        <p className={c.say}>
          Your other bonuses put {peso(year.taxableBenefits - year.taxable13, { cents: false })} over the exemption as well; that part is taxed with the rest of the year.
        </p>
      )}

      <dl className={c.lines}>
        <Line label={`${calendarYear} from this job, 13th month included`} value={peso(year.gross, { cents: false })} />
        <Line label="Kept, after the year's tax and contributions" value={peso(year.kept, { cents: false })} strong />
      </dl>

      <Adjust label="started this year, raises, unpaid days, other bonuses" open={open} onToggle={() => setOpen((o) => !o)}>
        <div className={c.fields}>
          <div className={c.money}>
            <label className={c.moneyLabel} htmlFor={`${id}-start`}>
              Started this job on
            </label>
            <div className={c.moneyBox}>
              <input
                id={`${id}-start`}
                className={c.moneyInput}
                type="date"
                min={`${calendarYear}-01-01`}
                max={`${calendarYear}-12-31`}
                value={inputs.start}
                onChange={(e) => set({ start: e.target.value })}
              />
            </div>
            <span className={c.fieldHint}>Leave empty if it was before {calendarYear}. Counted to December 31.</span>
          </div>
          <NumberField label="Unpaid days this year" value={inputs.unpaidDays} onChange={(v) => set({ unpaidDays: v })} unit="days" hint="Absences and leave without pay: they come out of basic salary earned." />
          <MoneyField label="Other bonuses this year" value={inputs.otherBenefits} onChange={(v) => set({ otherBenefits: v })} hint="Christmas, productivity or performance bonuses: they share the ₱90,000 exemption. Not de minimis benefits." />
        </div>

        <div className={c.raises}>
          {inputs.earlier.map((e, i) => (
            <div key={i} className={c.raiseRow}>
              <label className={c.moneyLabel} htmlFor={`${id}-until-${i}`}>
                Before
              </label>
              <select
                id={`${id}-until-${i}`}
                className={c.select}
                value={e.until}
                onChange={(ev) => set({ earlier: inputs.earlier.map((x, j) => (j === i ? { ...x, until: Number(ev.target.value) } : x)) })}
              >
                {MONTHS.slice(1).map((m, k) => (
                  <option key={m} value={k + 2}>
                    {m}
                  </option>
                ))}
              </select>
              <MoneyField
                label={<span className="visually-hidden">Basic salary before then</span>}
                value={e.amount}
                onChange={(v) => set({ earlier: inputs.earlier.map((x, j) => (j === i ? { ...x, amount: v } : x)) })}
                placeholder="the basic then"
              />
              <button type="button" className={c.textButton} aria-label="Remove this raise" onClick={() => set({ earlier: inputs.earlier.filter((_, j) => j !== i) })}>
                remove
              </button>
            </div>
          ))}
          {inputs.earlier.length < 6 && (
            <button type="button" className={c.textButton} onClick={() => set({ earlier: [...inputs.earlier, { until: 7, amount: "" }] })}>
              + my basic changed this year
            </button>
          )}
          {inputs.earlier.some((e) => e.amount && amountOf(e.amount) === null) && <p className={c.fieldError}>One of those amounts doesn't read as pesos.</p>}
        </div>
      </Adjust>

      <p className={c.fine}>
        By law (PD 851), rank-and-file employees who worked at least a month in the year get at least a twelfth of the basic salary they earned, by December 24.
        Managerial employees aren't covered, though many get it anyway. Basic salary leaves out overtime, holiday and night pay and allowances, unless your
        employer counts them in. Some employers pay more; none may pay less.
      </p>
    </div>
  );
}
