import type { Draw, Mode } from "./draw";

/**
 * Everything the Accountability Delegation Engine says. The machine is
 * deadpan: it speaks in procedure and corporate understatement, one line at
 * a time, and never about the candidates themselves. Which line appears is
 * chosen from the run's seed, so it holds still while a verdict is on screen.
 */

export type ScenarioId = "eat" | "lead" | "present" | "coffee" | "play" | "volunteer" | "go" | "yesno" | "other";

export interface Scenario {
  id: ScenarioId;
  /** What the quick start says. */
  start: string;
  /** The question it fills in. */
  question: string;
  /** Recognises a typed question as this kind. */
  match?: RegExp;
  /** Over a single verdict. */
  kicker: string;
  /** Under it. */
  lines: string[];
  /** The candidates field, before anything is in it. */
  placeholder: string;
  /** The fifth appeal, with {first}: the verdict that came first. */
  fifth?: string;
}

export const SCENARIOS: Scenario[] = [
  {
    id: "eat",
    start: "what are we eating",
    question: "What are we eating?",
    match: /\b(eat|eating|food|lunch|dinner|breakfast|merienda|snack|hungry|ulam|kain|kakain)\b/i,
    kicker: "Accountability transferred",
    lines: [
      "Several billion years of evolution have led to this lunch decision.",
      "The machine has spoken. Please direct complaints elsewhere.",
      "Nutritional advice was not part of the brief.",
    ],
    placeholder: "ramen, adobo, the usual place",
    fifth: "Perhaps you should just order the {first}.",
  },
  {
    id: "lead",
    start: "who's leading stand-up",
    question: "Who's leading stand-up?",
    match: /\b(lead|leading|facilitat\w*|stand-?up|standup|scrum|retro|chair|host|moderat\w*|run the meeting)\b/i,
    kicker: "Today's sacrificial facilitator",
    lines: [
      "Leadership has been assigned without consultation.",
      "A decision has been made without the inconvenience of a meeting.",
      "Meritocracy temporarily unavailable.",
    ],
    placeholder: "the usual suspects",
    fifth: "Perhaps {first} was fine. {first} usually is.",
  },
  {
    id: "present",
    start: "who's presenting",
    question: "Who's presenting today?",
    match: /\b(present|presenting|presenter|demo|talk|speak|speaking|slides)\b/i,
    kicker: "Presenting, effective immediately",
    lines: [
      "Congratulations. Your slides are due in a moment you were not told about.",
      "Preparation is encouraged. Retroactively.",
      "The floor is theirs. They did not ask for the floor.",
    ],
    placeholder: "everyone who joined with their camera off",
  },
  {
    id: "coffee",
    start: "who's buying coffee",
    question: "Who's buying coffee?",
    match: /\b(coffee|kape|buy|buying|pay|paying|treat|libre|round|drinks|milk ?tea|boba)\b/i,
    kicker: "Designated benefactor",
    lines: ["No stakeholders were consulted.", "Generosity has been mandated.", "The budget has been reallocated to someone else's wallet."],
    placeholder: "whoever's reading this",
  },
  {
    id: "play",
    start: "what should we play",
    question: "What should we play?",
    match: /\b(play|game|games|gaming|match|map|watch|movie|film|show|series)\b/i,
    kicker: "Tonight's mandated fun",
    lines: ["Democracy was considered. Randomness was cheaper.", "Fun has been scheduled. Attendance is expected.", "The machine does not take requests. It just did."],
    placeholder: "the one we always end up playing",
  },
  {
    id: "volunteer",
    start: "who gets volunteered",
    question: "Who gets volunteered?",
    match: /\b(volunteer\w*|who (has|gets) to|chores?|dishes|on ?call|takes? notes|minutes|clean\w*)\b/i,
    kicker: "Volunteered",
    lines: ["Congratulations. You've been volunteered.", "Consent was implied by proximity.", "The machine thanks them for their enthusiasm."],
    placeholder: "the people in the room",
  },
  {
    id: "go",
    start: "where are we going",
    question: "Where are we going?",
    match: /\b(where|go|going|trip|travel|destination|vacation|weekend|visit|out tonight)\b/i,
    kicker: "Destination assigned",
    lines: ["The itinerary is final until someone checks the reviews.", "Directions were not included.", "The machine has never been there either."],
    placeholder: "somewhere, anywhere, that place again",
  },
  {
    id: "yesno",
    start: "yes or no",
    question: "",
    kicker: "Executive decision",
    lines: [],
    placeholder: "leave it empty for a yes or a no",
  },
];

const OTHER: Scenario = {
  id: "other",
  start: "",
  question: "",
  kicker: "Accountability transferred",
  lines: [
    "The machine has spoken.",
    "All blame may be redirected to CrisGPT.",
    "The decision is final until you disagree with it.",
    "The algorithm accepts no responsibility. Much like management.",
    "Your indecision has been escalated, and resolved.",
  ],
  placeholder: "add a candidate, or paste a list",
};

