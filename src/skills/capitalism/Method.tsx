import type { ReactNode } from "react";
import { CPI, periodLabel } from "./inflation";
import { count, percent } from "./money";
import { RICE } from "./prices";
import { REVIEWED, type Rules, type Source } from "./rules";
import { WAGES } from "./wages";
import c from "./capitalism.module.css";
import { monthDayYear, monthYear } from "@/terminal/lib/dates";

/**
 * The Fine Print: every rule as one row (what it is, the figures, since
 * when, from where), what kind of number each thing on the page is, and
 * what's out of scope. Kept out of the way of the results, never out of
 * reach.
 */

const READ = (iso: string) => monthDayYear(new Date(`${iso}T00:00:00Z`));
const SINCE = (iso: string) => monthYear(new Date(`${iso}T00:00:00Z`));

function Links({ list }: { list: Source[] }) {
  return (
    <>
      {list.map((s, i) => (
        <span key={s.url + s.label}>
          {i > 0 && "; "}
          <a href={s.url} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">
            {s.label}
          </a>
        </span>
      ))}
    </>
  );
}

function Row({ what, rule, since, source }: { what: string; rule: ReactNode; since: string; source: ReactNode }) {
  return (
    <tr>
      <th scope="row">{what}</th>
      <td>{rule}</td>
      <td>{since}</td>
      <td>{source}</td>
    </tr>
  );
}

export function Method({ rules, stale }: { rules: Rules; stale: boolean }) {
  const t = rules.tax;
  return (
    <div className={c.lens}>
      {stale && <p className={c.amountError}>These rules were last checked on {READ(REVIEWED)}. Newer ones may be in force; the figures here are what was true then.</p>}

      <dl className={c.kinds}>
        <div data-basis="official">
          <dt>official</dt>
          <dd>a statutory rate, table or published statistic, with its source below</dd>
        </div>
        <div data-basis="calculated">
          <dt>from your numbers</dt>
          <dd>arithmetic on what you typed and the rules</dd>
        </div>
        <div data-basis="estimate">
          <dt>estimate</dt>
          <dd>the rules applied to a simplified you: one employer, a fixed basic, no other deductions</dd>
        </div>
      </dl>

      <div className={c.ruleTable}>
        <table>
          <caption className="visually-hidden">The rules and data used, with their sources</caption>
          <thead>
            <tr>
              <th scope="col">what</th>
              <th scope="col">the rule</th>
              <th scope="col">period</th>
              <th scope="col">source</th>
            </tr>
          </thead>
          <tbody>
            <Row
              what="Withholding tax"
              rule={<>BIR's monthly table on gross less the three contributions; 0% to ₱{count(t.monthly[1].over)}, then {t.monthly.slice(1).map((b) => percent(b.rate, 0)).join(", ")}</>}
              since={SINCE(t.from)}
              source={<Links list={t.sources.slice(0, 2)} />}
            />
            <Row
              what="The year's tax"
              rule={<>graduated annual rates, 0% to ₱{count(t.annual[1].over)}; the employer's year-end adjustment</>}
              since={SINCE(t.from)}
              source={<Links list={t.sources.slice(0, 1)} />}
            />
            <Row
              what="SSS"
              rule={
                <>
                  {percent(rules.sss.employee, 0)} of the salary credit, ₱{count(rules.sss.mscMin)}–₱{count(rules.sss.mscMax)} in ₱500 steps; above ₱{count(rules.sss.regularMax)} to the provident fund
                  (MPF). Employer {percent(rules.sss.employer, 0)} plus ₱{rules.sss.ec.low} for Employees’ Compensation, rising to ₱{rules.sss.ec.high} at a ₱{count(rules.sss.ec.threshold)} salary credit.
                </>
              }
              since={SINCE(rules.sss.from)}
              source={<Links list={rules.sss.sources} />}
            />
            <Row
              what="PhilHealth"
              rule={
                <>
                  {percent(rules.philhealth.rate, 0)} of basic between ₱{count(rules.philhealth.floor)} and ₱{count(rules.philhealth.ceiling)}, split equally with the employer, who covers any odd centavo
                </>
              }
              since={SINCE(rules.philhealth.from)}
              source={<Links list={rules.philhealth.sources} />}
            />
            <Row
              what="Pag-IBIG"
              rule={
                <>
                  {percent(rules.pagibig.rate, 0)} of up to ₱{count(rules.pagibig.maxCompensation)} ({percent(rules.pagibig.lowRate, 0)} at ₱{count(rules.pagibig.lowUpTo)} or less); employer{" "}
                  {percent(rules.pagibig.employerRate, 0)}
                </>
              }
              since={SINCE(rules.pagibig.from)}
              source={<Links list={rules.pagibig.sources} />}
            />
            <Row
              what="13th month"
              rule={
                <>
                  Rank-and-file employees who worked at least one month are due at least 1/12 of the year’s basic pay by December 24.
                  We estimate extra months the same way and apply the shared ₱{count(t.benefitsCap)} benefits exemption to the 13th month first.
                </>
              }
              since="1975 · cap from 2018"
              source={
                <>
                  <a href="https://lawphil.net/statutes/presdecs/pd1975/pd_851_1975.html" target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">
                    Presidential Decree No. 851
                  </a>
                  {" · "}<a href="https://dole.gov.ph/php_assets/uploads/2026/11/LA-21-26-Guidelines-on-the-Payment-of-Thirteenth-Month-Pay.pdf" target="_blank" rel="noopener noreferrer">DOLE Labor Advisory 21-26</a>
                  {" · "}<Links list={[t.sources[0], ...t.sources.slice(2)]} />
                </>
              }
            />
            <Row what="Prices" rule={<>{CPI.series}; a month against the latest month, never projected</>} since={`to ${periodLabel(CPI.latest)}`} source={<Links list={CPI.sources} />} />
            <Row what="Minimum wages" rule="Highest listed non-agricultural rate in each region × estimated workdays per year ÷ 12. Coverage varies." since="per wage order" source={<Links list={WAGES.sources} />} />
            <Row
              what="Working time"
              rule="We estimate 261 days for a five-day week or 313 for six, before holidays. DOLE uses 365 paid days for the equivalent monthly rate of monthly-paid employees."
              since="estimate"
              source={<a href="https://nwpc.dole.gov.ph/wp-content/uploads/2023/08/2023-07-25-Handbook-on-Workers-Statutory-Monetary-Benefits-2023_edition.pdf#page=16" target="_blank" rel="noopener noreferrer">DOLE handbook, monthly and daily pay</a>}
            />
            <Row
              what="Rice"
              rule={<>₱{RICE.amount} a kilo, well-milled, national average</>}
              since={RICE.source.period}
              source={<Links list={[RICE.source]} />}
            />
          </tbody>
        </table>
      </div>

      <p className={c.small}>
        For a Philippine private-sector employee with a fixed monthly basic salary. Annual estimates can include a prior job from Form 2316. The figures exclude self-employment, freelance work, mixed income, government employees (GSIS),
        kasambahay, non-residents and anyone on the 8% rate. The estimator treats extra pay as taxable even when special minimum-wage exemptions could apply. Contributions are taken on the basic
        alone. Centavos are rounded half up. The annual receipt assigns this job the increase in tax over prior taxable pay. Rules reviewed on {READ(REVIEWED)}. Estimates for understanding, not payroll, tax or financial advice: your payslip
        and your HR have the final word.
      </p>
    </div>
  );
}
