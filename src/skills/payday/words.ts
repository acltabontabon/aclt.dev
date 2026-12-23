import { shortDate, weekday, WEEKDAYS } from "../lib/days";
import type { Stage } from "./cycle";
import { ordinal, WEEKDAY_NAMES, type Payday, type Rule, type Schedule } from "./schedule";

/**
 * Everything /payday says in words: the rule as one readable expression,
 * why a payday moved, and the small remarks that change with the cycle.
 * Pure, so it can be tested; the jokes are data.
 */

export type Frequency = Schedule["kind"];

export const FREQUENCIES: { id: Frequency; label: string; hint: string }[] = [
  { id: "semi-monthly", label: "Twice a month", hint: "Two dates every month, like the 15th and month-end." },
  { id: "monthly", label: "Monthly", hint: "One date every month." },
  { id: "biweekly", label: "Every two weeks", hint: "Every 14 days, counted from a payday you know." },
  { id: "weekly", label: "Weekly", hint: "The same weekday, every week." },
];

export const frequencyLabel = (kind: Frequency) => FREQUENCIES.find((f) => f.id === kind)!.label;

/** "15th", "month-end" */
export const dayLabel = (n: number | "last") => (n === "last" ? "month-end" : ordinal(n));

/** Monday first, the way a work week is read. */
export const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0] as const;

/** What a rest day or holiday is called in the rule: "weekend or holiday", "Sunday or holiday", "holiday". */
export function offLabel(rule: Pick<Rule, "restDays" | "holidays">): string {
  const rest = [...rule.restDays].sort((a, b) => WEEK_ORDER.indexOf(a as 0) - WEEK_ORDER.indexOf(b as 0));
  const restWord =
    rest.length === 0
      ? ""
      : rest.length === 2 && rest.includes(0) && rest.includes(6)
        ? "weekend"
        : rest.length === 1
          ? WEEKDAY_NAMES[rest[0]]
          : rest.map((d) => WEEKDAYS[d]).join("/");
  if (restWord && rule.holidays) return `${restWord} or holiday`;
  return restWord || (rule.holidays ? "holiday" : "day off");
}

export const ADJUSTS: { id: Rule["adjust"]; label: string; hint: string }[] = [
  { id: "previous", label: "business day before", hint: "Paid early rather than late. The usual practice in the Philippines." },
  { id: "next", label: "business day after", hint: "Paid on the first business day after." },
  { id: "none", label: "day itself", hint: "Never moved: some banks credit on weekends and holidays." },
];

export const adjustLabel = (adjust: Rule["adjust"]) => ADJUSTS.find((a) => a.id === adjust)!.label;

/** "00:00", "10:00" */
export const hourLabel = (hour: number) => `${String(hour).padStart(2, "0")}:00`;

/** What the countdown counts to. Never "midnight": that could be either end of payday. */
export const hourPhrase = (hour: number) => (hour === 0 ? "the start of payday" : `${hourLabel(hour)} on payday`);

// ───────── why a payday moved ─────────

/** How many days, and which way: "2 days early", "1 day late". */
export function shiftLabel(p: Payday): string | null {
  const by = p.day - p.nominal;
  if (by === 0) return null;
  const n = Math.abs(by);
  return `${n} ${n === 1 ? "day" : "days"} ${by < 0 ? "early" : "late"}`;
}

/**
 * What the payday stepped over, in a few words: "Rizal Day and the Last Day
 * of the Year", "the weekend", "a Sunday", "Labor Day and the weekend".
 */
