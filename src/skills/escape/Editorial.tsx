import type { CSSProperties } from "react";
import type { ModelId } from "@/terminal/types";
import { fromDay, MONTH_NAMES, shortDate } from "../lib/days";
import { advisoryLine, BEDROT_LINES, conditions, rating, RATINGS_NOT_TICKED, remark, RESPAWN, satire, SKY_LINES, STAMPS, visibility, voice, type WeatherFacts } from "./flavor";
import { CopyAction } from "./CopyAction";
import { seasonalOf } from "./weather/climate";
import { rainSparkline, rainWord, skyGlyph, tempWord, type BreakWeather, type SkyKind } from "./weather/model";
import { LEVEL_WORD, PREFERENCES, RANK, type Activity } from "./weather/suitability";
import { BIRTHDAY_POLICIES, CATEGORIES, CATEGORY, type BirthdayConfig, type Category } from "./leave";
import { reviewText, type Review as ReviewData } from "./review";
import s from "./escape.module.css";

/**
 * The editorial layer: three small things that are about the plan and never
 * part of it. The numbers in them are the plan's own; the jokes are labelled.
 */

const CAKE = ["   '   ", "  _|_  ", " |~~~| ", " |___| "];

/** When birthday leave is in a break: a cake with one candle, and a line. */
export function Respawn({ day, birthday, model }: { day: number; birthday: BirthdayConfig; model: ModelId }) {
  const policy = BIRTHDAY_POLICIES.find((p) => p.id === birthday.policy)!.label;
  return (
    <aside className={s.respawn} aria-label="Birthday leave in this break">
      <pre className={s.cake} aria-hidden="true">
        {CAKE.map((line, i) => (
          <span key={i} data-flame={i === 0 || undefined}>
            {line}
            {"\n"}
          </span>
        ))}
      </pre>
      <div>
        <p className={s.editHead}>The Annual Respawn</p>
        <p className={s.editBody}>
          Birthday leave on {shortDate(day, true)}, {policy}. <span className={s.dim}>{voice(RESPAWN, model, day)}</span>
        </p>
      </div>
    </aside>
  );
}

export interface RealWeather {
  place: string;
  activity: Activity;
  bw: BreakWeather;
  sky: SkyKind;
  dest: string | undefined;
  /** When the forecast was fetched, epoch ms, if any day uses it. */
  fetched?: number;
  stale?: boolean;
}

const PAGASA_URL = "https://www.pagasa.dost.gov.ph/";
const HORIZON_WORD = { forecast: "7-day forecast", outlook: "extended outlook, less certain", seasonal: "historical seasonal outlook" } as const;
const range = (xs: (number | null | undefined)[], unit: string) => {
  const v = xs.filter((x): x is number => typeof x === "number");
  if (!v.length) return null;
  const lo = Math.round(Math.min(...v));
  const hi = Math.round(Math.max(...v));
  return lo === hi ? `${lo} ${unit}` : `${lo}–${hi} ${unit}`;
};

