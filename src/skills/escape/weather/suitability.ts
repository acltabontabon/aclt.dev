/**
 * How suitable some weather is for what someone wants to do with their time
 * off. Pure and deterministic.
 *
 * WHAT THIS IS, AND ISN'T. These are editorial thresholds, chosen as product
 * design: what makes a day pleasant for a walk, a beach or a nap. They are
 * not a validated meteorological index, they say nothing about safety at sea
 * or on a trail, and they never turn a percentage into a promise. The result
 * is a word (Excellent … Poor, or Insufficient data), with the reasons.
 *
 * THE MODEL
 *
 *   A day (or a month, for the seasonal outlook) is judged on a few *facets*,
 *   each rated 0 (bad) … 3 (good), or unknown:
 *
 *     rain   how much of the day it rains (precipitation hours), with the
 *            amount (mm) as intensity. One facet, so rain is counted once:
 *            sunshine isn't used for activities that already judge rain,
 *            because the two move together. The hourly precipitation
 *            *probability* is never used: its daily maximum is the chance in
 *            the wettest hour, not the chance of rain that day.
 *            Seasonally: the share of days with at least 1 mm, with the mean
 *            amount per rainy day as intensity. A monthly total is never
 *            read as a probability.
 *     heat   the feels-like maximum (apparent temperature), else the maximum.
 *     sun    sunshine hours: only for the beach, which is about the sun.
 *            For Bed Rot, the sky instead, from the forecast's weather code
 *            (clear, partly cloudy, overcast or wet): a grey day is a cosier
 *            one. Not sunshine hours, which the model reports generously even
 *            under all-day drizzle; not a key facet, since rain says most of
 *            it; and averages have no code, so a month is never judged on it.
 *     wind   the strongest gust, else the strongest wind.
 *
 *   Each activity has its own bands and its *key* facets (the ones that make
 *   or break it). Then, in order:
 *
 *     1. hazard: a thunderstorm code, gusts of 62 km/h or more (gale force),
 *        50 mm of rain or more in a day, or a feels-like maximum of 42 °C or
 *        more (where PAGASA's heat index scale says "danger"; the apparent
 *        temperature is not the same index, so this is a guide only).
 *        → Poor, for every activity, Bed Rot included: dangerous weather is
 *        never rewarded. Seasonal averages never claim a hazard.
 *     2. a key facet unknown → Insufficient data. Missing data is never
 *        good news.
 *     3. otherwise the lowest facet decides:
 *          all 3               → Excellent
 *          lowest 2            → Favorable if a key facet is 3, else Mixed
 *          lowest 1            → Mixed if it isn't a key facet, else Unfavorable
 *          lowest 0            → Unfavorable if it isn't key, else Poor
 *
 *   Seasonal judgements stop at Favorable: an average month can't promise an
 *   excellent day. Days 8–16 of a forecast (the extended outlook) stop at
 *   Favorable too, because the forecast is less certain that far out.
 */

export type Activity = "grass" | "beach" | "mountain" | "bedrot";
export type Preference = Activity | "none";

export interface ActivityInfo {
  id: Preference;
  name: string;
  /** What it looks for, plainly. */
  plain: string;
}

export const PREFERENCES: ActivityInfo[] = [
  { id: "grass", name: "Touch Grass", plain: "comfortable, mostly dry days outdoors" },
  { id: "beach", name: "Beach Episode", plain: "sunshine, little rain, not too much wind" },
  { id: "mountain", name: "Mountain Retreat", plain: "cool, without much disruptive rain" },
  { id: "bedrot", name: "Bed Rot", plain: "cool, grey, gently rainy days indoors" },
  { id: "none", name: "I Just Hate Working", plain: "no weather at all: the calendar only" },
];

export type Level = "excellent" | "favorable" | "mixed" | "unfavorable" | "poor" | "unknown";

export const LEVEL_WORD: Record<Level, string> = {
  excellent: "Excellent",
  favorable: "Favorable",
  mixed: "Mixed",
  unfavorable: "Unfavorable",
  poor: "Poor",
  unknown: "Insufficient data",
};

