import type { ThemeId } from "../types";

/**
 * The welcome's boot: a few lines that pass through one line of the screen,
 * then settle on READY_LINE. One set per page load, the first one for prerendering.
 */
export const BOOT_LINES: string[][] = [
  ["CrisGPT initialized.", "Contraband inventoried.", "Nutritional concerns ignored."],
  ["Broth reheated.", "Side quests indexed.", "Sleep schedule ignored."],
  ["Chopsticks located.", "Repositories counted.", "Scope creep anticipated."],
  ["CrisGPT initialized.", "Kettle on.", "Deadlines respectfully ignored."],
  ["Noodles rehydrated.", "Expectations lowered.", "Work-life balance not found."],
];

/** Where the boot settles, every time; the page's first render says only this. */
export const READY_LINE = "CrisGPT ready.";

/**
 * Once the page is live the status line says one more thing, about the
 * visitor's own hour (the server doesn't know it, so it's never prerendered).
 * One line per part of the day, chosen by the date: it stays put while you're
 * here and is something else tomorrow. Weekends get their own.
 */
export const MOODS: { from: number; to: number; weekend?: boolean; lines: string[] }[] = [
  { from: 0, to: 5, lines: ["Sleep remains an option.", "Tomorrow's problem starts tonight.", "Questionable decisions welcome."] },
  { from: 5, to: 8, lines: ["Consciousness is optional.", "Nobody should be awake right now.", "The coffee isn't working yet. Neither am I."] },
  { from: 8, to: 12, lines: ["This counts as research.", "Your employer doesn't need to know.", "Productivity is loosely defined here."] },
  { from: 12, to: 13, lines: ["Take the long lunch.", "Eating at your desk again, I see."] },
  { from: 13, to: 18, lines: ["This counts as research.", "Your employer doesn't need to know.", "Productivity is loosely defined here."] },
  { from: 8, to: 18, weekend: true, lines: ["It's the weekend. Bold of you.", "Nobody's paying you for this. Same.", "Rest is also a feature."] },
  { from: 18, to: 22, lines: ["Officially after hours.", "Expectations managed.", "No business model detected."] },
  { from: 22, to: 24, lines: ["Unfortunately operational.", "Professionalism sold separately.", "Right on time."] },
];

/** The status line's second sentence for this moment, on the visitor's own clock. */
export function moodLine(at: Date): string {
  const hour = at.getHours();
  const weekend = at.getDay() === 0 || at.getDay() === 6;
  const mood =
    MOODS.find((m) => m.weekend && weekend && hour >= m.from && hour < m.to) ??
    MOODS.find((m) => !m.weekend && hour >= m.from && hour < m.to) ??
    MOODS[0];
  const day = Math.floor(Date.UTC(at.getFullYear(), at.getMonth(), at.getDate()) / 86_400_000);
  return mood.lines[day % mood.lines.length];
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
  "No idea. Refreshingly honest, though.",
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
