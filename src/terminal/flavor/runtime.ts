import type { ThemeId } from "../types";

/** Short lines for the header. One is chosen per page load. */
export const RUNTIME_LINES = [
  "human-powered intelligence",
  "running on noodles and curiosity",
  "100% human. 0 GPU required",
  "broth levels optimal",
  "enterprise-grade overthinking",
  "no cloud. just questionable decisions",
  "currently avoiding another side project",
];

export const WELCOME_LINES = [
  "CrisGPT initialized.",
  "Engineering experience loaded.",
  "Side quests indexed.",
  "Nutritional concerns ignored.",
];

/** When nothing on the site answers the question. Never invent an answer. */
export const FALLBACKS = [
  "That one isn't in the broth.",
  "No record of that. I only know what's written on this site.",
  "Outside my training data, which is one person's side projects and a few blog posts.",
  "I could make something up. I've been told not to.",
  "Seasoning error avoided: I don't have a real answer for that.",
];

export const GREETINGS = ["Hello.", "Hi. The kettle's on.", "Hey. Ask me anything that's on this site."];

/** Said when the same command is run again and again. Index = repeat count - 1. */
export const REPEATS = [
  "",
  "Same answer as before. The content is deterministic. So am I.",
  "Third time. The result has not changed. I admire the rigour.",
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
