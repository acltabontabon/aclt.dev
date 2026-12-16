import { toDay, isISODate } from "../../lib/days";
import { FORECAST_URL } from "../endpoints";
import type { DayWeather } from "./suitability";

/**
 * The forecast, asked for only when it's needed: a place is known (a
 * destination, a shared location, or the nearest record remembered for
 * "staying home") and a weather preference is on. One request per place
 * covers every break and every candidate date (the whole 16 days at once),
 * so nothing on the page causes requests of its own.
 *
 * What is sent: a latitude and longitude rounded to the destination (two
 * decimals, about a kilometre) or, for "my location", to one decimal (about
 * 11 km), and the list of variables. Nothing else: no leave, no birthday, no
 * employer, no cookies, no referrer.
 *
 * Kept on this device (act.escape.weather): only public destinations’ forecasts,
 * for three hours, so a refresh doesn't ask again. A stale copy (up to 12
 * hours) is shown, labelled, only when the service can't be reached.
 */

export const FORECAST_DAYS = 16;
/** Days 0–6 are the forecast; 7–15 the extended outlook, less certain. */
export const NEAR_DAYS = 7;
export const FRESH_MS = 3 * 3_600_000;
export const STALE_MS = 12 * 3_600_000;
const TIMEOUT_MS = 9_000;
export const CACHE_KEY = "act.escape.weather";
const MAX_ENTRIES = 4;

const DAILY = [
  "weather_code",
  "temperature_2m_max",
  "temperature_2m_min",
  "apparent_temperature_max",
  "precipitation_sum",
  "precipitation_hours",
  "precipitation_probability_max",
  "sunshine_duration",
  "wind_speed_10m_max",
  "wind_gusts_10m_max",
] as const;

export interface Point {
  lat: number;
  lon: number;
}

/** The point as it is sent and cached: never finer than `decimals`. */
export function rounded(point: Point, decimals: number): Point {
  const f = 10 ** decimals;
  return { lat: Math.round(point.lat * f) / f, lon: Math.round(point.lon * f) / f };
}

export const keyOf = (p: Point) => `${p.lat.toFixed(2)},${p.lon.toFixed(2)}`;

export function forecastUrl(p: Point): string {
  const q = new URLSearchParams({
    latitude: String(p.lat),
    longitude: String(p.lon),
    daily: DAILY.join(","),
    timezone: "Asia/Manila",
    forecast_days: String(FORECAST_DAYS),
    wind_speed_unit: "kmh",
  });
  return `${FORECAST_URL}?${q}`;
}

export interface Forecast {
  key: string;
  /** When it was fetched, epoch ms. */
  at: number;
  days: DayWeather[];
}

export type Failure = "offline" | "busy" | "timeout" | "unavailable" | "malformed";

const finite = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** A provider's answer, strictly read. Anything unexpected is `null`, never a guess. */
export function parseForecast(raw: unknown, key: string, at: number): Forecast | null {
  if (typeof raw !== "object" || raw === null) return null;
  const daily = (raw as { daily?: unknown }).daily;
  if (typeof daily !== "object" || daily === null) return null;
  const d = daily as Record<string, unknown>;
  const time = d.time;
  if (!Array.isArray(time) || time.length === 0 || time.length > FORECAST_DAYS || !time.every((t) => typeof t === "string" && isISODate(t))) return null;
  const col = (name: string) => {
    const values = d[name];
    return Array.isArray(values) && values.length === time.length ? values : null;
  };
  const get = (name: string, i: number, scale = 1) => {
    const values = col(name);
    const v = values ? finite(values[i]) : null;
    return v === null ? null : v * scale;
  };
  const days: DayWeather[] = (time as string[]).map((t, i) => ({
    day: toDay(t),
    code: get("weather_code", i),
    tmax: get("temperature_2m_max", i),
    tmin: get("temperature_2m_min", i),
    feelsMax: get("apparent_temperature_max", i),
    rain: get("precipitation_sum", i),
    rainHours: get("precipitation_hours", i),
    rainChance: get("precipitation_probability_max", i),
    sun: get("sunshine_duration", i, 1 / 3600),
    wind: get("wind_speed_10m_max", i),
    gusts: get("wind_gusts_10m_max", i),
  }));
  if (days.every((d) => d.rain === null && d.tmax === null && d.code === null)) return null;
  for (let i = 1; i < days.length; i++) if (days[i].day !== days[i - 1].day + 1) return null;
  return { key, at, days };
}

interface Cache {
  version: 2;
  entries: Forecast[];
}

export function readCache(storage: Pick<Storage, "getItem"> | undefined): Forecast[] {
  try {
    const raw = storage?.getItem(CACHE_KEY);
    if (!raw || raw.length > 65_536) return [];
    const parsed = JSON.parse(raw) as Cache;
    if (parsed?.version !== 2 || !Array.isArray(parsed.entries)) return [];
    return parsed.entries.slice(0, MAX_ENTRIES)
      .filter((e) => typeof e?.key === "string" && Number.isFinite(e.at) && Array.isArray(e.days) && e.days.length <= FORECAST_DAYS)
      .map((e) => parseForecast({ daily: toDaily(e.days) }, e.key, e.at))
      .filter((e): e is Forecast => e !== null);
  } catch {
    return [];
  }
}

