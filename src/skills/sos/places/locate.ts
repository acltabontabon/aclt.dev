import type { Shape } from "./shapes";

/**
 * A position, turned into a place without asking anyone: point-in-polygon
 * against outlines bundled with the page (shapes.ts, loaded only when a
 * visitor asks to use their location). Pure and tested.
 *
 * It never claims more than it knows. The outlines are simplified (Metro
 * Manila's to within a couple of hundred metres, the regions' far more), and
 * a phone's fix has its own error, so anything near a boundary is said to be
 * approximate, with the neighbours it could be.
 */

export interface Fix {
  lat: number;
  lon: number;
  /** Radius in metres, as the device reports it (95% confidence, roughly). */
  accuracy: number;
}

export type Located =
  /** Inside a city or municipality, clear of its edges by more than the error. */
  | { kind: "city"; code: string; sure: true; others: [] }
  /** Probably this city, but the fix or the outline could put it in a neighbour. */
  | { kind: "city"; code: string; sure: false; others: string[] }
  /** In a region outside the cities the directory covers locally. Always approximate. */
  | { kind: "region"; code: string }
  /** Within the country's bounds, but not on any outline (a small island, the sea). */
  | { kind: "country" }
  /** Nowhere near the Philippines. */
  | { kind: "abroad" };

/** How far the simplified city outlines can stray from the real boundary, in metres. */
export const OUTLINE_SLACK = 250;
/** A fix worse than this can't name a city at all. */
export const CITY_LIMIT = 3_000;

/** A box around the whole archipelago, generous on purpose. */
const PH_BOUNDS = { south: 4.2, north: 21.5, west: 116.0, east: 127.2 };

const M_PER_DEG = 111_320;

/** Even–odd test over every ring of a shape (holes included). */
export function inside(shape: Shape, scale: number, lon: number, lat: number): boolean {
  const x = lon * scale;
  const y = lat * scale;
  let hit = false;
  for (const ring of shape.rings) {
    for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
      const xi = ring[i];
      const yi = ring[i + 1];
      const xj = ring[j];
      const yj = ring[j + 1];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
    }
  }
  return hit;
}

/** Distance in metres from a position to the nearest edge of a shape (equirectangular, fine at city scale). */
export function edgeDistance(shape: Shape, scale: number, lon: number, lat: number): number {
  const kx = (Math.cos((lat * Math.PI) / 180) * M_PER_DEG) / scale;
  const ky = M_PER_DEG / scale;
  const px = lon * scale;
  const py = lat * scale;
  let best = Infinity;
  for (const ring of shape.rings) {
    for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
      // segment j→i in metres, relative to the point
      const ax = (ring[j] - px) * kx;
      const ay = (ring[j + 1] - py) * ky;
      const bx = (ring[i] - px) * kx;
      const by = (ring[i + 1] - py) * ky;
      const dx = bx - ax;
      const dy = by - ay;
      const len = dx * dx + dy * dy;
      const t = len === 0 ? 0 : Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len));
      const d = Math.hypot(ax + t * dx, ay + t * dy);
      if (d < best) best = d;
    }
  }
  return best;
}

export function inPhilippines(lat: number, lon: number): boolean {
  return lat >= PH_BOUNDS.south && lat <= PH_BOUNDS.north && lon >= PH_BOUNDS.west && lon <= PH_BOUNDS.east;
}

/** One place among several, as precisely as a fix and the outlines allow. */
export interface Pick {
  code: string;
  /** Inside it, and clear of its edges by more than the fix's error and the outline's slack. */
  sure: boolean;
  /** Every other place the fix could fall in, nearest first. */
  others: string[];
}

function radius(fix: Fix): number {
  return Number.isFinite(fix.accuracy) && fix.accuracy > 0 ? fix.accuracy : CITY_LIMIT;
}

/**
 * Which of `shapes` a fix is in. Inside one and clear of every edge: sure.
 * Inside one but near others, or just outside all of them (the bay, a
 * simplified corner) and within reach of one: not sure, with the others it
 * could be. Out of reach of all: null.
 */
