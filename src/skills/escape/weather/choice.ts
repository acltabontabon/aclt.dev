import { DESTINATIONS } from "./climate";
import { PREFERENCES, type Preference } from "./suitability";

/** What the visitor chose: a place (or none) and what for. Stored; never coordinates. */
export type Where = "none" | "here" | "home" | string;

export interface WeatherChoice {
  where: Where;
  activity: Preference;
  /**
   * For "staying home": the nearest public destination to where the visitor
   * shared their location, remembered so home has weather on later visits.
   * A destination id, never coordinates.
   */
  home?: string;
}

export const NO_WEATHER: WeatherChoice = { where: "none", activity: "none" };

export function cleanWeather(raw: unknown): WeatherChoice {
  if (typeof raw !== "object" || raw === null) return NO_WEATHER;
  const r = raw as Record<string, unknown>;
  const where = r.where === "here" || r.where === "home" || r.where === "none" || DESTINATIONS.some((d) => d.id === r.where) ? (r.where as Where) : "none";
  const activity = PREFERENCES.some((p) => p.id === r.activity) ? (r.activity as Preference) : "none";
  const home = typeof r.home === "string" && DESTINATIONS.some((d) => d.id === r.home) ? r.home : undefined;
  return home ? { where, activity, home } : { where, activity };
}