/** Back into the provider's shape, so the cache goes through the same strict reading. */
function toDaily(days: DayWeather[]) {
  const iso = (day: number) => new Date(day * 86_400_000).toISOString().slice(0, 10);
  return {
    time: days.map((d) => iso(d.day)),
    weather_code: days.map((d) => d.code ?? null),
    temperature_2m_max: days.map((d) => d.tmax ?? null),
    temperature_2m_min: days.map((d) => d.tmin ?? null),
    apparent_temperature_max: days.map((d) => d.feelsMax ?? null),
    precipitation_sum: days.map((d) => d.rain ?? null),
    precipitation_hours: days.map((d) => d.rainHours ?? null),
    precipitation_probability_max: days.map((d) => d.rainChance ?? null),
    sunshine_duration: days.map((d) => (d.sun == null ? null : d.sun * 3600)),
    wind_speed_10m_max: days.map((d) => d.wind ?? null),
    wind_gusts_10m_max: days.map((d) => d.gusts ?? null),
  };
}

export function writeCache(storage: Pick<Storage, "setItem"> | undefined, entry: Forecast, existing: Forecast[]): void {
  try {
    const entries = [entry, ...existing.filter((e) => e.key !== entry.key && e.at <= entry.at && entry.at - e.at < STALE_MS)].slice(0, MAX_ENTRIES);
    storage?.setItem(CACHE_KEY, JSON.stringify({ version: 2, entries } satisfies Cache));
  } catch {
    // full or blocked storage: the forecast still shows, it just isn't kept
  }
}

export type Loaded = { forecast: Forecast; stale: boolean; failure?: Failure } | { forecast: null; failure: Failure };

/**
 * The forecast for a point: from the cache while it's fresh, else asked for;
 * a stale copy only when asking fails. `signal` cancels a request a newer
 * destination has made pointless.
 */
export async function loadForecast(
  point: Point,
  now: number,
  deps: { fetch: typeof fetch; storage?: Pick<Storage, "getItem" | "setItem"> },
  signal?: AbortSignal,
): Promise<Loaded> {
  signal?.throwIfAborted();
  const key = keyOf(point);
  const cached = readCache(deps.storage);
  const hit = cached.find((e) => e.key === key && e.at <= now);
  if (hit && now - hit.at < FRESH_MS) return { forecast: hit, stale: false };
  const fallback = (failure: Failure): Loaded => (hit && now - hit.at < STALE_MS ? { forecast: hit, stale: true, failure } : { forecast: null, failure });
  const timeout = new AbortController();
  const timer = setTimeout(() => timeout.abort(), TIMEOUT_MS);
  const abort = () => timeout.abort();
  signal?.addEventListener("abort", abort, { once: true });
  try {
    const response = await deps.fetch(forecastUrl(point), { signal: timeout.signal, redirect: "error", credentials: "omit", referrerPolicy: "no-referrer", cache: "no-store" });
    if (response.status === 429) return fallback("busy");
    if (!response.ok) return fallback("unavailable");
    const forecast = parseForecast(await response.json(), key, now);
    if (!forecast) return fallback("malformed");
    timeout.signal.throwIfAborted();
    writeCache(deps.storage, forecast, readCache(deps.storage));
    return { forecast, stale: false };
  } catch (error) {
    if (signal?.aborted) throw error;
    if (timeout.signal.aborted) return fallback("timeout");
    return fallback(error instanceof SyntaxError ? "malformed" : "offline");
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", abort);
  }
}

export type Horizon = "forecast" | "outlook" | "seasonal";

/**
 * How persuasive a day's evidence is: the first three days of a fresh
 * forecast (now), the rest of its first week (week), its second week, the
 * extended outlook (outlook), or the historical record (seasonal). Day 1 is
 * today, so "days 1–3" are offsets 0–2.
 */
export type Tier = "now" | "week" | "outlook" | "seasonal";

/** For ranking: the more persuasive the evidence, the higher. */
export const TRUST: Record<Tier, number> = { now: 3, week: 2, outlook: 1, seasonal: 0 };

export const TIER_WORD: Record<Tier, string> = { now: "3-day forecast", week: "7-day forecast", outlook: "extended outlook, less certain", seasonal: "historical average" };

/** A forecast still fresh enough to plan with and to recommend from: never a stale copy. */
export const isFresh = (forecast: Forecast | null | undefined, now: number): forecast is Forecast => !!forecast && forecast.at <= now && now - forecast.at < FRESH_MS;

/** Which kind of evidence a day gets: the forecast's first week, its second, or the historical record. */
export function horizonOf(day: number, today: number, forecast: Forecast | null): Horizon {
  const offset = day - today;
  const covered = !!forecast && forecast.days.some((d) => d.day === day);
  if (!covered || offset < 0) return "seasonal";
  return offset < NEAR_DAYS ? "forecast" : offset < FORECAST_DAYS ? "outlook" : "seasonal";
}

/** The tier of a day's evidence, from the same coverage as `horizonOf`. */
export function tierOf(day: number, today: number, forecast: Forecast | null): Tier {
  const h = horizonOf(day, today, forecast);
  if (h === "seasonal") return "seasonal";
  if (h === "outlook") return "outlook";
  return day - today < 3 ? "now" : "week";
}

/** Milliseconds until the next midnight in Manila (UTC+8 all year, no daylight saving): when "today" turns over. */
export function msToManilaMidnight(now: number): number {
  const day = 86_400_000;
  return day - ((now + 8 * 3_600_000) % day);
}
