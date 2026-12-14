import type { ThemeId } from "../types";

/**
 * The welcome's boot: a few lines that pass through one line of the screen,
 * then settle on READY_LINE. One set per page load, the first one for prerendering.
 */
export const BOOT_LINES: string[][] = [
  ["CrisGPT initialized.", "Side quests indexed.", "Nutritional concerns ignored."],
  ["Broth reheated.", "Side quests indexed.", "Sleep schedule ignored."],
  ["Chopsticks located.", "Repositories counted.", "Scope creep anticipated."],
  ["CrisGPT initialized.", "Kettle on.", "Deadlines respectfully ignored."],
  ["Noodles rehydrated.", "Side quests indexed.", "Work-life balance not found."],
];

/** Where the boot settles, every time. */
export const READY_LINE = "CrisGPT ready.";

/**
 * Once the page is live the welcome's status line knows the visitor's own
 * hour (never prerendered: the server doesn't know it). From the hour given,
 * until the next one.
 */
export const HOURS: [from: number, line: string][] = [
  [0, "Prime after hours. Bad ideas welcome."],
  [4, "Nearly morning. Nobody's judging."],
  [6, "Early. Or very, very late."],
  [9, "Office hours. Call it research."],
  [12, "Lunch break. Take the long one."],
  [14, "Not after hours yet. Open anyway."],
  [18, "Evening. Things get built now."],
  [21, "After hours, right on time."],
];

export function hoursLine(hour: number): string {
  let line = HOURS[0][1];
  for (const [from, text] of HOURS) if (hour >= from) line = text;
  return line;
}

/** Shown only while GitHub is actually being asked. Never as decoration. */
export const SYNC_LINES = [
  "Consulting GitHub for evidence of productivity…",
  "Checking whether another side quest has escaped into production…",
  "Discovering what has been shipped instead of what was promised…",
  "Synchronizing with the outside world. Reluctantly…",
  "Verifying that the side project actually exists…",
];

/** When a release turned up during this visit that the page didn't know about. */
export const ARRIVED_LINES = [
  "Another release detected. Nutritional concerns remain unresolved.",
  "Productivity detected in a public repository.",
];

/** The prompt's placeholder: one per page load, the first one for prerendering. */
export const PLACEHOLDERS = [
  "Ask something, or type / for commands",
  "What are we cooking today?",
  "What questionable side quest awaits?",
  "Explore, build, disappear.",
];

/** After a long silence at the prompt. */
export const IDLE_PLACEHOLDER = "No thoughts. Just broth.";

/** When nothing on the site answers the question. Never invent an answer. */
export const FALLBACKS = [
  "That one isn't in the broth.",
  "No record of that. I only know what's on this site.",
  "Outside my training data, which is one person's side projects.",
  "I could make something up. I've been told not to.",
];

/** Hello, back. Deadpan, short, and never the same twice in a row (picked by seed). */
export const GREETINGS = [
  "Hey, human. The noodles are warm.",
  "A social interaction. Unexpected, but welcome.",
  "Hello. Emotional intelligence initialized successfully.",
  "Welcome. Productivity is entirely optional here.",
  "Hey. What questionable side quest brings you here?",
  "Hi. The kettle's on.",
  "Hello. You've reached aclt.dev. Mostly noodles.",
];

/** Said when the same command is run again and again. Index = repeat count - 1. */
export const REPEATS = [
  "",
  "",
  "Third time. The answer has not changed. I admire the rigour.",
  "This is now a load test.",
  "Caching would have been cheaper for both of us.",
  "Still the same. Have you considered /touch-grass?",
];

export interface Theme {
  id: ThemeId;
  label: string;
  note: string;
  hidden?: boolean;
  /** <meta name="theme-color">, kept in step with --bg in tokens.css. */
  chrome: string;
}

export const THEMES: Theme[] = [
  { id: "black", label: "Black", note: "The signature experience.", chrome: "#000000" },
  { id: "phosphor", label: "Phosphor", note: "A refined retro terminal.", chrome: "#070a06" },
  { id: "midnight", label: "Midnight", note: "A slightly softer dark.", chrome: "#0d1016" },
  { id: "paper", label: "Paper", note: "A light terminal, for daylight.", chrome: "#f3f1e9" },
  { id: "broth", label: "Forbidden Broth", note: "Not approved for production.", hidden: true, chrome: "#120806" },
];

export const DEFAULT_THEME: ThemeId = "black";

export function parseTheme(text: string): ThemeId | undefined {
  const key = text.toLowerCase().replace(/[^a-z]/g, "");
  if (!key) return undefined;
  if (key === "light") return "paper";
  if (key === "dark" || key === "default") return "black";
  if (key === "forbidden" || key === "forbiddenbroth") return "broth";
  return THEMES.find((t) => t.id === key || t.id.startsWith(key))?.id;
}
