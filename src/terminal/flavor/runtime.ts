import type { ThemeId } from "../types";
import type { Model, Part } from "./models";

/**
 * The welcome's boot: a few lines that pass through one line of the screen,
 * then settle on readyLine(). One set per page load, the first one for prerendering.
 */
export const BOOT_LINES: string[][] = [
  ["CrisGPT initialized.", "Contraband inventoried.", "Nutritional concerns ignored."],
  ["Broth reheated.", "Side quests indexed.", "Sleep schedule ignored."],
  ["Chopsticks located.", "Repositories counted.", "Scope creep anticipated."],
  ["CrisGPT initialized.", "Kettle on.", "Deadlines respectfully ignored."],
  ["Noodles rehydrated.", "Expectations lowered.", "Work-life balance not found."],
];

/** Where the boot settles, every time: "{label} ready." The page's first render says only this, in the default voice. */
export function readyLine(label: string): string {
  return `${label} ready.`;
}

/**
 * Once the page is live the status line says one more thing, about the
 * visitor's own hour (the server doesn't know it, so it's never prerendered),
 * in the personality's own words (Model.moods). Weekends get their own.
 */
const PARTS: { from: number; to: number; weekend?: boolean; part: Part }[] = [
  { from: 0, to: 5, part: "night" },
  { from: 5, to: 8, part: "early" },
  { from: 8, to: 12, part: "work" },
  { from: 12, to: 13, part: "lunch" },
  { from: 13, to: 18, part: "work" },
  { from: 8, to: 18, weekend: true, part: "weekend" },
  { from: 18, to: 22, part: "evening" },
  { from: 22, to: 24, part: "late" },
];

export function partOf(at: Date): Part {
  const hour = at.getHours();
  const weekend = at.getDay() === 0 || at.getDay() === 6;
  return (
    PARTS.find((p) => p.weekend && weekend && hour >= p.from && hour < p.to) ??
    PARTS.find((p) => !p.weekend && hour >= p.from && hour < p.to) ??
    PARTS[0]
  ).part;
}

/** The status line's second sentence for this moment: one per part of the day, chosen by the date, so it stays put while you're here. */
export function moodLine(at: Date, model: Pick<Model, "moods">): string {
  const lines = model.moods[partOf(at)];
  const day = Math.floor(Date.UTC(at.getFullYear(), at.getMonth(), at.getDate()) / 86_400_000);
  return lines[day % lines.length];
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
