import climateRaw from "./climate.json";
import destinationsRaw from "./destinations.json";
import pagasaRaw from "./pagasa.json";
import type { MonthClimate } from "./suitability";

/**
 * The historical seasonal outlook: what each destination's months have been
 * like, on average, 1991–2020. Never a prediction for a date: a month's
 * averages, said as such, at a month's resolution.
 *
 * Two records, each used where it is the better one:
 *   - PAGASA's climatological normals (station observations), for rainfall,
 *     rainy days and temperatures, but only where the station really stands
 *     for the destination (same place, same kind of ground). Tagaytay, Boracay,
 *     El Nido, Siargao, La Union and Bacolod have no such station: the nearest
 *     ones are lower, farther or across water, so they aren't used.
 *   - ERA5 reanalysis via Open-Meteo (scripts/climate.mjs), downscaled to each
 *     destination's elevation, for everything else: feels-like temperature,
 *     sunshine, gusts, year-to-year spread, heavy-rain days, and all of it
 *     where PAGASA has no representative station.
 * Every figure says which record it came from.
 */

export interface Destination {
  id: string;
  name: string;
  place: string;
  lat: number;
  lon: number;
  elevation: number;
  kind: "city" | "highland" | "island" | "coast";
}

export const DESTINATIONS: Destination[] = (destinationsRaw as { destinations: Destination[] }).destinations;
export const DESTINATION_SOURCE = (destinationsRaw as { source: string }).source;

export const destinationOf = (id: string | undefined) => DESTINATIONS.find((d) => d.id === id);

interface Era5Month {
  rain: number | null;
  rainDays: number | null;
  heavyDays: number | null;
  tmax: number | null;
  tmin: number | null;
  feelsMax: number | null;
  sun: number | null;
  gusts: number | null;
  rainRange: [number | null, number | null] | null;
  years: number;
}

interface ClimateFile {
  source?: { provider: string; url: string; model: string; period: string; licence: string; built: string };
  places: Record<string, { grid: { lat: number; lon: number; elevation: number }; months: Era5Month[] }>;
}

interface Station {
  station: string;
  period: string;
  lat: number;
  lon: number;
  elevation: number;
  url: string;
  note?: string;
  rain: number[];
  rainDays: number[];
  tmax: number[];
  tmin: number[];
}

const CLIMATE = climateRaw as unknown as ClimateFile;
const PAGASA = pagasaRaw as unknown as { source: string; citation: string; rainyDay: string; stations: Record<string, Station> };

export const ERA5_SOURCE = CLIMATE.source;
export const PAGASA_SOURCE = { source: PAGASA.source, citation: PAGASA.citation, rainyDay: PAGASA.rainyDay };

export type Record_ = "pagasa" | "era5";

export interface Seasonal {
  climate: MonthClimate & { heavyDays?: number | null };
  /** Which record each part comes from. */
  rainFrom: Record_ | null;
  tempFrom: Record_ | null;
  station?: Station;
}

const ok = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/** A destination's month (1–12), from the best record for each part; undefined when neither has it. */
export function seasonalOf(id: string | undefined, month: number): Seasonal | undefined {
  if (!id) return undefined;
  const era = CLIMATE.places[id]?.months[month - 1];
  const station = PAGASA.stations[id];
  if (!era && !station) return undefined;
  const i = month - 1;
  const fromStation = !!station && ok(station.rain[i]) && ok(station.rainDays[i]);
  const tempStation = !!station && ok(station.tmax[i]);
  const range = era?.rainRange;
  return {
    climate: {
      rain: fromStation ? station!.rain[i] : (era?.rain ?? null),
      rainDays: fromStation ? station!.rainDays[i] : (era?.rainDays ?? null),
      tmax: tempStation ? station!.tmax[i] : (era?.tmax ?? null),
      tmin: tempStation ? station!.tmin[i] : (era?.tmin ?? null),
      feelsMax: era?.feelsMax ?? null,
      sun: era?.sun ?? null,
      gusts: era?.gusts ?? null,
      rainRange: range && ok(range[0]) && ok(range[1]) ? [range[0], range[1]] : null,
      heavyDays: era?.heavyDays ?? null,
    },
    rainFrom: fromStation ? "pagasa" : era && ok(era.rainDays) ? "era5" : null,
    tempFrom: tempStation ? "pagasa" : era && ok(era.tmax) ? "era5" : null,
    station,
  };
}

/** Kilometres between two points, on a sphere. Good enough to say "near". */
export function distanceKm(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLon = (b.lon - a.lon) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * The bundled destination whose record can stand in for a position: only
 * within `limit` km, and never a highland for the lowlands or the other way
 * round (we don't know the visitor's elevation, so a highland is only matched
 * very close to it).
 */
export function nearestDestination(p: { lat: number; lon: number }, limit = 25): Destination | undefined {
  let best: Destination | undefined;
  let bestKm = Infinity;
  for (const d of DESTINATIONS) {
    const km = distanceKm(p, d);
    const max = d.kind === "highland" ? 8 : limit;
    if (km <= max && km < bestKm) {
      best = d;
      bestKm = km;
    }
  }
  return best;
}