/** For comparing: unknown ranks with the worst, so missing data never wins. */
export const RANK: Record<Level, number> = { excellent: 5, favorable: 4, mixed: 3, unfavorable: 2, poor: 1, unknown: 0 };

/** One day of weather, as a forecast gives it. Any field may be missing. */
export interface DayWeather {
  day: number;
  /** Precipitation, mm. */
  rain?: number | null;
  /** Hours with precipitation. */
  rainHours?: number | null;
  /** Highest hourly chance of precipitation, %: shown, never judged. */
  rainChance?: number | null;
  tmax?: number | null;
  tmin?: number | null;
  feelsMax?: number | null;
  /** Sunshine, hours. */
  sun?: number | null;
  /** Strongest wind and gust, km/h. */
  wind?: number | null;
  gusts?: number | null;
  /** WMO weather code. */
  code?: number | null;
}

/** One calendar month, as the historical record describes it on average. */
export interface MonthClimate {
  /** Mean monthly precipitation, mm. */
  rain: number | null;
  /** Mean number of days with at least 1 mm. */
  rainDays: number | null;
  tmax: number | null;
  tmin: number | null;
  feelsMax?: number | null;
  /** Mean sunshine per day, hours. */
  sun?: number | null;
  /** Mean of the daily strongest gust, km/h. */
  gusts?: number | null;
  /** The 10th and 90th percentile of the month's total across the years, mm. */
  rainRange?: [number, number] | null;
}

type Facet = "rain" | "heat" | "sun" | "wind";
type Rating = 0 | 1 | 2 | 3 | null;

export interface Judgement {
  level: Level;
  /** Plain reasons, most decisive first. */
  reasons: string[];
  hazard?: string;
}

const KEY: Record<Activity, Facet[]> = {
  grass: ["rain"],
  beach: ["rain", "sun"],
  mountain: ["rain", "heat"],
  bedrot: ["rain", "heat"],
};

const FACETS: Record<Activity, Facet[]> = {
  grass: ["rain", "heat", "wind"],
  beach: ["rain", "sun", "heat", "wind"],
  mountain: ["rain", "heat", "wind"],
  bedrot: ["rain", "heat", "sun"],
};

const num = (v: number | null | undefined): v is number => typeof v === "number" && Number.isFinite(v);

/** Bands as [upper bound, rating]: the first bound the value is under (or equal to) wins. */
function band(value: number, bands: [number, 0 | 1 | 2 | 3][], above: 0 | 1 | 2 | 3): 0 | 1 | 2 | 3 {
  for (const [limit, rating] of bands) if (value <= limit) return rating;
  return above;
}

/** A day's rain, as one rating, with intensity folded in. */
function rainOfDay(w: DayWeather, activity: Activity): Rating {
  const hours = num(w.rainHours) ? w.rainHours : null;
  const mm = num(w.rain) ? w.rain : null;
  if (hours === null && mm === null) return null;
  if (activity === "bedrot") {
    // gentle rain for a day indoors; downpours aren't cosy
    if (mm !== null && mm >= 30) return 1;
    const h = hours ?? (mm! > 0 ? 3 : 0);
    return h >= 3 ? 3 : h >= 1 ? 2 : 1;
  }
  const h = hours ?? (mm! < 1 ? 0 : mm! < 5 ? 3 : 8);
  let rating = band(h, [
    [1, 3],
    [4, 2],
    [10, 1],
  ], 0);
  if (mm !== null && mm >= 20 && rating > 0) rating = (rating - 1) as 0 | 1 | 2;
  return rating;
}

