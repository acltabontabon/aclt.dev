import { count, peso, percent, share } from "./money";
import { pagibig, philhealth, ratesOf, workdaysPerYear, type Payslip, type Workweek } from "./pay";
import { DEDUCTIONS, LABELS, partsOf } from "./parts";
import type { Rules } from "./rules";
import type { Year } from "./year";
import { SUBTRACTION, TAKE_HOME_ONLY } from "./words";
import c from "./capitalism.module.css";

/**
 * What Survived: the month itemised like a till receipt, each line with its
 * share of the gross and the working time it takes to earn, then the year in
 * two lines, and the lines nobody prints: what the employer pays on top.
 */

/** Hours of work, said as hours or days. */
function work(hours: number, perDay: number): string {
  if (hours < 1) return `${count(Math.max(1, hours * 60))} min`;
  if (hours < perDay) return `${count(hours, 1)} h`;
  return `${count(hours / perDay, 1)} d`;
}

export function Receipt({
  slip,
  takeHome,
  year,
  week,
  rules,
  stamp,
  region,
  grossGuess,
  open,
}: {
  slip: Payslip | null;
  takeHome: number;
  year: Year | null;
  week: Workweek;
  rules: Rules;
  stamp: string;
  region: string;
  grossGuess: number | null;
  open: (lens: "year" | "time") => void;
}) {
  if (!slip)
    return (
      <div className={c.lens}>
        <div className={c.slip}>
          <SlipHead stamp={stamp} region={region} />
          <dl className={c.slipLines}>
            <div className={c.slipLine} data-strong>
              <dt>Take-home</dt>
              <dd>{peso(takeHome)}</dd>
            </div>
          </dl>
          <p className={c.slipNote}>{TAKE_HOME_ONLY}</p>
          <p className={c.slipNote}>
            Gross, tax and contributions can't be read back from take-home: loans, HMO, allowances and the rest hide in between.
            {grossGuess !== null && <> If tax and the three contributions were the only deductions, the gross would be about {peso(grossGuess)}.</>}
          </p>
          <p className={c.slipThanks}>* thank you for existing *</p>
        </div>
      </div>
    );

  const hourly = ratesOf(slip.gross, week).hour;
  const taken = slip.tax + slip.contributions;
  const ph = philhealth(slip.gross, rules.philhealth);
  const employer = slip.sss.employer + slip.sss.ec + (ph.premium - ph.employee) + pagibig(slip.gross, rules.pagibig).employer;
  const effective = slip.gross > 0 ? slip.tax / slip.gross : 0;

  return (
    <div className={c.lens}>
      <div className={c.receiptGrid}>
        <div className={c.slip}>
          <SlipHead stamp={stamp} region={region} />
          <dl className={c.slipLines} data-month>
            <div className={c.slipLine} data-head>
              <dt>a month</dt>
              <dd>pesos</dd>
              <dd>share</dd>
              <dd title="Working time it takes to earn, at your salary's hourly rate">work</dd>
            </div>
            <div className={c.slipLine}>
              <dt>Basic pay, gross</dt>
              <dd>{peso(slip.gross)}</dd>
              <dd>100.0%</dd>
              <dd>{work((workdaysPerYear(week) / 12) * week.hours, week.hours)}</dd>
            </div>
            {partsOf(slip)
              .filter((p) => DEDUCTIONS.includes(p.id))
              .map((p) => (
                <div key={p.id} className={c.slipLine} data-part={p.id}>
                  <dt>
                    <span className={c.swatch} data-part={p.id} aria-hidden="true" />
                    {LABELS[p.id]}
                    {p.id === "tax" && slip.tax === 0 && <span className={c.slipAside}> under the threshold</span>}
                    {p.id === "sss" && slip.sss.mpf > 0 && <span className={c.slipAside}> ₱{count(slip.sss.mpf)} to MPF</span>}
                  </dt>
                  <dd>{p.value > 0 ? `−${peso(p.value).slice(1)}` : "0.00"}</dd>
                  <dd>{share(p.value / slip.gross)}</dd>
                  <dd>{p.value > 0 ? work(p.value / hourly, week.hours) : ""}</dd>
                </div>
              ))}
            <div className={c.slipRule} aria-hidden="true" />
            <div className={c.slipLine} data-strong data-part="kept">
              <dt>Take-home</dt>
              <dd>{peso(slip.takeHome).slice(1)}</dd>
              <dd>{share(Math.max(0, slip.takeHome) / slip.gross)}</dd>
              <dd />
            </div>
          </dl>
          <p className={c.slipNote}>
            <span className={c.slipKicker}>{SUBTRACTION}:</span> {peso(taken, { cents: false })} a month, or{" "}
            <button type="button" className={c.inlineLink} onClick={() => open("time")}>
              {work(taken / hourly, week.hours).replace(" d", " working days").replace(" h", " working hours")}
            </button>{" "}
            before anything reaches you.
          </p>
          <div className={c.slipTear} aria-hidden="true" />
          {year && (
            <dl className={c.slipLines}>
              <div className={c.slipLine} data-head>
                <dt>{stamp.slice(-4)}, this job</dt>
                <dd>pesos</dd>
              </div>
              <div className={c.slipLine}>
                <dt>Basic earned{year.monthsWorked < 11.99 ? ` (${count(year.monthsWorked, 1)} worked)` : ""}</dt>
                <dd>{peso(year.basicEarned, { cents: false }).slice(1)}</dd>
              </div>
              <div className={c.slipLine}>
                <dt>
                  <button type="button" className={c.inlineLink} onClick={() => open("year")}>
                    {year.pay === 12 ? "no 13th month" : year.pay === 13 ? "13th month" : `13th to ${year.pay}th month`}
                  </button>
                  {year.otherBenefits > 0 && " and bonuses"}
                </dt>
                <dd>{peso(year.benefits, { cents: false }).slice(1)}</dd>
              </div>
              {year.additional > 0 && <div className={c.slipLine}>
                <dt>Other taxable pay</dt><dd>{peso(year.additional, { cents: false }).slice(1)}</dd>
              </div>}
              <div className={c.slipLine}>
                <dt>Tax attributable here and contributions</dt>
                <dd>−{peso(year.gross - year.kept, { cents: false }).slice(1)}</dd>
              </div>
              <div className={c.slipRule} aria-hidden="true" />
              <div className={c.slipLine} data-strong data-part="kept">
                <dt>Kept in the year</dt>
                <dd>{peso(year.kept, { cents: false }).replace("₱", "")}</dd>
              </div>
            </dl>
          )}
          <p className={c.slipThanks}>* thank you for existing. please come again *</p>
        </div>

        <aside className={c.margins}>
          <p className={c.margin}>
            <span className={c.marginFigure}>{peso(employer, { cents: false })}</span>
            <span className={c.marginText}>
              more a month is what your employer pays SSS, PhilHealth and Pag-IBIG on your behalf (including {peso(slip.sss.ec, { cents: false })} for Employees’ Compensation). It isn't on your
              payslip: you cost about {peso(slip.gross + employer, { cents: false })} a month before anyone buys you a chair.
            </span>
          </p>
          <p className={c.margin}>
            <span className={c.marginFigure}>{percent(slip.marginal, 0)}</span>
            <span className={c.marginText}>
              {slip.marginal === 0
                ? "income tax on your next peso: the first ₱20,833 of taxable pay a month is withheld at nothing."
                : `on your next peso, but only ${percent(effective)} of the whole gross goes to tax. Only the top slice pays that rate. A contribution step can still reduce take-home.`}
            </span>
          </p>
          <p className={c.margin}>
            <span className={c.marginFigure}>{peso(slip.taxable, { cents: false })}</span>
            <span className={c.marginText}>is what the withholding table sees: the gross, less the three contributions, which are taken before tax.</span>
          </p>
        </aside>
      </div>
    </div>
  );
}

function SlipHead({ stamp, region }: { stamp: string; region: string }) {
  return (
    <header className={c.slipHead}>
      <span className={c.slipTitle}>Receipt for being alive</span>
      <span className={c.slipMeta}>
        {stamp} · {region}
      </span>
    </header>
  );
}
