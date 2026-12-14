/**
 * The day over the meadow. There is one continuous hour, and everything the
 * sky, the land and the creatures do is a function of it: the light is a few
 * keyframes interpolated around the clock, the sun and the moon move on arcs.
 * The four atmospheres the visitor can choose are only four hours on that
 * clock; choosing one moves the hour forward to it, so a change of
 * atmosphere is a sunset or a moonrise rather than a cut.
 *
 * Rain is weather, not a time: it greys whatever hour it is.
 *
 * Pure: no DOM, no clock of its own.
 */

export type RGB = [number, number, number];

export interface Air {
  /** Sky texture at the zenith and at the horizon. */
  skyHi: RGB;
  skyLo: RGB;
  /** A faint wash of colour rising from the horizon, and how strong. */
  wash: RGB;
  washA: number;
  /** How much of the sky is drawn as dabs, 0–1. */
  dust: number;
  cloud: RGB;
  cloudShade: RGB;
  /** How much of the sky clouds take, 0–1. */
  cover: number;
  /** The sun by day, the moon by night. */
  orb: RGB;
  hillFar: RGB;
  hillNear: RGB;
  /** What distance turns everything towards, and how much mist lies in the low places. */
  haze: RGB;
  fog: number;
  grassLo: RGB;
  grassHi: RGB;
  tip: RGB;
  /** Overall light on the land, 0–1. */
  light: number;
  /** Low warm light catching the rims of things, 0–1. */
  warm: number;
  stars: number;
  butterflies: number;
  fireflies: number;
  birds: number;
  water: RGB;
  bark: RGB;
  leafLo: RGB;
  leafHi: RGB;
}

const hex = (h: string): RGB => [
  parseInt(h.slice(1, 3), 16),
  parseInt(h.slice(3, 5), 16),
  parseInt(h.slice(5, 7), 16),
];

type Key = { [K in keyof Air]: Air[K] extends RGB ? string : number };

const NIGHT: Key = {
  skyHi: "#24304e",
  skyLo: "#3a4a72",
  wash: "#1a2644",
  washA: 0.3,
  dust: 0.22,
  cloud: "#59647f",
  cloudShade: "#2a3349",
  cover: 0.22,
  orb: "#ece6cf",
  hillFar: "#2e3c5c",
  hillNear: "#223044",
  haze: "#24304a",
  fog: 0.12,
  grassLo: "#22403f",
  grassHi: "#7c9cab",
  tip: "#b6cad4",
  light: 0.5,
  warm: 0,
  stars: 1,
  butterflies: 0,
  fireflies: 1,
  birds: 0,
  water: "#15213a",
  bark: "#34343c",
  leafLo: "#18292a",
  leafHi: "#557679",
};

const DAWN: Key = {
  skyHi: "#7282aa",
  skyLo: "#e7bcaa",
  wash: "#d9a493",
  washA: 0.22,
  dust: 0.5,
  cloud: "#f2cbb9",
  cloudShade: "#8a7b9a",
  cover: 0.34,
  orb: "#ffd9a8",
  hillFar: "#9096b6",
  hillNear: "#606c88",
  haze: "#c2b8cc",
  fog: 0.95,
  grassLo: "#30503f",
  grassHi: "#91ae93",
  tip: "#dcdccb",
  light: 0.72,
  warm: 0.3,
  stars: 0.12,
  butterflies: 0,
  fireflies: 0.1,
  birds: 0.8,
  water: "#4d5776",
  bark: "#4c4242",
  leafLo: "#283c32",
  leafHi: "#82a07e",
};

const MORNING: Key = {
  skyHi: "#82a9cc",
  skyLo: "#dde6df",
  wash: "#c5dade",
  washA: 0.15,
  dust: 0.55,
  cloud: "#f5f2e7",
  cloudShade: "#a6b3c0",
  cover: 0.3,
  orb: "#fff4d6",
  hillFar: "#a2b7c3",
  hillNear: "#6f9089",
  haze: "#d4dfda",
  fog: 0.6,
  grassLo: "#4c7c51",
  grassHi: "#b4d498",
  tip: "#e7f0c9",
  light: 0.92,
  warm: 0.06,
  stars: 0,
  butterflies: 0.6,
  fireflies: 0,
  birds: 0.9,
  water: "#6b90aa",
  bark: "#5c4c40",
  leafLo: "#2d4c31",
  leafHi: "#a0c280",
};

