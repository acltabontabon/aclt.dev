import { CPI, periodLabel, restate } from "../capitalism/inflation";
import { ageOf, ORDER, type Comparison } from "./compare";
import type { Measure } from "./data";
import { Fact } from "./Fact";
import { ago, cash, pct } from "./format";
import type { Reference } from "./instrument";
import type { Fact as FactData } from "./realities";
import type { Period } from "./state";
import { pick, scopeOf, STALE } from "./words";
import u from "./underpaid.module.css";

const LABEL: Record<Measure, string> = { p10: "10th percentile", p25: "25th percentile", median: "Median", p75: "75th percentile", p90: "90th percentile", mean: "Average" };

/**
 * My market: what the benchmark is and what it can't say, beside one
 * uncomfortable fact. Published boundaries only; a lone average is shown as
 * a lone average. In the Philippines, an old benchmark can be restated in
 * today's prices with /capitalism's CPI, said as prices and never as pay.
 */
export function Market({
  target,
  comparison,
  facts,
  index,
  next,
  currency,
  per,
  today,
  hypothetical,
  seed,
}: {
  target: Reference;
  comparison: Comparison | null;
  facts: FactData[];
  index: number;
  next: () => void;
  currency: string;
  per: Period;
  today: string;
  hypothetical: boolean;
  /** What is being compared, so each fact's remark stays put while the amount changes. */
  seed: string;
}) {
  const { record, located, measure, value } = target;
  const v = record.values;
  const published = [...ORDER, "mean" as const].filter((m) => v[m] !== undefined);
  const lone = published.length === 1;
  const years = ageOf(located.source.period, today);
  const period = located.source.period;
  const monthly = /^\d{4}-\d{2}$/.test(period);
  const restated = target.market === "PH" && monthly && years >= 0.5 ? restate(value, period, CPI.latest) : null;
  const meanOverMedian = v.mean !== undefined && v.median !== undefined && v.median > 0 ? v.mean / v.median - 1 : null;
  const fact = facts.length ? facts[index % facts.length] : null;
  return (
    <div className={u.market}>
      <section className={u.evidence} aria-label="The published figure">
        <h3>What was actually published</h3>
        {lone ? (
          <p>
            One figure: the {scopeOf(record, measure)}, {cash(value, currency)} a {per}. No median, no percentiles, no range. The ruler shows only what exists, so
            it’s a needle, not a bell curve.
          </p>
        ) : (
          <dl className={u.boundaries}>
            {published.map((m) => (
              <div key={m} data-main={m === measure || undefined}>
                <dt>{LABEL[m]}</dt>
                <dd>{cash(v[m]!, currency)}</dd>
                {comparison && (
                  <dd data-tone={Math.sign(comparison.salary - v[m]!)}>
                    {comparison.salary === v[m] ? "you" : comparison.salary > v[m]! ? "you’re above" : "you’re below"}
                  </dd>
                )}
              </div>
            ))}
          </dl>
        )}
        {meanOverMedian !== null && Math.abs(meanOverMedian) >= 0.02 && (
          <p>
            The average sits {pct(Math.abs(meanOverMedian))} {meanOverMedian > 0 ? "above" : "below"} the median
            {meanOverMedian > 0 ? ": a few high earners pull it up." : "."} The median is the one compared.
          </p>
        )}
        {!lone && v.median === undefined && <p>No median was published, so the average is compared.</p>}
        <p>
          Observed {periodLabel(period).replace(" (average)", "")}, {ago(years)} ago. All experience levels together: no source here publishes pay by seniority.
        </p>
        {restated !== null && (
          <div className={u.today}>
            <span>In today’s prices</span>
            <strong>{cash(restated, currency)}</strong>
            <p>
              What {cash(value, currency)} bought in {periodLabel(period)} costs about this in {periodLabel(CPI.latest)} (PSA consumer price index). That’s prices,
              not pay: nobody has published what this job pays now, and wages don’t follow prices.
            </p>
          </div>
        )}
        {years >= 1.5 && <p className={u.remark}>{pick(STALE, record.occupation + target.market)}</p>}
      </section>
      {fact && (
        <section className={u.fact} aria-label="Things HR didn’t mention">
          <h3>
            Things HR didn’t mention
            {hypothetical && <small> · about your current pay</small>}
          </h3>
          <div aria-live="polite">
            <Fact fact={fact} currency={currency} per={per} seed={seed} />
          </div>
          {facts.length > 1 && (
            <button className={u.action} onClick={next}>
              Another uncomfortable fact ↻ <small>{(index % facts.length) + 1}/{facts.length}</small>
            </button>
          )}
        </section>
      )}
    </div>
  );
}
