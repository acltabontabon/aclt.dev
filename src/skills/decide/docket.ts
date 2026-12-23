import type { Mode } from "./draw";

/**
 * The docket: the question and the candidates, as typed, pasted or passed on
 * the command line. Names are cleaned (bullets and numbering at the start of
 * a pasted line, extra spaces), cut to a sensible length, and kept once each,
 * ignoring case, so nobody gets two tickets.
 */

export const LIMITS = { names: 100, length: 60, question: 140, dice: 100 } as const;

/** One name per comma, semicolon, tab or line. `loose` also splits on " or " (Filipino "o") and " vs ", where the options are spelled out in a sentence: `/decide tea or coffee`. */
export function splitNames(text: string, loose = false): string[] {
  const separators = loose ? /\r?\n|[,;\t]|\s+(?:[oO][rR]|o|[vV][sS]\.?|[vV]ersus)\s+/ : /\r?\n|[,;\t]/;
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

/** Opens by asking what, who or which. */
const OPEN = /^\s*(what|what's|whats|who|who's|whos|whom|whose|where|where's|which|when|how|why)\b/i;
/** Opens by asking whether. "Will" and "May" are also people, so those want a pronoun after them. */
const WHETHER = /^\s*(?:(?:should|shall|could|would|might|must|do|does|did|is|are|am|was|were|has|have|had)(?:n't)?\s+(?!or\b|vs\b)\S|(?:will|may|can)\s+(?:i|we|you|he|she|it|they|this|that|the|a|an|my|our|your|anyone|someone)\b)/i;
/** "Go or not", "yes or no": still a yes or a no. */
const OR_NOT = /\bor\s+(?:not|no|nah|nope)\b/i;

/** "What are we eating?" and "Pizza or sushi?" want candidates; "Should I buy it?" can take a yes or a no. */
export function openQuestion(question: string): boolean {
  return OPEN.test(question) || (!OR_NOT.test(question) && splitNames(question.replace(/[,;\t\n]/g, " "), true).length > 1);
}

/** Asked so that a yes or a no answers it, rather than a word or two that could be about anything. */
export const yesOrNo = (question: string): boolean => !openQuestion(question) && (/\?\s*$/.test(question) || WHETHER.test(question));

/**
 * The options a question spells out itself: "tea or coffee?", "lunch: ramen,
 * adobo", "who's on call, Ana or Ben?". Where they begin isn't always clear
 * ("should we get pizza or sushi?"): then there are none, and the visitor is
 * asked for them rather than having "should we get pizza" win.
 */
export function spelledOut(text: string): { question: string; names: string[] } {
  const listed = (list: string) => admit([], splitNames(list, true)).names;
  // a colon ends the question, unless it's the one in 5:30
  const colon = /^((?:\d:\d|[^,:\n]){1,140}):(?!\d)\s*([\s\S]+)$/.exec(text) ?? /^((?:\d:\d|[^,:\n]){0,139}[^,:\n\d]):\s*([\s\S]+)$/.exec(text);
  if (colon) return { question: colon[1].trim(), names: listed(colon[2]) };
  const none = { question: text.trim(), names: [] };
  const names = listed(text);
  if (names.length < 2 || OR_NOT.test(text)) return none;
  // "should I stay or should I go": every option is one
  if (WHETHER.test(text)) return names.every((n) => WHETHER.test(n)) ? { question: "", names } : none;
  if (OPEN.test(text)) {
    const cut = /^([^,;\n]+)[,;\n]\s*([\s\S]+)$/.exec(text);
    const rest = cut ? listed(cut[2]) : [];
    return cut && rest.length > 1 ? { question: cut[1].trim(), names: rest } : none;
  }
  return { question: "", names };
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

  const { question, names } = spelledOut(text);
  // options: decide between them. None, but a question a yes or a no answers: that. Anything else waits for more.
  return { mode, size, question: question.slice(0, LIMITS.question), names, run: names.length > 1 || (!names.length && mode === "one" && yesOrNo(text)) };
}
