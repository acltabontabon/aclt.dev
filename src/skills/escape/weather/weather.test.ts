import { describe, expect, it } from "vitest";
import { dayOf, fromDay, toDay } from "../../lib/days";
import { DESTINATIONS, distanceKm, nearestDestination, PAGASA_SOURCE, seasonalOf } from "./climate";
import { CACHE_KEY, FORECAST_DAYS, forecastUrl, FRESH_MS, horizonOf, keyOf, loadForecast, NEAR_DAYS, parseForecast, readCache, rounded, STALE_MS, type Forecast } from "./forecast";
import { breakWeather, rainSparkline, seasonalLevel, seasonalLevels } from "./model";
import { hazardOf, judgeDay, judgeMonth, judgeRun, type DayWeather } from "./suitability";

/* ------------------------------------------------------------ fixtures */

const TODAY = toDay("2026-12-15");

/** A provider answer for `n` days from `start`, every day the same unless overridden. */
function answer(start: number, n: number, day: Partial<Record<string, number | null>> = {}, overrides: Record<number, Partial<Record<string, number | null>>> = {}) {
  const base = { weather_code: 1, temperature_2m_max: 30, temperature_2m_min: 24, apparent_temperature_max: 32, precipitation_sum: 0, precipitation_hours: 0, precipitation_probability_max: 10, sunshine_duration: 8 * 3600, wind_speed_10m_max: 12, wind_gusts_10m_max: 25, ...day };
  const daily: Record<string, unknown[]> = { time: [] };
  for (const k of Object.keys(base)) daily[k] = [];
  for (let i = 0; i < n; i++) {
    daily.time.push(fromDay(start + i));
    const row = { ...base, ...(overrides[i] ?? {}) };
    for (const [k, v] of Object.entries(row)) daily[k].push(v);
  }
  return { latitude: 16.4, longitude: 120.6, daily };
}

function memoryStorage() {
  const data = new Map<string, string>();
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), data };
}

function fakeFetch(responses: (() => Response | Promise<Response>)[]) {
  const calls: string[] = [];
  const fn = (async (url: string) => {
    calls.push(String(url));
    const next = responses.shift();
    if (!next) throw new TypeError("network down");
    return next();
  }) as unknown as typeof fetch;
  return { fn, calls };
}

const json = (body: unknown, status = 200) => () => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

/* ------------------------------------------------------- suitability */

describe("judging a day", () => {
  const fine: DayWeather = { day: 0, rain: 0, rainHours: 0, tmax: 30, feelsMax: 31, sun: 9, gusts: 20 };

  it("calls a dry, comfortable, sunny, calm day excellent for touching grass and the beach", () => {
    expect(judgeDay(fine, "grass").level).toBe("excellent");
    expect(judgeDay(fine, "beach").level).toBe("excellent");
  });

  it("never rewards dangerous weather, not even for staying in bed", () => {
    for (const a of ["grass", "beach", "mountain", "bedrot"] as const) {
      expect(judgeDay({ ...fine, code: 95 }, a).level).toBe("poor");
      expect(judgeDay({ ...fine, gusts: 75 }, a).level).toBe("poor");
      expect(judgeDay({ ...fine, rain: 80, rainHours: 14 }, a).level).toBe("poor");
      expect(judgeDay({ ...fine, feelsMax: 44 }, a).level).toBe("poor");
    }
    expect(hazardOf({ ...fine, code: 96 })).toBe("thunderstorms");
  });

  it("likes gentle rain for bed rot, and nothing else does", () => {
    const drizzle: DayWeather = { day: 0, rain: 8, rainHours: 6, tmax: 22, feelsMax: 23, sun: 1, gusts: 20 };
    expect(judgeDay(drizzle, "bedrot").level).toBe("excellent");
    expect(["unfavorable", "poor"]).toContain(judgeDay(drizzle, "beach").level);
  });

  it("treats missing data as missing, never as good news", () => {
    expect(judgeDay({ day: 0 }, "grass").level).toBe("unknown");
    expect(judgeDay({ day: 0, rain: 0, rainHours: 0 }, "mountain").level).toBe("unknown");
    expect(judgeMonth(undefined, 30, "grass").level).toBe("unknown");
  });

  it("never reads the hourly chance of rain as the day's chance", () => {
    expect(judgeDay({ ...fine, rainChance: 90 }, "grass").level).toBe(judgeDay(fine, "grass").level);
  });

  it("is less sure of days 8–16, and of averages: they never say excellent", () => {
    expect(judgeDay(fine, "grass", true).level).toBe("favorable");
    const dry = { rain: 10, rainDays: 2, tmax: 30, tmin: 22, feelsMax: 31, sun: 9, gusts: 20 };
    expect(judgeMonth(dry, 31, "grass").level).toBe("favorable");
  });

  it("keeps one terrible day in sight even when the rest of the break is excellent", () => {
    const run = judgeRun(["excellent", "excellent", "excellent", "poor", "excellent"]);
    expect(run.level).toBe("excellent");
    expect(run.worst).toBe("poor");
    expect(judgeRun(["unknown", "unknown", "favorable"]).level).toBe("unknown");
  });
});

