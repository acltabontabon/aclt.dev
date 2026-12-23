import type { Fix } from "./places/locate";

/**
 * "Where I am": a short message a person can read out, copy or send. Built
 * here from what the visitor gives; nothing is sent anywhere and nothing needs
 * a network. Its times say when the position was taken and when the message
 * was prepared, never "sent": this page sends nothing. Pure and tested.
 */

export interface Where {
  /** From the device, if the visitor asked for it, with when it was taken. */
  fix?: (Fix & { at?: number }) | null;
  /** The area in words, if known: "Makati, Metro Manila". */
  area?: string;
  /** How the area is known: worked out from the fix (sure or not), or chosen. */
  areaFrom?: "detected" | "approximate" | "chosen";
  /** Landmark, street, building, floor: what the visitor typed. */
  landmark?: string;
  /** What happened, in their words. */
  happened?: string;
  /** Formats a time; injected so tests (and prerendering) are deterministic. */
  clock?: (ms: number) => string;
  /** When the message was prepared. */
  now?: number;
}

/** Five decimals: about a metre, more than any phone's fix deserves, never less. */
export function coords(fix: Fix): string {
  return `${fix.lat.toFixed(5)}, ${fix.lon.toFixed(5)}`;
}

/**
 * A map link anyone can open. Made here; nothing is asked of any map service
 * until someone opens it, and then that service sees the coordinates.
 */
export function mapLink(fix: Fix): string {
  return `https://maps.google.com/?q=${fix.lat.toFixed(5)},${fix.lon.toFixed(5)}`;
}

/** "within about 20 m", "within about 1.4 km": accuracy said the way a person would. */
export function accuracyWords(metres: number): string {
  if (!Number.isFinite(metres) || metres <= 0) return "accuracy unknown";
  if (metres < 1000) return `within about ${Math.max(5, Math.round(metres / 5) * 5)} m`;
  return `within about ${(metres / 1000).toFixed(metres < 10_000 ? 1 : 0)} km`;
}

/** Just the position, for pasting into a map or reading out. */
export function locationText(fix: Fix): string {
  return `${coords(fix)} (${accuracyWords(fix.accuracy)})\n${mapLink(fix)}`;
}

/** One line of the message, by what it says, in the order they are said. */
export interface MessageLine {
  key: "help" | "landmark" | "location" | "map" | "area" | "happened" | "prepared";
  text: string;
}

export function messageLines(where: Where): MessageLine[] {
  const lines: MessageLine[] = [{ key: "help", text: "I need help." }];
  const at = where.clock && where.fix?.at ? ` at ${where.clock(where.fix.at)}` : "";
  const landmark = where.landmark?.trim();
  if (landmark) lines.push({ key: "landmark", text: `I'm at: ${landmark}` });
  if (where.fix) {
    lines.push({ key: "location", text: `My location${at}: ${coords(where.fix)} (${accuracyWords(where.fix.accuracy)})` });
    lines.push({ key: "map", text: `Map: ${mapLink(where.fix)}` });
  }
  if (where.area) {
    const how = where.areaFrom === "approximate" ? " (approximate)" : where.areaFrom === "detected" ? " (from my phone's location)" : "";
    lines.push({ key: "area", text: `Area: ${where.area}${how}` });
  }
  const happened = where.happened?.trim();
  if (happened) lines.push({ key: "happened", text: `What happened: ${happened}` });
  if (where.clock && where.now) lines.push({ key: "prepared", text: `(Message prepared ${where.clock(where.now)})` });
  return lines;
}

export const written = (lines: readonly MessageLine[]) => lines.map((l) => l.text).join("\n");

export function compose(where: Where): string {
  return written(messageLines(where));
}

/**
 * A message someone has edited, brought up to date with what they have added
 * since (a landmark, a newer position): the lines they left alone are
 * replaced, new ones put where they belong, and everything they wrote or
 * changed stays exactly as it is.
 */
export function rebase(edited: string, was: readonly MessageLine[], is: readonly MessageLine[]): string {
  const out = edited.split("\n");
  const find = (text: string | undefined) => (text === undefined ? -1 : out.indexOf(text));
  const old = (key: MessageLine["key"]) => was.find((l) => l.key === key)?.text;
  for (const line of was) if (!is.some((l) => l.key === line.key) && find(line.text) >= 0) out.splice(find(line.text), 1);
  is.forEach((line, i) => {
    if (old(line.key) !== undefined) {
      if (find(old(line.key)) >= 0) out[find(old(line.key))] = line.text;
      return;
    }
    // after the nearest line above it that is still there, else before the time at the end
    const above = is.slice(0, i).reverse().map((l) => find(l.text)).find((at) => at >= 0);
    const end = find(is.find((l) => l.key === "prepared")?.text ?? old("prepared"));
    out.splice(above !== undefined ? above + 1 : end >= 0 && line.key !== "prepared" ? end : out.length, 0, line.text);
  });
  return out.join("\n");
}

/** Whether a message says anything about where: without that, it isn't much help. */
export function saysWhere(where: Where): boolean {
  return Boolean(where.fix || where.landmark?.trim() || where.area);
}

/** How old a fix is, for "taken 3 min ago". */
export function ageWords(at: number, now: number): string {
  const s = Math.max(0, Math.round((now - at) / 1000));
  if (s < 45) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.floor(m / 60);
  return `${h} h${m % 60 ? ` ${m % 60} min` : ""} ago`;
}

/** After this, a position is worth taking again before sharing it. */
export const STALE_FIX_MS = 2 * 60_000;

/** What the visitor has typed into the share panel: held in memory only, never stored. */
export interface ShareDraft {
  landmark: string;
  happened: string;
  /** Their own edit of the whole message, if they made one, and the lines it was made from. */
  edited: string | null;
  from: MessageLine[];
}

export const EMPTY_DRAFT: ShareDraft = { landmark: "", happened: "", edited: null, from: [] };
