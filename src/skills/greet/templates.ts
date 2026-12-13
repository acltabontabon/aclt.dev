import type { ArtId, Lang, Occasion, Tone } from "./payload";

/**
 * What there is to know about occasions, personalities, artwork and
 * languages: labels and small rules. The wording itself is generated from
 * the corpus (corpus/*.ts, generate.ts).
 */

export interface OccasionInfo {
  id: Occasion;
  label: string;
  art: ArtId;
  /** Defaults to sincerity; unhinged humour is toned down. */
  sensitive?: boolean;
  /** How the transmission header names it. */
  transmission: string;
}

export const OCCASION_INFO: OccasionInfo[] = [
  { id: "birthday", label: "birthday", art: "cake", transmission: "Annual existence anniversary" },
  { id: "christmas", label: "christmas", art: "tree", transmission: "Seasonal joy deployment" },
  { id: "new-year", label: "new year", art: "fireworks", transmission: "Calendar migration" },
  { id: "congratulations", label: "congratulations", art: "trophy", transmission: "Achievement notification" },
  { id: "thank-you", label: "thank you", art: "flowers", transmission: "Gratitude acknowledgement" },
  { id: "anniversary", label: "anniversary", art: "hearts", transmission: "Another year of choosing each other" },
  { id: "farewell", label: "farewell", art: "sky", sensitive: true, transmission: "A departure, noted with care" },
  { id: "get-well", label: "get well", art: "flowers", sensitive: true, transmission: "Recovery wishes" },
  { id: "good-luck", label: "good luck", art: "sky", transmission: "Pre-deployment encouragement" },
  { id: "encouragement", label: "encouragement", art: "sky", sensitive: true, transmission: "A small morale patch" },
  { id: "friendship", label: "friendship", art: "gift", transmission: "Friendship heartbeat" },
  { id: "just-because", label: "just because", art: "gift", transmission: "Unsolicited human transmission" },
  { id: "custom", label: "custom", art: "gift", transmission: "{what}" },
];

export const TONE_INFO: { id: Tone; label: string; note: string; hidden?: boolean }[] = [
  { id: "wholesome", label: "Wholesome", note: "Warm, thoughtful, sincere." },
  { id: "witty", label: "Witty", note: "Light, everyday humour. No jargon required." },
  { id: "unhinged", label: "Unhinged", note: "Deadpan and absurd. Questionable emotional intelligence, never mean." },
  { id: "spicy", label: "Extra Spicy", note: "Elaborate, ridiculous, a lot. Still ends kindly." },
  { id: "sincere", label: "Emotionally Available", note: "Rare runtime configuration. Vulnerability detected.", hidden: true },
];

export const ART_LABEL: Record<ArtId, string> = {
  cake: "cake",
  tree: "tree & snow",
  fireworks: "fireworks",
  flowers: "flowers",
  hearts: "hearts",
  gift: "gift box",
  trophy: "trophy",
  sky: "quiet sky",
};

export const LANG_LABEL: Record<Lang, string> = { en: "English", fil: "Filipino", taglish: "Taglish" };

export function occasionInfo(id: Occasion): OccasionInfo {
  return OCCASION_INFO.find((o) => o.id === id) ?? OCCASION_INFO[OCCASION_INFO.length - 1];
}

/** The tone actually used: sensitive occasions never get the unhinged lines. */
export function effectiveTone(occasion: Occasion, tone: Tone): Tone {
  return occasionInfo(occasion).sensitive && (tone === "unhinged" || tone === "spicy") ? "witty" : tone;
}

export function lowerFirst(text: string): string {
  // keep "I" and names capitalised
  return /^(I\b|I'|[A-Z][a-z]+[A-Z])/.test(text) ? text : text.charAt(0).toLowerCase() + text.slice(1);
}

/** How the recipient's header names the occasion. */
export function transmissionLabel(occasion: Occasion, custom: string, tone: Tone): string {
  const info = occasionInfo(occasion);
  if (occasion === "custom") return custom || "Something worth marking";
  if (tone === "sincere" || tone === "wholesome") return info.label.replace(/^\w/, (c) => c.toUpperCase());
  return info.transmission;
}
