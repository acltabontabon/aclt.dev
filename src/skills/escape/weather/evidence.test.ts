import { describe, expect, it } from "vitest";
import { todayIn, toDay } from "../../lib/days";
import { FRESH_MS, isFresh, msToManilaMidnight, tierOf, TRUST, type Forecast } from "./forecast";
import { breakWeather, dayView, forecastKnown, planLevels, seasonalLevel } from "./model";
import { judgeRun, SCORE, type DayWeather } from "./suitability";

const TODAY = toDay("2026-12-16");
const AT = Date.UTC(2026, 11, 16, 1, 0);

/** A cool, gently rainy, grey day: what Bed Rot is for. */
const drizzle = (day: number): DayWeather => ({ day, rain: 6, rainHours: 6, tmax: 23, feelsMax: 24, sun: 1, gusts: 18, code: 61 });
const sunny = (day: number): DayWeather => ({ day, rain: 0, rainHours: 0, tmax: 30, feelsMax: 32, sun: 9, gusts: 20, code: 1 });

function forecast(from: number, n: number, make: (day: number) => DayWeather = drizzle, at = AT): Forecast {
  return { key: "16.41,120.60", at, days: Array.from({ length: n }, (_, i) => make(from + i)) };
}

describe("how persuasive a day's evidence is", () => {
  const f = forecast(TODAY, 16);

  it("splits the forecast into days 1–3, the rest of the week and the outlook, exactly at the edges", () => {
    expect(tierOf(TODAY, TODAY, f)).toBe("now");
    expect(tierOf(TODAY + 2, TODAY, f)).toBe("now");
    expect(tierOf(TODAY + 3, TODAY, f)).toBe("week");
    expect(tierOf(TODAY + 6, TODAY, f)).toBe("week");
    expect(tierOf(TODAY + 7, TODAY, f)).toBe("outlook");
    expect(tierOf(TODAY + 15, TODAY, f)).toBe("outlook");
    expect(tierOf(TODAY + 16, TODAY, f)).toBe("seasonal");
    expect(tierOf(TODAY - 1, TODAY, f)).toBe("seasonal");
    expect(TRUST.now).toBeGreaterThan(TRUST.week);
    expect(TRUST.week).toBeGreaterThan(TRUST.outlook);
    expect(TRUST.outlook).toBeGreaterThan(TRUST.seasonal);
  });

  it("only uses the days a forecast actually covers", () => {
    const partial = forecast(TODAY, 4);
    expect(tierOf(TODAY + 3, TODAY, partial)).toBe("week");
    expect(tierOf(TODAY + 4, TODAY, partial)).toBe("seasonal");
    expect(tierOf(TODAY, TODAY, null)).toBe("seasonal");
  });

  it("never lets an average pass for a forecast when the forecast is missing a key figure", () => {
    const holes = forecast(TODAY, 16, (day) => (day === TODAY + 1 ? { day, tmax: 23, code: 3 } : drizzle(day)));
    const v = dayView("baguio", "bedrot", TODAY + 1, TODAY, holes);
    expect(v.tier).toBe("seasonal");
    expect(v.horizon).toBe("seasonal");
    expect(forecastKnown(v)).toBe(false);
    // the figures it did have are still there to be shown
    expect(v.weather?.tmax).toBe(23);
    expect(forecastKnown(dayView("baguio", "bedrot", TODAY + 2, TODAY, holes))).toBe(true);
  });

  it("keeps Excellent for the forecast's first week: the outlook and the averages stop at Favorable", () => {
    expect(dayView("baguio", "bedrot", TODAY + 1, TODAY, f).judgement.level).toBe("excellent");
    expect(dayView("baguio", "bedrot", TODAY + 8, TODAY, f).judgement.level).toBe("favorable");
    for (let m = 1; m <= 12; m++) expect(seasonalLevel("baguio", "bedrot", toDay(`2027-${String(m).padStart(2, "0")}-15`))).not.toBe("excellent");
    expect(SCORE.excellent).toBeGreaterThan(SCORE.favorable);
  });

  it("plans with a fresh forecast where it knows the day and with the averages elsewhere", () => {
    const levels = planLevels("baguio", "beach", TODAY, forecast(TODAY, 16, sunny));
    expect(levels(TODAY + 1)).toBe("excellent");
    expect(levels(TODAY + 30)).toBe(seasonalLevel("baguio", "beach", TODAY + 30));
    // without a forecast (or with a stale one, which the page never passes), only the averages
    expect(planLevels("baguio", "beach", TODAY, null)(TODAY + 1)).toBe(seasonalLevel("baguio", "beach", TODAY + 1));
  });

  it("calls a forecast fresh for three hours and never one from the future", () => {
    const fc = forecast(TODAY, 3);
    expect(isFresh(fc, AT + FRESH_MS - 1)).toBe(true);
    expect(isFresh(fc, AT + FRESH_MS)).toBe(false);
    expect(isFresh(fc, AT - 1)).toBe(false);
    expect(isFresh(null, AT)).toBe(false);
  });
});

