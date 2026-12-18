import type { DayWeather } from "./weather/suitability";

/** What the calendar draws in a date's corner (Sky.tsx). */
export type Sky = "storm" | "pour" | "rain" | "heat" | "wind" | "sun";

/** What a forecast day looks like, if it deserves a picture: hazards first, then plain rain. */
export function skyOf(w: DayWeather, hazard: string | undefined): Sky | undefined {
  const code = typeof w.code === "number" ? w.code : null;
  const rain = typeof w.rain === "number" ? w.rain : null;
  if (hazard) {
    if (code !== null && code >= 95) return "storm";
    if (/gusts/.test(hazard)) return "wind";
    if (/feels-like/.test(hazard)) return "heat";
    return "pour";
  }
  // drizzle (51–57), rain (61–67), showers (80–82), or 5 mm and more
  if ((code !== null && ((code >= 51 && code <= 67) || (code >= 80 && code <= 82))) || (rain !== null && rain >= 5)) return "rain";
  return undefined;
}
