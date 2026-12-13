/**
 * The rubber duck: questions, art and its (entirely deterministic) moods.
 * The duck asks. It does not understand. That is the method.
 */

export interface Question {
  id: string;
  text: string;
  hint: string;
  /** Offer quick yes/no answers. */
  yesNo?: boolean;
}

export const QUESTIONS: Question[] = [
  { id: "expected", text: "What did you expect to happen?", hint: "Be specific. 'It should work' is not a specification." },
  { id: "actual", text: "What actually happened?", hint: "The exact error, the exact output. Copy it; don't paraphrase it." },
  { id: "reproduce", text: "Can you reproduce it consistently?", hint: "Every time, sometimes, or once in front of a customer?", yesNo: true },
  { id: "lastWorked", text: "When did it last work?", hint: "A commit, a deploy, a date. 'Before' counts, barely." },
  { id: "changed", text: "What changed recently?", hint: "Code, config, dependencies, data, infrastructure, who is running it." },
  { id: "logs", text: "Have you checked the actual logs?", hint: "The real ones, from where it failed. Not the ones you remember.", yesNo: true },
  { id: "where", text: "Does it happen everywhere, or only in one place?", hint: "Local, staging, production. One browser, one user, one region." },
  { id: "assumption", text: "Which assumption have you not verified?", hint: "The thing you're sure of because it has always been true." },
  { id: "isolate", text: "Can you isolate the smallest failing example?", hint: "Remove things until it stops failing. The last thing you removed is interesting." },
  { id: "theory", text: "What is your current theory?", hint: "One sentence. If it takes three, it might be two theories." },
  { id: "disprove", text: "What evidence would disprove your current theory?", hint: "Go and look for that, not for evidence that agrees." },
  { id: "skipped", text: "Explaining this to someone new, which part would you skip because it's 'obviously fine'?", hint: "Check that part." },
];

export type Found = "yes" | "not-yet" | "vanished";

export const FOUND_LABEL: Record<Found, string> = {
  yes: "Yes",
  "not-yet": "Not yet",
  vanished: "It went away on its own",
};

/** An answer that starts by saying no. */
export function saysNo(answer: string): boolean {
  return /^\s*(no|nope|nah|not yet|not really|haven'?t|have not|didn'?t|did not)\b/i.test(answer);
}

export const LONG_ANSWER = 280;

export type Mood = "idle" | "blink" | "tilt" | "celebrate";

const HEAD = ["  .--.    ", " /  o \\__ ", " \\    __/ "];
const BODY = [" .--'    |   ", "(  \\__/   )  ", " '-------'   "];
const WIDTH = 24;
const WATER = "~   ~~    ~     ~~   ~    ";

function pad(line: string): string {
  return (line + " ".repeat(WIDTH)).slice(0, WIDTH);
}

/**
 * One frame: a marks line, six lines of duck, a line of water. Always the
 * same size, so nothing around it moves.
 */
export function duckFrame(mood: Mood, tick: number): string[] {
  const drift = [0, 1, 2, 3, 2, 1][tick % 6];
  const x = 3 + (mood === "celebrate" ? 2 : drift);
  const eye = mood === "blink" ? "-" : mood === "celebrate" ? "^" : "o";
  const head = HEAD.map((l) => l.replace("o", eye));
  // tilting: the head leans forward a column and wonders
  const headX = mood === "tilt" ? x + 4 : x + 3;
  const lines: string[] = [];
  let marks = "";
  if (mood === "tilt") marks = " ".repeat(headX + 8) + "?";
  if (mood === "celebrate") marks = tick % 2 === 0 ? "  *     .      *    ." : "    .      *     .   *";
  lines.push(pad(marks));
  for (const l of head) lines.push(pad(" ".repeat(headX) + l));
  for (const l of BODY) lines.push(pad(" ".repeat(x) + l));
  const shift = tick % WATER.length;
  const water = (WATER + WATER).slice(shift, shift + WIDTH);
  lines.push(water);
  return lines;
}

export interface Notes {
  answers: string[];
  found: Found;
  cause: string;
}

/** The session as Markdown. Only answered questions are included. */
export function notesMarkdown(notes: Notes): string {
  const out: string[] = ["# Rubber duck notes", ""];
  QUESTIONS.forEach((q, i) => {
    const a = (notes.answers[i] ?? "").trim();
    if (!a) return;
    out.push(`## ${q.text}`, "", a, "");
  });
  out.push("## Root cause found?", "");
  out.push(FOUND_LABEL[notes.found] + (notes.found === "yes" && notes.cause.trim() ? `: ${notes.cause.trim()}` : "."));
  out.push("", "---", "", "_The duck asked the questions. You did the debugging._", "");
  return out.join("\n");
}
