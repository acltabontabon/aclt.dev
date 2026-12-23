import type { Motion } from "./art/engine";
import { GALLERY, GALLERY_IDS, type GalleryId } from "./art/gallery";
import type { ArtId, Greeting, Occasion, Tone } from "./payload";
import { occasionInfo } from "./templates";

/**
 * How a greeting looks, decided only from what its link carries: occasion,
 * personality, the look variant (the link's "art" field) and the seed. Old
 * links get the new presentation too, and the recipient always sees exactly
 * what the sender saw.
 *
 * Pure data, so it can be tested.
 */

export interface Palette {
  /** The stage behind the art. */
  bg: string;
  /** Slots for the artwork: ink (quiet), two occasion colours, a spark. */
  colors: [string, string, string, string];
}

/** Each occasion's own light. Restrained: two colours and a spark on near-black. */
const BASE: Record<Occasion, { bg: string; ink: string; a: string; b: string; c: string }> = {
  birthday: { bg: "#0c0807", ink: "#6b574f", a: "#ff9d80", b: "#ffd47e", c: "#f4b7d6" },
  christmas: { bg: "#05080e", ink: "#44566a", a: "#eaf2ff", b: "#74b98f", c: "#ffcf7a" },
  "new-year": { bg: "#05060d", ink: "#474d6c", a: "#f3e7c6", b: "#93abff", c: "#ff94b5" },
  congratulations: { bg: "#090704", ink: "#695d3a", a: "#ffd66e", b: "#fff1c2", c: "#ffa25e" },
  "thank-you": { bg: "#0b0806", ink: "#675846", a: "#f2d6a2", b: "#e8a67c", c: "#fff4de" },
  anniversary: { bg: "#0b0608", ink: "#5f4652", a: "#ff8fa0", b: "#ffd09c", c: "#fff0f3" },
  farewell: { bg: "#08070d", ink: "#6a6280", a: "#f6d8c6", b: "#b9a8ea", c: "#ffb48c" },
  "get-well": { bg: "#060a08", ink: "#4a5e53", a: "#e1f4e6", b: "#93d3aa", c: "#ffdba2" },
  "good-luck": { bg: "#050a08", ink: "#4a6153", a: "#c3f1cc", b: "#f6e39c", c: "#92d8ff" },
  encouragement: { bg: "#08080b", ink: "#55546a", a: "#ebe7f4", b: "#e6b65a", c: "#a3b9ff" },
  friendship: { bg: "#09080b", ink: "#5a5262", a: "#7fd3c5", b: "#ffb46e", c: "#f492bb" },
  "just-because": { bg: "#09090b", ink: "#5a5a66", a: "#f1ece1", b: "#aac9ff", c: "#ffd47e" },
  custom: { bg: "#09080a", ink: "#5e5664", a: "#dcbc7c", b: "#b0cca3", c: "#e79a70" },
};

const hex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const toHex = (rgb: number[]) => `#${rgb.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("")}`;
/** Mixes `a` towards `b` by `t`. */
const mix = (a: string, b: string, t: number) => {
  const x = hex(a);
  const y = hex(b);
  return toHex(x.map((v, i) => v + (y[i] - v) * t));
};

/** The artwork that suits each occasion, its usual one first. A greeting's "look" is its position in this list. */
const ORIGINAL: Record<Occasion, (keyof typeof ALTERNATES)[]> = {
  birthday: ["cake", "gift", "fireworks", "hearts"],
  christmas: ["tree", "gift", "sky"],
  "new-year": ["fireworks", "sky", "trophy"],
  congratulations: ["trophy", "fireworks", "gift"],
  "thank-you": ["flowers", "hearts", "gift"],
  anniversary: ["hearts", "flowers", "sky"],
  farewell: ["sky", "flowers"],
  "get-well": ["flowers", "sky"],
  "good-luck": ["sky", "trophy", "gift"],
  encouragement: ["sky", "flowers"],
  friendship: ["gift", "hearts", "flowers"],
  "just-because": ["gift", "flowers", "hearts", "sky"],
  custom: ["gift", "trophy", "fireworks", "flowers"],
};

const NIGHTS = ["orbit", "lanterns", "tide"] as const;
/** Designs any occasion can wear after its own: the three night skies, then the gallery (art/gallery). */
const EXTRA = [...NIGHTS, ...GALLERY_IDS] as const;
type Extra = typeof EXTRA[number];
export type Scene = Occasion | Extra;

export function artsFor(occasion: Occasion): ArtId[] {
  return [...ORIGINAL[occasion], ...EXTRA];
}

