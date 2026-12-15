import type { CSSProperties } from "react";
import type { ModelId } from "@/terminal/types";
import { fromDay, MONTH_NAMES, shortDate } from "../lib/days";
import { advisoryLine, BEDROT_LINES, conditions, rating, remark, RESPAWN, satire, SKY_LINES, visibility, voice, type WeatherFacts } from "./flavor";
import { seasonalOf } from "./weather/climate";
import { rainSparkline, rainWord, skyGlyph, tempWord, type BreakWeather, type SkyKind } from "./weather/model";
import { LEVEL_WORD, PREFERENCES, RANK, type Activity } from "./weather/suitability";
import { BIRTHDAY_POLICIES, type BirthdayConfig } from "./leave";
import type { Review as ReviewData } from "./review";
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
                <span className={s.sky} aria-hidden="true">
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

/** The closing punchline: real numbers first, then the made-up ones, clearly labelled. */
export function Review({ data, model, depth }: { data: ReviewData; model: ModelId; depth: number }) {
  const real: [string, string][] = [
    ["Leave credits spent", `${data.credits} of ${data.available}`],
    ["Days away", `${data.days} in ${data.breaks} break${data.breaks === 1 ? "" : "s"}`],
    ["Longest disappearance", data.longest ? `${data.longest} days` : "none"],
    ["Days per credit", data.ratio === null ? "no credits spent" : data.ratio.toFixed(1)],
    ["Long weekends engineered", String(data.engineered)],
    ["Shortened weeks", `${data.weeksShort}${data.weeksAdded > 0 ? ` (${data.weeksAdded} made with leave)` : ""}`],
    ["Longest stretch without a break", `${data.drought} days`],
    ["Months with a long weekend or better", String(data.months)],
    ...(data.birthday ? ([["Birthday", "successfully exploited"]] as [string, string][]) : []),
    ...(data.conditional > 0 ? ([["Conditional leave", `${data.conditional} untouched, as it should be`]] as [string, string][]) : []),
    ...(data.preserved > 0 ? ([["Credits preserved", String(data.preserved)]] as [string, string][]) : []),
  ];
  const made = satire(data).slice(0, depth >= 2 ? 8 : 4);
  return (
    <section className={s.review} aria-label="Annual performance review">
      <p className={s.sectionHead}>
        <span>annual performance review</span>
        <span className={s.dim}>written by an AI that misunderstood the assignment</span>
      </p>
      <p className={s.rating}>
        <span className={s.dim}>Overall rating</span> {rating(data)}
      </p>
      <div className={s.reviewGrid}>
        <dl className={s.metrics}>
          {real.slice(0, depth >= 2 ? real.length : 7).map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
        <div>
          <dl className={s.metrics} data-made>
            {made.map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
          <p className={s.fine}>This column is made up. The other one isn't.</p>
        </div>
      </div>
      <p className={s.remark}>“{remark(data, model)}”</p>
    </section>
  );
}
