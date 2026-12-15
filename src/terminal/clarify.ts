/**
 * Questions that could mean more than one thing here. Rather than guess, the
 * terminal asks, in the personality's voice (Model.clarify), with a few plain
 * choices. Checked only after every tool's own intents have had their say, so
 * "take-home pay" still goes straight to /capitalism and "am I underpaid"
 * straight to /underpaid; this is for "salary" on its own.
 *
 * The choices are functional copy: plain, and true to what each tool does.
 * `sincere` entries are never voiced: no personality jokes about a bad day.
 */
export interface Clarification {
  id: string;
  pattern: RegExp;
  sincere?: boolean;
  /** Said instead of the personality's question, for the sincere ones. */
  ask?: string;
  options: { to: string; say: string }[];
}

export const CLARIFICATIONS: Clarification[] = [
  {
    id: "money",
    pattern: /\b(salary|salaries|sweldo|pay|paycheck|paycheque|wage|wages|income|money|compensation)\b/,
    options: [
      { to: "/capitalism", say: "what survives tax and deductions" },
      { to: "/underpaid", say: "how it compares with published pay" },
      { to: "/payday", say: "when the next one arrives" },
    ],
  },
  {
    id: "rough",
    pattern: /\b(sad|stressed|stressful|overwhelmed|burn(ed|t)? ?out|anxious|lonely|exhausted|rough day|bad day)\b/,
    sincere: true,
    ask: "Sorry it's like that. A few small things here might help a little:",
    options: [
      { to: "/touch-grass", say: "a quiet meadow to touch" },
      { to: "/duck", say: "talk it through with a duck" },
      { to: "/noodles", say: "a bowl of noodles to stir" },
      { to: "/sos", say: "if it's more than a bad day: crisis lines in the Philippines" },
    ],
  },
  {
    id: "bored",
    pattern: /\b(bored|boring|entertain me|something fun|kill (some )?time|procrastinate)\b/,
    options: [
      { to: "/noodles", say: "play with a bowl of noodles" },
      { to: "/touch-grass", say: "touch grass, in type" },
      { to: "/decide", say: "let a machine decide something for you" },
    ],
  },
  {
    id: "start",
    pattern: /\b(where (do i|to|should i) start|what should i (do|try)|recommend something|suggest something|surprise me|whats here|what is here)\b/,
    options: [
      { to: "/contraband", say: "free software" },
      { to: "/coping", say: "small tools for everyday problems" },
      { to: "/about", say: "the person responsible" },
    ],
  },
];

export function clarificationOf(id: string): Clarification | undefined {
  return CLARIFICATIONS.find((entry) => entry.id === id);
}

/** The clarification a normalised question calls for, if any. */
export function clarify(text: string): Clarification | undefined {
  return CLARIFICATIONS.find((entry) => entry.pattern.test(text));
}
