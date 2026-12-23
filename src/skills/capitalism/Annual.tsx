import { useId, useState } from "react";
import { Word, type WordOption } from "../greet/Word";
import { Amount, AmountError } from "./Amount";
import { count, peso } from "./money";
import { ratesOf, type Workweek } from "./pay";
import type { Inputs } from "./state";
import { MAX_MONTHS, MIN_MONTHS, type Outcome, type Year as YearOf } from "./year";
import { DEFICIENCY, EVEN, pickLine, REFUND, SUBTRACTION, THIRTEENTH } from "./words";
import { Balance, Jar } from "./Vessels";
import { useBlock } from "@/terminal/context";
import c from "./capitalism.module.css";

/**
 * The year: The Annual Corporate Apology (the 13th month, drawn as the
 * month that doesn't exist) and Government-Sponsored Subtraction (the
 * year's projected tax, and a refund or shortfall only once the withholding
 * is known). The details that make it more accurate live here, once, as
 * sentences.
 */

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** Twelve real months, then the ones that don't exist: the 13th and any after it, and the bonuses, each as tall as it pays. */
function Months({ year }: { year: YearOf }) {
  const twelfth = year.pay > 13 ? year.extraMonths / (year.pay - 13) : year.thirteenth;
  const extra = Array.from({ length: Math.max(0, year.pay - 12) }, (_, i) => ({ label: String(13 + i), value: i === 0 ? year.thirteenth : twelfth, part: "kept" }));
  if (year.otherBenefits > 0) extra.push({ label: "+", value: year.otherBenefits, part: "bonus" });
  const top = Math.max(...year.months.map((m) => m.earned), ...extra.map((e) => e.value), 1);
  const W = 26;
  const GAP = 10;
  const H = 96;
  const columns = 12 + extra.length;
  const lines = (x: number, h: number, part: string, key: string) => {
    const n = Math.max(0, Math.round(h / 3.2));
    let d = "";
    for (let i = 0; i < n; i++) d += `M${x} ${H - 1.5 - i * 3.2}h${W}`;
    return <path key={key} className={c.hairFlat} data-part={part} d={d} />;
  };
  const at = (i: number) => i * (W + GAP) + (i >= 12 ? GAP : 0);
  return (
    <svg className={c.months} viewBox={`0 0 ${columns * (W + GAP) + GAP} ${H + 20}`} aria-hidden="true">
      {year.months.map((m, i) => lines(at(i), (m.earned / top) * H, "month", `m${i}`))}
      {extra.map((e, k) => (
        <g key={e.label}>
          {lines(at(12 + k), (e.value / top) * H, e.part, `x${k}`)}
          <rect className={c.monthGhost} data-part={e.part} x={at(12 + k) - 3} y={1} width={W + 6} height={H} rx={2} />
        </g>
      ))}
      {MONTHS.map((m, i) => (
        <text key={m} className={c.monthName} x={at(i) + W / 2} y={H + 15} textAnchor="middle">
          {m[0]}
        </text>
      ))}
      {extra.map((e, k) => (
        <text key={e.label} className={c.monthName} data-part={e.part} x={at(12 + k) + W / 2} y={H + 15} textAnchor="middle">
          {e.label}
        </text>
      ))}
    </svg>
  );
}

const PAY_MONTHS: WordOption<string>[] = Array.from({ length: MAX_MONTHS - MIN_MONTHS + 1 }, (_, i) => {
  const n = MIN_MONTHS + i;
  return { id: String(n), label: n === 12 ? "12 months (no 13th)" : `${n} months` };
});

/** "the 14th month", "the 14th and 15th months", "the 14th to 16th months" */
function extraName(pay: number): string {
  if (pay <= 13) return "";
  if (pay === 14) return "the 14th month";
  if (pay === 15) return "the 14th and 15th months";
  return `the 14th to ${pay}th months`;
}

const FROM: WordOption<string>[] = MONTHS.slice(1).map((m, i) => ({ id: String(i + 2), label: m }));
/** "July", and past December the January after. */
const fromName = (month: number, year: number) => (month > 12 ? `January ${year + 1}` : MONTHS[month - 1]);

