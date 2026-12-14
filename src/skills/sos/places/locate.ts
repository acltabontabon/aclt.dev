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

/** Where a fix is, as precisely as it honestly can be said. */
export function locate(fix: Fix, cities: Shape[], regions: Shape[]): Located {
  const { lat, lon } = fix;
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return { kind: "country" };
  const accuracy = Number.isFinite(fix.accuracy) && fix.accuracy > 0 ? fix.accuracy : CITY_LIMIT;
  const reach = accuracy + OUTLINE_SLACK;

  if (accuracy <= CITY_LIMIT) {
    const home = cities.find((shape) => inside(shape, 1e4, lon, lat));
    // every other city the fix could fall in
    const near = cities
      .filter((shape) => shape !== home)
      .map((shape) => ({ code: shape.code, d: edgeDistance(shape, 1e4, lon, lat) }))
      .filter((n) => n.d <= reach)
      .sort((a, b) => a.d - b.d)
      .map((n) => n.code);
    if (home) {
      const clear = edgeDistance(home, 1e4, lon, lat);
      if (clear > reach && near.length === 0) return { kind: "city", code: home.code, sure: true, others: [] };
      return { kind: "city", code: home.code, sure: false, others: near };
    }
    // just outside every outline (the bay, a simplified corner): the nearest, if it's within reach
    if (near.length > 0) return { kind: "city", code: near[0], sure: false, others: near.slice(1) };
  }

  const region = regions.find((shape) => inside(shape, 1e3, lon, lat));
  if (region) return { kind: "region", code: region.code };
  if (inPhilippines(lat, lon)) return { kind: "country" };
  return { kind: "abroad" };
}
