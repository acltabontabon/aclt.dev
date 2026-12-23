import type { Shape } from "./shapes";

/**
 * A position, turned into a place without asking anyone: point-in-polygon
 * against outlines bundled with the page (shapes.ts, loaded only when a
 * visitor asks to use their location). Pure and tested.
 *
 * It never claims more than it knows. The outlines are simplified (Metro
 * Manila's cities, traced from their barangays, to within some tens of
 * metres; the regions' far more), and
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
const OUTLINE_SLACK = 250;
/** A fix worse than this can't name a city at all. */
export const CITY_LIMIT = 3_000;

/** Boxes around the whole archipelago, generous on purpose: the main one, and the Kalayaan islands west of Palawan. */
const PH_BOUNDS = [
  { south: 4.2, north: 21.5, west: 116.0, east: 127.2 },
  { south: 7.5, north: 12.5, west: 113.0, east: 116.0 },
];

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

function inPhilippines(lat: number, lon: number): boolean {
  return PH_BOUNDS.some((b) => lat >= b.south && lat <= b.north && lon >= b.west && lon <= b.east);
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

// --- finer: barangays and towns ------------------------------------------------------

/** How far a barangay's outline can be from the real boundary: a few metres when it was drawn, and a little for its age. */
const BARANGAY_SLACK = 40;
/** A fix worse than this can't name a barangay: most in Metro Manila are a few hundred metres across. */
export const BARANGAY_LIMIT = 250;
/**
 * The same for a town outside Metro Manila. Those are drawn with a dozen
 * points each: usually within a few hundred metres, but not always (Obando's
 * outline is three kilometres from its town hall), so no town is certain
 * with another this close.
 */
const TOWN_SLACK = 3_000;

/** An area file's outlines, as refine() reads them. */
export interface Outlines {
  /** The place these are in: a barangay's city, a town's province. */
  of: string;
  level: string;
  scale: number;
  places: Shape[];
}

export interface Resolution {
  /** The most specific place that can honestly be named, or undefined for nationwide. */
  code: string | undefined;
  sure: boolean;
  /** Cities or towns it could also be. */
  others: string[];
  /** When the barangay isn't certain: the ones the fix is on the edge of. */
  between: string[];
}

/** An outline a fix is in, or could be in. */
interface Hit {
  code: string;
  /** What it is in: a barangay's city, a town's province. */
  of: string;
  within: boolean;
  /** To its nearest edge, in metres. */
  edge: number;
}

/** Whether a position is inside a shape's box, or within `reach` metres of it: most shapes stop here. */
function nearBox(shape: Shape, scale: number, lon: number, lat: number, reach: number): boolean {
  const dy = (reach / M_PER_DEG) * scale;
  const dx = dy / Math.cos((lat * Math.PI) / 180);
  let [w, e, s, n] = [Infinity, -Infinity, Infinity, -Infinity];
  for (const ring of shape.rings)
    for (let i = 0; i < ring.length; i += 2) {
      if (ring[i] < w) w = ring[i];
      if (ring[i] > e) e = ring[i];
      if (ring[i + 1] < s) s = ring[i + 1];
      if (ring[i + 1] > n) n = ring[i + 1];
    }
  const [px, py] = [lon * scale, lat * scale];
  return px >= w - dx && px <= e + dx && py >= s - dy && py <= n + dy;
}

/** Every outline of a level that the position is in or within `reach` metres of: the one it is deepest inside first, then the nearest. */
function within(areas: readonly Outlines[], level: string, lat: number, lon: number, reach: number): Hit[] {
  const hits: Hit[] = [];
  for (const area of areas) {
    if (area.level !== level) continue;
    for (const shape of area.places) {
      if (!nearBox(shape, area.scale, lon, lat, reach)) continue;
      const hit = { code: shape.code, of: area.of, within: inside(shape, area.scale, lon, lat), edge: edgeDistance(shape, area.scale, lon, lat) };
      if (hit.within || hit.edge <= reach) hits.push(hit);
    }
  }
  return hits.sort((a, b) => Number(b.within) - Number(a.within) || (a.within ? b.edge - a.edge : a.edge - b.edge));
}

const AROUND = Array.from({ length: 8 }, (_, i) => [Math.cos((i * Math.PI) / 4), Math.sin((i * Math.PI) / 4)]);

/**
 * The same fix against every barangay and town outline there is, whatever
 * the coarse outlines said first: a border is where the wrong city does the
 * most harm, and only the finer outlines know it. Every one is looked at
 * because none can be ruled out by a coarser one; it takes a few
 * milliseconds.
 *
 * Metro Manila's barangays are drawn well, so being inside one settles the
 * city unless a neighbour is within reach. Everywhere else the outlines are
 * rough: the town is named, but only called certain with no other near it,
 * and a position in none of them gets the province its neighbours share.
 *
 * `atlas` gives every area file (null when they can't be had: then the
 * coarse answer stands).
 */
export async function refine(fix: Fix, located: Located, atlas: () => Promise<readonly Outlines[] | null>): Promise<Resolution> {
  const coarse: Resolution =
    located.kind === "city"
      ? { code: located.code, sure: located.sure, others: located.others, between: [] }
      : { code: located.kind === "region" ? located.code : undefined, sure: false, others: [], between: [] };
  const { lat, lon } = fix;
  const error = radius(fix);
  if (located.kind === "abroad" || error > CITY_LIMIT || !Number.isFinite(lat) || !Number.isFinite(lon)) return coarse;
  const areas = await atlas();
  if (!areas) return coarse;

  const reach = error + BARANGAY_SLACK;
  const barangays = within(areas, "barangay", lat, lon, reach);
  // a neighbouring province is only possible where Metro Manila ends: when something within reach is in none of its barangays
  const [dy, dx] = [reach / M_PER_DEG, reach / M_PER_DEG / Math.cos((lat * Math.PI) / 180)];
  const edge = !barangays[0]?.within || AROUND.some(([x, y]) => !within(areas, "barangay", lat + y * dy, lon + x * dx, 0)[0]?.within);
  const towns = edge ? within(areas, "city", lat, lon, error + TOWN_SLACK) : [];

  const home = barangays[0];
  if (home) {
    const cities = [...new Set([...barangays.map((b) => b.of), ...towns.map((t) => t.code)])];
    const fine = error <= BARANGAY_LIMIT;
    const sure = home.within && cities.length === 1;
    if (sure && fine && barangays.length === 1) return { code: home.code, sure: true, others: [], between: [] };
    return { code: home.of, sure, others: cities.slice(1, 4), between: fine && barangays.length > 1 ? barangays.slice(0, 3).map((b) => b.code) : [] };
  }

  const [town, ...rest] = towns;
  if (!town) return coarse;
  if (town.within) return { code: town.code, sure: rest.length === 0, others: rest.slice(0, 3).map((t) => t.code), between: [] };
  // in none of them: what the nearest ones share, with their names to choose from
  const provinces = new Set(towns.map((t) => t.of));
  const shared = provinces.size === 1 ? town.of : located.kind === "region" ? located.code : town.code;
  return { code: shared, sure: false, others: towns.filter((t) => t.code !== shared).slice(0, 3).map((t) => t.code), between: [] };
}