export const SCENARIO: Record<ScenarioId, Scenario> = Object.fromEntries([...SCENARIOS, OTHER].map((s) => [s.id, s])) as Record<ScenarioId, Scenario>;

/** What kind of question it is, from its words; "other" when it doesn't say. */
export function scenarioOf(question: string): Scenario {
  const q = question.trim();
  if (!q) return OTHER;
  return SCENARIOS.find((s) => s.match?.test(q)) ?? OTHER;
}

/** A small, stable index from a seed. */
export function pickFrom<T>(list: readonly T[], seed: number, salt = 0): T {
  let h = Math.imul((seed ^ Math.imul(salt + 1, 0x9e3779b1)) >>> 0, 0x85ebca6b) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
  return list[((h ^ (h >>> 16)) >>> 0) % list.length];
}

// ───────── the verdict ─────────

const MODE_KICKER: Record<Exclude<Mode, "one">, string> = {
  council: "The council has been convened",
  order: "Corporate reorganization",
  teams: "Divide and conquer",
};

const MODE_LINES: Record<Exclude<Mode, "one">, string[]> = {
  council: ["Representation has been achieved, technically.", "They were selected for their availability.", "A committee has formed. Productivity may suffer."],
  order: ["The org chart has been updated. Nobody was told.", "Seniority has been randomised.", "Please proceed in the order the machine prefers."],
  teams: ["Rivalries have been assigned.", "Team spirit is now mandatory.", "Any resemblance to fair teams is entirely statistical."],
};

const YES = ["Consequences remain your responsibility.", "Approved without reading.", "The board has approved. The board is a random number."];
const NO = ["Denied. Appeals are, technically, possible.", "The board has declined. The board is a random number.", "Rejected with the full confidence of chance."];

/** With one candidate the machine rules on it: "Ramen?" */
const ALONE_YES = ["{name}, then. Nobody else was running.", "Uncontested and still approved. Barely."];
const ALONE_NO = ["Not {name}. One candidate is not a decision, it's a confession.", "Even unopposed, {name} did not make it."];

export interface Verdict {
  kicker: string;
  line: string;
}

const fill = (text: string, vars: Record<string, string>) => text.replace(/\{(\w+)\}/g, (_, k: string) => vars[k] ?? "");

export function verdictWords(draw: Draw, mode: Mode, scenario: Scenario, seed: number, alone?: string): Verdict {
  if (draw.kind === "exec") {
    if (alone) return { kicker: "Executive decision", line: fill(pickFrom(draw.yes ? ALONE_YES : ALONE_NO, seed), { name: alone }) };
    return { kicker: "Executive decision", line: pickFrom(draw.yes ? YES : NO, seed) };
  }
  if (draw.kind === "one" || mode === "one") return { kicker: scenario.kicker, line: pickFrom(scenario.lines.length ? scenario.lines : OTHER.lines, seed) };
  const m = mode as Exclude<Mode, "one">;
  return { kicker: MODE_KICKER[m], line: pickFrom(MODE_LINES[m], seed) };
}

// ───────── appeals ─────────

/**
 * What the machine notices when a verdict is sent back. Most appeals pass
 * without comment; it never refuses one, slows down or changes the odds.
 */
export function appealLine(appeals: number, scenario: Scenario, first: string): string | null {
  if (appeals === 1) return "Appeal submitted.";
  if (appeals === 3) return "The integrity of this election is deteriorating.";
  if (appeals === 4) return "Rerolling detected. Apparently you already knew what you wanted.";
  if (appeals === 5) return first ? fill(scenario.fifth ?? "Perhaps you should just go with {first}. It was first for a reason.", { first }) : null;
  if (appeals === 7) return "The machine will keep doing this. It has nowhere else to be.";
  if (appeals === 10) return "At this point the decision is yours. The machine is just keeping you company.";
  if (appeals === 15) return "Fifteen appeals. The machine respects the commitment.";
  return null;
}

// ───────── while it works ─────────

/** The procedure, shown under the chamber while it deliberates; three per run. */
export const PROCEDURE = [
  "Escalating your indecision",
  "Convening a committee of one random number",
  "Consulting stakeholders. None found",
  "Normalising entropy",
  "Removing human judgment",
  "Drafting a memo nobody will read",
  "Securing plausible deniability",
  "Assigning blame in advance",
  "Skipping the meeting about the meeting",
  "Aligning on synergies",
  "Ignoring the loudest person in the room",
  "Checking with legal. Legal is also a random number",
];

export function procedure(seed: number): string[] {
  const out: string[] = [];
  for (let salt = 0; out.length < 3 && salt < 40; salt++) {
    const line = pickFrom(PROCEDURE, seed, salt);
    if (!out.includes(line)) out.push(line);
  }
  return out;
}

export const ACCEPTED = ["Verdict accepted. Accountability successfully outsourced.", "Accepted. The machine thanks you for your compliance.", "Accepted. Should this go badly, it was CrisGPT."];

/** The engraved readout of who carries the blame right now. */
export const LIABILITY = { yours: "yours", pending: "in transit", machine: "transferred", accepted: "CrisGPT" } as const;