export function obstacles(p: Payday): string {
  const skipped = p.skipped ?? (p.reason ? [{ day: p.nominal, reason: p.reason }] : []);
  const holidays: string[] = [];
  const rest: number[] = [];
  for (const s of skipped) {
    if (WEEKDAY_NAMES.includes(s.reason)) rest.push(weekday(s.day));
    else if (!holidays.includes(s.reason)) holidays.push(s.reason);
  }
  const parts = [...holidays];
  const restSet = new Set(rest);
  if (restSet.size === 2 && restSet.has(0) && restSet.has(6)) parts.push("the weekend");
  else if (restSet.size === 1) parts.push(`a ${WEEKDAY_NAMES[[...restSet][0]]}`);
  else if (restSet.size > 1) parts.push("rest days");
  if (parts.length <= 1) return parts.join("");
  return `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
}

/** The whole story of a moved payday, in one sentence. */
export function movedSentence(p: Payday): string | null {
  const shift = shiftLabel(p);
  if (!shift) return null;
  return `Moved from ${shortDate(p.nominal)}, ${shift}, around ${obstacles(p)}.`;
}

// ───────── remarks ─────────

/**
 * One short remark per stage of the cycle. Which one shows is decided by the
 * cycle itself, so it stays put while the stage lasts and changes with it.
 */
export const REMARKS: Record<Stage, readonly string[]> = {
  payday: [
    "Another successful payroll deployment.",
    "Respawn complete. Inventory replenishment pending.",
    "Today the economy remembers your name.",
    "The bills were informed before you were.",
    "A brief, beautiful period of liquidity.",
    "We live to fight another cutoff.",
  ],
  fresh: [
    "Financially operational. Temporarily.",
    "Full health. Try not to spend it in one cart.",
    "The horizon has never looked more affordable.",
    "This is the part of the cycle people write songs about.",
    "Morning, as far as the wallet is concerned.",
  ],
  steady: [
    "Cruising altitude. Seatbelts loosely fastened.",
    "The long, quiet middle. Good for reading, bad for shopping.",
    "Nothing to report, which is the report.",
    "Halfway is a state of mind.",
    "Steady as she goes.",
  ],
  dusk: [
    "The light changes. So does the grocery list.",
    "Past the halfway mark. Rationing becomes a personality.",
    "Sundown on discretionary spending.",
    "The second half always feels longer. It is the same length.",
  ],
  night: [
    "Survival mode.",
    "We live to fight another cutoff.",
    "The wallet sleeps lightly.",
    "Every peso has been assigned a purpose and a small amount of guilt.",
    "Counting the days. Also the coins.",
    "Endurance is also a skill.",
  ],
  eve: [
    "Respawn imminent.",
    "The economy will remember you tomorrow.",
    "Hold the line. The light is coming.",
    "One more sleep.",
    "Do not, under any circumstances, refresh the bank app all night.",
  ],
};

/** Payday itself, before the hour the money usually lands: there is no more sleeping to be done. */
export const THIS_MORNING: readonly string[] = [
  "Today. The bank just hasn't been told yet.",
  "Any hour now. Look busy.",
  "Do not refresh the bank app. You will, but do not.",
  "Payday, pending.",
];

/** A remark for something about this particular cycle, when there is one worth saying. */
function occasion(cycle: { stage: Stage; next: Payday; length: number }, typical: number): string | null {
  if (cycle.stage === "payday") return null;
  const { next } = cycle;
  if (next.day < next.nominal && (cycle.stage === "night" || cycle.stage === "eve")) {
    const holiday = (next.skipped ?? []).find((s) => !WEEKDAY_NAMES.includes(s.reason));
    if (holiday) return `Paid early, courtesy of ${holiday.reason}.`;
    const by = obstacles(next);
    return `${by.charAt(0).toUpperCase()}${by.slice(1)} moved it earlier. A rare kindness.`;
  }
  if (next.day > next.nominal && cycle.stage === "eve") return "Delayed by the calendar. Patience is also a currency.";
  if (typical > 0 && cycle.length - typical >= 3 && (cycle.stage === "fresh" || cycle.stage === "steady")) return "A long one. Pace yourself.";
  return null;
}

/** A small stable hash, so the same cycle and stage always pick the same remark. */
export function pickIndex(n: number, ...keys: number[]): number {
  let h = 2166136261;
  for (const k of keys) {
    h ^= k;
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % n + n) % n;
}

export function remarkFor(cycle: { stage: Stage; next: Payday; prev: Payday; length: number; today?: number }, typical: number): string {
  const special = occasion(cycle, typical);
  if (special) return special;
  const pool = cycle.stage === "eve" && cycle.next.day === cycle.today ? THIS_MORNING : REMARKS[cycle.stage];
  return pool[pickIndex(pool.length, cycle.prev.day, Object.keys(REMARKS).indexOf(cycle.stage))];
}
