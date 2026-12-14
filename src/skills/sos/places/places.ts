/**
 * The places /sos knows, keyed by their Philippine Standard Geographic Code
 * (PSA, 10 digits). The hierarchy is the PSGC's own: country → region →
 * province or district → city or municipality → barangay. A contact's
 * coverage is one of these codes, so adding a province or a barangay is data,
 * never a change to how contacts are matched.
 */

export type Level = "country" | "region" | "city" | "municipality" | "barangay";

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

export function placeOf(code: string | undefined): Place | undefined {
  return code ? BY_CODE.get(code) : undefined;
}

/** The place and everything above it, nearest first: Makati → Metro Manila → the Philippines. */
export function chain(code: string | undefined): Place[] {
  const out: Place[] = [];
  let place = placeOf(code);
  while (place) {
    out.push(place);
    place = placeOf(place.parent);
  }
  if (out.length === 0) out.push(BY_CODE.get(PH)!);
  return out;
}

export function childrenOf(code: string): Place[] {
  return PLACES.filter((place) => place.parent === code);
}

/** Places a visitor can pick: the local governments the directory has been worked through for. */
export function pickable(): Place[] {
  return PLACES.filter((place) => place.level === "city" || place.level === "municipality").sort((a, b) => a.short.localeCompare(b.short));
}

/** "Makati, Metro Manila" */
export function describe(code: string | undefined): string {
  const [place, parent] = chain(code);
  if (!place || place.code === PH) return "the Philippines";
  if (place.level === "region") return place.short;
  return parent && parent.code !== PH ? `${place.short}, ${parent.short}` : place.short;
}
