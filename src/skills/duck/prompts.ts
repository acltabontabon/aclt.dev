/**
 * What the duck may ask. Grouped by the kind of thinking each question helps
 * with, never shown as a list: one question at a time, only when asked for.
 *
 * `kind` is what an answer to it usually is, which only decides where that
 * answer lands in the notes (the visitor can change it). `aside` is the
 * duck's small gloss under the question.
 */

export type Path = "understand" | "assume" | "simplify" | "decide" | "forward";

/** What a note is, for the summary: the visitor's own label, changeable. */
export type Kind = "problem" | "note" | "assumption" | "next";

export interface Prompt {
  id: string;
  path: Path;
  text: string;
  aside?: string;
  kind: Kind;
}

export const PATHS: { id: Path; label: string }[] = [
  { id: "understand", label: "the problem" },
  { id: "assume", label: "assumptions" },
  { id: "simplify", label: "making it smaller" },
  { id: "decide", label: "a decision" },
  { id: "forward", label: "what's next" },
];

/** The order the duck drifts through when nobody picks: decisions only when asked for. */
export const DRIFT: Path[] = ["understand", "assume", "simplify", "forward"];

export const PROMPTS: Prompt[] = [
  // understanding the problem
  { id: "goal", path: "understand", kind: "problem", text: "What are you actually trying to achieve?", aside: "Not the task. The reason for the task." },
  { id: "expected", path: "understand", kind: "note", text: "What did you expect to happen?", aside: "Be specific. “It should work” is not a specification." },
  { id: "actual", path: "understand", kind: "note", text: "What happened instead?", aside: "The exact error, the exact output. Copy it; don't paraphrase it." },
  { id: "lastWorked", path: "understand", kind: "note", text: "When did it last behave the way you expected?", aside: "A commit, a deploy, a date. “Before” counts, barely." },
  { id: "changed", path: "understand", kind: "note", text: "What changed since then?", aside: "Code, config, dependencies, data, infrastructure, who is running it." },

  // challenging assumptions
  { id: "true", path: "assume", kind: "assumption", text: "What are you assuming to be true?", aside: "List them. The boring ones especially." },
  { id: "unverified", path: "assume", kind: "assumption", text: "Which of those have you not actually verified?", aside: "The thing you're sure of because it has always been true." },
  { id: "disprove", path: "assume", kind: "next", text: "What evidence would prove your current theory wrong?", aside: "Go and look for that, not for evidence that agrees." },
  { id: "logs", path: "assume", kind: "note", text: "Have you read the actual logs, or the ones you remember?", aside: "The real ones, from where it failed." },
  { id: "obvious", path: "assume", kind: "assumption", text: "Which part would you skip explaining because it's obviously fine?", aside: "Check that part." },

  // simplifying
  { id: "smallest", path: "simplify", kind: "note", text: "What is the smallest version of this problem?", aside: "Remove things until it stops failing. The last thing you removed is interesting." },
  { id: "remove", path: "simplify", kind: "note", text: "What can you remove without changing the outcome?" },
  { id: "symptom", path: "simplify", kind: "note", text: "Are you solving the actual problem, or one of its symptoms?" },
  { id: "where", path: "simplify", kind: "note", text: "Does it happen everywhere, or only in one place?", aside: "Local, staging, production. One browser, one user, one region." },

  // architecture and decisions
  { id: "tradeoff", path: "decide", kind: "note", text: "What trade-off are you accepting?", aside: "There is always one. Better to name it before it names itself." },
  { id: "dependency", path: "decide", kind: "note", text: "What happens when this dependency fails?", aside: "When, not if." },
  { id: "justified", path: "decide", kind: "assumption", text: "Is the complexity justified by a requirement you can point to?", aside: "A real one, written down. Not a future one." },
  { id: "simplest", path: "decide", kind: "note", text: "What would the simplest viable solution look like?" },
  { id: "undo", path: "decide", kind: "note", text: "Which option would be easiest to undo?", aside: "Decisions you can reverse can be made quickly." },

  // finding a way forward
  { id: "learned", path: "forward", kind: "note", text: "What do you know now that you didn't before?" },
  { id: "experiment", path: "forward", kind: "next", text: "What is the smallest experiment you can run next?", aside: "Something that can fail in under ten minutes." },
  { id: "explain", path: "forward", kind: "note", text: "If you had to explain the solution to someone else, what would you say?" },
];

export const PROMPT: Record<string, Prompt> = Object.fromEntries(PROMPTS.map((p) => [p.id, p]));

export const KINDS: { id: Kind; label: string; heading: string }[] = [
  { id: "problem", label: "the problem", heading: "The problem" },
  { id: "note", label: "noticed", heading: "Observations" },
  { id: "assumption", label: "assumed", heading: "Assumptions to verify" },
  { id: "next", label: "to try", heading: "Next experiment" },
];
