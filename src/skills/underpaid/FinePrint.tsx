import { type ReactNode } from "react";
import { central, ORDER, PER_YEAR, type Lens } from "./compare";
import { marketInfo, type Source } from "./data";
import { DATA, RATES } from "./data-files";
import { MEASURE_NAME, money, periodName } from "./format";
import type { Reference } from "./instrument";
import u from "./underpaid.module.css";

function Link({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  );
}

function Credit({ s }: { s: Source }) {
  return (
    <>
      <Link href={s.licenceUrl}>{s.licence}</Link> · {s.attribution}
    </>
  );
}

function Receipt({ target, currency, lens }: { target: Reference; currency: string; lens: Lens }) {
  const {
    located: { record: r, source: s, definition },
    world,
    market,
  } = target;
  const local = marketInfo(market).currency;
  const rate = RATES[lens];
  const original = central(r.values)!;
  return (
    <dl className={u.receipt}>
      <dt>Source</dt>
      <dd>
        {s.publisher} · <Link href={s.url}>{s.title}</Link> · {periodName(s.period)}
      </dd>
      <dt>Occupation</dt>
      <dd>
        {r.code.code} · {r.code.title} · {r.match} match {r.matchNote && <span>{r.matchNote}</span>}
      </dd>
      <dt>Coverage</dt>
      <dd>
        {r.area.name}
        {r.industry && ` · ${r.industry.code} ${r.industry.name}`}. {definition.who}
        {r.count && (
          <>
            {" "}
            Estimated {r.count.of === "sample" ? "sample size" : "employment"} · {r.count.n.toLocaleString("en-US")}.
          </>
        )}
      </dd>
      <dt>Pay basis</dt>
      <dd>{definition.says}</dd>
      <dt>Per {r.per}</dt>
      <dd className={u.measures}>
        {[...ORDER, "mean" as const].map(
          (k) =>
            r.values[k] !== undefined && (
              <span key={k}>
                {MEASURE_NAME[k]} <b>{money(r.values[k], local)}</b>
              </span>
            ),
        )}
      </dd>
      <dt>Calculation</dt>
      <dd>
        {money(original.value, local)} × {PER_YEAR[r.per].toLocaleString("en-US")} per year
        {target.record.per === "month" ? " ÷ 12" : ""}
        {world && currency !== local && (
          <>
            {" "}
            ÷ {rate[local][world.rateYear]} × {rate[currency][world.rateYear]} ({world.rateYear} World Bank{" "}
            {lens === "ppp" ? "household PPP" : "average exchange rates"})
          </>
        )}
        {" ≈ "}
        {money(target.value, currency)} per {target.record.per}. Calculations use unrounded values. Displays round to two decimal places.
      </dd>
      {world?.extra && (
        <>
          <dt>Separate bonus</dt>
          <dd>
            {money(world.extra.local, local)} for the prior year, excluded from this comparison. {world.extra.label}
          </dd>
        </>
      )}
      <dt>Licence</dt>
      <dd>
        <Credit s={s} />
      </dd>
    </dl>
  );
}

export function FinePrint({ target, currency, lens }: { target: Reference | null; currency: string; lens: Lens }) {
  return (
    <details className={u.details}>
      <summary>Show me the receipts</summary>
      {target && <Receipt target={target} currency={currency} lens={lens} />}
      <details className={u.details}>
        <summary>The Fine Print · methods, sources & licences</summary>
        <p>
          We use the published median when available, otherwise the average. No inferred percentiles or seniority adjustments. Hourly pay assumes 40 hours × 52
          weeks. Weekly pay uses 52 weeks and monthly pay uses 12 months.
        </p>
        <p>
          The percentage gap divides the difference by published pay. The raise divides the same difference by current pay. Neither measures fairness or the cost of
          loyalty.
        </p>
        <p>
          Conversions use the observation year or the latest common prior year, falling back to the earliest common year. They do not adjust for inflation between
          surveys. Foreign figures describe different groups of workers.
        </p>
        {DATA.map((d) =>
          d.sources.map((s) => (
            <details key={s.id} className={u.details}>
              <summary>
                {marketInfo(d.market).name} · {s.title}
              </summary>
              <p>
                <Link href={s.url}>{s.publisher}</Link> · {periodName(s.period)} · published {s.published} · retrieved {s.retrieved}
              </p>
              <p>{s.classification}</p>
              {s.definitions.map((def) => (
                <p key={def.id}>
                  {def.says} {def.who}
                </p>
              ))}
              <ul>
                {s.notes.map((n) => (
                  <li key={n}>{n}</li>
                ))}
              </ul>
              <p>
                <Credit s={s} />
              </p>
              {s.data.map((href, i) => (
                <Link key={href} href={href}>
                  Data {i + 1} ↗{" "}
                </Link>
              ))}
            </details>
          )),
        )}
        {RATES.sources.map((s) => (
          <p key={s.id}>
            {s.publisher} · <Link href={s.url}>{s.title}</Link> ({s.id}). {s.says} Updated {s.updated}, retrieved {s.retrieved}.{" "}
            <Link href={s.licenceUrl}>{s.licence}</Link>
          </p>
        ))}
        <p>No publisher endorses this page. Trust Me Bro Mode remains permanently disabled.</p>
      </details>
    </details>
  );
}
