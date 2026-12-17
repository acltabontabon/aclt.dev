import type { CSSProperties, ReactNode } from "react";
import { marketInfo, type Measure } from "./data";
import { cash, MONTH_NAMES, short, times } from "./format";
import { DAY, type Fact as FactData, type Side } from "./realities";
import type { Period } from "./state";
import { FACT_LINES, pick } from "./words";
import u from "./underpaid.module.css";

const NAME = { p10: "10th", p25: "25th", median: "median", p75: "75th", p90: "90th", mean: "average" } as const;
const GROUP: Partial<Record<Measure, string>> = { p10: "bottom 10%", p25: "bottom quarter", p75: "top quarter", p90: "top 10%" };
const SHARE = { 0.5: "1 in 2", 0.75: "3 in 4", 0.9: "9 in 10" } as const;
const MONTHS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const INITIALS = "JFMAMJJASOND";

/** 3:05 pm */
function clock(minutes: number): string {
  const h = Math.floor(minutes / 60) % 24;
  const m = Math.round(minutes % 60);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
}

/** 2 h 15 min, 45 min */
function span(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes - h * 60);
  return [h ? `${h} h` : "", m ? `${m} min` : ""].filter(Boolean).join(" ") || "0 min";
}

/** Day 273 of a common year: "September 30". */
function dateOf(day: number): string {
  const d = new Date(Date.UTC(2025, 0, Math.min(365, day)));
  return `${MONTH_NAMES[d.getUTCMonth()]} ${d.getUTCDate()}`;
}

const one = (n: number) => (n >= 10 ? Math.round(n).toLocaleString("en-US") : (Math.round(n * 10) / 10).toFixed(1));
const count = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e4 ? `${Math.round(n / 1e3)}k` : n.toLocaleString("en-US"));
const the = (m: "median" | "mean") => (m === "median" ? "the published median" : "the published average");

/** The working day, 9 to 5, paid up to `at` and the difference after it. */
function Day({ at, side }: { at: number; side: Side }) {
  const share = (at - DAY.start) / DAY.minutes;
  return (
    <div className={u.day} aria-hidden="true" data-side={side} style={{ "--at": share } as CSSProperties}>
      <div>
        <i />
        <i />
      </div>
      <small>9 am</small>
      <small style={{ left: share * 100 + "%", visibility: share > 0.16 && share < 0.84 ? undefined : "hidden" }}>{clock(at)}</small>
      <small>5 pm</small>
    </div>
  );
}

/** The year as twelve months, filled up to `day`, the rest hatched. */
function Year({ day, side }: { day: number; side: Side }) {
  let start = 0;
  return (
    <div className={u.year} aria-hidden="true" data-side={side}>
      {MONTHS.map((len, i) => {
        const part = Math.max(0, Math.min(1, (day - start) / len));
        start += len;
        return (
          <i key={i} style={{ "--part": part } as CSSProperties}>
            <small>{INITIALS[i]}</small>
          </i>
        );
      })}
    </div>
  );
}

/** Whole and partial blocks: years of pay, sacks of rice. */
function Tally({ n, max = 24 }: { n: number; max?: number }) {
  const shown = Math.min(n, max);
  return (
    <div className={u.tally} aria-hidden="true" data-more={n > max || undefined}>
      {Array.from({ length: Math.ceil(shown) }, (_, i) => (
        <i key={i} style={{ "--part": Math.min(1, shown - i) } as CSSProperties} />
      ))}
    </div>
  );
}

/** Points on one short scale, with the salary as a needle when there is one; labels that would collide are left out. */
function Strip({ points, salary, labels }: { points: number[]; salary: number | null; labels?: string[] }) {
  const max = Math.max(...points, salary ?? 0) * 1.06;
  const at = (n: number) => (n / max) * 100;
  const shown = new Set<number>();
  let last = -Infinity;
  for (const i of points.map((_, i) => i).sort((a, b) => points[a] - points[b])) {
    if (!labels?.[i]) continue;
    if (at(points[i]) - last >= 9) {
      shown.add(i);
      last = at(points[i]);
    }
  }
  return (
    <div className={u.strip} aria-hidden="true">
      <span className={u.stripLine} style={{ left: at(Math.min(...points)) + "%", width: at(Math.max(...points)) - at(Math.min(...points)) + "%" }} />
      {points.map((p, i) => (
        <i key={i} style={{ left: at(p) + "%" }}>
          {shown.has(i) && <small>{labels![i]}</small>}
        </i>
      ))}
      {salary !== null && (
        <b style={{ left: at(salary) + "%" }}>
          <small>you</small>
        </b>
      )}
    </div>
  );
}

