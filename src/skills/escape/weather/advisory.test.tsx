import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { toDay } from "../../lib/days";
import { Advisory } from "../Editorial";
import { parseForecast, type Forecast } from "./forecast";
import { breakWeather, skyOf } from "./model";

const TODAY = toDay("2026-12-15");

function forecast(code: number): Forecast {
  const n = 16;
  const days = Array.from({ length: n }, (_, i) => i);
  const iso = (i: number) => new Date((TODAY + i) * 86_400_000).toISOString().slice(0, 10);
  return parseForecast(
    {
      daily: {
        time: days.map(iso),
        weather_code: days.map((i) => (i === 3 ? code : 1)),
        temperature_2m_max: days.map(() => 24),
        temperature_2m_min: days.map(() => 15),
        apparent_temperature_max: days.map(() => 24),
        precipitation_sum: days.map(() => 0),
        precipitation_hours: days.map(() => 0),
        precipitation_probability_max: days.map(() => 10),
        sunshine_duration: days.map(() => 8 * 3600),
        wind_speed_10m_max: days.map(() => 10),
        wind_gusts_10m_max: days.map(() => 20),
      },
    },
    "k",
    0,
  )!;
}

function render(code: number) {
  const bw = breakWeather("baguio", "mountain", TODAY + 2, TODAY + 5, TODAY, forecast(code));
  const facts = { w: { start: TODAY + 2, end: TODAY + 5, begun: TODAY + 2, length: 4, full: 4, leave: [], holidays: [], tentative: false }, before: 20, holidays: [], birthday: false, soon: 2, monday: false };
  return renderToStaticMarkup(createElement(Advisory, { facts, model: "unhinged", real: { place: "Baguio", activity: "mountain", bw, sky: skyOf(bw, "baguio"), dest: "baguio", fetched: 0 } }));
}

describe("the advisory with real weather", () => {
  it("drops every joke and points to PAGASA when the forecast shows a hazard", () => {
    const html = render(95);
    expect(html).toMatch(/The forecast shows thunderstorms/);
    expect(html).toMatch(/pagasa\.dost\.gov\.ph/);
    expect(html).not.toMatch(/Corporate visibility/);
    expect(html).not.toMatch(/“/);
    expect(html).toMatch(/isn(&#x27;|')t a work suspension/);
  });

  it("keeps the facts and the made-up row apart, and credits its sources, on a fine week", () => {
    const html = render(1);
    expect(html).not.toMatch(/The forecast shows/);
    expect(html).toMatch(/Corporate visibility/);
    expect(html).toMatch(/data-made/);
    expect(html).toMatch(/Weather data by Open-Meteo\.com/);
    expect(html).toMatch(/CC BY 4\.0/);
    expect(html).toMatch(/No official warnings are checked/);
  });
});
