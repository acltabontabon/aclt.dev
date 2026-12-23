import { rng } from "@/terminal/lib/seed";
import type { LanguageCorpus, Line, OccasionCorpus } from "./corpus/types";
import { LIMITS, type Occasion, type Relation, type Tone } from "./payload";
import { effectiveTone, lowerFirst, occasionInfo } from "./templates";

/**
 * Builds a greeting from the corpus (corpus/*.ts): a shape is picked for the
 * personality (which kinds of sentence, in what order, how long), then each
 * slot is filled with a sentence of that kind, from the personality's own
 * voice first (corpus/voices/), so a witty card and a heartfelt one share
 * nothing but the occasion. No sentence appears twice in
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

const TONE_OFFSET: Record<Tone, number> = { wholesome: 1, sincere: 2, witty: 3, unhinged: 4, spicy: 5 };

const textOf = (line: Line) => (typeof line === "string" ? line : line.t);
const fits = (line: Line, relation: Relation) => typeof line === "string" || line.rel.includes(relation);

export function generate(corpus: LanguageCorpus, input: GenerateInput): Generated {
  const random = rng(input.seed || 1);
  const avoid = input.avoid ?? new Set<string>();
  const tone = effectiveTone(input.occasion, input.tone);
  const pool = corpus.occasions[input.occasion];
  const used: string[] = [];

  const name = input.to.trim() || "you";
  const what = input.custom.trim() || corpus.unnamed;
  // Insert a name or occasion once, literally, even if it contains $& or {what}.
  const fill = (text: string) => text.replace(/\{(to|what|WHAT)\}/g, (_, key) => key === "to" ? name : key === "what" ? what : what.toUpperCase());

  /** One sentence from a list: suitable, unused in this greeting, and fresh if possible. */
  const pick = (lines: readonly Line[], from = random): string => {
    const suitable = lines.filter((line) => fits(line, input.relation)).map(textOf).filter((text) => !used.includes(text));
    const fresh = suitable.filter((text) => !avoid.has(text));
    // Once a small pool is exhausted, cycle back to the least recently seen.
    const chosen = fresh.length ? fresh[Math.floor(from() * fresh.length)] : [...avoid].find((line) => suitable.includes(line));
    if (!chosen) return "";
    used.push(chosen);
    return chosen;
  };

  const voiceOf = corpus.voices?.[tone];
  const voice = voiceOf?.occasions[input.occasion];
  /** The personality's own line while it has a fresh one, else the shared list. */
  const own = (mine: readonly Line[] | undefined, shared: readonly Line[]): string => {
    const fresh = (mine ?? []).filter((line) => fits(line, input.relation)).map(textOf).filter((text) => !used.includes(text) && !avoid.has(text));
    return fresh.length ? pick(mine!) : pick(shared.length ? shared : mine ?? []);
  };

  const length = input.length ?? "card";
  const passage = corpus.passages[input.occasion];
  const gentle = tone === "wholesome" || tone === "sincere";
  const wild = tone === "unhinged" || tone === "spicy";
  const headlines = pool.headlines[HEADLINE[tone]].filter((line) => [...fill(line)].length <= LIMITS.h);
  const ownHeadlines = (voice?.headlines ?? []).filter((line) => [...fill(line)].length <= LIMITS.h);
  const headline = fill(own(ownHeadlines, headlines));
  // Keep the beginning stable as the sender tries different lengths.
  const opening = fill(own(voice?.openings, pool.openings));
  const wish = fill(own(voice?.wishes, pool.wishes));
  const paragraphs = [opening];
  let relationLine = "";
  if (length === "note") {
    const line = tone === "sincere" ? corpus.sincere : wild ? pool.absurd : pool.observations;
    if (voice?.middles.length) paragraphs.push(fill(own(voice.middles, line)));
    else if (tone !== "wholesome") paragraphs.push(fill(pick(line)));
    paragraphs.push(wish);
    if (tone === "spicy") paragraphs.push(pick(corpus.ps));
  } else {
    const scenes = gentle ? passage.warm : wild ? passage.wild ?? pool.absurd : passage.dry;
    // On subsequent drafts alternate the longer scenes with one-liners
    // instead of bouncing between the same two paragraphs forever.
    const backup = gentle ? corpus.sincere : wild ? pool.absurd : pool.observations;
    const seen = scenes.every((line) => avoid.has(textOf(line)));
    const useBackup = seen && random() < 0.55;
    // the personality's own middle most of the time, the longer shared scenes now and then
    if (voice?.middles.length && random() < 0.65) paragraphs.push(fill(own(voice.middles, useBackup ? backup : scenes)));
    else paragraphs.push(fill(pick(useBackup ? backup : scenes)));
    if (tone === "spicy") paragraphs.push(fill(pick(pool.absurd)));
    const personal = length === "letter" || tone === "sincere";
    // drawn on the personality's own luck, so a new personality brings a new line about the two of you too
    const relation = pick((personal ? corpus.personal : corpus.relation)[input.relation], rng(((input.seed || 1) * 31 + TONE_OFFSET[tone]) >>> 0));
    relationLine = relation;
    if (tone === "sincere" && length === "letter" && !useBackup && (input.relation === "friend" || input.relation === "family" || input.relation === "partner")) {
      paragraphs.push(fill(pick(corpus.sincere)));
    }
    if (gentle) paragraphs.push(relation, wish);
    else paragraphs.push(pick(corpus.turns) + " " + lowerFirst(wish), relation);

    if (length === "letter") {
      if (voiceOf?.closings.length && random() < 0.5) paragraphs.push(pick(voiceOf.closings));
      else if (tone === "spicy") paragraphs.push(pick(corpus.closings.absurd));
      else if (tone === "unhinged") paragraphs.push(fill(pick(pool.absurd)));
      else if (tone === "witty" && avoid.has(passage.ending) && !occasionInfo(input.occasion).sensitive) paragraphs.push(pick(corpus.closings.playful));
      else if (tone === "wholesome" && avoid.has(passage.ending) && input.relation === "family") paragraphs.push(pick(corpus.closings.warm));
      else paragraphs.push(pick([passage.ending]));
    }
    if (tone === "spicy") paragraphs.push(pick(corpus.ps));
  }

  // Even an unusually long name and custom occasion must leave the ending intact. What gives way is
  // the smallest paragraph whose leaving is enough (else the longest), never the opening, the wish,
  // the line about the two of you or the ending, so a long letter stays the longest of the three.
  const parts = paragraphs.filter(Boolean);
  const size = () => [...parts.join("\n\n")].length;
  while (size() > LIMITS.b && parts.length > 2) {
    const keep = (text: string, i: number) => i === 0 || i === parts.length - 1 || text.includes(wish) || text === relationLine;
    const spare = parts.map((text, i) => ({ text, i })).filter(({ text, i }) => !keep(text, i));
    if (!spare.length) {
      parts.splice(1, 1);
      continue;
    }
    const over = size() - LIMITS.b;
    const enough = spare.filter(({ text }) => [...text].length + 2 >= over).sort((a, b) => a.text.length - b.text.length)[0];
    const longest = [...spare].sort((a, b) => b.text.length - a.text.length)[0];
    parts.splice((enough ?? longest).i, 1);
  }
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
  for (const voice of Object.values(corpus.voices ?? {})) {
    add(voice.closings);
    for (const lines of Object.values(voice.occasions)) {
      add(lines.headlines);
      add(lines.openings);
      add(lines.middles);
      add(lines.wishes);
    }
  }
  return [...new Set(out)];
}
