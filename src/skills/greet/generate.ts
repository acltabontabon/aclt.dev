import { rng } from "@/terminal/lib/seed";
import type { LanguageCorpus, Line, OccasionCorpus } from "./corpus/types";
import { LIMITS, type Occasion, type Relation, type Tone } from "./payload";
import { effectiveTone, lowerFirst, occasionInfo } from "./templates";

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

export type Length = "note" | "card" | "letter";

export interface GenerateInput {
  length?: Length;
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
    // Once a small pool is exhausted, cycle back to the least recently seen.
    const chosen = fresh.length ? fresh[Math.floor(random() * fresh.length)] : [...avoid].find((line) => suitable.includes(line));
    if (!chosen) return "";
    used.push(chosen);
    return chosen;
  };

  const length = input.length ?? "card";
  const passage = corpus.passages[input.occasion];
  const gentle = tone === "wholesome" || tone === "sincere";
  const wild = tone === "unhinged" || tone === "spicy";
  const headlines = pool.headlines[HEADLINE[tone]].filter((line) => [...fill(line)].length <= LIMITS.h);
  const headline = fill(pick(headlines));
  // Keep the beginning stable as the sender tries different lengths.
  const opening = fill(pick(pool.openings));
  const wish = fill(pick(pool.wishes));
  const paragraphs = [opening];
  if (length === "note") {
    const line = tone === "sincere" ? corpus.sincere : wild ? pool.absurd : pool.observations;
    if (tone !== "wholesome") paragraphs.push(fill(pick(line)));
    paragraphs.push(wish);
    if (tone === "spicy") paragraphs.push(pick(corpus.ps));
  } else {
    const scenes = gentle ? passage.warm : wild ? passage.wild ?? pool.absurd : passage.dry;
    // On subsequent drafts alternate the longer scenes with one-liners
    // instead of bouncing between the same two paragraphs forever.
    const backup = gentle ? corpus.sincere : wild ? pool.absurd : pool.observations;
    const seen = scenes.every((line) => avoid.has(textOf(line)));
    const useBackup = seen && random() < 0.55;
    paragraphs.push(fill(pick(useBackup ? backup : scenes)));
    if (tone === "spicy") paragraphs.push(fill(pick(pool.absurd)));
    const personal = length === "letter" || tone === "sincere";
    const relation = pick((personal ? corpus.personal : corpus.relation)[input.relation]);
    if (tone === "sincere" && length === "letter" && !useBackup && (input.relation === "friend" || input.relation === "family" || input.relation === "partner")) {
      paragraphs.push(fill(pick(corpus.sincere)));
    }
    if (gentle) paragraphs.push(relation, wish);
    else paragraphs.push(pick(corpus.turns) + " " + lowerFirst(wish), relation);

    if (length === "letter") {
      if (tone === "spicy") paragraphs.push(pick(corpus.closings.absurd));
      else if (tone === "unhinged") paragraphs.push(fill(pick(pool.absurd)));
      else if (tone === "witty" && avoid.has(passage.ending) && !occasionInfo(input.occasion).sensitive) paragraphs.push(pick(corpus.closings.playful));
      else if (tone === "wholesome" && avoid.has(passage.ending) && input.relation === "family") paragraphs.push(pick(corpus.closings.warm));
      else paragraphs.push(pick([passage.ending]));
    }
    if (tone === "spicy") paragraphs.push(pick(corpus.ps));
  }

  // Even an unusually long name and custom occasion must leave the ending intact.
  const parts = paragraphs.filter(Boolean);
  while ([...parts.join("\n\n")].length > LIMITS.b && parts.length > 2) parts.splice(1, 1);
  const body = parts.join("\n\n");
  return { headline, body, softened: tone !== input.tone, used };
}

/** Every sentence a corpus can contribute, placeholders and all, in a stable order. */
export function corpusPhrases(corpus: LanguageCorpus): string[] {
  const out: string[] = [];
  const add = (lines: readonly Line[]) => lines.forEach((line) => out.push(textOf(line)));
  for (const scene of Object.values(corpus.passages)) {
    add(scene.warm);
    add(scene.dry);
    add(scene.wild ?? []);
    out.push(scene.ending);
  }
  Object.values(corpus.personal).forEach(add);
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
