import type { ModelId } from "../types";

/*
 * The welcome's one suggestion (views/Welcome.tsx draws it). Everything else
 * is a / away, or a question in plain words. Kept apart from the view so it
 * can be checked: every command on it must exist, and each personality must
 * have its own way of saying what it does.
 */

/**
 * What there is to try, as what a person wants rather than what the software
 * does, but never untrue about it. One a day, the same all day.
 * /sos is never on it: emergencies aren't a rotation (it's in / and answers "emergency").
 * /noodles isn't either: it's for whoever goes looking.
 */
export const SUGGESTIONS: { command: string; say: Record<ModelId, string> }[] = [
  {
    command: "escape",
    say: { crisgpt: "work fewer days, legally", architect: "the most days off per day of leave", unhinged: "plan your disappearance around the holidays" },
  },
  {
    command: "capitalism",
    say: { crisgpt: "see what survives payday", architect: "your payslip, deduction by deduction", unhinged: "financial damage assessment" },
  },
  {
    command: "contraband",
    say: { crisgpt: "free software, no criminal record required", architect: "free software, with its source and release notes", unhinged: "acquire contraband. Legally. Disappointingly." },
  },
  {
    command: "decide",
    say: { crisgpt: "let chance decide, then blame it", architect: "hand a decision to a fair random draw", unhinged: "outsource accountability" },
  },
  {
    command: "underpaid",
    say: { crisgpt: "compare your pay with published statistics", architect: "your salary against official benchmarks", unhinged: "find out what loyalty costs" },
  },
  {
    command: "focus",
    say: { crisgpt: "pretend to have your life together", architect: "a focus timer: work, rest, repeat", unhinged: "productivity, allegedly" },
  },
  {
    command: "greet",
    say: { crisgpt: "make someone's day. disgusting, I know.", architect: "a greeting, delivered as a link", unhinged: "be unexpectedly wholesome" },
  },
  {
    command: "meanwhile",
    say: { crisgpt: "find a meeting time nobody resents", architect: "every time zone on one timeline", unhinged: "see who's asleep during your meeting" },
  },
  {
    command: "coping",
    say: { crisgpt: "tools for problems you didn't sign up for", architect: "small tools, one job each", unhinged: "technically not your problem. Help anyway." },
  },
  {
    command: "dsm",
    say: { crisgpt: "remember what you did before stand-up", architect: "a work journal that writes your stand-up", unhinged: "proof of employment, for the stand-up" },
  },
  {
    command: "payday",
    say: { crisgpt: "count down to payday", architect: "the pay cycle, and where you are in it", unhinged: "find out when life becomes affordable again" },
  },
  {
    command: "json",
    say: { crisgpt: "make sense of that JSON", architect: "parse, compare and repair JSON exactly", unhinged: "make sense of curly fucking brackets" },
  },
  {
    command: "duck",
    say: { crisgpt: "explain the bug to a duck", architect: "think out loud, then sort the notes", unhinged: "therapy for your code, from a duck" },
  },
  {
    command: "cron",
    say: { crisgpt: "find out when that cron job actually runs", architect: "a cron expression, read and scheduled", unhinged: "decode the cron job nobody remembers writing" },
  },
  {
    command: "regex",
    say: { crisgpt: "test a regex before it tests you", architect: "test a pattern against real text", unhinged: "test a regex before it ruins your weekend" },
  },
];

/** The visitor's own calendar day, as a number. */
export function dayNumber(now: number): number {
  const d = new Date(now);
  return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000);
}

/** Today's suggestion; before the page is live (and so when prerendering), the first. */
export function suggestionOf(now: number | null) {
  return SUGGESTIONS[now === null ? 0 : dayNumber(now) % SUGGESTIONS.length];
}
