/**
 * Everything /dsm says, as data. The jokes are rare and stay in the
 * interface: nothing here ever reaches a copied stand-up or a recap.
 */

import type { State } from "./journal";

/** What each state is called where a person reads it. */
export const said: Record<State, string> = {
  done: "done", next: "still to do", blocked: "blocked", resolved: "resolved", dismissed: "let go",
};
/** The same, as something that happened at a time. */
export const happened: Record<State, string> = {
  done: "done", next: "picked up", blocked: "blocked", resolved: "resolved", dismissed: "let go",
};

/** Chosen by the date, so a day keeps its line. */
export function daily<T>(list: readonly T[], day: number, salt = 0): T {
  return list[(((day * 7 + salt * 13) % list.length) + list.length) % list.length];
}

/** The empty line waiting for the next entry. */
export const PLACEHOLDERS = [
  "Anything worth remembering?",
  "What did you just do?",
  "Write it down before another meeting deletes it.",
  "What happened?",
  "Evidence, please.",
] as const;

/** Above an empty page. The first only for a journal that has never had anything in it. */
export const NEVER = "Nothing recorded yet. Suspicious.";
export const EMPTY_DAY = [
  "Today’s evidence begins here.",
  "Future you has a stand-up tomorrow.",
  "Nothing on record yet. Allegedly, work is happening.",
  "A blank page. For now.",
] as const;

/** Said once, quietly, when something happens for the first time in a day. */
export const REMARKS = {
  first: [
    "You appear to have been employed today.",
    "Evidence acquired.",
    "Your alibi has been updated.",
    "The work happened. We have documentation.",
  ],
  blocked: [
    "Fortunately, there is a paper trail.",
    "Noted, with witnesses.",
    "On the record. Not your fault, officially.",
  ],
  finished: [
    "Tomorrow’s explanation is coming together.",
    "Future you appreciates the documentation.",
    "No further testimony required.",
  ],
  resolved: [
    "Obstacle removed from the record.",
    "Unblocked. Allegedly, by you.",
    "One less thing to mention at stand-up.",
  ],
} as const;
export type Moment = keyof typeof REMARKS;

/** Over the stand-up, by what it has to work with. */
export const BRIEF_EMPTY = "Nothing to brief yet. Write down what you did and it assembles itself here.";
export const BRIEF_QUIET = "Nothing was recorded on the days this covers. That’s allowed.";

/** How shorthand is offered: only while the field is empty and focused. */
export const SHORTHAND_HINT = [
  ["+", "did it"],
  [">", "will do it"],
  ["!", "blocked"],
] as const;
