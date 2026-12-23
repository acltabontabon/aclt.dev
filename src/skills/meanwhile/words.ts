import { hhmm, MINUTE, type Wall } from "../timezone/zones";
import type { Settings, State, Verdict } from "./moment";
import type { SunNear } from "./sun";

/**
 * What the page says about each place. A caption is made from facts first
 * (the sun, the date compared with the first place), and only then from the
 * part of the day. Lines are picked by the place, its date and the part of
 * the day, so they stay put while the visitor scrubs within an hour and
 * never flicker. About places, not people: nobody's habits are assumed.
 */

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

type Part = "small" | "early" | "morning" | "midday" | "afternoon" | "evening" | "night";

function partOf(hour: number): Part {
  if (hour < 4) return "small";
  if (hour < 7) return "early";
  if (hour < 11) return "morning";
  if (hour < 14) return "midday";
  if (hour < 17) return "afternoon";
  if (hour < 20) return "evening";
  return "night";
}

const MOOD: Record<Part, string[]> = {
  small: ["The quiet hours.", "Mostly streetlights.", "Somewhere between yesterday and breakfast.", "Officially {day}. Unofficially, still last night."],
  early: ["{day} is loading.", "The sky is negotiating.", "Too early for opinions.", "The bakeries got started hours ago."],
  morning: ["{day} morning, in full swing.", "Inboxes are filling up.", "The day still looks manageable.", "Coffee first, then everything else."],
  midday: ["Lunch is being considered.", "The middle of the day, officially.", "Someone is reheating last night's dinner."],
  afternoon: ["The long part of the afternoon.", "Someone is proposing a quick call.", "{day} afternoon, holding steady."],
  evening: ["{day} evening, at last.", "Dinner is being decided.", "The commute home."],
  night: ["Winding down, in theory.", "One more episode, probably.", "{next} is on its way."],
};

const WEEKEND: Record<number, string[]> = {
  6: ["Saturday. Nobody should be emailing.", "Saturday, mostly unscheduled."],
  0: ["Sunday, being protected.", "Sunday. Monday is a rumour."],
};

const FRIDAY_EVENING = ["The weekend has started here.", "Friday evening. Nothing is urgent anymore."];

const AHEAD = ["Already {day}.", "{day} got here first.", "Living in tomorrow."];
const AHEAD_EARLY = ["{day} has only just begun.", "A brand-new {day}, still in its wrapper."];
const BEHIND = ["Still technically {day}.", "Still {day} here.", "Yesterday, a little longer."];
const BEHIND_LATE = ["Tomorrow is becoming a problem.", "{next} arrives here last.", "Still {day}, for now."];

/** A line from the pool, by the seed; the next one along if that one is already on the page. */
const pick = (lines: string[], seed: string, taken?: ReadonlySet<string>) => {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  const first = (h >>> 0) % lines.length;
  for (let k = 0; k < lines.length; k++) {
    const line = lines[(first + k) % lines.length];
    if (!taken?.has(line)) return line;
  }
  return lines[first];
};

const fill = (line: string, w: Pick<Wall, "weekday">) => line.replace("{day}", DAYS[w.weekday]).replace("{next}", DAYS[(w.weekday + 1) % 7]);

function fillFrom(lines: string[], seed: string, w: Pick<Wall, "weekday">, taken?: ReadonlySet<string>): string {
  const filled = lines.map((line) => fill(line, w));
  return pick(filled, seed, taken);
}

function minutes(ms: number): string {
  const m = Math.max(1, Math.round(ms / MINUTE));
  return m === 1 ? "a minute" : `${m} minutes`;
}

export interface CaptionInput {
  /** The place's key, so each place has its own line. */
  key: string;
  wall: Wall;
  /** This place's date minus the first place's, in days (0 for the first place itself). */
  delta: number;
  first: boolean;
  sun?: SunNear;
  ms: number;
  /** Lines the places above already say, so two places never say the same thing. */
  taken?: ReadonlySet<string>;
}