describe("a break across horizons", () => {
  it("says how many days the forecast knows and keeps a dangerous day in sight under a fine median", () => {
    const storm = forecast(TODAY, 16, (day) => (day === TODAY + 3 ? { ...sunny(day), code: 95 } : sunny(day)));
    const bw = breakWeather("boracay", "beach", TODAY + 1, TODAY + 5, TODAY, storm);
    expect(["excellent", "favorable"]).toContain(bw.level);
    expect(bw.hazard).toEqual({ day: TODAY + 3, what: "thunderstorms" });
    expect(bw.known).toBe(5);
    expect(judgeRun(bw.days.map((d) => d.judgement.level)).worst).toBe("poor");
  });

  it("labels the part of a break the forecast doesn't reach as averages", () => {
    const bw = breakWeather("boracay", "beach", TODAY + 13, TODAY + 19, TODAY, forecast(TODAY, 16, sunny));
    expect(bw.segments.map((s) => s.horizon)).toEqual(["outlook", "seasonal"]);
    expect(bw.known).toBe(3);
  });
});

describe("Manila's midnight", () => {
  it("turns the day over at 16:00 UTC, whatever the visitor's clock says", () => {
    const before = new Date(Date.UTC(2026, 11, 16, 15, 59));
    const after = new Date(Date.UTC(2026, 11, 16, 16, 0));
    expect(todayIn("Asia/Manila", before)).toBe(TODAY);
    expect(todayIn("Asia/Manila", after)).toBe(TODAY + 1);
    expect(msToManilaMidnight(before.getTime())).toBe(60_000);
    expect(msToManilaMidnight(after.getTime())).toBe(86_400_000);
  });

  it("moves a forecast day from the near week to today's tier when the day turns over", () => {
    const f = forecast(TODAY, 16);
    expect(tierOf(TODAY + 3, TODAY, f)).toBe("week");
    expect(tierOf(TODAY + 3, TODAY + 1, f)).toBe("now");
    // yesterday's forecast day no longer counts at all
    expect(tierOf(TODAY, TODAY + 1, f)).toBe("seasonal");
  });
});

describe("the same weather, different intentions", () => {
  const cool = (day: number): DayWeather => ({ day, rain: 0.4, rainHours: 0.5, tmax: 21, feelsMax: 22, sun: 6, gusts: 22, code: 2 });
  const mild = (day: number): DayWeather => ({ day, rain: 0, rainHours: 0, tmax: 28, feelsMax: 30, sun: 5, gusts: 18, code: 2 });

  it("gives a grey, gently rainy day to Bed Rot and takes it from the beach", () => {
    const v = (activity: "bedrot" | "beach" | "grass" | "mountain") => dayView(undefined, activity, TODAY + 1, TODAY, forecast(TODAY, 3)).judgement.level;
    expect(v("bedrot")).toBe("excellent");
    expect(["unfavorable", "poor"]).toContain(v("beach"));
    expect(["unfavorable", "poor", "mixed"]).toContain(v("grass"));
  });

  it("gives sunshine to the beach, cool dry air to the mountain and a mild day to the grass", () => {
    expect(dayView(undefined, "beach", TODAY + 1, TODAY, forecast(TODAY, 3, sunny)).judgement.level).toBe("excellent");
    expect(dayView(undefined, "bedrot", TODAY + 1, TODAY, forecast(TODAY, 3, sunny)).judgement.level).not.toMatch(/^(excellent|favorable)$/);
    expect(dayView(undefined, "mountain", TODAY + 1, TODAY, forecast(TODAY, 3, cool)).judgement.level).toBe("excellent");
    expect(["excellent", "favorable"]).toContain(dayView(undefined, "grass", TODAY + 1, TODAY, forecast(TODAY, 3, mild)).judgement.level);
  });

  it("reads a grey day from the sky, not from sunshine hours the model reports generously under drizzle", () => {
    // a real Baguio day: drizzle all twelve hours, 1.8 mm, and "10.7 hours of sunshine"
    const real: DayWeather = { day: TODAY + 1, tmax: 21.8, feelsMax: 21.9, rain: 1.8, rainHours: 12, sun: 10.7, gusts: 22.3, code: 51 };
    expect(dayView(undefined, "bedrot", TODAY + 1, TODAY, { key: "x", at: AT, days: [real] }).judgement.level).toBe("excellent");
    const clear: DayWeather = { ...real, code: 0 };
    expect(dayView(undefined, "bedrot", TODAY + 1, TODAY, { key: "x", at: AT, days: [clear] }).judgement.level).toBe("mixed");
  });

  it("never lets downpours, storms or heat pass for cosy", () => {
    const at = (w: DayWeather) => dayView(undefined, "bedrot", TODAY + 1, TODAY, { key: "x", at: AT, days: [w] }).judgement.level;
    expect(at({ ...drizzle(TODAY + 1), rain: 35, rainHours: 12 })).not.toMatch(/^(excellent|favorable)$/);
    expect(at({ ...drizzle(TODAY + 1), code: 95 })).toBe("poor");
    expect(at({ ...drizzle(TODAY + 1), feelsMax: 43 })).toBe("poor");
  });
});
