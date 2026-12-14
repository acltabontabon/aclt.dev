import { isISODate, toDay } from "../lib/days";
import { readPlaces, type Place } from "./cities";

/**
 * Reading "/meanwhile 9am tomorrow Manila New York": a time, a date and
 * places, with anything unknown reported rather than guessed.
 */

export interface ClockTime {
  hour: number;
  minute: number;
}

export interface Query {
  time?: ClockTime;
  /** A calendar date (day number), or days relative to today in the first place. */
  date?: { day: number } | { relative: number };
  places: Place[];
  unknown: string[];
  problems: string[];
}

const FILLER = new Set(["to", "in", "and", "from", "vs", "versus", "at", "for", "with", "between", "is", "it", "the", "what", "time", "convert", "on", "&", "->", "→", "=", "meeting"]);

/** "9am", "9:30pm", "21:00", "noon", "midnight", "9" → a clock time. */
export function parseTime(text: string): ClockTime | { error: string } | undefined {
  const t = text.trim().toLowerCase().replace(/\s+/g, "").replace(/([ap])\.?m\.?$/, "$1m");
  if (t === "noon" || t === "midday") return { hour: 12, minute: 0 };
  if (t === "midnight") return { hour: 0, minute: 0 };
  const m = /^(\d{1,2})(?:[:h](\d{2}))?(am|pm|a|p)?$/.exec(t);
  if (!m) return undefined;
  let hour = Number(m[1]);
  const minute = m[2] ? Number(m[2]) : 0;
  const suffix = m[3]?.[0];
  if (minute > 59) return { error: `"${text}" has ${minute} minutes.` };
  if (suffix) {
    if (hour < 1 || hour > 12) return { error: `"${text}": with am/pm the hour is 1–12.` };
    if (suffix === "a" && hour === 12) hour = 0;
    else if (suffix === "p" && hour !== 12) hour += 12;
  } else if (hour > 23) {
    return { error: `"${text}": the hour is 0–23.` };
  }
  return { hour, minute };
}

/** Splits the words into a time, a date and places. Unknown words are reported, never guessed. */
export function parseQuery(args: readonly string[]): Query {
  const words = args
    .join(" ")
    .split(/[\s,;]+/)
    .filter(Boolean);
  const rest: string[] = [];
  const problems: string[] = [];
  let time: ClockTime | undefined;
  let date: Query["date"];

  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    const lower = word.toLowerCase();
    if (FILLER.has(lower)) continue;
    if (!date && (lower === "today" || lower === "tomorrow" || lower === "yesterday")) {
      date = { relative: lower === "today" ? 0 : lower === "tomorrow" ? 1 : -1 };
      continue;
    }
    if (!date && /^\d{4}-\d{2}-\d{2}$/.test(word)) {
      if (isISODate(word)) date = { day: toDay(word) };
      else problems.push(`"${word}" isn't a real date.`);
      continue;
    }
    if (!time && lower !== "now") {
      // "9 am" written with a space
      const next = words[i + 1]?.toLowerCase().replace(/^([ap])\.?m\.?$/, "$1m");
      const joined = next && /^(am|pm)$/.test(next) && /^\d{1,2}(:\d{2})?$/.test(word) ? `${word}${next}` : word;
      const parsed = parseTime(joined);
      if (parsed && "error" in parsed) {
        problems.push(parsed.error);
        if (joined !== word) i++;
        continue;
      }
      if (parsed) {
        time = parsed;
        if (joined !== word) i++;
        continue;
      }
    }
    if (lower === "now") continue;
    rest.push(word);
  }
  const { places, unknown } = readPlaces(rest);
  return { time, date, places, unknown, problems };
}