/** One line about what this moment is like there. */
export function caption({ key, wall, delta, first, sun, ms, taken }: CaptionInput): string {
  const SOON = 40 * MINUTE;
  if (sun) {
    if (sun.polar === "night" && wall.hour >= 9 && wall.hour < 15) return "No sunrise today.";
    if (sun.polar === "day" && (wall.hour >= 21 || wall.hour < 3)) return "The sun isn't setting today.";
    if (sun.nextRise !== undefined && sun.nextRise - ms <= SOON) return `Sunrise in ${minutes(sun.nextRise - ms)}.`;
    if (sun.lastRise !== undefined && ms - sun.lastRise <= SOON) return ms - sun.lastRise < 5 * MINUTE ? "The sun is just up." : `The sun came up ${minutes(ms - sun.lastRise)} ago.`;
    if (sun.nextSet !== undefined && sun.nextSet - ms <= SOON) return `Sunset in ${minutes(sun.nextSet - ms)}.`;
    if (sun.lastSet !== undefined && ms - sun.lastSet <= SOON) return `The sun set ${minutes(ms - sun.lastSet)} ago.`;
  }
  const hour = wall.hour + wall.minute / 60;
  const seed = `${key}|${wall.year}-${wall.month}-${wall.day}`;
  if (!first && delta !== 0 && (hour >= 20 || hour < 4)) {
    const pool = delta > 0 ? (hour < 4 ? AHEAD_EARLY : AHEAD) : hour >= 20 ? BEHIND_LATE : BEHIND;
    return fillFrom(pool, seed, wall, taken);
  }
  const part = partOf(wall.hour);
  if (wall.weekday === 5 && hour >= 17) return fillFrom(FRIDAY_EVENING, seed, wall, taken);
  if (WEEKEND[wall.weekday] && hour >= 7 && hour < 20) return fillFrom(WEEKEND[wall.weekday], seed, wall, taken);
  return fillFrom(MOOD[part], `${seed}|${part}`, wall, taken);
}

/** The quiet footnote: today's sunrise and sunset there, in its own clock. */
export function sunLine(sun: SunNear | undefined, local: (ms: number) => Wall): string {
  if (!sun) return "";
  if (sun.polar === "night") return "no sunrise today";
  if (sun.polar === "day") return "no sunset today";
  const { rise, set } = sun.today;
  if (rise === undefined || set === undefined) return "";
  return `sunrise ${hhmm(local(rise))} · sunset ${hhmm(local(set))}`;
}

/** "+7 h", "−13 h 30", "same time" */
export function offsetFrom(minutesAhead: number): string {
  if (minutesAhead === 0) return "same time";
  const sign = minutesAhead > 0 ? "+" : "−";
  const abs = Math.abs(minutesAhead);
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  return `${sign}${h} h${m ? ` ${String(m).padStart(2, "0")}` : ""}`;
}

/** "15 minutes", "an hour", "1 h 30 min", "3 hours" */
export function span(ms: number): string {
  const m = Math.round(Math.abs(ms) / MINUTE);
  if (m < 60) return m === 1 ? "a minute" : `${m} minutes`;
  if (m === 60) return "an hour";
  if (m % 60 === 0) return `${m / 60} hours`;
  return `${Math.floor(m / 60)} h ${m % 60} min`;
}

/** How far a moment is from now, in words: "now", "in 3 h 20 min", "2 days ago". */
export function fromNow(ms: number, now: number): string {
  const d = ms - now;
  const abs = Math.abs(d);
  if (abs < MINUTE) return "now";
  const H = 3_600_000;
  let days = Math.floor(abs / (24 * H));
  let hours = Math.round((abs - days * 24 * H) / H);
  // 1 day 23 h 40 min is "2 days", never "1 day 24 h"
  if (hours === 24) [days, hours] = [days + 1, 0];
  const text =
    abs < 24 * H ? span(Math.round(abs / MINUTE) * MINUTE) : abs < 7 * 24 * H ? `${days} day${days > 1 ? "s" : ""}${hours ? ` ${hours} h` : ""}` : `${Math.round(abs / (24 * H))} days`;
  return d > 0 ? `in ${text}` : `${text} ago`;
}

