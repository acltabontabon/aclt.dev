import { TYPE_LABEL } from "../holidays/data";
import { dateOf, monthOf, MONTH_NAMES, weekday, yearOf } from "../lib/days";
import { CATEGORY, type Category } from "./leave";
import type { DayInfo } from "./plan";

/**
 * What a day is, as the lens and the year draw it. Every kind has its own
 * glyph texture as well as its own colour, so the difference survives colour
 * blindness, the Paper theme and a black-and-white screenshot. All glyphs are
 * in Geist Mono (Latin-1 and the block elements), so nothing falls back.
 */
export type Mark = "leave" | "holiday" | "local" | "tentative" | "company" | "rest" | "work" | "special" | "blocked";

export const GLYPH: Record<Mark, string> = {
  leave: "█",
  holiday: "▓",
  local: "▚",
  tentative: "▒",
  company: "▓",
  rest: "░",
  work: "·",
  special: "¦",
  blocked: "×",
};

export function markOf(info: DayInfo, leave: ReadonlySet<number> | ReadonlyMap<number, unknown>): Mark {
  if (leave.has(info.day)) return "leave";
  if (info.tentative) return "tentative";
  if (info.kind === "holiday") return info.holiday?.local ? "local" : "holiday";
  if (info.kind === "company-off") return "company";
  if (info.kind === "rest") return "rest";
  if (info.blocked) return "blocked";
  if (info.holiday?.type === "special-working") return "special";
  return "work";
}

const WEEKDAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** "Thursday 24 December 2026" */
export function longDate(day: number): string {
  return `${WEEKDAY_NAMES[weekday(day)]} ${dateOf(day)} ${MONTH_NAMES[monthOf(day) - 1]} ${yearOf(day)}`;
}

/** The glyph for a day: leave by its kind, the rest by what the day is. */
export function glyphOf(mark: Mark, category?: Category): string {
  return mark === "leave" && category ? CATEGORY[category].glyph : GLYPH[mark];
}

/** What kind of day it is, in words. `restWord` is "weekend" for a Monday-to-Friday week. */
export function kindLabel(info: DayInfo, mark: Mark, restWord: string, category?: Category): string {
  switch (mark) {
    case "leave": {
      const what = category ? `file ${CATEGORY[category].name.toLowerCase()}` : "file leave";
      return info.holiday?.type === "special-working" ? `${what} (${info.holiday.name} is a working day)` : what;
    }
    case "holiday":
      return `${info.holiday!.name}, ${TYPE_LABEL[info.holiday!.type]}`;
    case "local":
      return `${info.holiday!.name}, a local special non-working day in ${info.holiday!.local}`;
    case "tentative":
      return `${info.holiday!.name}, expected but not proclaimed yet`;
    case "company":
      return info.holiday ? `company day off (${info.holiday.name})` : "company day off";
    case "rest":
      return info.holiday && info.holiday.type !== "special-working" ? `${info.holiday.name}, on a ${restWord === "weekend" ? "weekend day" : "rest day"}` : restWord;
    case "blocked":
      return "no leave allowed on this day";
    case "special":
      return `${info.holiday!.name}, a special working day`;
    default:
      return info.kind === "company-work" && info.holiday ? `working day (your employer works ${info.holiday.name})` : "working day";
  }
}

/** One aria label for a day: date and kind. */
export function describeDay(info: DayInfo, mark: Mark, restWord: string, category?: Category): string {
  return `${longDate(info.day)}, ${kindLabel(info, mark, restWord, category)}`;
}

/** Monday-first column of a weekday: Monday 0 … Sunday 6. */
export const mondayIndex = (day: number) => (weekday(day) + 6) % 7;

/**
 * Consecutive runs of leave days: how leave is actually filed.
 * [21, 22, 23, 28, 29] → [[21, 23], [28, 29]]
 */
export function runs(days: readonly number[]): [number, number][] {
  const result: [number, number][] = [];
  for (const day of days) {
    const last = result[result.length - 1];
    if (last && day === last[1] + 1) last[1] = day;
    else result.push([day, day]);
  }
  return result;
}

/**
 * A holiday's name, short enough for a margin: the proclamation's long forms
 * trimmed to what people call them. The full name is always one hover away.
 */
export function shortName(name: string): string {
  return name
    .replace(/^Feast of the /, "")
    .replace(/ of Mary$/, "")
    .replace(/ People Power Revolution Anniversary$/, " Anniversary");
}
