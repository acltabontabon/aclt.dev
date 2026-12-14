import { SKILLS } from "@/skills/catalog";

/*
 * What the welcome's menu offers (views/Welcome.tsx draws it). Kept apart
 * from the view so it can be checked: every command on it must exist.
 */

/**
 * The ways in, said as what they do, with a little of the voice. Everything
 * on it exists; the rest is a / away. Useful first, the bowl last.
 */
export const MENU: { to: string; say: string }[] = [
  { to: "/projects", say: "browse open-source side projects" },
  { to: "/skills", say: "small tools that run in your browser" },
  { to: "/escape", say: "plan leave around Philippine holidays" },
  { to: "/decide", say: "let a machine decide, and take the blame" },
];

/** The last row: nothing productive. */
export const LAST = { to: "/noodles", say: "a bowl of noodles to play with" };

/** Today's pick: one of the listed skills not already on the menu, a different one each day. */
export const PICKS = SKILLS.filter((skill) => skill.category && !skill.hidden && !MENU.some((m) => m.to === `/${skill.command}`));

/** What each pick does, in the menu's plain words. A skill without one uses its own line. */
export const PICK_SAYS: Record<string, string> = {
  focus: "focus for a while, then take a break",
  payday: "count down to the next payday",
  meanwhile: "see what time it is for everyone",
  json: "format and check JSON",
  cron: "read a cron expression, and its next runs",
  diff: "compare two texts, line by line",
  regex: "test a regular expression",
  codec: "decode base64 and JWTs, make hashes",
  uuid: "make a fresh UUID",
  duck: "talk a problem through, to a duck",
  greet: "send someone a greeting, as a link",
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
