import { SKILLS } from "@/skills/catalog";

/*
 * What the welcome's menu offers (views/Welcome.tsx draws it). Kept apart
 * from the view so it can be checked: every command on it must exist.
 */

/**
 * The ways in, said as what a person wants rather than what the software
 * does, but never untrue about it. Everything on it exists; the rest is a /
 * away. /noodles isn't here on purpose: it's for whoever goes looking.
 */
export const MENU: { to: string; say: string }[] = [
  { to: "/contraband", say: "acquire perfectly legal contraband" },
  { to: "/coping", say: "tools for problems you inherited" },
  { to: "/escape", say: "work fewer days, legally" },
  { to: "/decide", say: "delegate accountability to chance" },
  { to: "/greet", say: "make someone’s day. disgusting." },
];

/** Never a joke, never "recommended": /sos has its own quiet line on the welcome instead. */
const NOT_A_PICK = new Set(["sos"]);

/** The unsolicited recommendation: one of the listed tools not already on the menu, a different one each day. */
export const PICKS = SKILLS.filter((skill) => skill.category && !skill.hidden && !NOT_A_PICK.has(skill.command) && !MENU.some((m) => m.to === `/${skill.command}`));

/** What each recommendation is for, in the menu's voice. Checked against what each tool actually does. */
export const PICK_SAYS: Record<string, string> = {
  focus: "pretend to have your life together",
  payday: "calculate when life becomes affordable again",
  capitalism: "see what survived payday",
  underpaid: "find out what loyalty costs, in published statistics",
  meanwhile: "find a meeting time nobody resents",
  dsm: "remember what you did before standup",
  json: "make sense of curly fucking brackets",
  cron: "find out when that cron job actually runs",
  regex: "test a regex before it tests you",
  duck: "explain the bug to a duck",
};

export function pickSays(skill: { command: string; line: string }): string {
  return PICK_SAYS[skill.command] ?? skill.line.charAt(0).toLowerCase() + skill.line.slice(1);
}

/** The visitor's own calendar day, as a number. */
export function dayNumber(now: number): number {
  const d = new Date(now);
  return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000);
}

/** Today's pick; before the page is live (and so when prerendering), the first. */
export function pickOf(now: number | null) {
  return PICKS[now === null ? 0 : dayNumber(now) % PICKS.length];
}
