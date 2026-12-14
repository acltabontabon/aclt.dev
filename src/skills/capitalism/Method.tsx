import { CPI, periodLabel } from "./inflation";
import { RICE } from "./prices";
import { REVIEWED, type Rules, type Source } from "./rules";
import { WAGES } from "./wages";
import c from "./capitalism.module.css";

/** How this is worked out: every source, the period it covers and when it was read, and what's out of scope. */

const READ = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-PH", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

function Sources({ list }: { list: Source[] }) {
  return (
    <ul className={c.sources}>
      {list.map((s) => (
        <li key={s.url + s.label}>
          <a href={s.url} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">
            {s.label}
          </a>
        </li>
      ))}
    </ul>
  );
}

export function Method({ rules, stale }: { rules: Rules; stale: boolean }) {
  return (
    <details className={c.method}>
      <summary>How this is worked out</summary>
      <div className={c.methodBody}>
        {stale && <p className={c.fieldError}>These rules were last checked on {READ(REVIEWED)}. Newer ones may be in force; the figures below are what was true then.</p>}
        <p>
          For a private-sector employee in the Philippines paid a fixed monthly basic salary by one employer. Not for the self-employed, freelancers, mixed income,
          government employees (GSIS), kasambahay, non-residents or anyone taxed at the 8% rate; and a minimum wage earner's tax-exempt overtime and holiday pay
          isn't applied to extras typed in here. Rules checked on {READ(REVIEWED)}.
        </p>

        <h4>Withholding tax</h4>
        <p>
          {rules.tax.basis}. The month uses BIR's monthly withholding table on gross less the employee's SSS, PhilHealth and Pag-IBIG. The year uses the annual rates on the
          basic earned, less contributions and unpaid days, plus 13th-month pay and other benefits beyond ₱{rules.tax.benefitsCap.toLocaleString("en-PH")}. Centavos
          rounded half up. Contributions are taken on the basic alone; SSS and Pag-IBIG also count some allowances, which this doesn't know about.
        </p>
        <Sources list={rules.tax.sources} />

        <h4>SSS, PhilHealth, Pag-IBIG</h4>
        <p>
          SSS: {percent(rules.sss.employee)} of the monthly salary credit (₱{rules.sss.mscMin.toLocaleString("en-PH")} to ₱{rules.sss.mscMax.toLocaleString("en-PH")},
          ₱500 brackets), the part above ₱{rules.sss.regularMax.toLocaleString("en-PH")} going to the Mandatory Provident Fund. PhilHealth: half of {percent(rules.philhealth.rate)} of
          basic pay between ₱{rules.philhealth.floor.toLocaleString("en-PH")} and ₱{rules.philhealth.ceiling.toLocaleString("en-PH")}; no 2026 circular changed it, so the
          2025 rate stands. Pag-IBIG: {percent(rules.pagibig.rate)} of up to ₱{rules.pagibig.maxCompensation.toLocaleString("en-PH")} ({percent(rules.pagibig.lowRate)} at ₱
          {rules.pagibig.lowUpTo.toLocaleString("en-PH")} or less).
        </p>
        <Sources list={[...rules.sss.sources, ...rules.philhealth.sources, ...rules.pagibig.sources]} />

        <h4>13th-month pay</h4>
        <p>
          A twelfth of the basic salary earned in the calendar year (PD 851 and its revised guidelines), assuming employment through December 31. A start date prorates
          its month by calendar days; unpaid days are valued at the current basic's daily rate.
        </p>
        <Sources list={[{ label: "Presidential Decree No. 851 and its rules", url: "https://lawphil.net/statutes/presdecs/pd1975/pd_851_1975.html", read: REVIEWED }]} />

        <h4>Prices</h4>
        <p>
          {CPI.series}, through {periodLabel(CPI.latest)}. Comparisons are a month against the same month, or a year's average against another's; nothing is projected.{" "}
          {CPI.notes}
        </p>
        <Sources list={CPI.sources} />

        <h4>Minimum wages</h4>
        <p>{WAGES.what} Compared with a monthly salary at daily rate × working days a year ÷ 12.</p>
        <Sources list={WAGES.sources} />

        <h4>Everything else</h4>
        <p>
          Rice is the PSA's national average retail price for well-milled rice, {RICE.source?.period}. Lunches at ₱200, a coffee at ₱180 and days at ₱1,000 are
          round, illustrative prices, said as such wherever they appear, and nobody's actual budget. Working time uses DOLE's 261 (five-day week) or 313 (six-day week)
          working days a year.
        </p>
      </div>
    </details>
  );
}

function percent(v: number): string {
  return `${Math.round(v * 1000) / 10}%`;
}
