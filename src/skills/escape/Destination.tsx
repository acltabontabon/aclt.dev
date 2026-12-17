import { useId, useRef, type KeyboardEvent } from "react";
import { DESTINATIONS } from "./weather/climate";
import type { Where, WeatherChoice } from "./weather/choice";
import { PREFERENCES } from "./weather/suitability";
import type { ForecastState, HereState } from "./weather/useWeather";
import s from "./escape.module.css";

/**
 * Where someone is disappearing to, and what for: one line, optional. The
 * destination never changes their holidays or their leave: the employment
 * calendar stays theirs, wherever they go.
 */

const HERE_WORDS: Record<HereState["status"], string> = {
  idle: "",
  asking: "Asking your device…",
  found: "",
  denied: "Location access was declined. Pick a place instead: it works just as well.",
  unavailable: "Your device couldn't say where it is. Pick a place instead.",
  timeout: "Your device took too long to answer. Try again, or pick a place.",
  unsupported: "This browser can't share a location. Pick a place instead.",
  abroad: "That's outside the Philippines, and so is my weather record. Pick a place, or ignore the weather.",
};

const FAILURE_WORDS = {
  offline: "offline: the plan works without it",
  busy: "the weather service is busy right now",
  timeout: "the weather service didn't answer in time",
  unavailable: "the weather service is unavailable",
  malformed: "the weather service sent something I couldn't read",
} as const;

export function Destination({
  value,
  onChange,
  here,
  onAsk,
  forecast,
  hasRecord,
}: {
  value: WeatherChoice;
  onChange: (next: WeatherChoice) => void;
  here: HereState;
  onAsk: () => void;
  forecast: ForecastState;
  /** The place has a historical record to plan with. */
  hasRecord: boolean;
}) {
  const id = useId();
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const on = value.where !== "none";
  const choosePlace = (where: Where) => {
    const activity = value.activity === "none" ? (where === "home" ? "bedrot" : "grass") : value.activity;
    // the remembered home goes with "staying home": choosing anything else forgets it
    onChange(where === "home" && value.home ? { where, activity, home: value.home } : { where, activity: where === "none" ? value.activity : activity });
  };
  const onKeyDown = (event: KeyboardEvent, index: number) => {
    if (event.altKey || event.metaKey || event.ctrlKey) return;
    const delta = event.key === "ArrowRight" || event.key === "ArrowDown" ? 1 : event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 0;
    if (!delta) return;
    event.preventDefault();
    const next = (index + delta + PREFERENCES.length) % PREFERENCES.length;
    onChange({ ...value, activity: PREFERENCES[next].id });
    refs.current[next]?.focus();
  };
  const located = (value.where === "here" || value.where === "home") && here.status === "found" ? here : null;
  const rememberedHome = value.where === "home" ? DESTINATIONS.find((d) => d.id === value.home)?.name : undefined;
  return (
    <div className={s.where}>
      <p className={s.whereRow}>
        <label htmlFor={`${id}-w`} className={s.dim}>
          Where are you disappearing to?
        </label>
        <select id={`${id}-w`} className={s.select} value={value.where} onChange={(e) => choosePlace(e.target.value)}>
          <option value="none">Ignore weather</option>
          <option value="here">Use my location</option>
          <option value="home">Staying home</option>
          <optgroup label="Destinations">
            {DESTINATIONS.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </optgroup>
        </select>
        {on && (
          <span role="radiogroup" aria-label="What for" className={s.prefs}>
            {PREFERENCES.map((p, i) => (
              <button
                key={p.id}
                ref={(el) => {
                  refs.current[i] = el;
                }}
                type="button"
                role="radio"
                aria-checked={value.activity === p.id}
                tabIndex={value.activity === p.id ? 0 : -1}
                className={s.mode}
                onClick={() => onChange({ ...value, activity: p.id })}
                onKeyDown={(event) => onKeyDown(event, i)}
              >
                {p.name}
              </button>
            ))}
          </span>
        )}
      </p>
      {on && (
        <p className={s.whereNote} aria-live="polite">
          {(value.where === "here" || value.where === "home") && here.status !== "found" && here.status !== "idle" && <span>{HERE_WORDS[here.status]} </span>}
          {(value.where === "here" || value.where === "home") && (here.status === "idle" || here.status === "denied" || here.status === "timeout" || here.status === "unavailable") && (
            <button type="button" className={s.action} onClick={onAsk}>
              {here.status === "idle" ? (rememberedHome ? "use my location instead" : "share my approximate location") : "try again"}
            </button>
          )}
          {(value.where === "here" || value.where === "home") && !located && !rememberedHome && <span> Open-Meteo receives coordinates rounded to about 11 km for nearby forecasts. </span>}
          {rememberedHome && !located && (
            <span>
              Home: {rememberedHome}'s record and forecast, remembered on this device (a public place, never your position).{" "}
              <button type="button" className={s.action} onClick={() => onChange({ where: value.where, activity: value.activity })}>
                forget it
              </button>{" "}
            </span>
          )}
          {located && (
            <span>
              {value.where === "home" ? "Home: " : ""}
              {located.place}
              {located.near ? `, using ${located.near.name}'s record` : ""}
              <span className={s.dim}>
                {" "}
                · rounded to about 11 km, kept in memory only
                {value.where === "home" ? (located.near ? `; only “${located.near.name}” is remembered for next time` : "; no public record close enough to remember for next time") : ""}
              </span>{" "}
            </span>
          )}
          {value.activity === "none" ? (
            <span className={s.dim}>Weather ignored: the calendar alone decides. </span>
          ) : (
            <span className={s.dim}>
              {PREFERENCES.find((p) => p.id === value.activity)!.plain}.{" "}
              {!hasRecord && (value.where !== "here" && value.where !== "home" ? "" : located ? "No historical record this close, so only the next 16 days can be judged. " : "")}
              {forecast.status === "loading" && "Asking for the forecast… "}
              {forecast.status === "ready" && forecast.stale && `Showing an older forecast: ${FAILURE_WORDS[forecast.failure ?? "offline"]}. `}
              {forecast.status === "failed" && `No forecast: ${FAILURE_WORDS[forecast.failure]}. `}
            </span>
          )}
          <span className={s.dim}>
            {value.activity === "none"
              ? ""
              : "The forecast for the next two weeks, and monthly averages beyond it, break ties between equally good plans (Fair Weather Fugitive plans for them), and the forecast marks a few dates worth taking on the calendar. A newer forecast never moves your dates: it only suggests. "}
            Your holidays stay your employer's.{" "}
            <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">
              Weather data by Open-Meteo.com
            </a>{" "}
            and PAGASA.
          </span>
        </p>
      )}
    </div>
  );
}