/** Which look of its occasion a greeting has; an artwork from elsewhere falls back to the first. */
export function variantOf(occasion: Occasion, art: ArtId): number {
  return Math.max(0, artsFor(occasion).indexOf(art));
}

// The first look keeps each occasion's signature. Its alternatives actually
// change the artwork, so the hint, palette, name placement and PNG must agree.
const ALTERNATES: Record<Exclude<ArtId, Extra>, Occasion> = {
  cake: "birthday", tree: "christmas", fireworks: "congratulations", trophy: "good-luck",
  flowers: "get-well", hearts: "anniversary", gift: "friendship", sky: "farewell",
};

export function sceneOf(occasion: Occasion, variant: number): Scene {
  if (!variant) return occasion;
  const art = ORIGINAL[occasion][variant];
  if (!art) return EXTRA[variant - ORIGINAL[occasion].length] ?? occasion;
  if (art === "trophy" && occasion === "good-luck") return "congratulations";
  if (art === "fireworks" && occasion === "congratulations") return "custom";
  return ALTERNATES[art];
}

const fromGallery = <T>(of: (id: GalleryId) => T) => Object.fromEntries(GALLERY_IDS.map((id) => [id, of(id)])) as Record<GalleryId, T>;

export const SCENE_NAME: Record<Scene, string> = {
  ...fromGallery((id) => GALLERY[id].name),
  birthday: "Candlelight", christmas: "First snow", "new-year": "Midnight",
  congratulations: "Starburst", "thank-you": "Ripple", anniversary: "Silk threads",
  farewell: "Distant shores", "get-well": "Wildflowers", "good-luck": "Lucky clover",
  encouragement: "Kintsugi", friendship: "Woven", "just-because": "Wandering line",
  custom: "Confetti", orbit: "Planetarium", lanterns: "Sky lanterns", tide: "Moon tide",
};

const LIGHT: Record<Extra, typeof BASE[Occasion]> = {
  ...fromGallery((id) => GALLERY[id].light),
  orbit: { bg: "#09081c", ink: "#554b8c", a: "#b5adff", b: "#79e5f9", c: "#ffbbe7" },
  lanterns: { bg: "#160914", ink: "#844051", a: "#ffd18c", b: "#ff8161", c: "#fff5c6" },
  tide: { bg: "#04131c", ink: "#255776", a: "#aaf8de", b: "#6abfee", c: "#ffe4a2" },
};

export function paletteOf(occasion: Occasion, variant: number, tone: Tone): Palette {
  const extra = EXTRA[variant - ORIGINAL[occasion].length];
  const p = extra ? LIGHT[extra] : BASE[occasion];
  // the looks of one occasion: the same light, its colours moved round
  const orders: [string, string, string][] = [
    [p.a, p.b, p.c],
    [p.b, p.a, p.c],
    [p.c, p.a, p.b],
    [p.a, p.c, p.b],
  ];
  let [a, b, c] = orders[extra ? 0 : variant % orders.length];
  const ink = p.ink;
  let bg = p.bg;
  if (tone === "spicy") {
    a = mix(a, "#ff5a36", 0.42);
    c = mix(c, "#ffb02e", 0.5);
    bg = mix(bg, "#2a0a04", 0.55);
  } else if (tone === "wholesome") {
    a = mix(a, "#fff3e4", 0.14);
    b = mix(b, "#fff3e4", 0.14);
  } else if (tone === "unhinged") {
    c = mix(c, "#d7ff5c", 0.65);
  } else if (tone === "sincere") {
    a = mix(a, "#d8d2c8", 0.28);
    b = mix(b, "#d8d2c8", 0.28);
    c = mix(c, "#d8d2c8", 0.28);
  }
  return { bg, colors: [ink, a, b, c] };
}

/** The personality's way of moving. */
export function motionOf(tone: Tone): Motion {
  switch (tone) {
    case "wholesome":
      return { speed: 0.75, wobble: 0, heat: 0, jitter: 0, density: 0.95 };
    case "unhinged":
      return { speed: 1.1, wobble: 1, heat: 0, jitter: 1, density: 1.05 };
    case "spicy":
      return { speed: 1.55, wobble: 0.25, heat: 1, jitter: 0, density: 1.3 };
    case "sincere":
      return { speed: 0.5, wobble: 0, heat: 0, jitter: 0, density: 0.65 };
    default:
      return { speed: 1, wobble: 0, heat: 0, jitter: 0, density: 1 };
  }
}

