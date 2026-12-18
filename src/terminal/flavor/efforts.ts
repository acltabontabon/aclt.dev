import type { Depth, EffortId } from "../types";

/**
 * Noodle effort: how much of what's there a response shows.
 *
 * `depth` is the only thing here with functional meaning. Effort never adds a
 * fact, changes a result, slows an answer down or pretends to think harder:
 * Instant shows the answer, Al dente the answer and why, Slow-cooked the
 * answer, why, and the fine print. Who is talking, and the jokes, belong to the
 * personality (models.ts), so the two compose without knowing about each other.
 */
export interface Effort {
  id: EffortId;
  label: string;
  depth: Depth;
  /** What it's like, in its own words: the menu's line. */
  note: string;
  /** What it actually shows, plainly. */
  shows: string;
  /** The small bowl on the control, and its steam. */
  bowl: string;
  steam: string[];
  /** Said once, quietly, under the prompt after its name when it's chosen: short, so it never has to be cut off. */
  chosen: string;
}

export const EFFORTS: Effort[] = [
  {
    id: "instant",
    label: "Instant",
    depth: 0,
    note: "Just give me the damn answer.",
    shows: "the answer",
    bowl: "\\_/  ",
    steam: [" ~   ", "  ~  ", "   ~ "],
    chosen: "Just the answer.",
  },
  {
    id: "aldente",
    label: "Al dente",
    depth: 1,
    note: "The recommended amount of overthinking.",
    shows: "the answer, and why",
    bowl: "\\≋/  ",
    steam: ["~ ~  ", " ~ ~ ", "~ ~  ", " ~  ~"],
    chosen: "Recommended overthinking.",
  },
  {
    id: "slow",
    label: "Slow-cooked",
    depth: 2,
    note: "Fine. Let's unpack this.",
    shows: "the answer, why, and the fine print",
    bowl: "\\≋≋≋/",
    steam: ["~ ~ ~", " ~ ~ ", "~ ~ ~", " ~ ~~"],
    chosen: "Fine. Unpacking everything.",
  },
];

export const DEFAULT_EFFORT: EffortId = "aldente";

export function effortOf(id: EffortId): Effort {
  return EFFORTS.find((e) => e.id === id) ?? EFFORTS[1];
}

/** "slow-cooked", "al dente", "max" → an effort id. */
export function parseEffort(text: string): EffortId | undefined {
  const key = text.toLowerCase().replace(/[^a-z]/g, "");
  if (!key) return undefined;
  const names: Record<EffortId, string[]> = {
    instant: ["instant", "low", "fast", "quick", "minimal"],
    aldente: ["aldente", "dente", "default", "medium", "balanced", "normal"],
    slow: ["slow", "slowcooked", "cooked", "high", "max"],
  };
  for (const id of Object.keys(names) as EffortId[]) {
    if (names[id].includes(key)) return id;
  }
  return EFFORTS.find((e) => e.id.startsWith(key))?.id;
}

/** An effort as stored by an older visit: Extra spicy and Forbidden Broth were simply more. */
export function migrateEffort(value: unknown): EffortId | undefined {
  if (value === "spicy" || value === "forbidden") return "slow";
  return EFFORTS.some((e) => e.id === value) ? (value as EffortId) : undefined;
}