function heatOf(feels: number | null, activity: Activity): Rating {
  if (feels === null) return null;
  switch (activity) {
    case "grass":
      return feels < 16 ? 2 : band(feels, [[32, 3], [37, 2], [41, 1]], 0);
    case "beach":
      return feels < 22 ? 1 : feels < 26 ? 2 : band(feels, [[34, 3], [39, 2], [41, 1]], 0);
    case "mountain":
      return band(feels, [[24, 3], [28, 2], [32, 1]], 0);
    case "bedrot":
      return band(feels, [[27, 3], [31, 2], [35, 1]], 0);
  }
}

function sunOf(hours: number | null): Rating {
  if (hours === null) return null;
  return hours >= 7 ? 3 : hours >= 4 ? 2 : hours >= 2 ? 1 : 0;
}

/** For staying in: a grey sky is good, a clear one less so. WMO codes: 0 clear, 1 mainly clear, 2 partly cloudy, 3 overcast, 45+ fog, drizzle, rain. */
function skyOfCode(code: number | null): Rating {
  if (code === null) return null;
  return code <= 0 ? 1 : code === 1 ? 2 : 3;
}

function windOf(gust: number | null, activity: Activity): Rating {
  if (gust === null) return null;
  return activity === "beach" ? band(gust, [[30, 3], [45, 2], [55, 1]], 0) : band(gust, [[40, 3], [50, 2], [61, 1]], 0);
}

const REASON: Record<Facet, (r: 0 | 1 | 2 | 3, activity: Activity) => string> = {
  rain: (r, a) => (a === "bedrot" ? ["rain too heavy to be cosy", "barely any rain", "a little rain", "steady, gentle rain"][r] : ["rain most of the day", "a lot of rain", "some rain", "mostly dry"][r]),
  heat: (r, a) => (a === "mountain" || a === "bedrot" ? ["far too hot", "warm", "mild", "cool"][r] : a === "beach" ? ["dangerously hot", "very hot or too cool", "warm", "beach-warm"][r] : ["dangerously hot", "very hot", "warm", "comfortable"][r]),
  sun: (r, a) => (a === "bedrot" ? ["glaringly sunny", "clear skies", "mostly clear", "grey skies"][r] : ["almost no sun", "little sun", "some sun", "plenty of sun"][r]),
  wind: (r) => ["very windy", "windy", "breezy", "calm enough"][r],
};

function combine(ratings: Partial<Record<Facet, Rating>>, activity: Activity, cap: Level | null): Judgement {
  const keys = KEY[activity];
  for (const k of keys) if (ratings[k] === null || ratings[k] === undefined) return { level: "unknown", reasons: [`no ${k === "heat" ? "temperature" : k} data`] };
  const known = (Object.entries(ratings) as [Facet, Rating][]).filter(([, r]) => r !== null) as [Facet, 0 | 1 | 2 | 3][];
  const lowest = Math.min(...known.map(([, r]) => r));
  const worst = known.filter(([, r]) => r === lowest).map(([f]) => f);
  const keyHit = worst.some((f) => keys.includes(f));
  let level: Level;
  if (lowest === 3) level = "excellent";
  else if (lowest === 2) level = keys.some((k) => ratings[k] === 3) ? "favorable" : "mixed";
  else if (lowest === 1) level = keyHit ? "unfavorable" : "mixed";
  else level = keyHit ? "poor" : "unfavorable";
  if (cap && RANK[level] > RANK[cap]) level = cap;
  const reasons = [...known].sort((a, b) => a[1] - b[1] || keys.indexOf(b[0]) - keys.indexOf(a[0])).map(([f, r]) => REASON[f](r, activity));
  return { level, reasons };
}

/** The hazards that make any day Poor. Only ever from a forecast, never from averages. */
export function hazardOf(w: DayWeather): string | undefined {
  if (num(w.code) && w.code >= 95) return "thunderstorms";
  if (num(w.gusts) && w.gusts >= 62) return `gusts of ${Math.round(w.gusts)} km/h`;
  if (num(w.rain) && w.rain >= 50) return `${Math.round(w.rain)} mm of rain`;
  const feels = num(w.feelsMax) ? w.feelsMax : null;
  if (feels !== null && feels >= 42) return `a feels-like ${Math.round(feels)} °C`;
  return undefined;
}

