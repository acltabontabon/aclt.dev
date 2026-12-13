import type { Face, RegularId, Sky } from "./types";

/**
 * The paintings the shop is made of: backgrounds for each shot, and
 * portraits of the people in it. Painted ahead of time (generated, then
 * chosen by hand and compressed), served from /images/noodles/, loaded only
 * when the shop opens. Positions are in percent of the painting, so the
 * small living things laid over them (steam, lantern glow, rain on glass)
 * stay where they belong however the painting is cropped.
 */

export type ShotId = "street" | "front" | "room" | "busy" | "bowl" | "window" | "kitchen";

export interface Painting {
  /** Under /images/noodles/. Variants by sky fall back to the plain one. */
  src: string;
  by?: Partial<Record<Sky, string>>;
  alt: string;
  /** Wisps of steam: where they rise from, and how wide. */
  steam?: { x: number; y: number; w: number }[];
  /** Lights that breathe: lanterns, a neon sign. */
  glow?: { x: number; y: number; r: number; tint?: string }[];
  /** Rain falls in front of it (outside), or runs down it (the window). */
  rain?: "air" | "glass";
  /** Where the glass is, for rain running down it: [x, y, width, height] in percent. */
  glass?: [number, number, number, number];
  /** Where the painting's interest is, for the slow drift: a point to lean towards. */
  focus: { x: number; y: number };
  /** Outside, inside, or close: sets the sound and what people would hear. */
  place: "out" | "in" | "close";
}

const DIR = "/images/noodles";

export const PAINTINGS: Record<ShotId, Painting> = {
  street: {
    src: `${DIR}/street.webp`,
    by: { clear: `${DIR}/street-clear.webp`, dawn: `${DIR}/street-dawn.webp` },
    alt: "The noodle shop from across a rainy street at night: its lanterns, its sign, the city around it.",
    glow: [
      { x: 22, y: 42, r: 7 },
      { x: 57, y: 46, r: 6 },
      { x: 35, y: 62, r: 9 },
      { x: 83, y: 17, r: 7, tint: "255 236 200" },
    ],
    rain: "air",
    focus: { x: 36, y: 52 },
    place: "out",
  },
  front: {
    src: `${DIR}/front.webp`,
    alt: "The front of the noodle shop: indigo noren, warm light, three empty stools, a sign that says no meetings.",
    steam: [{ x: 39, y: 38, w: 8 }],
    glow: [
      { x: 23, y: 24, r: 9 },
      { x: 92, y: 25, r: 9 },
      { x: 46, y: 29, r: 5 },
    ],
    rain: "air",
    focus: { x: 50, y: 48 },
    place: "out",
  },
  room: {
    src: `${DIR}/room.webp`,
    alt: "Inside: a long wooden counter, the small kitchen behind it, empty stools, a rainy window.",
    steam: [
      { x: 8, y: 40, w: 13 },
      { x: 18, y: 46, w: 7 },
    ],
    glow: [
      { x: 42, y: 11, r: 8 },
      { x: 50, y: 21, r: 5 },
      { x: 82, y: 13, r: 6 },
      { x: 12, y: 3, r: 13 },
    ],
    focus: { x: 40, y: 50 },
    place: "in",
  },
  busy: {
    src: `${DIR}/busy.webp`,
    alt: "Inside, later: a few people eating at the counter, the chef at work.",
    steam: [
      { x: 8, y: 40, w: 13 },
      { x: 18, y: 46, w: 7 },
    ],
    glow: [
      { x: 42, y: 11, r: 8 },
      { x: 82, y: 13, r: 6 },
    ],
    focus: { x: 40, y: 50 },
    place: "in",
  },
  bowl: {
    src: `${DIR}/bowl.webp`,
    alt: "Close up: a steaming bowl of ramen, a cup of tea, rain on the window behind.",
    steam: [
      { x: 48, y: 42, w: 18 },
      { x: 40, y: 44, w: 12 },
      { x: 78, y: 55, w: 6 },
    ],
    glow: [{ x: 91, y: 7, r: 12 }],
    focus: { x: 48, y: 58 },
    place: "close",
  },
  window: {
    src: `${DIR}/window.webp`,
    alt: "Rain running down the big window; the cat asleep on her cushion below it.",
    steam: [{ x: 4, y: 42, w: 8 }],
    glow: [
      { x: 43, y: 5, r: 7 },
      { x: 66, y: 5, r: 7 },
      { x: 92, y: 3, r: 7 },
    ],
    rain: "glass",
    glass: [37, 3, 63, 52],
    focus: { x: 70, y: 70 },
    place: "in",
  },
  kitchen: {
    src: `${DIR}/kitchen.webp`,
    alt: "The kitchen: the stock pot steaming, ladles, stacked bowls, spring onions on the board.",
    steam: [
      { x: 60, y: 42, w: 16 },
      { x: 75, y: 56, w: 8 },
    ],
    glow: [
      { x: 20, y: 13, r: 12 },
      { x: 97, y: 19, r: 7 },
    ],
    focus: { x: 60, y: 50 },
    place: "in",
  },
};


/** The expressions a portrait can have. Anything missing falls back to neutral. */
export type Expression = "neutral" | "smile" | "flat" | "brow" | "think";

/** Which expression a line's face calls for. */
export const EXPRESSION: Record<Face, Expression> = {
  stare: "flat",
  flat: "flat",
  brow: "brow",
  smile: "smile",
  shrug: "brow",
  sigh: "think",
  cat: "neutral",
  nod: "smile",
  think: "think",
};

export type Who = "chef" | RegularId;

/** Portraits there are, by person and expression (under /images/noodles/people/). */
export const PORTRAITS: Partial<Record<Who, Partial<Record<Expression, string>>>> = {
  chef: {
    brow: `${DIR}/people/chef-brow.webp`,
    flat: `${DIR}/people/chef-flat.webp`,
    neutral: `${DIR}/people/chef-neutral.webp`,
    smile: `${DIR}/people/chef-smile.webp`,
    think: `${DIR}/people/chef-think.webp`,
  },
  astronaut: { neutral: `${DIR}/people/astronaut.webp` },
  baker: { neutral: `${DIR}/people/baker.webp` },
  bea: { neutral: `${DIR}/people/bea.webp` },
  carlo: { neutral: `${DIR}/people/carlo.webp` },
  consultant: { neutral: `${DIR}/people/consultant.webp` },
  dad: { neutral: `${DIR}/people/dad.webp` },
  elder: { neutral: `${DIR}/people/elder.webp` },
  junior: { neutral: `${DIR}/people/junior.webp` },
  kid: { neutral: `${DIR}/people/kid.webp` },
  maximalist: { neutral: `${DIR}/people/maximalist.webp` },
  mystic: { neutral: `${DIR}/people/mystic.webp` },
  nurse: { neutral: `${DIR}/people/nurse.webp` },
  office: { neutral: `${DIR}/people/office.webp` },
  pm: { neutral: `${DIR}/people/pm.webp` },
  quiet: { neutral: `${DIR}/people/quiet.webp` },
  rider: { neutral: `${DIR}/people/rider.webp` },
  senior: { neutral: `${DIR}/people/senior.webp` },
  solo: { neutral: `${DIR}/people/solo.webp` },
  student: { neutral: `${DIR}/people/student.webp` },
  tita: { neutral: `${DIR}/people/tita.webp` },
};

export const portrait = (who: Who, expression: Expression = "neutral"): string | undefined => {
  const set = PORTRAITS[who];
  return set?.[expression] ?? set?.neutral;
};
