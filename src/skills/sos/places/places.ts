/**
 * The places /sos knows, keyed by their Philippine Standard Geographic Code
 * (PSA, 10 digits). The hierarchy is the PSGC's own: country → region →
 * province → city or municipality → barangay. A contact's coverage is one of
 * these codes, so adding a province or a barangay is data, never a change to
 * how contacts are matched.
 *
 * Two kinds of place: the ones here, always known (regions, Metro Manila's
 * cities, and any place a registry file names: its `places`), and the ones
 * learned from the outlines in areas/ once a position or a choice has
 * narrowed things down (a province's towns, a city's barangays). A place's
 * parent is always written down, never worked out from its code: Manila's
 * barangays are coded under its districts (1380613001 under Port Area,
 * 1380613000), a level /sos skips.
 */

export type Level = "country" | "region" | "province" | "city" | "municipality" | "barangay";

export interface Place {
  code: string;
  name: string;
  /** How it's said in a sentence: "Makati", "Metro Manila". */
  short: string;
  level: Level;
  parent?: string;
}

/** The whole country: not a PSGC code, the root of the tree. */
export const PH = "PH";
export const NCR = "1300000000";

export const PLACES: Place[] = [
  { code: PH, name: "Philippines", short: "the Philippines", level: "country" },

  // Regions, PSGC 3Q 2026
  { code: "0100000000", name: "Region I (Ilocos Region)", short: "Ilocos Region", level: "region", parent: PH },
  { code: "0200000000", name: "Region II (Cagayan Valley)", short: "Cagayan Valley", level: "region", parent: PH },
  { code: "0300000000", name: "Region III (Central Luzon)", short: "Central Luzon", level: "region", parent: PH },
  { code: "0400000000", name: "Region IV-A (CALABARZON)", short: "CALABARZON", level: "region", parent: PH },
  { code: "0500000000", name: "Region V (Bicol Region)", short: "Bicol Region", level: "region", parent: PH },
  { code: "0600000000", name: "Region VI (Western Visayas)", short: "Western Visayas", level: "region", parent: PH },
  { code: "0700000000", name: "Region VII (Central Visayas)", short: "Central Visayas", level: "region", parent: PH },
  { code: "0800000000", name: "Region VIII (Eastern Visayas)", short: "Eastern Visayas", level: "region", parent: PH },
  { code: "0900000000", name: "Region IX (Zamboanga Peninsula)", short: "Zamboanga Peninsula", level: "region", parent: PH },
  { code: "1000000000", name: "Region X (Northern Mindanao)", short: "Northern Mindanao", level: "region", parent: PH },
  { code: "1100000000", name: "Region XI (Davao Region)", short: "Davao Region", level: "region", parent: PH },
  { code: "1200000000", name: "Region XII (SOCCSKSARGEN)", short: "SOCCSKSARGEN", level: "region", parent: PH },
  { code: NCR, name: "National Capital Region (Metro Manila)", short: "Metro Manila", level: "region", parent: PH },
  { code: "1400000000", name: "Cordillera Administrative Region (CAR)", short: "the Cordillera", level: "region", parent: PH },
  { code: "1600000000", name: "Region XIII (Caraga)", short: "Caraga", level: "region", parent: PH },
  { code: "1700000000", name: "MIMAROPA Region", short: "MIMAROPA", level: "region", parent: PH },
  { code: "1800000000", name: "Negros Island Region (NIR)", short: "Negros Island Region", level: "region", parent: PH },
  { code: "1900000000", name: "Bangsamoro Autonomous Region in Muslim Mindanao (BARMM)", short: "BARMM", level: "region", parent: PH },

  // Metro Manila: 16 cities and 1 municipality. (Its four districts are a
  // PSGC level too; nothing here is organised by district, so they're skipped.)
  { code: "1380100000", name: "City of Caloocan", short: "Caloocan", level: "city", parent: NCR },
  { code: "1380200000", name: "City of Las Piñas", short: "Las Piñas", level: "city", parent: NCR },
  { code: "1380300000", name: "City of Makati", short: "Makati", level: "city", parent: NCR },
  { code: "1380400000", name: "City of Malabon", short: "Malabon", level: "city", parent: NCR },
  { code: "1380500000", name: "City of Mandaluyong", short: "Mandaluyong", level: "city", parent: NCR },
  { code: "1380600000", name: "City of Manila", short: "Manila", level: "city", parent: NCR },
  { code: "1380700000", name: "City of Marikina", short: "Marikina", level: "city", parent: NCR },
  { code: "1380800000", name: "City of Muntinlupa", short: "Muntinlupa", level: "city", parent: NCR },
  { code: "1380900000", name: "City of Navotas", short: "Navotas", level: "city", parent: NCR },
  { code: "1381000000", name: "City of Parañaque", short: "Parañaque", level: "city", parent: NCR },
  { code: "1381100000", name: "Pasay City", short: "Pasay", level: "city", parent: NCR },
  { code: "1381200000", name: "City of Pasig", short: "Pasig", level: "city", parent: NCR },
  { code: "1381300000", name: "Quezon City", short: "Quezon City", level: "city", parent: NCR },
  { code: "1381400000", name: "City of San Juan", short: "San Juan", level: "city", parent: NCR },
  { code: "1381500000", name: "City of Taguig", short: "Taguig", level: "city", parent: NCR },
  { code: "1381600000", name: "City of Valenzuela", short: "Valenzuela", level: "city", parent: NCR },
  { code: "1381701000", name: "Municipality of Pateros", short: "Pateros", level: "municipality", parent: NCR },
];

