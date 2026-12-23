import { isPlace, learn, type Level, type Place } from "./places";
import type { Shape } from "./shapes";

/**
 * The finer outlines, one file per parent (areas/<PSGC>.json, written by
 * scripts/sos-shapes.mjs): a region's provinces, a province's cities and
 * municipalities, a Metro Manila city's barangays. Load them as one lazy
 * bundle so neither a request URL nor a cache key identifies a chosen or
 * detected place. Places.ts is only taught the names a lookup needs, or all
 * of them once someone searches.
 */

interface AreaPlace extends Shape {
  name: string;
  level: Level;
}

export interface Area {
  /** The parent's PSGC code. */
  of: string;
  level: Level;
  /** Rings are integers: degrees × scale. */
  scale: number;
  psgc: string;
  places: AreaPlace[];
}

const FILES = new Set(Object.keys(import.meta.glob("./areas/*.json")));
const LOADED = new Map<string, Promise<Area | null>>();

/** Whether there are outlines under a place (Metro Manila's cities have barangays; elsewhere, towns for now). */
export function hasArea(code: string | undefined): boolean {
  return Boolean(code && FILES.has(`./areas/${code}.json`));
}

/** The places of an area as places.ts holds them, parent written down. */
export function placesIn(area: Area): Place[] {
  return area.places.map((p) => ({ code: p.code, name: p.name, short: shortOf(p.name, p.level), level: p.level, parent: area.of }));
}

function shortOf(name: string, level: Level): string {
  // "Pio Del Pilar" stays; a province named like its capital is told apart by level, not by name
  return level === "province" ? name.replace(/\s*\(.*\)$/, "") : name;
}

/** Every area file at once, or null when they can't be fetched: what refine() looks through. */
export function loadAtlas(): Promise<Area[] | null> {
  return import("./atlas").then(
    ({ areas }) => Object.values(areas),
    () => null,
  );
}

/** Teaches places.ts every name there is, for a search to find them by. False when they can't be had. */
export async function learnAll(): Promise<boolean> {
  const areas = await loadAtlas();
  for (const area of areas ?? []) learn(placesIn(area).filter(isPlace));
  return areas !== null;
}

/** Teaches places.ts the names a lookup came back with: each place, its neighbours, and the levels above it. */
export async function teach(codes: readonly string[]): Promise<void> {
  const areas = await loadAtlas();
  if (!areas) return;
  for (const code of codes) {
    let wanted: string | undefined = code;
    while (wanted) {
      const area: Area | undefined = areas.find((a) => a.places.some((p) => p.code === wanted));
      if (area) learn(placesIn(area).filter(isPlace));
      wanted = area?.of;
    }
  }
}

/**
 * The outlines under a place, or null when there are none or they can't be
 * fetched (offline before they were kept). Never throws: a missing file only
 * means the place stays as precise as it already was.
 */
export function loadArea(code: string | undefined): Promise<Area | null> {
  if (!code || !hasArea(code)) return Promise.resolve(null);
  let pending = LOADED.get(code);
  if (!pending) {
    pending = import("./atlas")
      .then(({ areas }) => {
        const area = areas[`./areas/${code}.json`];
        learn(placesIn(area).filter(isPlace));
        return area;
      })
      .catch(() => {
        LOADED.delete(code);
        return null;
      });
    LOADED.set(code, pending);
  }
  return pending;
}
