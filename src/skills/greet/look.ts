import { rng } from "@/terminal/lib/seed";
import type { ArtId, Greeting, Occasion, Tone } from "./payload";
import { occasionInfo, transmissionLabel } from "./templates";

/**
 * How a received greeting is presented, decided from what the link already
 * carries: the occasion, the personality, the artwork and the seed. Nothing
 * new is stored, so every link ever made gets the new presentation, and the
 * recipient sees exactly the variation the sender previewed.
 *
 * Pure data, so it can be tested; Stage.tsx draws it.
 */

/**
 * centered: the artwork over the letter, both on the axis.
 * split:    the artwork beside the letter (stacked on a phone).
 * poster:   the occasion set large, like a headline on a wall.
 * quiet:    a small piece of art and a lot of silence; the words carry it.
 */
export type Composition = "centered" | "split" | "poster" | "quiet";
export type Atmosphere = "confetti" | "snow" | "sparks" | "petals" | "hearts" | "stars";

export interface Look {
  composition: Composition;
  /** The occasion line above the headline. */
  kicker: string;
  /** Set the words in a book face instead of the terminal's mono: for the gentler ones. */
  serif: boolean;
  atmosphere: Atmosphere;
  /** Two colours for the artwork and the particles, both quiet on black. */
  palette: { accent: string; tint: string };
  /** One line that lands after the reveal; empty when a joke would be wrong. */
  stamp: string;
  /** What the artwork says when it is touched, in order. */
  outcomes: string[];
}

const COMPOSITIONS: Record<Tone, Composition[]> = {
  sincere: ["quiet", "centered"],
  wholesome: ["centered", "quiet", "split"],
  witty: ["split", "centered", "poster"],
  unhinged: ["poster", "split"],
  spicy: ["poster", "split", "centered"],
};

const ATMOSPHERE: Record<ArtId, Atmosphere> = {
  cake: "confetti",
  tree: "snow",
  fireworks: "sparks",
  flowers: "petals",
  hearts: "hearts",
  gift: "confetti",
  trophy: "sparks",
  sky: "stars",
};

const PALETTE: Record<ArtId, { accent: string; tint: string }> = {
  cake: { accent: "#e9b8a4", tint: "#d8b878" },
  tree: { accent: "#d0675c", tint: "#93ba8c" },
  fireworks: { accent: "#e2c07c", tint: "#9fb4e2" },
  flowers: { accent: "#dc9fab", tint: "#a9c69b" },
  hearts: { accent: "#e2848f", tint: "#e0c08a" },
  gift: { accent: "#d8b878", tint: "#9fc4bd" },
  trophy: { accent: "#e2c07c", tint: "#efe2b8" },
  sky: { accent: "#cbc3ea", tint: "#eadfb4" },
};

/** Lines for the touched artwork: the funny set, and a gentle one for the sincere and sensitive. */
const OUTCOMES: Record<ArtId, { funny: string[]; gentle: string[] }> = {
  cake: {
    funny: [
      "Wish submitted successfully. Fulfillment SLA: unavailable.",
      "Candle shutdown completed without incident.",
      "Your request has been forwarded to the universe.",
      "The universe has acknowledged your request. Allegedly.",
    ],
    gentle: ["Make it a good one.", "Whatever you wished for, I hope it finds you."],
  },
  tree: {
    funny: ["Snow redistributed. Joy levels nominal.", "Seasonal cheer shaken loose. No rollback planned.", "The ornaments have been informed."],
    gentle: ["A little quiet, just for you.", "Warm wherever you are."],
  },
  fireworks: {
    funny: ["Celebration scaled horizontally.", "More fireworks. No change request required.", "Unexpected happiness event."],
    gentle: ["For everything ahead.", "Here's to what comes next."],
  },
  flowers: {
    funny: ["The bee has been notified.", "Pollination in progress. Please hold.", "Genuine sentiment. No rollback required."],
    gentle: ["Something growing, for you.", "Take your time. They'll keep."],
  },
  hearts: {
    funny: ["Human affection successfully delivered.", "Emotional availability detected.", "Recipient has been successfully appreciated."],
    gentle: ["You are cared about. That's the whole message.", "Still here. Still glad you are."],
  },
  gift: {
    funny: ["Happiness deployment completed.", "No meeting was required to make this happen.", "Unexpected happiness event."],
    gentle: ["It isn't much. It's yours.", "Opened with care."],
  },
  trophy: {
    funny: ["Achievement polished. No motivational meeting required.", "Recipient has been successfully appreciated.", "Your efforts have compiled successfully."],
    gentle: ["You earned this.", "Proud of you. Quietly, and a lot."],
  },
  sky: {
    funny: ["Wish accepted into the universal backlog.", "Star acknowledged. Allegedly.", "Your request is now someone else's problem: the universe's."],
    gentle: ["Make a wish. It stays between you and the sky.", "Wherever you're headed, may it be kind."],
  },
};

