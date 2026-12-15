import { rng } from "@/terminal/lib/seed";
import type { LanguageCorpus, Line, OccasionCorpus } from "./corpus/types";
import type { Occasion, Relation, Tone } from "./payload";
import { effectiveTone, lowerFirst } from "./templates";

/**
 * Builds a greeting from the corpus (corpus/*.ts): a shape is picked for the
 * personality (which kinds of sentence, in what order, how long), then each
 * slot is filled with a sentence of that kind. No sentence appears twice in
 * one greeting, relationship-specific lines only go to that relationship,
 * and sentences used recently in this visit are passed over while there are
 * others, so "another version" reads like another version.
 *
 * Pure and seeded: the same input gives the same greeting. The link stores
 * the wording itself, never how it was made, so this can change freely.
 */

export interface GenerateInput {
  occasion: Occasion;
  /** A custom occasion's name. */
  custom: string;
  to: string;
  tone: Tone;
  relation: Relation;
  seed: number;
  /** Sentences shown recently: avoided while there's anything else. */
  avoid?: ReadonlySet<string>;
}

export interface Generated {
  headline: string;
  body: string;
  /** Set when a playful personality was toned down for a sensitive occasion. */
  softened: boolean;
  /** The sentences used, as written in the corpus: for the caller's recent list. */
  used: string[];
}

type Slot = "opening" | "observation" | "absurd" | "wish" | "turnWish" | "relation" | "sincere" | "closing" | "ps" | "gap";

/**
 * Each personality's possible shapes: short, medium and long, roughly. The
 * sender's own signature follows the body, so a sign-off is a choice, not a
 * habit: many shapes simply end on the wish or the relationship line.
 * Wholesome is a card (wishes, said plainly); Witty turns one or two dry
 * observations into a wish; Unhinged is absurd lines only and never signs
 * off, though it may get the last, deadpan word; Extra Spicy is long, mixes
 * everything, signs off theatrically and always has a P.S.
 */
const SHAPES: Record<Tone, Slot[][]> = {
  wholesome: [
    ["opening", "gap", "wish", "relation"],
    ["opening", "gap", "wish", "gap", "closing"],
    ["opening", "gap", "wish", "wish", "gap", "relation", "gap", "closing"],
  ],
  witty: [
    ["opening", "gap", "observation", "gap", "turnWish"],
    ["opening", "gap", "observation", "observation", "gap", "turnWish", "relation"],
    ["opening", "observation", "gap", "turnWish", "gap", "closing"],
  ],
  unhinged: [
    ["opening", "gap", "absurd", "absurd", "gap", "turnWish"],
    ["opening", "gap", "absurd", "gap", "absurd", "gap", "turnWish", "gap", "absurd"],
    ["opening", "gap", "absurd", "absurd", "absurd", "gap", "turnWish", "relation"],
  ],
  spicy: [
    ["opening", "gap", "absurd", "observation", "absurd", "gap", "turnWish", "relation", "gap", "closing", "gap", "ps"],
    ["opening", "gap", "observation", "absurd", "gap", "absurd", "absurd", "gap", "turnWish", "relation", "gap", "ps"],
    ["opening", "gap", "absurd", "absurd", "observation", "absurd", "gap", "turnWish", "relation", "gap", "closing", "gap", "ps"],
  ],
  sincere: [
    ["opening", "gap", "sincere", "gap", "wish", "relation", "gap", "closing"],
    ["opening", "gap", "sincere", "sincere", "gap", "wish", "wish", "gap", "relation"],
  ],
};

const CLOSING: Record<Tone, keyof LanguageCorpus["closings"]> = {
  wholesome: "warm",
  sincere: "warm",
  witty: "playful",
  unhinged: "absurd",
  spicy: "absurd",
};

const HEADLINE: Record<Tone, keyof OccasionCorpus["headlines"]> = {
  wholesome: "sincere",
  sincere: "sincere",
  witty: "playful",
  unhinged: "absurd",
  spicy: "absurd",
};

const textOf = (line: Line) => (typeof line === "string" ? line : line.t);
const fits = (line: Line, relation: Relation) => typeof line === "string" || line.rel.includes(relation);

export function generate(corpus: LanguageCorpus, input: GenerateInput): Generated {
  const random = rng(input.seed || 1);
  const avoid = input.avoid ?? new Set<string>();
  const tone = effectiveTone(input.occasion, input.tone);
  const pool = corpus.occasions[input.occasion];
  const used: string[] = [];

  const name = input.to.trim() || "you";
  const what = input.custom.trim() || "this";
  // Insert a name or occasion once, literally, even if it contains $& or {what}.
  const fill = (text: string) => text.replace(/\{(to|what|WHAT)\}/g, (_, key) => key === "to" ? name : key === "what" ? what : what.toUpperCase());

  /** One sentence from a list: suitable, unused in this greeting, and fresh if possible. */
  const pick = (lines: readonly Line[]): string => {
    const suitable = lines.filter((line) => fits(line, input.relation)).map(textOf).filter((text) => !used.includes(text));
    const fresh = suitable.filter((text) => !avoid.has(text));
    const from = fresh.length > 0 ? fresh : suitable;
    if (from.length === 0) return "";
    const chosen = from[Math.floor(random() * from.length) % from.length];
    used.push(chosen);
    return chosen;
  };

  const shapes = SHAPES[tone];
  const shape = shapes[Math.floor(random() * shapes.length) % shapes.length];
  const headline = fill(pick(pool.headlines[HEADLINE[tone]]));

  const lines: string[] = [];
  for (const slot of shape) {
    switch (slot) {
      case "gap":
        lines.push("");
        break;
      case "opening":
        lines.push(fill(pick(pool.openings)));
        break;
      case "observation":
        lines.push(fill(pick(pool.observations)));
        break;
      case "absurd":
        lines.push(fill(pick(pool.absurd)));
        break;
      case "wish":
        lines.push(fill(pick(pool.wishes)));
        break;
      case "turnWish": {
        const turn = pick(corpus.turns);
        const wish = fill(pick(pool.wishes));
        lines.push(turn && wish ? `${turn} ${lowerFirst(wish)}` : wish);
        break;
      }
      case "relation":
        lines.push(fill(pick(corpus.relation[input.relation])));
        break;
      case "sincere":
        lines.push(fill(pick(corpus.sincere)));
        break;
      case "closing":
        // a letter's "With love," waits for a signature; here the sender's own words or nothing follow, so it ends
        lines.push(fill(pick(corpus.closings[CLOSING[tone]])).replace(/,$/, "."));
        break;
      case "ps":
        lines.push(fill(pick(corpus.ps)));
        break;
    }
  }

  const body = lines
    // a slot with nothing left to say just disappears
    .filter((line, i, all) => line !== "" || (i > 0 && all[i - 1] !== ""))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return { headline, body, softened: tone !== input.tone, used };
}

/** Every sentence a corpus can contribute, placeholders and all, in a stable order. */
export function corpusPhrases(corpus: LanguageCorpus): string[] {
  const out: string[] = [];
  const add = (lines: readonly Line[]) => lines.forEach((line) => out.push(textOf(line)));
  add(corpus.turns);
  add(corpus.sincere);
  Object.values(corpus.relation).forEach(add);
  Object.values(corpus.closings).forEach(add);
  add(corpus.ps);
  for (const occasion of Object.values(corpus.occasions)) {
    Object.values(occasion.headlines).forEach(add);
    add(occasion.openings);
    add(occasion.observations);
    add(occasion.absurd);
    add(occasion.wishes);
  }
  return [...new Set(out)];
}
