import { isPlace, learn, type Level, type Place } from "./places";
import type { Shape } from "./shapes";

/**
 * The finer outlines, one file per parent (areas/<PSGC>.json, written by
 * scripts/sos-shapes.mjs): a region's provinces, a province's cities and
 * municipalities, a Metro Manila city's barangays. Each is a chunk of its
 * own, fetched from this site only once a position or a choice has narrowed
 * things down to its parent, and kept by the offline copy once fetched.
 * Loading one teaches places.ts the names in it.
 */

export interface AreaPlace extends Shape {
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

const FILES = import.meta.glob<Area>("./areas/*.json", { import: "default" });
const LOADED = new Map<string, Promise<Area | null>>();

/** Whether there are outlines under a place (Metro Manila's cities have barangays; elsewhere, towns for now). */
export function hasArea(code: string | undefined): boolean {
  return Boolean(code && FILES[`./areas/${code}.json`]);
}

/** The places of an area as places.ts holds them, parent written down. */
export function placesIn(area: Area): Place[] {
  return area.places.map((p) => ({ code: p.code, name: p.name, short: shortOf(p.name, p.level), level: p.level, parent: area.of }));
}

function shortOf(name: string, level: Level): string {
  // "Pio Del Pilar" stays; a province named like its capital is told apart by level, not by name
  return level === "province" ? name.replace(/\s*\(.*\)$/, "") : name;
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
    pending = FILES[`./areas/${code}.json`]()
      .then((area) => {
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
