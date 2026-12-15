import { CPI, periodLabel, restate, shortPeriod } from "../capitalism/inflation";
import { ageOf, ORDER, type Comparison } from "./compare";
import type { Measure } from "./data";
import { Fact } from "./Fact";
import { ago, cash, pct, short } from "./format";
import { Lineup } from "./Lineup";
import type { Suspect } from "./lineup-core";
import type { Reference } from "./instrument";
import type { Fact as FactData } from "./realities";
import type { Period } from "./state";
import { marketNote } from "./verdict";
import { agency, MARKET, MEASURE_WORD, pick, scopeOf } from "./words";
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
  const rise = restated !== null ? restated / value - 1 : null;
  const old = years >= 1.5;
  const note = marketNote(years, lone, meanOverMedian);
  const people: Suspect[] = published.map((m) => ({ id: m, value: v[m]!, main: m === measure, ghost: lone && comparison !== null }));
  if (comparison) people.push({ id: "you", value: comparison.salary, you: true });
  const fact = facts.length ? facts[index % facts.length] : null;
  return (
    <div className={u.market}>
      <section className={u.evidence} aria-label="The published figure">
        <h3>
          The line-up <small>· height is pay a {per}</small>
        </h3>
        <Lineup
          people={people}
          currency={currency}
          word={MEASURE_WORD[measure]}
          stamp={{ period: shortPeriod(period), years }}
          old={old}
          today={restated !== null && rise !== null && rise >= 0.005 ? { value: restated, label: `${short(restated, currency)}: ${shortPeriod(period)}’s ${short(value, currency)} in ${shortPeriod(CPI.latest)} prices` } : null}
          difference={comparison ? comparison.difference : null}
          label={`A line-up where height is pay a ${per}: ${people.map((p) => `${p.you ? "you" : (LABEL[p.id as Measure] ?? p.id)} ${cash(p.value, currency)}`).join(", ")}. Observed ${periodLabel(period)}, ${ago(years)} ago.`}
        />
        <p className={u.caption}>
          {lone
            ? `Only one figure was published: the ${scopeOf(record, measure)}. Nobody can say how many in this job earn more than you, or less.`
            : `What ${agency[target.market]} published for everyone in this job, juniors and veterans together.`}
          {!lone && v.median === undefined && " No median was published, so the average is compared."}
          {restated !== null && rise !== null && rise >= 0.005 && ` The dashed line is prices (PSA CPI, +${pct(rise)} since), not what the job pays today.`}
        </p>
        <p className={u.remark}>{pick(MARKET[note], record.occupation + target.market + note)}</p>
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
