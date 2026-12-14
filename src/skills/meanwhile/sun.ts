/**
 * Where the sun is, computed: the low-precision solar position from the
 * Astronomical Almanac (good to about 0.01° in declination and a few seconds
 * of time between 1950 and 2050, and still well under a minute of time far
 * outside that), plus sidereal time for where on Earth it is overhead.
 *
 * Everything the map and the captions say about daylight comes from here:
 * nothing is shaded by the clock on the wall.
 */

const RAD = Math.PI / 180;
const DAY = 86_400_000;
/** Degrees the sun's meridian moves west per day, relative to the stars' plus the year's drift. */
const SPIN = 360.98564736629 - 0.9856474;

/** The sun's elevation at sunrise and sunset: its upper limb on the horizon, refraction included. */
export const HORIZON = -0.833;
/** Civil, nautical and astronomical twilight end at these elevations. */
export const CIVIL = -6;
export const NAUTICAL = -12;
export const ASTRONOMICAL = -18;

export interface Sun {
  /** Latitude where the sun is overhead (its declination), degrees. */
  lat: number;
  /** Longitude where the sun is overhead, −180…180. */
  lon: number;
}

const wrap180 = (deg: number) => ((((deg + 180) % 360) + 360) % 360) - 180;

/** The point on Earth with the sun directly overhead at instant `ms`. */
export function subsolar(ms: number): Sun {
  const n = ms / DAY + 2440587.5 - 2451545.0;
  const L = 280.46 + 0.9856474 * n;
  const g = (357.528 + 0.9856003 * n) * RAD;
  const lambda = (L + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD;
  const epsilon = (23.439 - 0.0000004 * n) * RAD;
  const decl = Math.asin(Math.sin(epsilon) * Math.sin(lambda));
  const ra = Math.atan2(Math.cos(epsilon) * Math.sin(lambda), Math.cos(lambda)) / RAD;
  const gmst = 280.46061837 + 360.98564736629 * n;
  return { lat: decl / RAD, lon: wrap180(ra - gmst) };
}

/** The sun's elevation above the horizon, in degrees, seen from a point while it is at `sun`. */
export function elevationFrom(sun: Sun, lat: number, lon: number): number {
  const s = Math.sin(lat * RAD) * Math.sin(sun.lat * RAD) + Math.cos(lat * RAD) * Math.cos(sun.lat * RAD) * Math.cos((lon - sun.lon) * RAD);
  return Math.asin(Math.max(-1, Math.min(1, s))) / RAD;
}

export function elevation(ms: number, lat: number, lon: number): number {
  return elevationFrom(subsolar(ms), lat, lon);
}

/** Local mean solar time at a longitude, in minutes after midnight: what a sundial (nearly) says. */
export function solarMinutes(ms: number, lon: number): number {
  const sun = subsolar(ms);
  return ((((lon - sun.lon) / 15 + 12) * 60) % 1440 + 1440) % 1440;
}

/** The instant of solar noon at `lon` nearest to `ms`. */
export function solarNoon(ms: number, lon: number): number {
  let t = ms;
  // the sun's meridian drifts a little from day to day: two refinements are plenty
  for (let i = 0; i < 3; i++) t += (wrap180(subsolar(t).lon - lon) / SPIN) * DAY;
  return t;
}

export interface SunDay {
  noon: number;
  /** Absent when the sun never reaches the horizon that day (polar night) or never leaves it (midnight sun). */
  rise?: number;
  set?: number;
  /** "night": the sun stays down all day; "day": it stays up. */
  polar?: "night" | "day";
}

/** Sunrise and sunset around the solar noon nearest `ms`, to within a minute or so. */
export function sunDay(ms: number, lat: number, lon: number): SunDay {
  const noon = solarNoon(ms, lon);
  const event = (sign: 1 | -1, guess: number): number | "night" | "day" => {
    let t = guess;
    for (let i = 0; i < 3; i++) {
      const sun = subsolar(t);
      const cosH = (Math.sin(HORIZON * RAD) - Math.sin(lat * RAD) * Math.sin(sun.lat * RAD)) / (Math.cos(lat * RAD) * Math.cos(sun.lat * RAD));
      if (cosH > 1) return "night";
      if (cosH < -1) return "day";
      const h = Math.acos(cosH) / RAD;
      // the instant the hour angle is ±h: solar noon, shifted by the angle at the sun's own pace
      t = solarNoon(t, lon) + (sign * h * DAY) / SPIN;
    }
    return t;
  };
  const rise = event(-1, noon - DAY / 4);
  const set = event(1, noon + DAY / 4);
  if (typeof rise === "string" || typeof set === "string") {
    const polar = typeof rise === "string" ? rise : (set as "night" | "day");
    return { noon, polar };
  }
  return { noon, rise, set };
}

export interface SunNear {
  /** Elevation now, degrees. */
  elevation: number;
  /** The last sunrise or sunset before `ms`, and the next one after, within about a day. */
  lastRise?: number;
  lastSet?: number;
  nextRise?: number;
  nextSet?: number;
  /** The day around `ms` has no sunrise and no sunset. */
  polar?: "night" | "day";
  /** Today's (the nearest solar day's) times, for a quiet footnote. */
  today: SunDay;
}

/** What the sun is doing at a place around an instant. */
export function sunNear(ms: number, lat: number, lon: number): SunNear {
  const days = [-1, 0, 1].map((k) => sunDay(ms + k * DAY, lat, lon));
  const rises = days.map((d) => d.rise).filter((t): t is number => t !== undefined);
  const sets = days.map((d) => d.set).filter((t): t is number => t !== undefined);
  const before = (list: number[]) => list.filter((t) => t <= ms).sort((a, b) => b - a)[0];
  const after = (list: number[]) => list.filter((t) => t > ms).sort((a, b) => a - b)[0];
  return {
    elevation: elevation(ms, lat, lon),
    lastRise: before(rises),
    lastSet: before(sets),
    nextRise: after(rises),
    nextSet: after(sets),
    polar: days[1].polar,
    today: days[1],
  };
}

/**
 * How lit a place is, 0 (astronomical night) to 1 (the sun well up), with
 * twilight in between: the curve the map and the threads share.
 */
export function lightOf(elevationDeg: number): number {
  const t = (elevationDeg - ASTRONOMICAL) / (6 - ASTRONOMICAL);
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  // most of the change happens around the horizon, where the eye notices it
  const s = t * t * (3 - 2 * t);
  return s * s * (3 - 2 * s);
}