// ───────── the meeting verdict ─────────

type Hours = Pick<Settings, "end" | "sleep">;

const hourWord = (h: number) => (h === 24 ? "midnight" : `${String(Math.floor(h)).padStart(2, "0")}:${h % 1 ? "30" : "00"}`);

/** What the meeting asks of one place: when it starts there, and whether that is already outside its hours or only where it ends up. */
function outsideWords(o: Verdict["outside"][number], wall: Wall, hours: Hours): string {
  const time = hhmm(wall);
  if (o.state === "weekend") return o.begins === "weekend" ? `on a ${DAYS[wall.weekday]}` : `${time}, running into the weekend`;
  if (o.state === "night") return o.begins === "night" ? `${time}, outside waking hours` : `${time}, running past ${hourWord(hours.sleep)}`;
  if (o.state === "late") return o.begins === "late" ? `${time}, after working hours` : `${time}, running past ${hourWord(hours.end)}`;
  return `${time}, before working hours`;
}

const ASIDE: Record<State | "everyone" | "never", string[]> = {
  everyone: ["A diplomatic window has been found.", "Everyone is inside their hours. A statistical miracle.", "Book it before the Earth moves."],
  early: ["Someone is about to make a terrible coffee decision.", "An early start, for somebody."],
  late: ["Someone's dinner is getting cold.", "A late one, for somebody."],
  weekend: ["Someone's weekend is at stake.", "Technically a weekend."],
  night: ["Technically possible. Socially questionable.", "Someone would be dialling in from the dark."],
  never: ["Unfortunately, Earth continues to rotate.", "There is no hour that suits everyone. There rarely is."],
  work: [""],
};

export interface Said {
  aside: string;
  line: string;
}

/**
 * The verdict for a meeting starting at the moment, in words. `names[i]` and
 * `walls[i]` are the places in the same order as `zones` was for the verdict.
 */
export function sayVerdict(v: Verdict, names: string[], walls: Wall[], duration: string, hours: Hours): Said {
  if (v.outside.length === 0) return { aside: pick(ASIDE.everyone, String(Math.floor(v.start / 3_600_000))), line: `A ${duration} meeting from here keeps everyone inside working hours.` };
  const worst = v.outside.reduce((a, b) => (rank(b.state) > rank(a.state) ? b : a));
  const parts = v.outside.map((o) => `${names[o.index]} ${outsideWords(o, walls[o.index], hours)}`);
  return { aside: pick(ASIDE[worst.state], `${v.start}`), line: `${sentence(parts)}.` };
}

export function sayNever(): string {
  return pick(ASIDE.never, "never");
}

const rank = (s: State) => ({ work: 0, early: 1, late: 1, weekend: 2, night: 3 })[s];

function sentence(parts: string[]): string {
  const text = parts.length <= 2 ? parts.join(" and ") : `${parts.slice(0, -1).join("; ")}; and ${parts[parts.length - 1]}`;
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** "30 minutes later, London is in too." */
export function sayNudge(from: Verdict, to: Verdict, names: string[]): string {
  const delta = to.start - from.start;
  const when = `${span(delta)} ${delta > 0 ? "later" : "earlier"}`;
  const When = when.charAt(0).toUpperCase() + when.slice(1);
  if (to.outside.length === 0) return `${When}, everyone is in.`;
  const joined = from.outside.filter((o) => !to.outside.some((p) => p.index === o.index)).map((o) => names[o.index]);
  if (joined.length === 1) return `${When}, ${joined[0]} is in too.`;
  if (joined.length > 1) return `${When}, ${joined.slice(0, -1).join(", ")} and ${joined[joined.length - 1]} are in too.`;
  return `${When} asks a little less of everyone.`;
}
