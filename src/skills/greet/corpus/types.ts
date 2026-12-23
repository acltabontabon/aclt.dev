import type { Occasion, Relation, Tone } from "../payload";

/**
 * The greeting corpus: hand-picked sentence fragments, per language, that
 * generate.ts assembles into a greeting. One file per language (en.ts,
 * fil.ts, taglish.ts), each written natively, not translated.
 *
 * Placeholders: {to} is the recipient's name, {what} a custom occasion
 * ("passing the bar"), {WHAT} the same in capitals (headlines only).
 *
 * A line may be limited to some relationships: { t: "…", rel: ["partner"] }.
 * Everything else suits anyone: friend, colleague, family, partner, someone.
 *
 * Sentences that ship become part of every link ever made (phrases.ts is
 * append-only), so fix a typo by adding the corrected line, not by editing.
 */
export type Line = string | { t: string; rel: Relation[] };

export interface OccasionCorpus {
  /** Short, in capitals, ≤ 40 characters. sincere: warm. playful: light. absurd: deadpan. */
  headlines: { sincere: string[]; playful: string[]; absurd: string[] };
  /** The first line, addressing {to} by name. */
  openings: Line[];
  /** Light, everyday, relatable humour about the occasion. No jargon needed. */
  observations: Line[];
  /** Deadpan, absurd, occasionally unhinged humour. Mostly not about software. Never mean. */
  absurd: Line[];
  /** Sincere wishes for the occasion. Must read naturally after "All jokes aside," with the first letter lowered. */
  wishes: Line[];
}

/**
 * One personality's own way of saying it, for one occasion: what makes a
 * witty card read nothing like a heartfelt one. The generator prefers these
 * over the shared lists above, so changing the personality changes the card.
 */
export interface VoiceLines {
  /** Capitals, ≤ 40 characters; {WHAT} for a custom occasion. */
  headlines: string[];
  /** The first line, addressing {to} by name, in this voice. ≤ 180 characters. */
  openings: Line[];
  /** The heart of the card in this voice: one to three sentences, ≤ 280 characters. */
  middles: Line[];
  /** A wish in this voice that reads on its own and after "All jokes aside," with its first letter lowered. ≤ 180 characters. */
  wishes: Line[];
}

export interface Voice {
  /** Sign-offs in this voice, for the end of a letter. No placeholders. */
  closings: string[];
  /** Unhinged and Extra Spicy leave out the sensitive occasions (farewell, get well, encouragement): they're never used there. */
  occasions: Partial<Record<Occasion, VoiceLines>>;
}

export interface LanguageCorpus {
  /** What a custom occasion is called while nobody has said what it is: "Here's to this." */
  unnamed: string;
  /** Turns from a joke to sincerity, ending in a comma: "All jokes aside,". */
  turns: string[];
  /** A whole thought stays together, including a joke's setup and payoff. */
  passages: Record<Occasion, { warm: string[]; dry: string[]; wild?: string[]; ending: string }>;
  personal: Record<Relation, string[]>;
  /** Short heartfelt lines. */
  sincere: Line[];
  /** One warm line about the relationship itself. */
  relation: Record<Relation, string[]>;
  closings: { warm: string[]; playful: string[]; absurd: string[] };
  /** Postscripts for Extra Spicy, starting "P.S.". */
  ps: string[];
  occasions: Record<Occasion, OccasionCorpus>;
  /** Each personality's own lines (corpus/voices/). */
  voices?: Partial<Record<Tone, Voice>>;
}
