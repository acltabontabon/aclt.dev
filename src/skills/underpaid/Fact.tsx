import type { CSSProperties } from "react";
import { marketInfo } from "./data";
import { cash, short, times } from "./format";
import { industryName } from "./instrument";
import type { Fact as FactData } from "./realities";
import type { Period } from "./state";
import u from "./underpaid.module.css";

const NAME = { p10: "10th", p25: "25th", median: "median", p75: "75th", p90: "90th", mean: "average" } as const;

/** Twelve months of the salary, and the difference as more months, hatched. */
function Months({ months, above }: { months: number; above: boolean }) {
  const extra = Math.min(months, 24);
  const whole = Math.ceil(extra);
  return (
    <div className={u.months} aria-hidden="true" data-above={above || undefined}>
      {Array.from({ length: 12 }, (_, i) => (
        <i key={i} data-cut={above && i >= 12 - Math.min(12, months) ? true : undefined} />
      ))}
      {!above &&
        Array.from({ length: whole }, (_, i) => (
          <i key={"x" + i} data-extra style={{ "--part": Math.min(1, extra - i) } as CSSProperties} />
        ))}
    </div>
  );
}

/** Points on one short scale, with the salary as a needle when there is one. */
function Strip({ points, salary, labels }: { points: number[]; salary: number | null; labels?: string[] }) {
  const max = Math.max(...points, salary ?? 0) * 1.06;
  const at = (n: number) => (n / max) * 100 + "%";
  return (
    <div className={u.strip} aria-hidden="true">
      <span className={u.stripLine} style={{ left: at(Math.min(...points)), width: `calc(${at(Math.max(...points))} - ${at(Math.min(...points))})` }} />
      {points.map((p, i) => (
        <i key={i} style={{ left: at(p) }}>
          {labels?.[i] && <small>{labels[i]}</small>}
        </i>
      ))}
      {salary !== null && <b style={{ left: at(salary) }} />}
    </div>
  );
}

/** One uncomfortable fact: a figure set large, one sentence, and a picture shaped by the kind of fact it is. */
export function Fact({ fact, currency, per }: { fact: FactData; currency: string; per: Period }) {
  switch (fact.kind) {
    case "months":
      return (
        <figure className={u.factBody} data-kind="months">
          <div className={u.factFigure} data-tone={fact.above ? 1 : -1}>
            {fact.months < 0.1 ? "<0.1" : fact.months.toFixed(1)} <span>{fact.months >= 0.95 && fact.months < 1.05 ? "month" : "months"}</span>
          </div>
          <Months months={fact.months} above={fact.above} />
          <figcaption>
            {fact.above
              ? `Your year runs ${cash(fact.yearly, currency)} past the published figure’s, before deductions: the last ${fact.months.toFixed(1)} months of your pay, roughly.`
              : `The yearly difference, ${cash(fact.yearly, currency)} before deductions, is ${fact.months.toFixed(1)} months of your current pay. The published figure’s year would take you ${(12 + fact.months).toFixed(1)}.`}
          </figcaption>
        </figure>
      );
    case "spread":
      return (
        <figure className={u.factBody} data-kind="spread">
          <div className={u.factFigure}>{times(fact.ratio)}</div>
          <Strip points={fact.points} salary={fact.salary} labels={fact.points.map((p, i) => (i === 0 || i === fact.points.length - 1 ? short(p, currency) : ""))} />
          <figcaption>
            The same job, {fact.points.length} published {fact.of}: from {short(fact.low.value, currency)} in{" "}
            {fact.of === "industries" ? industryName(fact.low.name).toLowerCase() : fact.low.name} to {short(fact.high.value, currency)} in{" "}
            {fact.of === "industries" ? industryName(fact.high.name).toLowerCase() : fact.high.name}, a {per}.
          </figcaption>
        </figure>
      );
    case "percentiles":
      return (
        <figure className={u.factBody} data-kind="percentiles">
          <div className={u.factFigure}>{times(fact.ratio)}</div>
          <Strip points={fact.points.map((p) => p.value)} salary={fact.salary} labels={fact.points.map((p) => (p.measure === "median" ? "M" : NAME[p.measure].replace("th", "")))} />
          <figcaption>
            Between the published {NAME[fact.low]} and {NAME[fact.high]} percentiles of the same job: {short(fact.points[0].value, currency)} against{" "}
            {short(fact.points[fact.points.length - 1].value, currency)} a {per}. Same title, very different payslips.
          </figcaption>
        </figure>
      );
    case "crowd":
      return (
        <figure className={u.factBody} data-kind="crowd">
          <div className={u.factFigure}>{fact.n >= 1e6 ? `${(fact.n / 1e6).toFixed(1)}M` : fact.n.toLocaleString("en-US")}</div>
          <figcaption>
            {fact.of === "employment"
              ? `Estimated jobs behind this figure (${fact.title}). One number, a lot of different employers.`
              : `People in the survey’s sample behind this figure (${fact.title}).`}
          </figcaption>
        </figure>
      );
    case "closest":
      return (
        <figure className={u.factBody} data-kind="closest">
          <div className={u.factFigure}>{fact.market}</div>
          <figcaption>
            Of {fact.others} other countries, {marketInfo(fact.market).name}’s published figure for this job comes closest to your pay once national price levels are
            accounted for ({short(fact.home, currency)} a year against your {short(fact.salaryYear, currency)}). Pay definitions differ.
          </figcaption>
        </figure>
      );
  }
}