const AFTERNOON: Key = {
  skyHi: "#6296cb",
  skyLo: "#bad6e6",
  wash: "#9ec5dd",
  washA: 0.13,
  dust: 0.45,
  cloud: "#fbf8ef",
  cloudShade: "#a8b6c7",
  cover: 0.42,
  orb: "#fff6dc",
  hillFar: "#91aabb",
  hillNear: "#6b8b60",
  haze: "#b6cad2",
  fog: 0.06,
  grassLo: "#5b8f45",
  grassHi: "#cfe384",
  tip: "#f1f1b2",
  light: 1,
  warm: 0.1,
  stars: 0,
  butterflies: 1,
  fireflies: 0,
  birds: 0.6,
  water: "#5b8bb5",
  bark: "#6b553f",
  leafLo: "#2f5529",
  leafHi: "#abce6c",
};

const GOLDEN: Key = {
  skyHi: "#7d8eb2",
  skyLo: "#f2b66c",
  wash: "#eaa961",
  washA: 0.2,
  dust: 0.55,
  cloud: "#ffd59c",
  cloudShade: "#9c7b8b",
  cover: 0.34,
  orb: "#ffc56b",
  hillFar: "#b28c7a",
  hillNear: "#6c6b4b",
  haze: "#e2b282",
  fog: 0.16,
  grassLo: "#6e6a33",
  grassHi: "#eccb72",
  tip: "#ffda8c",
  light: 0.92,
  warm: 1,
  stars: 0,
  butterflies: 0.5,
  fireflies: 0,
  birds: 0.7,
  water: "#8c7b82",
  bark: "#6c4b31",
  leafLo: "#2c3119",
  leafHi: "#bfa95a",
};

const DUSK: Key = {
  skyHi: "#3c4872",
  skyLo: "#e28c6b",
  wash: "#c2715b",
  washA: 0.2,
  dust: 0.4,
  cloud: "#ea9c89",
  cloudShade: "#5b4b6b",
  cover: 0.3,
  orb: "#ff9b5b",
  hillFar: "#6b5b79",
  hillNear: "#3b3b4b",
  haze: "#8b6b81",
  fog: 0.22,
  grassLo: "#2f3b33",
  grassHi: "#8b8b6b",
  tip: "#e9a97b",
  light: 0.62,
  warm: 0.6,
  stars: 0.3,
  butterflies: 0,
  fireflies: 0.5,
  birds: 0.3,
  water: "#4b4161",
  bark: "#3b3131",
  leafLo: "#1f2723",
  leafHi: "#6b6b4f",
};

/** The day as keyframes, by hour. The clock wraps from the last to the first. */
const KEYS: [number, Key][] = [
  [0, NIGHT],
  [4.8, NIGHT],
  [6, DAWN],
  [8.5, MORNING],
  [11.5, AFTERNOON],
  [16, AFTERNOON],
  [18.3, GOLDEN],
  [19.6, DUSK],
  [21, NIGHT],
];

const parsed: [number, Air][] = KEYS.map(([h, k]) => [
  h,
  Object.fromEntries(
    Object.entries(k).map(([name, v]) => [name, typeof v === "string" ? hex(v) : v]),
  ) as unknown as Air,
]);

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const mix = (a: RGB, b: RGB, t: number): RGB => [
  lerp(a[0], b[0], t),
  lerp(a[1], b[1], t),
  lerp(a[2], b[2], t),
];

function blendAir(a: Air, b: Air, t: number): Air {
  const out = {} as Record<string, unknown>;
  for (const name of Object.keys(a) as (keyof Air)[]) {
    const x = a[name];
    const y = b[name];
    out[name] = Array.isArray(x) ? mix(x, y as RGB, t) : lerp(x, y as number, t);
  }
  return out as unknown as Air;
}

/** Hours, kept in [0, 24). */
export const wrap = (h: number) => ((h % 24) + 24) % 24;

const ease = (t: number) => t * t * (3 - 2 * t);

const grey = (c: RGB, amount: number, darken: number): RGB => {
  const l = 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2];
  const g: RGB = [l * 0.97, l, l * 1.04];
  const m = mix(c, g, amount);
  return [m[0] * (1 - darken), m[1] * (1 - darken), m[2] * (1 - darken)];
};

