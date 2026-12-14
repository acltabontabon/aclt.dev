import type { Mode } from "./draw";

/**
 * The docket: the question and the candidates, as typed, pasted or passed on
 * the command line. Names are cleaned (bullets and numbering at the start of
 * a pasted line, extra spaces), cut to a sensible length, and kept once each,
 * ignoring case, so nobody gets two tickets.
 */

export const LIMITS = { names: 100, length: 60, question: 140, dice: 100 } as const;

/** One name per comma, semicolon, tab or line. `loose` also splits on " or " and " vs " (the command line: `/decide tea or coffee`). */
export function splitNames(text: string, loose = false): string[] {
  const separators = loose ? /\r?\n|[,;\t]|\s+or\s+|\s+vs\.?\s+|\s+versus\s+/i : /\r?\n|[,;\t]/;
  return text
    .split(separators)
    .map(clean)
    .filter(Boolean);
}

/** "1. Ana", "- Ben", "• Carla", "[ ] Dee": the name, not its bullet. */
export function clean(name: string): string {
  return name
    .replace(/^\s*(?:[-*•·–—>]|\d{1,3}[.)]|\[[ x]?\])\s+/i, "")
    .replace(/\s+/g, " ")
    .replace(/\s*\?+$/, "")
    .trim()
    .slice(0, LIMITS.length)
    .trim();
}

/** "What are we eating?" wants candidates; "Should I buy it?" can take a yes or a no. */
export function openQuestion(question: string): boolean {
  return /^\s*(what|what's|whats|who|who's|whos|whom|whose|where|where's|which|when|how|why)\b/i.test(question);
}

export const sameName = (a: string, b: string) => a.toLocaleLowerCase() === b.toLocaleLowerCase();

export interface Admitted {
  names: string[];
  /** Names already on the docket, or given twice. */
  duplicates: string[];
  /** Names that didn't fit under the limit. */
  overflow: number;
}

/** Adds names to the docket, each once, up to the limit. */
export function admit(existing: readonly string[], incoming: readonly string[]): Admitted {
  const names = [...existing];
  const duplicates: string[] = [];
  let overflow = 0;
  for (const name of incoming) {
    if (names.some((n) => sameName(n, name))) {
      duplicates.push(name);
      continue;
    }
    if (names.length >= LIMITS.names) {
      overflow++;
      continue;
    }
    names.push(name);
  }
  return { names, duplicates, overflow };
}

/** How /decide was invoked. */
export interface Start {
  mode: Mode;
  size?: number;
  question: string;
  names: string[];
  /** Arrived with enough to decide: the machine runs at once. */
  run: boolean;
  note?: string;
}

const MODE_WORDS: Record<string, Mode | "dice" | "coin" | "yes"> = {
  one: "one",
  pick: "one",
  choose: "one",
  council: "council",
  few: "council",
  order: "order",
  shuffle: "order",
  rank: "order",
  queue: "order",
  reorg: "order",
  teams: "teams",
  team: "teams",
  split: "teams",
  dice: "dice",
  roll: "dice",
  die: "dice",
  coin: "coin",
  flip: "coin",
  yes: "yes",
  yesno: "yes",
  exec: "yes",
};

/** "2d6", "d20", "20": the number of sides, and whether more than one die was asked for. */
export function readDice(text: string): { sides: number; many: boolean } | undefined {
  const compact = text.replace(/\s+/g, "").toLowerCase();
  if (!compact) return { sides: 6, many: false };
  const m = /^(?:(\d+)?d)?(\d+|%)$/.exec(compact);
  if (!m) return undefined;
  const sides = m[2] === "%" ? 100 : Number(m[2]);
  if (Number(m[1] ?? 1) < 1 || sides < 2 || sides > LIMITS.dice) return undefined;
  return { sides, many: Number(m[1] ?? 1) > 1 };
}

/**
 * `/decide ramen, adobo, sinigang`, `/decide lunch: ramen or adobo`,
 * `/decide should I buy it?`, `/decide teams 3 Ana, Ben, Carla, Dee`,
 * `/dice 20`, `/coin`.
 */
export function readArgs(args: readonly string[]): Start {
  let text = args.join(" ").trim();
  let mode: Mode = "one";
  let size: number | undefined;
  let word: Mode | "dice" | "coin" | "yes" | undefined;

  const first = /^(\S+)\s*([\s\S]*)$/.exec(text);
  // own keys only: "constructor" is a name a developer may well want to decide about
  const modeWord = first?.[1].toLowerCase();
  if (first && modeWord && Object.hasOwn(MODE_WORDS, modeWord)) {
    word = MODE_WORDS[modeWord];
    text = first[2].trim();
  }

  if (word === "dice") {
    const dice = readDice(text);
    const sides = dice?.sides ?? 6;
    return {
      mode: "one",
      question: `Roll a d${sides}.`,
      names: Array.from({ length: sides }, (_, i) => String(i + 1)),
      run: Boolean(dice),
      note: !dice ? "Use d6, d20 or a number from 2 to 100. No roll yet." : dice.many ? "The machine rolls one die at a time. It has standards." : undefined,
    };
  }
  if (word === "coin") return { mode: "one", question: "Heads or tails?", names: ["Heads", "Tails"], run: true };
  if (word === "yes") return { mode: "one", question: text.slice(0, LIMITS.question), names: [], run: Boolean(text) && !openQuestion(text) };
  if (word) mode = word;

  if (mode === "council" || mode === "teams") {
    const n = /^(?:of\s+)?(\d{1,2})\b\s*(?:teams?\b)?\s*:?\s*([\s\S]*)$/i.exec(text);
    if (n) {
      size = Number(n[1]);
      text = n[2].trim();
    }
  }

  let question = "";
  let list = text;
  // a question before a colon: "lunch: ramen, adobo"
  const colon = /^([^,:\n]{1,140}):\s*([\s\S]+)$/.exec(text);
  if (colon) {
    question = colon[1].trim();
    list = colon[2];
  } else if (/\?\s*$/.test(text) && !/[,;\n]/.test(text)) {
    // a question with no list is a yes or no
    return { mode, size, question: text.slice(0, LIMITS.question), names: [], run: mode === "one" && !openQuestion(text) };
  }

  const names = admit([], splitNames(list, true)).names;
  if (!colon && names.length < 2) return { mode, size, question: text.slice(0, LIMITS.question), names: [], run: false };
  return { mode, size, question: question.slice(0, LIMITS.question), names, run: names.length >= 2 };
}