const BY_CODE = new Map(PLACES.map((place) => [place.code, place]));
/** Places learned in this page's life: from area files, a registry file's `places`, a remembered choice. */
const LEARNED = new Map<string, Place>();

export function placeOf(code: string | undefined): Place | undefined {
  return code ? (BY_CODE.get(code) ?? LEARNED.get(code)) : undefined;
}

const PSGC = /^\d{10}$/;
const LEVELS: Level[] = ["region", "province", "city", "municipality", "barangay"];

/** One of the places always known (not learned from an area file). */
export function isFixed(code: string | undefined): boolean {
  return Boolean(code && BY_CODE.has(code));
}

/** Whether something read from storage or a file is a place that can be learned. */
export function isPlace(value: unknown): value is Place {
  if (!value || typeof value !== "object") return false;
  const p = value as Place;
  return (
    typeof p.code === "string" &&
    PSGC.test(p.code) &&
    typeof p.name === "string" &&
    p.name.length > 0 &&
    p.name.length < 120 &&
    typeof p.short === "string" &&
    LEVELS.includes(p.level) &&
    typeof p.parent === "string" &&
    (p.parent === PH || PSGC.test(p.parent))
  );
}

/**
 * Makes places known, so contacts can apply to them and sentences can name
 * them. The fixed list always wins: a learned place never renames a city.
 * Only ever called in the browser after the page is live, or by a registry
 * file at import, so the prerendered page and its first render agree.
 */
export function learn(places: Place[]): void {
  for (const place of places) if (isPlace(place) && !BY_CODE.has(place.code)) LEARNED.set(place.code, place);
}

/** "Brgy. Bel-Air", "Barangay 649", "Makati": how a place is said on its own. */
export function label(code: string | undefined): string {
  const place = placeOf(code);
  if (!place) return code === PH || !code ? "nationwide" : code;
  if (place.level === "barangay" && !/^(barangay|brgy)\b/i.test(place.short)) return `Brgy. ${place.short}`;
  return place.short;
}

/** The place and everything above it, nearest first: Makati → Metro Manila → the Philippines. */
export function chain(code: string | undefined): Place[] {
  const out: Place[] = [];
  let place = placeOf(code);
  // a place that names itself, or its own descendant, as its parent (a damaged saved choice) ends the chain instead of looping forever
  while (place && !out.includes(place)) {
    out.push(place);
    place = placeOf(place.parent);
  }
  if (out.length === 0) out.push(BY_CODE.get(PH)!);
  return out;
}

/** Places a visitor can pick: the local governments the directory has been worked through for. */
export function pickable(): Place[] {
  return PLACES.filter((place) => place.level === "city" || place.level === "municipality").sort((a, b) => a.short.localeCompare(b.short));
}

/** Every place this page knows right now: the fixed list, then what it has learned. */
export function knownPlaces(): Place[] {
  return [...PLACES, ...LEARNED.values()];
}

/** The city or municipality a place is in (itself, if it is one). */
export function lguOf(code: string | undefined): Place | undefined {
  return chain(code).find((p) => p.level === "city" || p.level === "municipality");
}

/** "Bel-Air, Makati", "Makati, Metro Manila", "Cebu City, Cebu" */
export function describe(code: string | undefined): string {
  const [place, parent] = chain(code);
  if (!place || place.code === PH) return "the Philippines";
  if (place.level === "region") return place.short;
  return parent && parent.code !== PH ? `${place.short}, ${parent.short}` : place.short;
}
