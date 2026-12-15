/**
 * The noodles come in the terminal's noodle efforts, plus extra spicy (how
 * Unhinged serves them) and the Forbidden Broth, for whoever finds it. A
 * variety is only a palette and a few numbers: the same bowl, the same
 * noodles, the same hands, cooked differently.
 */
export type VarietyId = "instant" | "aldente" | "slow" | "spicy" | "forbidden";

export type Kind = "egg" | "nori" | "negi" | "chashu" | "naruto" | "chili" | "duck";

export interface Variety {
  id: VarietyId;
  name: string;
  /** Broth: deep and surface colours, and what floats in it. */
  broth: [string, string];
  oil: string;
  /** Noodles: body, glyph texture, gloss. */
  noodle: [string, string, string];
  /** How many strands a full bowl holds. */
  strands: number;
  /** Wavy instant-noodle kinks, 0 for straight. */
  wave: number;
  /** Glyphs the noodles are written in. */
  glyphs: string;
  /** How fast life goes: the current, the steam. */
  pace: number;
  /** Steam: how much, and its glyphs. */
  steam: number;
  steamGlyphs: string;
  /** What's in it when it's served. */
  toppings: Kind[];
  /** Floating, a little: the forbidden one. */
  lift: number;
  /** Specks in the broth: [glyphs, colour]. */
  specks?: [string, string];
}

export const VARIETIES: Variety[] = [
  {
    id: "instant",
    name: "instant",
    broth: ["#5d3914", "#b9853e"],
    oil: "#e0a54e",
    noodle: ["#e9d595", "#c9ad5c", "#fff6d8"],
    strands: 9,
    wave: 1,
    glyphs: "~≈∿~",
    pace: 1,
    steam: 0.7,
    steamGlyphs: "~ ∿ ) ( '",
    toppings: ["negi"],
    lift: 0,
    specks: ["·.·", "#d98a3a"],
  },
  {
    id: "aldente",
    name: "al dente",
    broth: ["#4a2c10", "#a87632"],
    oil: "#e8b65c",
    noodle: ["#e3bd6e", "#b8913f", "#fff1cc"],
    strands: 11,
    wave: 0,
    glyphs: "─~─∼",
    pace: 1,
    steam: 1,
    steamGlyphs: "~ ∿ ≈ ) ( ⌇",
    toppings: ["egg", "negi", "nori"],
    lift: 0,
  },
  {
    id: "slow",
    name: "slow-cooked",
    broth: ["#2a170a", "#6e4520"],
    oil: "#c9934b",
    noodle: ["#d6a85a", "#9e7634", "#f3dcaa"],
    strands: 12,
    wave: 0,
    glyphs: "─∼─~",
    pace: 0.7,
    steam: 1.35,
    steamGlyphs: "~ ∿ ≈ ⌇ ( )",
    toppings: ["chashu", "egg", "negi"],
    lift: 0,
  },
  {
    id: "spicy",
    name: "extra spicy",
    broth: ["#3e120a", "#9a3a1c"],
    oil: "#e2552e",
    noodle: ["#e6b166", "#b5743a", "#ffe6c4"],
    strands: 11,
    wave: 0,
    glyphs: "─~─∼",
    pace: 1.2,
    steam: 1.15,
    steamGlyphs: "~ ∿ ≈ ) (",
    toppings: ["chili", "negi", "chashu"],
    lift: 0,
    specks: ["∗·∗", "#e0482a"],
  },
  {
    id: "forbidden",
    name: "forbidden broth",
    broth: ["#120a22", "#3b2466"],
    oil: "#9fd8ff",
    noodle: ["#e8cf8a", "#9a86d8", "#ffffff"],
    strands: 10,
    wave: 0,
    glyphs: "∞~∿≋",
    pace: 0.85,
    steam: 1,
    steamGlyphs: "✦ · ✧ ⋆ ∘",
    toppings: ["naruto", "egg"],
    lift: 1,
    specks: ["✦·✧·", "#b9a4ff"],
  },
];

export const variety = (id: VarietyId) => VARIETIES.find((v) => v.id === id) ?? VARIETIES[1];