/** The facts: forecast figures where the forecast reaches, monthly averages beyond, each labelled with its source. */
function Facts({ real }: { real: RealWeather }) {
  const { bw } = real;
  const forecast = bw.days.filter((d) => d.weather).map((d) => d.weather!);
  const months = [...new Set(bw.days.filter((d) => !d.weather).map((d) => Number(fromDay(d.day).slice(5, 7))))];
  const rows: [string, string][] = [];
  if (forecast.length > 0) {
    const wet = forecast.filter((w) => (w.rainHours ?? 0) >= 4 || (w.rain ?? 0) >= 5).length;
    rows.push(["Rain (forecast)", `${wet === 0 ? "no" : wet} day${wet === 1 ? "" : "s"} of ${forecast.length} with real rain; ${Math.round(forecast.reduce((a, w) => a + (w.rain ?? 0), 0))} mm in all`]);
    const t = range(forecast.map((w) => w.tmax), "°C");
    const feels = range(forecast.map((w) => w.feelsMax), "°C");
    if (t) rows.push(["Highs (forecast)", `${t}${feels ? `, feeling like ${feels}` : ""}`]);
    const g = range(forecast.map((w) => w.gusts), "km/h");
    if (g) rows.push(["Gusts (forecast)", g]);
    const chance = forecast.map((w) => w.rainChance).filter((x): x is number => typeof x === "number");
    if (chance.length) rows.push(["Wettest hour's chance of rain", `up to ${Math.round(Math.max(...chance))}%`]);
  }
  for (const m of months.slice(0, 2)) {
    const sea = seasonalOf(real.dest, m);
    const name = MONTH_NAMES[m - 1];
    rows.push([`Rainfall, ${name} (average)`, sea ? `${rainWord(sea, m)}: about ${Math.round(sea.climate.rainDays ?? 0)} rainy days, ${Math.round(sea.climate.rain ?? 0)} mm` : "no record"]);
    rows.push([`Temperature, ${name} (average)`, sea && typeof sea.climate.tmax === "number" ? `${tempWord(sea)}: highs around ${Math.round(sea.climate.tmax)} °C` : "no record"]);
  }
  const worst = bw.worst && RANK[bw.worst.judgement.level] < RANK[bw.level] ? bw.worst : undefined;
  rows.push([`${PREFERENCES.find((p) => p.id === real.activity)!.name}`, `${LEVEL_WORD[bw.level]}${worst ? `; worst day ${shortDate(worst.day)}, ${LEVEL_WORD[worst.judgement.level].toLowerCase()} (${worst.judgement.reasons[0]})` : ""}`]);
  return (
    <dl className={s.weatherFacts}>
      {rows.map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}

function Sources({ real }: { real: RealWeather }) {
  const seasonal = real.bw.days.some((d) => d.horizon === "seasonal");
  const forecastDays = real.bw.days.some((d) => d.horizon !== "seasonal");
  const months = [...new Set(real.bw.days.filter((d) => d.horizon === "seasonal").map((d) => Number(fromDay(d.day).slice(5, 7))))];
  const sea = months.length ? seasonalOf(real.dest, months[0]) : undefined;
  return (
    <p className={s.fine}>
      {forecastDays && <>Forecast fetched {real.fetched ? new Date(real.fetched).toTimeString().slice(0, 5) : "today"}{real.stale ? " (an older copy)" : ""}. </>}
      {seasonal && sea && (
        <>
          Averages, 1991–2020: {sea.rainFrom === "pagasa" && sea.station ? (
            <>
              rainfall and temperature from PAGASA's normals for{" "}
              <a href={sea.station.url} target="_blank" rel="noreferrer">
                {sea.station.station} ({sea.station.period})
              </a>
              {sea.station.note ? `, ${sea.station.note}` : ""}; the rest
            </>
          ) : (
            "everything"
          )}{" "}
          from ERA5 reanalysis, a model of the past rather than a rain gauge. Averages describe a month, never a date, and can't foresee a storm.{" "}
        </>
      )}
      <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">
        Weather data by Open-Meteo.com
      </a>{" "}
      (
      <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">
        CC BY 4.0
      </a>
      , summarised here). No official warnings are checked on this page, so their absence here means nothing:{" "}
      <a href={PAGASA_URL} target="_blank" rel="noreferrer">
        PAGASA
      </a>{" "}
      issues them.
    </p>
  );
}

/** The forecast for one break. Satire, and it says so, with the real weather kept apart from it when there is some. */
export function Advisory({ facts, model, real }: { facts: WeatherFacts; model: ModelId; real?: RealWeather }) {
  const list = conditions(facts);
  const before = Math.min(facts.before, 9);
  const strip = [...Array.from({ length: before }, () => "/"), ...Array.from({ length: Math.min(facts.w.length, 14) }, () => "°"), "~", "/"];
  const hazard = real?.bw.hazard;
  const evidence = real ? [...new Set(real.bw.segments.map((seg) => seg.horizon))].map((h) => HORIZON_WORD[h]).join(", then ") : "";
  const spark = real ? rainSparkline(real.dest) : null;
  return (
    <aside className={s.advisory} aria-label={real ? `Weather for ${real.place}, with a satirical advisory` : "Corporate weather advisory (satire)"}>
      <p className={s.editHead}>
        Corporate weather advisory
        <span className={s.dim}>{real ? ` · ${real.place} · ${evidence}` : " · issued by the Department of Employee Wellbeing and Other Convenient Circumstances"}</span>
      </p>
      {hazard ? (
        <p className={s.hazard} role="note">
          The forecast shows {hazard.what} on {shortDate(hazard.day, true)}. Check{" "}
          <a href={PAGASA_URL} target="_blank" rel="noreferrer">
            PAGASA's official forecasts and warnings
          </a>{" "}
          before you go. Bad weather isn't a work suspension, a holiday or a free leave credit unless someone with the authority says so.
        </p>
      ) : (
        <p className={s.weather} aria-hidden="true">
          {real
            ? real.bw.days.map((d, i) => (
                <span key={d.day} data-level={d.judgement.level} data-horizon={d.horizon} style={{ "--i": i } as CSSProperties}>
                  {skyGlyph(d)}
                </span>
              ))
            : strip.map((c, i) => (
                <span key={i} data-sky={c === "/" ? "work" : c === "°" ? "clear" : "fog"} style={{ "--i": i } as CSSProperties}>
                  {c}
                </span>
              ))}
        </p>
      )}
      {real ? (
        <>
          <Facts real={real} />
          {spark && spark.months.some((m) => m !== null) && (
            <p className={s.spark}>
              <span className={s.dim}>Rain through the year, on average</span>{" "}
              <span aria-hidden="true">{spark.bars}</span>
              <span className="visually-hidden">{spark.months.map((v, i) => `${MONTH_NAMES[i]}: ${v ?? "no record"} mm`).join(", ")}</span>
            </p>
          )}
          {!hazard && (
            <dl className={s.weatherFacts} data-made>
              <div>
                <dt>Corporate visibility</dt>
                <dd>{visibility(facts.w.length)}</dd>
              </div>
            </dl>
          )}
          {!hazard && <p className={s.editBody}>“{real.activity === "bedrot" && RANK[real.bw.level] >= RANK.favorable ? voice(BEDROT_LINES, model, facts.w.start) : voice(SKY_LINES[real.sky], model, facts.w.start)}”</p>}
          <Sources real={real} />
        </>
      ) : (
        <>
          <ul className={s.conditions}>
            {list.map((c) => (
              <li key={c.name}>
                <span className={s.advisorySky} aria-hidden="true">
                  {c.sky}
                </span>
                {c.name}
              </li>
            ))}
          </ul>
          <p className={s.editBody}>{advisoryLine(facts, model)}</p>
          <p className={s.fine}>Satire. Not a weather forecast, not medical advice, not an excuse. The dates above it are real.</p>
        </>
      )}
    </aside>
  );
}

/**
 * The closing punchline: a performance review of the plan, set as a form
 * that takes itself far too seriously. The measured half is the plan's own
 * numbers; the observed half is made up, and says so. It rates the absence,
 * never the person, and copies out without dates or a workplace.
 */
const spentByKind = (by: Partial<Record<Category, number>>) =>
  CATEGORIES.filter((c) => (by[c] ?? 0) > 0)
    .map((c) => `${by[c]} ${CATEGORY[c].short}`)
    .join(" · ") || "none";

/** A weekday of the plan, for Exhibit A: at a desk, on leave, or the office closed. */
export type DeskDay = { day: number; weekday: number; k: "work" | "leave" | "off" };

/** Exhibit A: every weekday of the period, a square each, a week per column. */
function Desk({ days }: { days: DeskDay[] }) {
  if (days.length === 0) return null;
  const empty = days.filter((d) => d.k !== "work").length;
  const leave = days.filter((d) => d.k === "leave").length;
  // the first column starts on its own weekday
  const lead = Math.max(0, days[0].weekday - 1);
  return (
    <figure className={s.desk}>
      <p className={s.formLabel}>Exhibit A · Desk occupancy</p>
      <div className={s.deskGrid} role="img" aria-label={`${days.length} weekdays: at the desk on ${days.length - empty}, on leave on ${leave}, the office closed on ${empty - leave}.`}>
        {Array.from({ length: lead }, (_, i) => (
          <i key={`lead${i}`} data-k="none" />
        ))}
        {days.map((d, i) => (
          <i key={d.day} data-k={d.k} style={{ "--i": i } as CSSProperties} />
        ))}
      </div>
      <figcaption className={s.deskKey}>
        <span data-k="work">at the desk</span>
        <span data-k="leave">on leave</span>
        <span data-k="off">office closed</span>
        <span className={s.deskNote}>Desk empty on {empty} weekdays. Facilities has questions.</span>
      </figcaption>
    </figure>
  );
}

/** A signature, as signed from somewhere with a beach: a palm tree and a wave. */
const Scrawl = () => (
  <svg className={s.scrawl} viewBox="0 0 120 34" aria-hidden="true">
    <path pathLength={1} d="M6 28c10-2 18 1 28-1s18-3 30 0 20 2 30-1M52 27q-2-10 3-18M55 9q-7-4-13 1M55 9q6-5 13-1M55 9q-4 3-5 9M55 9q5 2 7 8" />
  </svg>
);

export function Review({ data, model, depth, period, desk }: { data: ReviewData; model: ModelId; depth: number; period: string; desk?: DeskDay[] }) {
  // the four that say it all, big; the rest small, and never a line that says zero
  const headline: [string, string][] = [
    ["days away", String(data.days)],
    [data.breaks === 1 ? "break" : "breaks", String(data.breaks)],
    ["longest disappearance", data.longest ? `${data.longest}d` : "—"],
    ["days per leave day", data.ratio === null ? "—" : data.ratio.toFixed(1)],
  ];
  const real: [string, string][] = [
    ["Leave credits spent", `${data.credits} of ${data.available}`],
    ...(data.engineered > 0 ? ([["Long weekends engineered", String(data.engineered)]] as [string, string][]) : []),
    ...(data.weeksShort > 0 ? ([["Shortened weeks", `${data.weeksShort}${data.weeksAdded > 0 ? ` (${data.weeksAdded} by leave)` : ""}`]] as [string, string][]) : []),
    ["Longest stretch without a break", `${data.drought} days`],
    ...(data.months > 0 ? ([["Months with a long weekend or better", String(data.months)]] as [string, string][]) : []),
    ["Leave by kind", spentByKind(data.byCategory)],
    ...(data.birthday ? ([["Birthday", "successfully exploited"]] as [string, string][]) : []),
    ...(data.fixed > 0 ? ([["Dates chosen by hand", String(data.fixed)]] as [string, string][]) : []),
    ...(data.preserved > 0 ? ([["Credits still in reserve", String(data.preserved)]] as [string, string][]) : []),
  ].slice(0, depth >= 2 ? undefined : 5) as [string, string][];
  const made = satire(data).slice(0, depth >= 2 ? 8 : 5);
  const comment = remark(data, model);
  const verdict = rating(data);
  return (
    <section className={s.review} aria-label="Annual performance review">
      <div className={s.form}>
        <header className={s.formHead}>
          <p className={s.letterhead}>Human Resources · Department of Mild Disappointment</p>
          <p className={s.formTitle}>Annual Performance Review</p>
          <p className={s.formMeta}>
            <span>Form HR-365</span>
            <span>{period}</span>
            <span>Confidential, apparently</span>
          </p>
        </header>

        <div className={s.formRating}>
          <p className={s.formLabel}>Overall rating</p>
          <ul className={s.ticks} aria-label={`Overall rating: ${verdict}`}>
            {RATINGS_NOT_TICKED.map((r) => (
              <li key={r} aria-hidden="true">
                <i /> {r}
              </li>
            ))}
            <li className={s.ticked}>
              <i aria-hidden="true" /> <span className={s.rating}>{verdict}</span>
              <span className={s.added}>category added for you</span>
            </li>
          </ul>
          <span className={s.stamp} aria-hidden="true">
            {STAMPS[data.strategy]}
          </span>
        </div>

        <dl className={s.reviewFigures}>
          {headline.map(([k, v]) => (
            <div key={k}>
              <dd>{v}</dd>
              <dt>{k}</dt>
            </div>
          ))}
        </dl>

        {desk && <Desk days={desk} />}

        <div className={s.reviewGrid}>
          <div>
            <p className={s.formLabel}>I. Measured</p>
            <dl className={s.metrics}>
              {real.map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
              <div>
                <dt>Reason for absence</dt>
                <dd>
                  <span className={s.redacted} title="Not required. It's leave.">not required</span>
                </dd>
              </div>
            </dl>
          </div>
          <div>
            <p className={s.formLabel}>
              II. Observed <span className={s.dim}>(made up)</span>
            </p>
            <dl className={s.metrics} data-made>
              {made.map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>

        <div className={s.formComment}>
          <p className={s.formLabel}>III. Reviewer's comments</p>
          <p className={s.remark}>“{comment}”</p>
        </div>

        <footer className={s.formSign}>
          <span>
            <Scrawl />
            Employee <span className={s.dim}>signed remotely, location withheld</span>
          </span>
          <span>
            <i aria-hidden="true" />
            Reviewer <span className={s.dim}>CrisGPT, acting head of attendance</span>
          </span>
        </footer>
      </div>
      <p className={s.actions}>
        <CopyAction text={reviewText(data, real, made, comment)}>copy the review</CopyAction>
        <span className={s.dim}>no dates, no workplace, obviously satire</span>
      </p>
    </section>
  );
}