/** A line for the end of the reveal, for the occasions that can take one. */
const STAMPS: Partial<Record<Occasion, string>> = {
  birthday: "{to} has been upgraded. One more year, no breaking changes.",
  christmas: "Seasonal joy deployed to production.",
  "new-year": "Calendar migration successful. Same technical debt, better intentions.",
  congratulations: "Achievement unlocked.",
  "thank-you": "Gratitude delivered. No reply required.",
  friendship: "Friendship heartbeat: healthy.",
  "just-because": "No reason. That was the reason.",
};

const FUNNY: Tone[] = ["witty", "unhinged", "spicy"];

/** The artwork that suits each occasion, its usual one first. "Another version" moves through these. */
const ARTS_FOR: Record<Occasion, ArtId[]> = {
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

export function artsFor(occasion: Occasion): ArtId[] {
  return ARTS_FOR[occasion];
}

export function lookOf(greeting: Greeting): Look {
  const random = rng((greeting.s ^ 0x5bd1e995) >>> 0);
  const sensitive = Boolean(occasionInfo(greeting.o).sensitive);
  const gentle = greeting.p === "sincere" || sensitive;
  const options = gentle ? COMPOSITIONS.sincere : COMPOSITIONS[greeting.p];
  const composition = options[Math.floor(random() * options.length) % options.length];
  const lines = OUTCOMES[greeting.a][gentle ? "gentle" : "funny"];
  // start the outcomes somewhere different for each greeting, then go round
  const start = Math.floor(random() * lines.length);
  const outcomes = lines.map((_, i) => lines[(start + i) % lines.length]);
  const stamp = !gentle && FUNNY.includes(greeting.p) ? (STAMPS[greeting.o] ?? "").replace(/\{to\}/g, greeting.to) : "";
  return {
    composition,
    kicker: transmissionLabel(greeting.o, greeting.c, greeting.p),
    serif: gentle || greeting.p === "wholesome",
    atmosphere: ATMOSPHERE[greeting.a],
    palette: PALETTE[greeting.a],
    stamp,
    outcomes,
  };
}

export interface Particle {
  ch: string;
  /** Position, percent of the stage. */
  x: number;
  y: number;
  /** Seconds. */
  delay: number;
  duration: number;
  /** 0.6–1.4 */
  size: number;
  /** Which colour: 0 dim, 1 accent, 2 tint. */
  tone: 0 | 1 | 2;
}

const GLYPHS: Record<Atmosphere, string[]> = {
  confetti: ["*", "+", "~", "o", "'", "·"],
  snow: ["*", "·", ".", "+", "·"],
  sparks: ["·", "+", "*", "·"],
  petals: ["°", "~", "'", "·"],
  hearts: ["♡", "·", "♡", "·"],
  stars: ["·", "+", "·", "*", "·"],
};

/** The drifting characters behind a greeting: fixed by the seed, so a replay looks the same. */
export function particles(greeting: Greeting, count: number): Particle[] {
  const random = rng((greeting.s ^ 0x27d4eb2f) >>> 0);
  const glyphs = GLYPHS[ATMOSPHERE[greeting.a]];
  return Array.from({ length: count }, () => ({
    ch: glyphs[Math.floor(random() * glyphs.length)],
    x: Math.round(random() * 1000) / 10,
    y: Math.round(random() * 1000) / 10,
    delay: Math.round(random() * 140) / 10,
    duration: 9 + Math.round(random() * 90) / 10,
    size: 0.6 + Math.round(random() * 80) / 100,
    tone: (Math.floor(random() * 5) % 3) as 0 | 1 | 2,
  }));
}