/* -------------------------------------------------------- the forecast */

describe("the forecast", () => {
  it("asks for rounded coordinates and nothing about the visitor", () => {
    const url = forecastUrl(rounded({ lat: 16.416389, lon: 120.593061 }, 2));
    expect(url).toContain("latitude=16.42");
    expect(url).toContain("longitude=120.59");
    expect(url).toContain("forecast_days=16");
    expect(url).toContain("timezone=Asia%2FManila");
    expect(url).not.toMatch(/leave|birthday|vacation/i);
    expect(rounded({ lat: 14.5995, lon: 120.9842 }, 1)).toEqual({ lat: 14.6, lon: 121 });
  });

  it("reads a provider answer strictly", () => {
    const f = parseForecast(answer(TODAY, 16), "k", 0)!;
    expect(f.days).toHaveLength(16);
    expect(f.days[0].sun).toBe(8);
    expect(parseForecast({ daily: { time: ["2026-13-01"] } }, "k", 0)).toBeNull();
    expect(parseForecast({ daily: { time: ["2026-12-15", "2026-12-17"] } }, "k", 0)).toBeNull();
    expect(parseForecast({ error: true, reason: "nope" }, "k", 0)).toBeNull();
    const odd = parseForecast(answer(TODAY, 2, { precipitation_sum: "lots" as unknown as number }), "k", 0)!;
    expect(odd.days[0].rain).toBeNull();
  });

  it("tells the near forecast, the extended outlook and history apart", () => {
    const f = parseForecast(answer(TODAY, FORECAST_DAYS), "k", 0)!;
    expect(horizonOf(TODAY, TODAY, f)).toBe("forecast");
    expect(horizonOf(TODAY + NEAR_DAYS - 1, TODAY, f)).toBe("forecast");
    expect(horizonOf(TODAY + NEAR_DAYS, TODAY, f)).toBe("outlook");
    expect(horizonOf(TODAY + FORECAST_DAYS - 1, TODAY, f)).toBe("outlook");
    expect(horizonOf(TODAY + FORECAST_DAYS, TODAY, f)).toBe("seasonal");
    expect(horizonOf(TODAY + 2, TODAY, null)).toBe("seasonal");
  });

  it("uses the cache while it is fresh, then asks again", async () => {
    const storage = memoryStorage();
    const p = { lat: 16.42, lon: 120.59 };
    const first = fakeFetch([json(answer(TODAY, 16))]);
    const a = await loadForecast(p, 1_000, { fetch: first.fn, storage });
    expect(a.forecast?.days).toHaveLength(16);
    expect(first.calls).toHaveLength(1);
    const again = fakeFetch([]);
    const b = await loadForecast(p, 1_000 + FRESH_MS - 1, { fetch: again.fn, storage });
    expect(again.calls).toHaveLength(0);
    expect(b.forecast).not.toBeNull();
    const later = fakeFetch([json(answer(TODAY, 16))]);
    await loadForecast(p, 1_000 + FRESH_MS + 1, { fetch: later.fn, storage });
    expect(later.calls).toHaveLength(1);
  });

  it("shows a stale copy, labelled, only when asking fails, and never one too old", async () => {
    const storage = memoryStorage();
    const p = { lat: 16.42, lon: 120.59 };
    await loadForecast(p, 0, { fetch: fakeFetch([json(answer(TODAY, 16))]).fn, storage });
    const busy = await loadForecast(p, FRESH_MS + 5, { fetch: fakeFetch([json({ error: true, reason: "Too many" }, 429)]).fn, storage });
    expect(busy).toMatchObject({ stale: true, failure: "busy" });
    const tooOld = await loadForecast(p, STALE_MS + 5, { fetch: fakeFetch([]).fn, storage });
    expect(tooOld).toEqual({ forecast: null, failure: "offline" });
  });

  it("handles a refusal, a broken answer and no network", async () => {
    const p = { lat: 9.58, lon: 123.75 };
    expect((await loadForecast(p, 0, { fetch: fakeFetch([json({ error: true }, 500)]).fn })).failure).toBe("unavailable");
    expect((await loadForecast(p, 0, { fetch: fakeFetch([json({ nope: 1 })]).fn })).failure).toBe("malformed");
    expect((await loadForecast(p, 0, { fetch: fakeFetch([() => new Response("<html>", { status: 200 })]).fn })).failure).toBe("malformed");
    expect((await loadForecast(p, 0, { fetch: fakeFetch([]).fn })).failure).toBe("offline");
  });

  it("drops a request a newer destination made pointless", async () => {
    const controller = new AbortController();
    const slow = (async (_url: string, init?: RequestInit) =>
      new Promise((_, reject) => init?.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError"))))) as unknown as typeof fetch;
    const pending = loadForecast({ lat: 1, lon: 2 }, 0, { fetch: slow }, controller.signal);
    controller.abort();
    await expect(pending).rejects.toThrow();
  });

  it("rejects forecasts from the future, empty measurements and requests cancelled before starting", async () => {
    const p = { lat: 16.42, lon: 120.59 };
    const storage = memoryStorage();
    expect(parseForecast({ daily: { time: ["2026-12-15"] } }, "k", 0)).toBeNull();
    await loadForecast(p, 1000, { fetch: fakeFetch([json(answer(TODAY, 16))]).fn, storage });
    const offline = fakeFetch([]);
    expect((await loadForecast(p, 500, { fetch: offline.fn, storage })).forecast).toBeNull();
    await expect(loadForecast(p, 1200, { fetch: offline.fn, storage }, AbortSignal.abort())).rejects.toThrow();
    expect(offline.calls).toHaveLength(1);
  });

  it("survives a corrupted cache", () => {
    const storage = memoryStorage();
    storage.setItem(CACHE_KEY, "{not json");
    expect(readCache(storage)).toEqual([]);
    storage.setItem(CACHE_KEY, JSON.stringify({ entries: [{ key: 1, at: "x" }] }));
    expect(readCache(storage)).toEqual([]);
  });

  it("keys the cache by the rounded point", () => {
    expect(keyOf({ lat: 16.416, lon: 120.593 })).toBe("16.42,120.59");
  });
});

/* -------------------------------------------------- the seasonal record */

describe("the seasonal record", () => {
  it("has a verified place for every destination, and PAGASA only where its station stands for it", () => {
    expect(DESTINATIONS).toHaveLength(14);
    for (const d of DESTINATIONS) {
      expect(d.lat).toBeGreaterThan(4);
      expect(d.lat).toBeLessThan(21.5);
      expect(d.lon).toBeGreaterThan(116);
      expect(d.lon).toBeLessThan(127.5);
      const s = seasonalOf(d.id, 1);
      if (s?.station) {
        // within 20 km and within 200 m of height
        expect(distanceKm(d, s.station)).toBeLessThan(20);
        expect(Math.abs(d.elevation - s.station.elevation)).toBeLessThan(200);
      }
    }
    for (const id of ["tagaytay", "boracay", "elnido", "siargao", "launion", "bacolod"]) expect(seasonalOf(id, 1)?.station).toBeUndefined();
    expect(PAGASA_SOURCE.citation).toMatch(/PAGASA/);
  });

  it("reads Baguio's PAGASA normals: cool, and dry in winter, drenched in August", () => {
    const jan = seasonalOf("baguio", 1)!;
    expect(jan.rainFrom).toBe("pagasa");
    expect(jan.climate.rain).toBe(16.4);
    expect(jan.climate.rainDays).toBe(3);
    expect(jan.climate.tmax).toBe(23.1);
    expect(seasonalOf("baguio", 8)!.climate.rainDays).toBe(25);
  });

  it("judges Baguio's January a fine mountain retreat and its August a poor one", () => {
    const jan = seasonalLevel("baguio", "mountain", dayOf(2027, 1, 15));
    const aug = seasonalLevel("baguio", "mountain", dayOf(2027, 8, 15));
    expect(jan).toBe("favorable");
    expect(["unfavorable", "poor"]).toContain(aug);
  });

  it("says nothing for a place it has no record of", () => {
    expect(seasonalOf("atlantis", 3)).toBeUndefined();
    expect(seasonalLevel(undefined, "grass", TODAY)).toBe("unknown");
  });

  it("only lends a destination's record to a position close to it, and a highland's only very close", () => {
    expect(nearestDestination({ lat: 14.6, lon: 121.0 })?.id).toBe("manila");
    expect(nearestDestination({ lat: 16.3, lon: 120.5 })).toBeUndefined(); // 15 km from Baguio, maybe 1,000 m lower
    expect(nearestDestination({ lat: 13.0, lon: 124.0 })).toBeUndefined();
  });

  it("handles leap years, month edges and year edges the same way", () => {
    const f = seasonalLevels("manila", "grass");
    expect(f(dayOf(2028, 2, 29))).toBe(seasonalLevel("manila", "grass", dayOf(2028, 2, 28)));
    const bw = breakWeather("manila", "grass", dayOf(2027, 12, 30), dayOf(2028, 1, 2), TODAY, null);
    expect(bw.days.map((d) => d.horizon)).toEqual(["seasonal", "seasonal", "seasonal", "seasonal"]);
    expect(bw.segments).toHaveLength(1);
  });

  it("draws a rainfall sparkline of twelve months, wettest month tallest", () => {
    const { bars } = rainSparkline("baguio");
    expect([...bars]).toHaveLength(12);
    expect(bars[7]).toBe("█");
  });
});

describe("a break across the forecast and history", () => {
  it("says which days use the forecast, which the outlook, and which the averages", () => {
    const f = parseForecast(answer(TODAY, 16, {}, { 2: { weather_code: 95 } }), "k", 0) as Forecast;
    const bw = breakWeather("baguio", "grass", TODAY + 5, TODAY + 20, TODAY, f);
    expect(bw.segments.map((s) => s.horizon)).toEqual(["forecast", "outlook", "seasonal"]);
    expect(bw.segments[0]).toMatchObject({ from: TODAY + 5, to: TODAY + 6 });
    expect(bw.segments[2]).toMatchObject({ from: TODAY + 16, to: TODAY + 20 });
    // the thunderstorm on day 2 isn't in this break; one inside is
    expect(bw.hazard).toBeUndefined();
    const stormy = breakWeather("baguio", "grass", TODAY, TODAY + 4, TODAY, f);
    expect(stormy.hazard).toEqual({ day: TODAY + 2, what: "thunderstorms" });
    expect(stormy.worst?.judgement.level).toBe("poor");
  });

  it("judges a near break and a far one on the same seasonal basis for comparing", () => {
    const f = parseForecast(answer(TODAY, 16), "k", 0) as Forecast;
    const near = breakWeather("baguio", "grass", TODAY + 1, TODAY + 3, TODAY, f);
    const far = breakWeather("baguio", "grass", TODAY + 365, TODAY + 367, TODAY, f);
    expect(near.seasonal).toBe(far.seasonal);
  });

  it("is insufficient data, never fine, where there's neither a forecast nor a record", () => {
    expect(breakWeather(undefined, "beach", TODAY + 40, TODAY + 43, TODAY, null).level).toBe("unknown");
  });
});
