import { useId } from "react";
import { PER_YEAR, type Lens, type Located } from "./compare";
import { marketInfo, type MarketId, type Rates, type Source } from "./data";
import { periodName } from "./format";
import u from "./underpaid.module.css";

/**
 * Where every figure on the page comes from, what it measures and on what
 * terms it may be shown: each source with its own definitions, notes,
 * licence and the attribution it asks for, the occupation codes behind this
 * occupation, the World Bank's rates, and the arithmetic, in sentences.
 * Text from the sources is shown as text; links are the publishers' own.
 */
export function FinePrint({
  sources,
  rates,
  lens,
  title,
  occupation,
  records,
}: {
  sources: { source: Source; market: MarketId }[];
  rates: Rates;
  lens: Lens;
  title: string;
  occupation: string;
  records: Located[];
}) {
  const id = useId();
  return (
    <section className={u.section} aria-labelledby={`${id}-title`}>
      <h2 className={u.sectionTitle} id={`${id}-title`}>
        {title}
      </h2>
      <p className={u.aside}>Trust Me Bro Mode: permanently disabled.</p>

      <div className={u.method}>
        <p>
          Every figure is a published statistic, bundled with this page and read from each publisher&rsquo;s own download or API. Nothing is estimated, interpolated or invented: a source
          that publishes only an average gets only an average; a percentile is never worked out between two published ones; seniority isn&rsquo;t shown because no source here publishes it.
        </p>
        <p>
          Your salary is compared with the {`occupation's`} national median, or its average where there is no median, under the pay definition listed first for that source. Figures
          published per hour, week or month become a year at {PER_YEAR.hour.toLocaleString("en-US")} hours (52 weeks of 40), 52 weeks or 12 months. &ldquo;Below by&rdquo; is the
          difference as a share of the benchmark; &ldquo;a raise of&rdquo; is the same difference as a share of your salary, which is why the second is always larger.
        </p>
        <p>
          Between countries, each year of pay is converted at the World Bank&rsquo;s figures for the source&rsquo;s own year (or the latest year published):{" "}
          {lens === "fx" ? "the average official exchange rate" : "purchasing power parity for private consumption"}. Purchasing power parity compares what a currency buys across a
          whole country&rsquo;s household spending; it is not a cost of living for a city, a rent, or what is left after tax. Taxes are not estimated for any country.
        </p>
      </div>

      <p className={u.small}>
        Sources on this page:{" "}
        {sources.map(({ source: s }, i) => (
          <span key={s.id}>
            {i > 0 && "; "}
            {s.publisher}, <em>{s.title}</em> (
            <a href={s.licenceUrl} rel="noreferrer noopener license" target="_blank" className={u.plainLink}>
              {s.licence}
            </a>
            )
          </span>
        ))}
        ; World Bank, World Development Indicators (
        <a href="https://creativecommons.org/licenses/by/4.0/" rel="noreferrer noopener license" target="_blank" className={u.plainLink}>
          CC BY 4.0
        </a>
        ). Each one&rsquo;s full attribution is below.
      </p>

      {records.length > 0 && (
        <details className={u.details}>
          <summary>What “{occupation.toLowerCase()}” is in each source</summary>
          <ul className={u.codes}>
            {records.filter((x, i) => records.findIndex((y) => y.record === x.record) === i).map((x) => (
              <li key={x.source.id + x.record.code.code}>
                <span className={u.codeMarket}>{marketInfo(sourcesMarket(sources, x.source.id)).name}</span> <span className={u.code}>{x.record.code.code}</span> {x.record.code.title}
                <span className={u.dim}> · {x.record.match === "exact" ? "matched" : x.record.match === "broader" ? "broader category" : "closest published category"}</span>
                {x.record.matchNote && <span className={u.codeNote}>{x.record.matchNote}</span>}
              </li>
            ))}
          </ul>
        </details>
      )}

      {sources.map(({ source: s, market }) => (
        <details key={s.id} className={u.details}>
          <summary>
            {marketInfo(market).name}: {s.title}
            <span className={u.dim}> · {s.publisher}</span>
          </summary>
          <dl className={u.sourceFacts}>
            <dt>Observed</dt>
            <dd>
              {periodName(s.period)}, published {s.published}, read {s.retrieved}
            </dd>
            <dt>Classification</dt>
            <dd>{s.classification}</dd>
            {s.definitions.map((d) => (
              <div key={d.id} className={u.pair}>
                <dt>{d === s.definitions[0] ? "Benchmark" : "Also published"}</dt>
                <dd>
                  {d.says} <span className={u.dim}>{d.who}</span>
                </dd>
              </div>
            ))}
            {s.notes.length > 0 && (
              <>
                <dt>Notes</dt>
                <dd>
                  <ul className={u.notes}>
                    {s.notes.map((n) => (
                      <li key={n}>{n}</li>
                    ))}
                  </ul>
                </dd>
              </>
            )}
            <dt>Licence</dt>
            <dd>
              <a href={s.licenceUrl} rel="noreferrer noopener license" target="_blank">
                {s.licence}
              </a>
              . {s.attribution}
            </dd>
            <dt>Source</dt>
            <dd>
              <a href={s.url} rel="noreferrer noopener" target="_blank">
                {s.url.replace(/^https:\/\//, "")}
              </a>
            </dd>
          </dl>
        </details>
      ))}

      <details className={u.details}>
        <summary>
          Exchange rates and purchasing power parities<span className={u.dim}> · World Bank</span>
        </summary>
        <dl className={u.sourceFacts}>
          {rates.sources.map((r) => (
            <div key={r.id} className={u.pair}>
              <dt>{r.id}</dt>
              <dd>
                <a href={r.url} rel="noreferrer noopener" target="_blank">
                  {r.title}
                </a>
                . {r.says} {r.publisher}, updated {r.updated ?? "—"}, read {r.retrieved}.{" "}
                <a href={r.licenceUrl} rel="noreferrer noopener license" target="_blank">
                  {r.licence}
                </a>
                .
              </dd>
            </div>
          ))}
        </dl>
      </details>
      <p className={u.small}>No publisher listed here endorses this page or what it says about their figures.</p>
    </section>
  );
}

function sourcesMarket(list: { source: Source; market: MarketId }[], id: string): MarketId {
  return list.find((x) => x.source.id === id)?.market ?? "PH";
}
