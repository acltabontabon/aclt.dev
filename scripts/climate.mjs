#!/usr/bin/env node
/**
 * Builds /escape's historical seasonal outlook: monthly climate summaries per
 * destination, from the Open-Meteo Historical Weather API (ERA5 reanalysis,
 * one consistent model for the whole period, temperatures downscaled to the
 * destination's elevation), 1991–2020, the WMO standard reference period.
 *
 *   node scripts/climate.mjs            # every destination missing from the file
 *   node scripts/climate.mjs baguio     # just these
 *
 * Run by hand, rarely (the normals only change when the reference period
 * does). Never in CI, never on a schedule. Throttled to the free tier: one
 * 30-year request costs about 550 of the 600 calls a minute and 5,000 an
 * hour allow, so it waits a minute between destinations and an hour after
 * nine. Data: Open-Meteo.com (CC BY 4.0), ERA5 by the Copernicus Climate
 * Change Service. The file it writes is derived (averaged) from that data.
 */
import { readFileSync, writeFileSync, existsSync } from "node:fs";

const OUT = new URL("../src/skills/escape/weather/climate.json", import.meta.url);
const DEST = new URL("../src/skills/escape/weather/destinations.json", import.meta.url);
const FROM = "1991-01-01";
const TO = "2020-12-31";
const DAILY = ["precipitation_sum", "precipitation_hours", "temperature_2m_max", "temperature_2m_min", "apparent_temperature_max", "sunshine_duration", "wind_gusts_10m_max"];

const destinations = JSON.parse(readFileSync(DEST, "utf8")).destinations;
const existing = existsSync(OUT) ? JSON.parse(readFileSync(OUT, "utf8")) : { places: {} };
const wanted = process.argv.slice(2);
const todo = destinations.filter((d) => (wanted.length ? wanted.includes(d.id) : !existing.places[d.id]));

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const round = (v, n = 1) => (v === null || !Number.isFinite(v) ? null : Math.round(v * 10 ** n) / 10 ** n);
const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
function quantile(xs, q) {
  const s = [...xs].sort((a, b) => a - b);
  if (!s.length) return null;
  const at = (s.length - 1) * q;
  const lo = Math.floor(at);
  return s[lo] + (s[Math.min(lo + 1, s.length - 1)] - s[lo]) * (at - lo);
}

async function fetchDestination(d) {
  const q = new URLSearchParams({
    latitude: String(d.lat),
    longitude: String(d.lon),
    elevation: String(d.elevation),
    start_date: FROM,
    end_date: TO,
    daily: DAILY.join(","),
    timezone: "Asia/Manila",
    models: "era5",
    wind_speed_unit: "kmh",
  });
  const url = `https://archive-api.open-meteo.com/v1/archive?${q}`;
  for (let attempt = 0; attempt < 4; attempt++) {
    const response = await fetch(url, { headers: { "user-agent": "aclt.dev climate normals (static site build, run by hand)" } });
    if (response.status === 429) {
      console.log(`  rate limited; waiting ${70 * (attempt + 1)}s`);
      await sleep(70_000 * (attempt + 1));
      continue;
    }
    if (!response.ok) throw new Error(`${d.id}: HTTP ${response.status} ${await response.text()}`);
    console.log(`  cost ${response.headers.get("x-ratelimit-cost")}, remaining ${response.headers.get("x-ratelimit-remaining")}`);
    return response.json();
  }
  throw new Error(`${d.id}: still rate limited`);
}

function summarize(json) {
  const { time } = json.daily;
  const col = (name) => json.daily[name];
  // per month of the year: per-year totals and counts, and all the days' values
  const months = Array.from({ length: 12 }, () => ({ years: new Map(), tmax: [], tmin: [], feels: [], sun: [], gusts: [], missing: 0, days: 0 }));
  for (let i = 0; i < time.length; i++) {
    const [y, m] = time[i].split("-").map(Number);
    const mo = months[m - 1];
    mo.days++;
    const rain = col("precipitation_sum")[i];
    if (rain === null) {
      mo.missing++;
      continue;
    }
    const year = mo.years.get(y) ?? { rain: 0, rainDays: 0, heavy: 0, rainHours: 0 };
    year.rain += rain;
    if (rain >= 1) year.rainDays++;
    if (rain >= 50) year.heavy++;
    year.rainHours += col("precipitation_hours")[i] ?? 0;
    mo.years.set(y, year);
    for (const [key, name, scale] of [["tmax", "temperature_2m_max", 1], ["tmin", "temperature_2m_min", 1], ["feels", "apparent_temperature_max", 1], ["sun", "sunshine_duration", 1 / 3600], ["gusts", "wind_gusts_10m_max", 1]]) {
      const v = col(name)[i];
      if (v !== null && Number.isFinite(v)) mo[key].push(v * scale);
    }
  }
  return months.map((mo) => {
    const years = [...mo.years.values()];
    const totals = years.map((y) => y.rain);
    return {
      rain: round(mean(totals), 0),
      rainDays: round(mean(years.map((y) => y.rainDays))),
      heavyDays: round(mean(years.map((y) => y.heavy)), 2),
      tmax: round(mean(mo.tmax)),
      tmin: round(mean(mo.tmin)),
      feelsMax: round(mean(mo.feels)),
      sun: round(mean(mo.sun)),
      gusts: round(mean(mo.gusts), 0),
      rainRange: [round(quantile(totals, 0.1), 0), round(quantile(totals, 0.9), 0)],
      years: years.length,
      missingDays: mo.missing,
    };
  });
}

console.log(`${todo.length} destination(s) to fetch`);
let spent = 0;
let hourStart = Date.now();
for (const [n, d] of todo.entries()) {
  if (spent + 600 > 4800) {
    const wait = Math.max(0, 3_660_000 - (Date.now() - hourStart));
    console.log(`hourly budget: waiting ${Math.round(wait / 60000)} min`);
    await sleep(wait);
    spent = 0;
    hourStart = Date.now();
  }
  if (n > 0) await sleep(65_000);
  console.log(`${d.id} (${d.lat}, ${d.lon}, ${d.elevation} m)`);
  const json = await fetchDestination(d);
  spent += 560;
  existing.places[d.id] = {
    grid: { lat: json.latitude, lon: json.longitude, elevation: json.elevation },
    months: summarize(json),
  };
  existing.source = {
    provider: "Open-Meteo Historical Weather API",
    url: "https://open-meteo.com/en/docs/historical-weather-api",
    model: "ERA5 (Copernicus Climate Change Service), 0.25°, temperatures downscaled to each destination's elevation",
    period: `${FROM.slice(0, 4)}–${TO.slice(0, 4)}`,
    licence: "CC BY 4.0: Weather data by Open-Meteo.com; summarised (monthly means, 10th–90th percentiles) for this site",
    built: new Date().toISOString().slice(0, 10),
  };
  writeFileSync(OUT, JSON.stringify(existing, null, 1) + "\n");
  console.log(`  wrote ${d.id}`);
}
console.log("done");