export function Annual({
  year,
  error,
  outcome,
  takeHome,
  week,
  inputs,
  set,
  today,
  taxYear,
  seed,
}: {
  year: YearOf;
  error: string | null;
  outcome: Outcome | null;
  takeHome: number;
  week: Workweek;
  inputs: Inputs;
  set: (patch: Partial<Inputs>) => void;
  /** Today in Manila (ISO). */
  today: string;
  /** The year these figures are for: this one, or last year. */
  taxYear: number;
  seed: number;
}) {
  const id = useId();
  const detailed = Boolean(inputs.start || inputs.earlier.length || inputs.unpaidDays || inputs.additional || inputs.previousExempt || inputs.previousTaxable || inputs.previousWithheld);
  const [more, setMore] = useState(detailed);
  const { depth } = useBlock();
  const daily = ratesOf(takeHome, week).day;
  const days = daily > 0 ? year.netBenefits / daily : 0;
  const calendarYear = Number(today.slice(0, 4));
  const last = taxYear < calendarYear;

  return (
    <div className={c.lens}>
      <p className={c.sentence}>
        Everything here is for{" "}
        <Word
          value={String(taxYear)}
          shown={String(taxYear)}
          options={[calendarYear, calendarYear - 1].map((y) => ({ id: String(y), label: `${y}, ${y === calendarYear ? "this year" : "last year"}` }))}
          label="Which year"
          onChoose={(y) => set({ taxYear: Number(y) === calendarYear ? null : Number(y) })}
        />
        {/* employers hand out last year's by the end of January, and it's filed by mid-April */}
        {!last && today.slice(5, 7) <= "04" && <span className={c.dim}> (the Form 2316 you get in January is for {calendarYear - 1})</span>}
        {last && <span className={c.dim}> (at the salary above; if it was different then, say so under “make it more accurate”)</span>}
      </p>
      <div className={c.yearGrid}>
        <section className={c.yearPart} aria-labelledby={`${id}-13`}>
          <h3 id={`${id}-13`} className={c.partTitle}>
            {year.pay > 13 || year.otherBenefits > 0 ? "13th month and beyond" : "13th-month pay"}
          </h3>
          <p className={c.sentence}>
            Paid{" "}
            <Word value={String(year.pay)} shown={PAY_MONTHS.find((o) => o.id === String(year.pay))!.label} options={PAY_MONTHS} label="Months of pay a year" onChoose={(m) => set({ months: Number(m) })} />{" "}
            a year, plus <Amount value={inputs.otherBenefits} onChange={(v) => set({ otherBenefits: v })} label={`Other bonuses in ${taxYear}`} placeholder="0" describedBy={`${id}-bonus`} /> in other
            bonuses.
            <AmountError value={inputs.otherBenefits} id={`${id}-bonus`} />
          </p>
          {!error && (
            <>
              <p className={c.partFigure} data-part="kept">
                {peso(year.netBenefits, { cents: false })}
                <span className={c.partUnit}>
                  {year.benefits === 0 ? "nothing past the twelve" : year.taxOnBenefits === 0 ? "tax-free" : "after tax"}
                  {year.benefits > 0 && <>, or {count(days, 1)} working days of take-home</>}
                </span>
              </p>
              <Months year={year} />
              <p className={c.say}>
                {year.pay >= 13 && year.monthsWorked < 1 ? (
                  <>Less than a month in this job by year-end. No statutory 13th month is assumed.</>
                ) : year.pay >= 13 ? (
                  <>
                    The 13th month is a twelfth of the {peso(year.basicEarned, { cents: false })} of basic pay earned in {taxYear}
                    {year.monthsWorked < 11.99 && <> ({count(year.monthsWorked, 1)} months of it)</>}.
                    {year.pay > 13 && <> {extraName(year.pay)[0].toUpperCase() + extraName(year.pay).slice(1)} are counted the same way; they're company policy, not law, so your employer's rule decides.</>}{" "}
                    <span className={c.dim}>{pickLine(THIRTEENTH, seed)}</span>
                  </>
                ) : (
                  <>No 13th month. The law owes one to rank-and-file employees who worked at least a month of the year (PD 851); managers can go without, and often don't.</>
                )}
              </p>
              {year.benefits > 0 && (
                <Jar
                  parts={[
                    { id: "13th", label: "13th month", value: year.thirteenth },
                    { id: "extra", label: extraName(year.pay).replace(/^the /, ""), value: year.extraMonths },
                    { id: "other", label: "bonuses", value: year.otherBenefits },
                  ]}
                  cap={year.cap}
                  taxed={year.taxableBenefits}
                  tax={year.taxOnBenefits}
                />
              )}
              {year.benefits > 0 && depth >= 2 && (
                <dl className={c.ledger}>
                  {year.thirteenth > 0 && (
                    <div>
                      <dt>13th month</dt>
                      <dd>{peso(year.thirteenth)}</dd>
                    </div>
                  )}
                  {year.extraMonths > 0 && (
                    <div>
                      <dt>{extraName(year.pay).replace(/^the /, "")}</dt>
                      <dd>{peso(year.extraMonths)}</dd>
                    </div>
                  )}
                  {year.otherBenefits > 0 && (
                    <div>
                      <dt>other bonuses</dt>
                      <dd>{peso(year.otherBenefits)}</dd>
                    </div>
                  )}
                  <div>
                    <dt>exempt here, up to ₱{count(year.cap, 2)} remaining</dt>
                    <dd>{peso(Math.min(year.benefits, year.cap))}</dd>
                  </div>
                  {year.taxOnBenefits > 0 && (
                    <div>
                      <dt>tax on the {peso(year.taxableBenefits, { cents: false })} above it, estimated</dt>
                      <dd>−{peso(year.taxOnBenefits).slice(1)}</dd>
                    </div>
                  )}
                  <div data-strong>
                    <dt>after tax</dt>
                    <dd>{peso(year.netBenefits)}</dd>
                  </div>
                </dl>
              )}
              <p className={c.small}>
                Eligible rank-and-file employees are due a 13th month by December 24. Qualifying benefits share one annual exemption across employers. The estimate applies the remaining exemption to the 13th month first.
              </p>
            </>
          )}
        </section>

        <section className={c.yearPart} aria-labelledby={`${id}-tax`}>
          <h3 id={`${id}-tax`} className={c.partTitle}>
            {SUBTRACTION}
          </h3>
          {!error && (
            <>
              <p className={c.partFigure} data-part="tax">
                {peso(year.taxDue, { cents: false })}
                <span className={c.partUnit}>income tax for {taxYear}, {last ? "estimated" : "projected"}</span>
              </p>
              <p className={c.say}>
                Estimated on {peso(year.taxable)} of taxable pay across employers, before crediting withholding.
              </p>
            </>
          )}
          <p className={c.sentence}>
            Tax this employer withheld in all of {taxYear}{" "}
            <Amount value={inputs.withheld} onChange={(v) => set({ withheld: v })} label={`Tax withheld in ${taxYear}`} placeholder="?" describedBy={`${id}-withheld`} />{" "}
            <span className={c.dim}>(from the {taxYear} Form 2316, or every payslip of the year added up)</span>
            <AmountError value={inputs.withheld} id={`${id}-withheld`} />
          </p>
          {outcome && <Verdict outcome={outcome} />}
        </section>
      </div>

      {error && <p role="status" className={c.amountError}>{error}</p>}
      <div className={c.more}>
        <button type="button" className={c.moreButton} aria-expanded={more} onClick={() => setMore((m) => !m)}>
          <span aria-hidden="true">{more ? "−" : "+"}</span> {more ? "fewer details" : "make it more accurate"}
          <span className={c.dim}> · a start date, raises, unpaid days, overtime and other pay, a previous employer</span>
        </button>
        {more && (
          <div className={c.moreBody}>
            <p className={c.sentence}>
              I started this job on{" "}
              <input
                className={c.dateInput}
                type="date"
                aria-label="Start date"
                max={`${taxYear}-12-31`}
                value={inputs.start}
                onChange={(e) => set({ start: e.target.value })}
              />{" "}
              <span className={c.dim}>(only matters if it was in {taxYear})</span>
            </p>
            {inputs.earlier.map((e, i) => (
              <p key={i} className={c.sentence}>
                Before{" "}
                <Word
                  value={String(e.until)}
                  shown={fromName(e.until, taxYear)}
                  options={last || e.until > 12 ? [...FROM, { id: "13", label: fromName(13, taxYear) }] : FROM}
                  label="The month the basic changed"
                  columns={3}
                  onChoose={(m) => set({ earlier: inputs.earlier.map((x, j) => (j === i ? { ...x, until: Number(m) } : x)) })}
                />{" "}
                my basic was{" "}
                <Amount
                  value={e.amount}
                  onChange={(v) => set({ earlier: inputs.earlier.map((x, j) => (j === i ? { ...x, amount: v } : x)) })}
                  label={`Basic salary before ${fromName(e.until, taxYear)}`}
                  placeholder="?"
                />{" "}
                <button type="button" className={c.inlineLink} onClick={() => set({ earlier: inputs.earlier.filter((_, j) => j !== i) })}>
                  remove
                </button>
              </p>
            ))}
            {inputs.earlier.length < 6 && (
              <p className={c.sentence}>
                <button type="button" className={c.inlineLink} onClick={() => set({ earlier: [...inputs.earlier, { until: last ? 13 : 7, amount: "" }] })}>
                  + my basic was different {last ? "then, or for part of it" : `for part of ${taxYear}`}
                </button>
              </p>
            )}
            <p className={c.sentence}>
              I had{" "}
              <input
                className={c.daysInput}
                type="text"
                inputMode="decimal"
                aria-label={`Unpaid days in ${taxYear}`}
                placeholder="0"
                maxLength={5}
                value={inputs.unpaidDays}
                onChange={(e) => set({ unpaidDays: e.target.value })}
              />{" "}
              unpaid days in {taxYear} <span className={c.dim}>(they come out of the basic, and of every month counted from it)</span>.
            </p>
            <p className={c.sentence}>
              Other taxable pay in {taxYear} came to <Amount value={inputs.additional} onChange={(v) => set({ additional: v })} label={`Other taxable pay in ${taxYear}`} placeholder="0" />{" "}
              <span className={c.dim}>(overtime, night and holiday pay, commissions, taxable allowances)</span>.
            </p>
            <p className={c.sentence}>
              A previous employer in {taxYear} paid <Amount value={inputs.previousTaxable} onChange={(v) => set({ previousTaxable: v })} label="Previous employer: taxable pay" placeholder="0" /> of
              taxable pay and withheld <Amount value={inputs.previousWithheld} onChange={(v) => set({ previousWithheld: v })} label="Previous employer: tax withheld" placeholder="0" />{" "}
              and reported <Amount value={inputs.previousExempt} onChange={(v) => set({ previousExempt: v })} label="Previous employer: exempt 13th month and other benefits" placeholder="?" /> in exempt 13th-month pay and other benefits (Form 2316).
            </p>
            <p className={c.small}>
              The first month uses calendar days. Unpaid leave uses the current daily equivalent. Contributions use basic pay before that leave deduction and exclude extra pay. Actual payroll may differ.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

function Verdict({ outcome }: { outcome: Outcome }) {
  if (outcome.kind === "unknown")
    return (
      <p className={c.verdict} data-kind="unknown" role="status">
        <span className={c.verdictWord}>Refund: not enough to say.</span> It depends on what was actually withheld, which a monthly salary can't tell. Add it above.
      </p>
    );
  if (outcome.kind === "even")
    return (
      <div className={c.verdictBox}>
        <Balance withheld={outcome.withheld} due={outcome.taxDue} />
        <p className={c.verdict} data-kind="even" role="status">
          <span className={c.verdictWord}>Balanced.</span> Both come to {peso(outcome.taxDue)}. {EVEN}
        </p>
      </div>
    );
  if (outcome.kind === "refund")
    return (
      <div className={c.verdictBox}>
        <Balance withheld={outcome.withheld} due={outcome.taxDue} />
        <p className={c.verdict} data-kind="refund" role="status">
          <span className={c.verdictWord}>Estimated refund {peso(outcome.difference)}.</span> {REFUND}
        </p>
      </div>
    );
  return (
    <div className={c.verdictBox}>
      <Balance withheld={outcome.withheld} due={outcome.taxDue} />
      <p className={c.verdict} data-kind="deficiency" role="status">
        <span className={c.verdictWord}>Estimated shortfall {peso(-outcome.difference)}.</span> {DEFICIENCY}
      </p>
    </div>
  );
}