/** The air at an hour, in rain from 0 (none) to 1 (a gentle, steady rain). */
export function airAt(hour: number, rain = 0): Air {
  const h = wrap(hour);
  let i = parsed.length - 1;
  while (i > 0 && parsed[i][0] > h) i--;
  const [h0, a] = parsed[i];
  const [h1raw, b] = parsed[(i + 1) % parsed.length];
  const h1 = h1raw <= h0 ? h1raw + 24 : h1raw;
  const air = blendAir(a, b, ease((h - h0) / (h1 - h0)));
  if (rain <= 0) return air;
  const r = Math.min(1, rain);
  const colours: (keyof Air)[] = [
    "skyHi",
    "skyLo",
    "wash",
    "cloud",
    "cloudShade",
    "hillFar",
    "hillNear",
    "haze",
    "grassLo",
    "grassHi",
    "tip",
    "water",
    "leafLo",
    "leafHi",
    "orb",
  ];
  for (const name of colours) (air[name] as RGB) = grey(air[name] as RGB, r * 0.62, r * 0.14);
  air.cover = lerp(air.cover, 0.92, r);
  air.light *= 1 - 0.22 * r;
  air.warm *= 1 - 0.85 * r;
  air.fog = Math.min(1, air.fog + 0.3 * r);
  air.dust *= 1 - 0.5 * r;
  air.stars *= 1 - r;
  air.butterflies *= 1 - r;
  air.fireflies *= 1 - r;
  air.birds *= 1 - r;
  return air;
}

// ───────── the sun and the moon ─────────

export interface Orb {
  kind: "sun" | "moon";
  /** Across the sky, 0 (left) to 1 (right). They rise on the left and set on the right. */
  x: number;
  /** Above the horizon, 0 to 1 (the top of its arc); below 0 it has set. */
  alt: number;
}

const SUNRISE = 5.9;
const SUNSET = 19.8;
const MOONRISE = 19.4;
const MOONSET = 6.6;

/** Where the sun and the moon are at an hour. Either may be below the horizon. */
export function orbs(hour: number): Orb[] {
  const h = wrap(hour);
  const sp = (h - SUNRISE) / (SUNSET - SUNRISE);
  const night = MOONSET + 24 - MOONRISE;
  const mp = wrap(h - MOONRISE) / night;
  return [
    // both cross from left to right: the morning sun comes up over the pond, the evening one goes down behind the tree
    { kind: "sun", x: 0.1 + 0.8 * sp, alt: sp >= -0.1 && sp <= 1.1 ? Math.sin(Math.PI * sp) * 0.92 : -1 },
    {
      kind: "moon",
      x: 0.12 + 0.76 * mp,
      alt: mp <= 1.1 ? Math.sin(Math.PI * Math.min(1, mp)) * 0.8 - (mp > 1 ? (mp - 1) * 2 : 0) : -1,
    },
  ];
}

/** Where the light comes from: -1 from the left, 1 from the right, with how strongly it is directional. */
export function lightFrom(hour: number): { side: number; low: number } {
  const lit = orbs(hour).find((o) => o.alt > 0.02);
  if (!lit) return { side: 0, low: 0 };
  return { side: (lit.x - 0.5) * 2, low: 1 - Math.min(1, lit.alt) };
}

// ───────── the four atmospheres ─────────

export type AtmosphereId = "morning" | "afternoon" | "golden" | "night";

export const ATMOSPHERES: { id: AtmosphereId; name: string; hour: number }[] = [
  { id: "morning", name: "a foggy morning", hour: 7.4 },
  { id: "afternoon", name: "a warm afternoon", hour: 14 },
  { id: "golden", name: "golden hour", hour: 18.25 },
  // late enough that the moon has climbed clear of the tree
  { id: "night", name: "moonlit", hour: 0.75 },
];

/** Which atmosphere an hour belongs to. */
export function atmosphereOf(hour: number): AtmosphereId {
  const h = wrap(hour);
  if (h >= 5 && h < 10.5) return "morning";
  if (h >= 10.5 && h < 16.8) return "afternoon";
  if (h >= 16.8 && h < 20) return "golden";
  return "night";
}

export function nextAtmosphere(hour: number): AtmosphereId {
  const now = ATMOSPHERES.findIndex((a) => a.id === atmosphereOf(hour));
  return ATMOSPHERES[(now + 1) % ATMOSPHERES.length].id;
}

export const hourOf = (id: AtmosphereId) => ATMOSPHERES.find((a) => a.id === id)!.hour;
export const nameOf = (id: AtmosphereId) => ATMOSPHERES.find((a) => a.id === id)!.name;

/** How far forward the clock has to go to reach an hour: time only passes one way. */
export function forward(from: number, to: number): number {
  const d = wrap(to - from);
  return d < 0.01 ? 0 : d;
}

/** How long the light takes to travel that far, in seconds: a short hop is quick, a whole evening takes a while. */
export function travelTime(hours: number): number {
  return hours <= 0 ? 0 : Math.min(7.5, 2.4 + hours * 0.42);
}

/** The local hour of a moment, from the device's own clock. */
export function localHour(at: number): number {
  const d = new Date(at);
  return d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600;
}