/** A day of forecast, judged. `outlook` (days 8–16) can't be better than Favorable. */
export function judgeDay(w: DayWeather, activity: Activity, outlook = false): Judgement {
  const hazard = hazardOf(w);
  if (hazard) return { level: "poor", reasons: [hazard], hazard };
  const feels = num(w.feelsMax) ? w.feelsMax : num(w.tmax) ? w.tmax : null;
  const ratings: Partial<Record<Facet, Rating>> = {};
  for (const f of FACETS[activity]) {
    ratings[f] =
      f === "rain" ? rainOfDay(w, activity) : f === "heat" ? heatOf(feels, activity) : f === "sun" ? (activity === "bedrot" ? skyOfCode(num(w.code) ? w.code : null) : sunOf(num(w.sun) ? w.sun : null)) : windOf(num(w.gusts) ? w.gusts : num(w.wind) ? w.wind : null, activity);
  }
  return combine(ratings, activity, outlook ? "favorable" : null);
}

/** A month of history, judged for an activity. Never better than Favorable, never a hazard. */
export function judgeMonth(m: MonthClimate | undefined, days: number, activity: Activity): Judgement {
  if (!m) return { level: "unknown", reasons: ["no historical record for this place"] };
  const ratings: Partial<Record<Facet, Rating>> = {};
  for (const f of FACETS[activity]) {
    if (f === "rain") {
      if (!num(m.rainDays)) ratings.rain = null;
      else {
        const share = m.rainDays / days;
        const perDay = num(m.rain) && m.rainDays > 0 ? m.rain / m.rainDays : 0;
        if (activity === "bedrot") ratings.rain = num(m.rain) && m.rain >= 600 ? 1 : share >= 0.45 ? 3 : share >= 0.25 ? 2 : 1;
        else {
          let r = band(share, [[0.2, 3], [0.4, 2], [0.6, 1]], 0);
          if (perDay >= 20 && r > 0) r = (r - 1) as 0 | 1 | 2;
          ratings.rain = r;
        }
      }
    } else if (f === "heat") ratings.heat = heatOf(num(m.feelsMax) ? m.feelsMax : num(m.tmax) ? m.tmax : null, activity);
    else if (f === "sun") ratings.sun = activity === "bedrot" ? null : sunOf(num(m.sun) ? m.sun : null);
    else ratings.wind = windOf(num(m.gusts) ? m.gusts : null, activity);
  }
  return combine(ratings, activity, "favorable");
}

/**
 * A break (or any run of days), from its days' judgements: the middle of
 * the known days, so one day can't drag a whole break down or lift it up,
 * but the worst day is always reported beside it. More than half the days
 * unknown → Insufficient data.
 */
export function judgeRun(levels: readonly Level[]): { level: Level; worst: Level; unknown: number } {
  const known = levels.filter((l) => l !== "unknown").sort((a, b) => RANK[a] - RANK[b]);
  const unknown = levels.length - known.length;
  if (known.length === 0 || unknown * 2 > levels.length) return { level: "unknown", worst: known[0] ?? "unknown", unknown };
  // the lower middle: an even split leans pessimistic
  return { level: known[Math.floor((known.length - 1) / 2)], worst: known[0], unknown };
}

/**
 * For tie-breaking and the Fair Weather Fugitive: a day's standing as a small
 * integer. Excellent is worth more than Favorable, and only a fresh forecast
 * for the next week can say Excellent (the outlook and the averages stop at
 * Favorable), so the score already carries how persuasive the evidence is.
 * At most 4 a day: optimize.ts packs it below everything else on that bound.
 */
export const SCORE: Record<Level, number> = { excellent: 4, favorable: 3, mixed: 2, unfavorable: 1, poor: 0, unknown: 0 };
export const MAX_SCORE = 4;

/** A day "in fair weather": seasonally Favorable or better. */
export const isFair = (level: Level) => RANK[level] >= RANK.favorable;