/** A word or two for the occasion, as the greeting names it. */
export function occasionTitle(occasion: Occasion, custom: string): string {
  if (occasion === "custom") return custom.trim() || "Something worth marking";
  const label = occasionInfo(occasion).label;
  return label.replace(/\b\w/, (c) => c.toUpperCase());
}

/** What touching the art does, said once, quietly. */
export const TOUCH: Record<Scene, string> = {
  ...fromGallery((id) => GALLERY[id].touch),
  orbit: "tap to send a shooting star",
  lanterns: "tap to release a lantern",
  tide: "tap to make a wave",
  birthday: "tap to blow out the candles",
  christmas: "tap to shake off the snow",
  "new-year": "tap the sky",
  congratulations: "tap for more light",
  "thank-you": "tap anywhere",
  anniversary: "tap a thread",
  farewell: "tap to let a bird go",
  "get-well": "tap the ground to plant something",
  "good-luck": "there's a clover in here somewhere",
  encouragement: "tap it. it holds",
  friendship: "tap to change the colours",
  "just-because": "tap to send the line elsewhere",
  custom: "tap the confetti",
};

/** A few characters that stand for each occasion's artwork, for the occasion menu. */
export const MOTIF: Record<Occasion, string> = {
  birthday: "✦ ∗ +",
  christmas: "▲ · ▲",
  "new-year": "26→27",
  congratulations: "╲ │ ╱",
  "thank-you": "◦ ○ ◦",
  anniversary: "╱╳╲",
  farewell: "─ᵛ─",
  "get-well": "│ ✿",
  "good-luck": "─ ✤ ─",
  friendship: "╲╱╲╱",
  encouragement: "⠿ ⣿",
  "just-because": "╭─╯",
  custom: "· ✦ ·",
};

/** The gentler personalities set their headline like a sentence, not a sign. */
export function displayHeadline(text: string, tone: Tone): string {
  if (tone !== "wholesome" && tone !== "sincere") return text;
  if (text !== text.toUpperCase() || !/[A-Z]/.test(text)) return text;
  const lower = text.toLowerCase().replace(/\bi\b/g, "I");
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

/**
 * The year a New Year greeting arrives at: next year from October on, this
 * year until then. An undated card carries no year, so one opened again in
 * summer has to read as the one it was sent for, not the one to come.
 */
export function arrivingYear(greeting: Pick<Greeting, "d">, now: Date): number {
  const date = greeting.d ? new Date(`${greeting.d}T00:00:00Z`) : now;
  return date.getUTCMonth() >= 9 ? date.getUTCFullYear() + 1 : date.getUTCFullYear();
}

/** Unhinged headlines are set a little wrong: each word at its own size and angle, fixed by the seed. */
export function scatter(words: string[], seed: number): { size: number; turn: number; lift: number }[] {
  return words.map((_, i) => {
    const h = ((Math.imul(seed + i * 7919, 2654435761) >>> 0) % 1000) / 1000;
    const k = ((Math.imul(seed + i * 104729, 2246822519) >>> 0) % 1000) / 1000;
    return { size: 0.82 + h * 0.5, turn: (k - 0.5) * 5, lift: (h - 0.5) * 0.18 };
  });
}

/** How much of the art's height one line of the name may take. */
const NAME_SCALE: Partial<Record<Scene, number>> = {
  ...Object.fromEntries(GALLERY_IDS.flatMap((id) => (GALLERY[id].nameScale ? [[id, GALLERY[id].nameScale]] : []))),
  farewell: 0.4, christmas: 0.46, "get-well": 0.46,
};

/**
 * How big the name is drawn, and on how many lines: one, unless breaking it
 * at a space makes it a good deal larger (a long name on a phone). Monospaced,
 * so a line of n characters is 0.6em × n wide.
 */
export function nameFit(text: string, width: number, height: number, occasion: Scene): { size: number; lines: 1 | 2 } {
  const chars = [...text];
  const room = Math.max(40, width - 40);
  const scale = NAME_SCALE[occasion] ?? 0.52;
  const one = Math.min(height * scale, room / (Math.max(3, chars.length) * 0.6 + 0.2));
  let best = Infinity;
  chars.forEach((ch, i) => {
    if (ch === " ") best = Math.min(best, Math.max(i, chars.length - i - 1));
  });
  if (best === Infinity) return { size: one, lines: 1 };
  const two = Math.min(height * scale * 0.68, room / (Math.max(3, best) * 0.6 + 0.2));
  return two > one * 1.3 ? { size: two, lines: 2 } : { size: one, lines: 1 };
}