export function pick(fix: Fix, shapes: Shape[], scale: number, slack: number): Pick | null {
  const { lat, lon } = fix;
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  const reach = radius(fix) + slack;
  const home = shapes.find((shape) => inside(shape, scale, lon, lat));
  const near = shapes
    .filter((shape) => shape !== home)
    .map((shape) => ({ code: shape.code, d: edgeDistance(shape, scale, lon, lat) }))
    .filter((n) => n.d <= reach)
    .sort((a, b) => a.d - b.d)
    .map((n) => n.code);
  if (home) {
    const clear = edgeDistance(home, scale, lon, lat);
    return { code: home.code, sure: clear > reach && near.length === 0, others: near };
  }
  return near.length > 0 ? { code: near[0], sure: false, others: near.slice(1) } : null;
}

/** Where a fix is, as precisely as it honestly can be said. */
export function locate(fix: Fix, cities: Shape[], regions: Shape[]): Located {
  const { lat, lon } = fix;
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return { kind: "country" };

  if (radius(fix) <= CITY_LIMIT) {
    const city = pick(fix, cities, 1e4, OUTLINE_SLACK);
    if (city?.sure) return { kind: "city", code: city.code, sure: true, others: [] };
    if (city) return { kind: "city", code: city.code, sure: false, others: city.others };
  }

  const region = regions.find((shape) => inside(shape, 1e3, lon, lat));
  if (region) return { kind: "region", code: region.code };
  if (inPhilippines(lat, lon)) return { kind: "country" };
  return { kind: "abroad" };
}

// --- finer: barangays, provinces, towns ---------------------------------------------

/** The barangay outlines are close to the source (a few metres); the source itself and its age leave a little more. */
export const BARANGAY_SLACK = 40;
/** A fix worse than this can't name a barangay: most in Metro Manila are a few hundred metres across. */
export const BARANGAY_LIMIT = 250;
/** Provinces are drawn coarsely: only ever used to find the right towns' file, never claimed on their own if a town can be. */
export const PROVINCE_SLACK = 1_500;
/** Towns outside Metro Manila are simplified to within a couple of hundred metres. */
export const TOWN_SLACK = 400;

/** An area file's outlines, as locate() reads them. */
export interface Outlines {
  scale: number;
  places: Shape[];
}

export interface Resolution {
  /** The most specific place that can honestly be named, or undefined for nationwide. */
  code: string | undefined;
  sure: boolean;
  /** Places at the same level it could also be. */
  others: string[];
  /** When the city is known but the barangay isn't: the barangays the fix is on the edge of. */
  between: string[];
}

/**
 * Takes a city or region from locate() as far down as the outlines go: a
 * Metro Manila city to its barangay, a region to its province and town.
 * `load` fetches an area file (null if there is none or it can't be had);
 * each step only happens when the one before it gave something to go on.
 */
export async function refine(fix: Fix, located: Located, load: (code: string) => Promise<Outlines | null>): Promise<Resolution> {
  if (located.kind === "city") {
    const city: Resolution = { code: located.code, sure: located.sure, others: located.others, between: [] };
    if (radius(fix) > BARANGAY_LIMIT) return city;
    const area = await load(located.code);
    const bgy = area && pick(fix, area.places, area.scale, BARANGAY_SLACK);
    if (!bgy) return city;
    if (bgy.sure) return { code: bgy.code, sure: true, others: [], between: [] };
    return { ...city, between: [bgy.code, ...bgy.others].slice(0, 3) };
  }
  if (located.kind === "region") {
    const region: Resolution = { code: located.code, sure: false, others: [], between: [] };
    if (radius(fix) > CITY_LIMIT) return region;
    const provinces = await load(located.code);
    const province = provinces && pick(fix, provinces.places, provinces.scale, PROVINCE_SLACK);
    if (!province) return region;
    const towns = await load(province.code);
    const town = towns && pick(fix, towns.places, towns.scale, TOWN_SLACK);
    if (town) return { code: town.code, sure: town.sure, others: town.others, between: [] };
    return { code: province.code, sure: province.sure, others: province.others, between: [] };
  }
  return { code: undefined, sure: false, others: [], between: [] };
}
