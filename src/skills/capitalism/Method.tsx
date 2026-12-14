import type { ReactNode } from "react";
import { CPI, periodLabel } from "./inflation";
import { count, percent } from "./money";
import { RICE } from "./prices";
import { REVIEWED, type Rules, type Source } from "./rules";
import { WAGES } from "./wages";
import c from "./capitalism.module.css";

/**
 * The Fine Print: every rule as one row (what it is, the figures, since
 * when, from where), what kind of number each thing on the page is, and
 * what's out of scope. Kept out of the way of the results, never out of
 * reach.
 */

const READ = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-PH", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const SINCE = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-PH", { month: "short", year: "numeric", timeZone: "UTC" });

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
        <div data-basis="illustrative">
          <dt>illustrative</dt>
          <dd>a round price this tool assumes, and says it assumes</dd>
        </div>
      </dl>

      <div className={c.ruleTable}>
        <table>
          <caption className="visually-hidden">The rules and data used, with their sources</caption>
          <thead>
            <tr>
              <th scope="col">what</th>
              <th scope="col">the rule</th>
              <th scope="col">in force</th>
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
                  (MPF). Employer {percent(rules.sss.employer, 0)}.
                </>
              }
              since={SINCE(rules.sss.from)}
              source={<Links list={rules.sss.sources} />}
            />
            <Row
              what="PhilHealth"
              rule={
                <>
                  {percent(rules.philhealth.rate, 0)} of basic between ₱{count(rules.philhealth.floor)} and ₱{count(rules.philhealth.ceiling)}, split equally with the employer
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
                  a twelfth of the basic salary earned in the year; a 14th or later month, which is company policy, counted the same way; the 13th month, the extra months and other bonuses
                  are exempt together up to ₱{count(t.benefitsCap)}, the 13th month first
                </>
              }
              since="1975"
              source={
                <>
                  <a href="https://lawphil.net/statutes/presdecs/pd1975/pd_851_1975.html" target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">
                    Presidential Decree No. 851
                  </a>
                  ; <Links list={t.sources.slice(2)} />
                </>
              }
            />
            <Row what="Prices" rule={<>{CPI.series}; a month against the latest month, never projected</>} since={`to ${periodLabel(CPI.latest)}`} source={<Links list={CPI.sources} />} />
            <Row what="Minimum wages" rule={<>daily rates by region, compared at daily × working days a year ÷ 12</>} since="per wage order" source={<Links list={WAGES.sources} />} />
            <Row what="Working time" rule={<>261 working days a year on a five-day week, 313 on six (DOLE's factors)</>} since="—" source="DOLE Handbook on Workers' Statutory Monetary Benefits" />
            <Row
              what="Rice"
              rule={<>₱{RICE.amount} a kilo, well-milled, national average</>}
              since={RICE.source?.period ?? "—"}
              source={RICE.source ? <Links list={[{ label: RICE.source.label, url: RICE.source.url, read: RICE.source.read }]} /> : "—"}
            />
            <Row what="Illustrative" rule="a ₱200 lunch, a ₱180 coffee, a ₱1,000 day: round numbers, nobody's budget" since="—" source="assumed" />
          </tbody>
        </table>
      </div>

      <p className={c.small}>
        For a private-sector employee in the Philippines paid a fixed monthly basic salary by one employer. Not for the self-employed, freelancers, mixed income, government employees (GSIS),
        kasambahay, non-residents or anyone on the 8% rate; a minimum wage earner's tax-exempt overtime and holiday pay isn't applied to extras typed in here. Contributions are taken on the basic
        alone; centavos are rounded half up, the way payroll does. Every source above was read on {READ(REVIEWED)}. Estimates for understanding, not payroll, tax or financial advice: your payslip
        and your HR have the final word.
      </p>
    </div>
  );
}
