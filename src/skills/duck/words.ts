import { hash2 } from "../greet/art/engine";

/**
 * The duck's voice: dry, brief, and mostly silent. Lines by moment, picked
 * deterministically from the block's seed and a counter, never the same line
 * twice in a session while another is left. The duck never claims to have
 * understood anything; when it reacts to what was written, it quotes it.
 */

export type Moment = "arrive" | "capture" | "suspect" | "poke" | "skip" | "spent" | "long" | "solved" | "next" | "enough" | "resume" | "forget" | "copied" | "empty";

const LINES: Record<Moment, readonly string[]> = {
  arrive: [
    "Take your time. I have nowhere to be.",
    "Start anywhere. The middle is fine.",
    "Explain it as if to a duck. That part is taken care of.",
    "No judgment. Only quack.",
  ],
  capture: ["Go on.", "Mm.", "And then?", "Interesting.", "Perhaps explain that part again.", "The duck is following. Roughly.", "Noted. Not by me. I can't write."],
  // {word} is the visitor's own word, quoted back
  suspect: ["“{word}” is doing a lot of work there.", "You said “{word}”. The duck suspects an assumption.", "“{word}”. Have you verified that?"],
  poke: [
    "Quack.",
    "Yes?",
    "The duck is not a button. The duck allows it.",
    "That tickles. Back to the problem.",
    "Quack. No further comment.",
    "The duck remains available for further non-consulting services.",
  ],
  skip: ["Fair. Another one.", "Skipping is a valid strategy.", "That one wasn't for you. Try this."],
  spent: ["The duck is out of questions. That has never happened before.", "That's every question the duck has. The rest is up to you."],
  long: ["You've written a lot. Is any of it the answer?", "Still here. Still floating."],
  solved: ["You solved it. I contributed absolutely nothing.", "Well done. I'll take no credit. Some credit.", "Solved. The duck will be insufferable about this."],
  next: ["A plan. The duck approves of plans it doesn't have to run.", "Go and try it. The duck will be here, floating."],
  enough: ["That's enough for now. The problem will keep.", "Step away. The pond isn't going anywhere."],
  resume: ["Back in the water, then.", "The duck never left."],
  forget: ["Forgotten. The duck is exceptionally good at that.", "Gone. The duck remembers nothing. It never did."],
  copied: ["Copied. The duck kept no copy."],
  empty: ["Nothing written. Sometimes that's the answer."],
};

export interface Voice {
  /** What it says, or null for silence. */
  text: string | null;
  /** Changes with every line, so the same words twice still fade in again. */
  key: number;
  /** Stays until the next line, instead of fading. */
  hold?: boolean;
}

/** Remembers what was said in this session, so lines don't repeat while there are others. */
export class Speaker {
  private said = new Set<string>();
  private count = 0;
  private seed: number;

  constructor(seed: number) {
    this.seed = seed;
  }

  say(moment: Moment, vars: Record<string, string> = {}): string {
    const lines = LINES[moment];
    const fresh = lines.filter((l) => !this.said.has(l));
    const pool = fresh.length ? fresh : lines;
    const line = pool[Math.floor(hash2(this.seed, this.count++, moment.length * 31) * pool.length)];
    this.said.add(line);
    const text = line.replace(/\{(\w+)\}/g, (_, k: string) => vars[k] ?? "");
    // a quoted word that opens the line opens it with a capital
    return text.replace(/^“(\p{Ll})/u, (_, c: string) => `“${c.toUpperCase()}`);
  }

  /**
   * Whether to remark on a note at all. The first one gets an answer; after
   * that, roughly one in four, and never two in a row.
   */
  speaks(index: number, lastSpoke: number): boolean {
    if (index === 0) return true;
    if (lastSpoke === index - 1) return false;
    return hash2(this.seed, index, 77) < 0.26;
  }
}

/** The first line of a fresh pond: always the same for a given seed, so prerendering agrees. */
export function arrival(seed: number): string {
  const lines = LINES.arrive;
  return lines[seed % lines.length];
}

export { LINES };