/** The figure set large, the sentence it begins, a picture, the arithmetic, and the face the page makes at it. */
function Card({ kind, tone, figure, unit, lead, picture, detail, line }: { kind: string; tone?: number; figure: string; unit?: string; lead: ReactNode; picture?: ReactNode; detail: ReactNode; line: string }) {
  return (
    <figure className={u.factBody} data-kind={kind}>
      <div className={u.factFigure} data-tone={tone}>
        {figure} {unit && <span>{unit}</span>}
      </div>
      <p className={u.factLead}>{lead}</p>
      {picture}
      <figcaption>{detail}</figcaption>
      <p className={u.remark}>{line}</p>
    </figure>
  );
}

/** One uncomfortable fact: plain words for a number someone can feel. */
export function Fact({ fact, currency, per, seed }: { fact: FactData; currency: string; per: Period; seed: string }) {
  const say = (list: readonly string[]) => pick(list, seed + fact.kind);
  const tone = (side: Side) => (side === "below" ? -1 : 1);
  switch (fact.kind) {
    case "clock": {
      const rest = DAY.start + DAY.minutes - fact.at;
      return (
        <Card
          kind="clock"
          tone={tone(fact.side)}
          figure={clock(fact.at)}
          lead={
            fact.side === "below"
              ? `is when someone paid ${the(fact.measure)} has already made your whole day’s pay.`
              : `is when you’ve already made a whole day of ${the(fact.measure)}.`
          }
          picture={<Day at={fact.at} side={fact.side} />}
          detail={
            fact.side === "below"
              ? `On an eight-hour day, 9 to 5. Their last ${span(rest)} are the difference.`
              : `On an eight-hour day, 9 to 5. Your last ${span(rest)} are the difference, in your favour.`
          }
          line={say(FACT_LINES.clock[fact.side])}
        />
      );
    }
    case "calendar": {
      const rest = 365 - fact.day;
      return (
        <Card
          kind="calendar"
          tone={tone(fact.side)}
          figure={dateOf(fact.day)}
          lead={
            fact.side === "below"
              ? `is the day someone paid ${the(fact.measure)} has already made your whole year’s pay.`
              : `is the day you’ve already made a whole year of ${the(fact.measure)}.`
          }
          picture={<Year day={fact.day} side={fact.side} />}
          detail={
            <>
              {fact.side === "below"
                ? `Spread evenly over 365 days, that leaves about ${rest} days of their pay, or ${cash(fact.yearly, currency)} before deductions.`
                : `Spread evenly over 365 days, that leaves about ${rest} days in your favour, or ${cash(fact.yearly, currency)} before deductions.`}
              {fact.times >= 2 && ` By December 31, ${fact.side === "below" ? "they’ve made your year" : "you’ve made theirs"} ${times(fact.times)} over.`}
            </>
          }
          line={say(FACT_LINES.calendar[fact.side])}
        />
      );
    }
    case "rice": {
      const sacks = fact.kg / 25;
      return (
        <Card
          kind="rice"
          tone={tone(fact.side)}
          figure={one(fact.kg)}
          unit="kg of rice"
          lead={fact.side === "below" ? "is the difference. Every month." : "is how far your pay runs past the published figure. Every month."}
          picture={sacks >= 1 ? <Tally n={sacks} /> : undefined}
          detail={`${cash(fact.monthly, currency)} a month, at ${cash(fact.price, currency, { digits: 2 })} a kilo of well-milled rice (PSA, ${fact.period}).${sacks >= 1 ? ` About ${one(sacks)} sacks of 25 kg.` : ""}`}
          line={say(FACT_LINES.rice[fact.side])}
        />
      );
    }
    case "rank":
      return (
        <Card
          kind="rank"
          tone={tone(fact.side)}
          figure={SHARE[fact.share]}
          lead={fact.side === "below" ? "jobs in this survey are estimated to pay more than yours, at minimum." : "jobs in this survey are estimated to pay less than yours, at minimum."}
          picture={<Strip points={fact.points.map((p) => p.value)} salary={fact.salary} labels={fact.points.map((p) => (p.measure === "median" ? "M" : NAME[p.measure].replace("th", "")))} />}
          detail={
            <>
              You’re {fact.side} the published {NAME[fact.boundary]}
              {fact.boundary === "median" ? "" : " percentile"} ({cash(fact.value, currency)} a {per}).
              {fact.jobs !== null && ` That share represents roughly ${count(fact.jobs)} jobs.`}
            </>
          }
          line={say(FACT_LINES.rank[fact.side])}
        />
      );
    case "spread": {
      const where = (name: string) => `in ${name}`;
      const range = `Published figures for the same job across ${fact.points.length} ${fact.of}: from ${short(fact.low.value, currency)} a ${per} ${where(fact.low.name)} to ${short(fact.high.value, currency)} ${where(fact.high.name)}.`;
      return fact.more !== null ? (
        <Card
          kind="spread"
          tone={-1}
          figure={"+" + short(fact.more, currency)}
          unit={`a ${per}`}
          lead={`more than you, for the same job ${where(fact.high.name)}.`}
          picture={<Strip points={fact.points} salary={fact.salary} labels={fact.points.map((p, i) => (i === 0 || i === fact.points.length - 1 ? short(p, currency) : ""))} />}
          detail={range}
          line={say(FACT_LINES.spread[fact.of])}
        />
      ) : (
        <Card
          kind="spread"
          figure={times(fact.ratio)}
          lead={`is how much more the best-paying ${fact.of === "industries" ? "industry" : "region"} pays this job than the worst.`}
          picture={<Strip points={fact.points} salary={fact.salary} labels={fact.points.map((p, i) => (i === 0 || i === fact.points.length - 1 ? short(p, currency) : ""))} />}
          detail={range}
          line={say(FACT_LINES.spread[fact.of])}
        />
      );
    }
    case "percentiles":
      return (
        <Card
          kind="percentiles"
          figure={times(fact.ratio)}
          lead={`is where the ${GROUP[fact.high]} of this job starts, against where the ${GROUP[fact.low]} tops out.`}
          picture={<Strip points={fact.points.map((p) => p.value)} salary={fact.salary} labels={fact.points.map((p) => (p.measure === "median" ? "M" : NAME[p.measure].replace("th", "")))} />}
          detail={`The published ${NAME[fact.high]} and ${NAME[fact.low]} percentiles: ${short(fact.points[fact.points.length - 1].value, currency)} against ${short(fact.points[0].value, currency)} a ${per}. Same job title.`}
          line={say(FACT_LINES.percentiles)}
        />
      );
    case "crowd":
      return (
        <Card
          kind="crowd"
          figure={count(fact.n)}
          lead={fact.of === "employment" ? "jobs are behind this one published figure." : "people answered the survey behind this figure."}
          detail={`${fact.title}. ${fact.of === "employment" ? "Estimated employment, as the source publishes it." : "The source’s own sample size."}`}
          line={say(FACT_LINES.crowd[fact.of])}
        />
      );
    case "abroad": {
      const there = marketInfo(fact.market).inName;
      return (
        <Card
          kind="abroad"
          tone={-1}
          figure={one(fact.years)}
          unit="years"
          lead={`of your pay, to make one year of this job’s published figure in ${there}.`}
          picture={<Tally n={fact.years} />}
          detail={
            <>
              {short(fact.home, currency)} a year at {fact.rateYear} exchange rates, against your {short(fact.salaryYear, currency)}.
              {fact.ppp !== null &&
                (fact.ppp >= 1
                  ? ` Adjusted for what things cost there, it’s still ${one(fact.ppp)} of your years.`
                  : ` Adjusted for what things cost there, it’s ${one(fact.ppp)}: less than one of yours.`)}{" "}
              Pay definitions differ between countries.
            </>
          }
          line={say(FACT_LINES.abroad)}
        />
      );
    }
    case "countries": {
      const close = marketInfo(fact.closest.market).name;
      const mood = fact.more === 0 ? "none" : fact.more / fact.of >= 0.5 ? "most" : "some";
      return (
        <Card
          kind="countries"
          tone={fact.more === 0 ? 1 : fact.more / fact.of >= 0.5 ? -1 : undefined}
          figure={`${fact.more} of ${fact.of}`}
          lead={
            fact.more === 0
              ? "other countries pay this job more than you’re paid, even after adjusting for prices."
              : "other countries pay this job more than you’re paid. That’s after adjusting for prices."
          }
          picture={<Strip points={fact.points.map((p) => p.home)} salary={fact.salaryYear} labels={fact.points.map((p) => p.market)} />}
          detail={`Each country’s published figure for the job, at purchasing power, against your ${short(fact.salaryYear, currency)} a year. Closest to you: ${close}, at ${short(fact.closest.home, currency)}. Pay definitions differ.`}
          line={say(FACT_LINES.countries[mood])}
        />
      );
    }
  }
}
