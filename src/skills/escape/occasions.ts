import { dayOf, daysInMonth, isISODate, toDay, weekday, yearOf } from "../lib/days";

/**
 * Days people celebrate that nobody proclaims: Valentine's, Mother's and
 * Father's Day, Halloween, your birthday, and whatever you mark yourself (a
 * concert, an anniversary, a kid's recital). They are drawn on the calendar
 * and the plan leans towards them: among plans with the same days away,
 * credits and months, the one whose breaks hold more of them wins
 * (`spread` in optimize.ts). Never a day off by themselves, never a credit
 * more. Pure.
 */

export type Glyph = "heart" | "flower" | "tie" | "pumpkin" | "cake" | "star";

export interface Occasion {
  /** "valentines", or "own:2027-03-14" for one of yours. */
  id: string;
  day: number;
  name: string;
  glyph: Glyph;
  /** One line for the inspector. */
  line: string;
  own?: true;
}

interface Rule {
  id: string;
  name: string;
  glyph: Glyph;
  line: string;
  on: (year: number) => number;
}

/** The nth weekday (0 = Sunday) of a month. */
const nth = (year: number, month: number, wd: number, n: number) => {
  const first = dayOf(year, month, 1);
  return first + ((wd - weekday(first) + 7) % 7) + (n - 1) * 7;
};

export const RULES: readonly Rule[] = [
  { id: "valentines", name: "Valentine's Day", glyph: "heart", line: "Restaurants are full, offices aren't. Be in the right one.", on: (y) => dayOf(y, 2, 14) },
  { id: "mothers", name: "Mother's Day", glyph: "flower", line: "Second Sunday of May. She remembers who showed up.", on: (y) => nth(y, 5, 0, 2) },
  { id: "fathers", name: "Father's Day", glyph: "tie", line: "Third Sunday of June. He won't say it matters. It does.", on: (y) => nth(y, 6, 0, 3) },
  { id: "halloween", name: "Halloween", glyph: "pumpkin", line: "The start of Undas traffic. Leave early or not at all.", on: (y) => dayOf(y, 10, 31) },
];

/** Your own, as stored: an ISO date and a short name. */
export type Event = [string, string];

export const EVENT_NAME_MAX = 32;
export const EVENTS_MAX = 24;

export function cleanEvents(raw: unknown): Event[] {
  if (!Array.isArray(raw)) return [];
  const out: Event[] = [];
  for (const e of raw) {
    if (!Array.isArray(e) || typeof e[0] !== "string" || typeof e[1] !== "string" || !isISODate(e[0])) continue;
    const name = e[1].replace(/\s+/g, " ").trim().slice(0, EVENT_NAME_MAX);
    if (name && !out.some((x) => x[0] === e[0])) out.push([e[0], name]);
  }
  return out.slice(0, EVENTS_MAX);
}

/**
 * Every occasion in [from, to]: the built-in ones not switched off, the
 * birthday when one is known, and yours. One per date: yours first, then
 * the birthday, then the calendar's.
 */
export function occasionsIn(from: number, to: number, opts: { off?: readonly string[]; birthday?: { month: number; day: number } | null; events?: readonly Event[] } = {}): Occasion[] {
  const byDay = new Map<number, Occasion>();
  const put = (o: Occasion) => {
    if (o.day >= from && o.day <= to && !byDay.has(o.day)) byDay.set(o.day, o);
  };
  for (const [iso, name] of opts.events ?? []) put({ id: `own:${iso}`, day: toDay(iso), name, glyph: "star", line: "Yours. Worth a day off.", own: true });
  for (let y = yearOf(from); y <= yearOf(to); y++) {
    const b = opts.birthday;
    if (b && b.month && b.day && !opts.off?.includes("birthday")) {
      // 29 February in a year without one: the 28th
      const date = Math.min(b.day, daysInMonth(y, b.month));
      put({ id: "birthday", day: dayOf(y, b.month, date), name: "Your birthday", glyph: "cake", line: "Not a day for stand-ups." });
    }
    for (const r of RULES) if (!opts.off?.includes(r.id)) put({ id: r.id, day: r.on(y), name: r.name, glyph: r.glyph, line: r.line });
  }
  return [...byDay.values()].sort((a, b) => a.day - b.day);
}

