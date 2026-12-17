/**
 * A greeting travels entirely inside its link, in the URL fragment (the part
 * after #), which browsers never send to the server. No database, no
 * shortener, nothing to revoke: the link *is* the greeting.
 *
 *   https://aclt.dev/greet#2z.<base64url of deflated JSON>
 *
 * The number is the format, "z" means deflated. The approved wording is
 * always reproduced exactly, so changing the templates later never changes a
 * greeting someone already received.
 *
 *   1: an object with the wording spelled out in full. Still read, never written.
 *   2: a compact array. Sentences that come from the templates travel as their
 *      position in the frozen PHRASES table (phrases.ts, append-only), so only
 *      what the sender typed or edited is spelled out. Several times shorter.
 *
 * Everything decoded is untrusted: lengths are bounded before and after
 * decompression, every field is checked against a strict schema, and the
 * result is only ever rendered as text.
 */

import { GALLERY_IDS } from "./art/gallery/ids";
import { MAX_FRAGMENT } from "./link";
import { lowerFirst } from "./templates";

export { giftFragment, looksLikeGreeting, MAX_FRAGMENT } from "./link";

export const OCCASIONS = [
  "birthday",
  "christmas",
  "new-year",
  "congratulations",
  "thank-you",
  "anniversary",
  "farewell",
  "get-well",
  "good-luck",
  "encouragement",
  "friendship",
  "just-because",
  "custom",
] as const;
export const LANGS = ["en", "fil", "taglish"] as const;
export const TONES = ["wholesome", "witty", "unhinged", "spicy", "sincere"] as const;
// Append only. Compact links store these indices; the gallery's come after the first eleven, in its own append-only order.
export const ARTS = ["cake", "tree", "fireworks", "flowers", "hearts", "gift", "trophy", "sky", "orbit", "lanterns", "tide", ...GALLERY_IDS] as const;
export const RELATIONS = ["friend", "colleague", "family", "partner", "someone"] as const;

export type Occasion = (typeof OCCASIONS)[number];
export type Lang = (typeof LANGS)[number];
export type Tone = (typeof TONES)[number];
export type ArtId = (typeof ARTS)[number];
export type { GalleryId } from "./art/gallery/ids";
export type Relation = (typeof RELATIONS)[number];

export interface Greeting {
  v: 1;
  /** Occasion. */
  o: Occasion;
  /** For a custom occasion, what it is ("Passing the bar"). */
  c: string;
  to: string;
  from: string;
  /** Headline, as approved. */
  h: string;
  /** Body, as approved. */
  b: string;
  /** The personal message: the point of the whole thing. */
  m: string;
  l: Lang;
  p: Tone;
  a: ArtId;
  /** Optional date, ISO. */
  d: string;
  /** Seed for the artwork's details, so the recipient sees what was previewed. */
  s: number;
}

export const LIMITS = { to: 60, from: 60, c: 60, h: 90, b: 900, m: 900 } as const;
/** The most bytes a fragment may inflate to. */
const MAX_INFLATED = 16 * 1024;

export type DecodeError = "empty" | "version" | "malformed" | "too-large" | "invalid" | "unavailable";

/** Removes control characters (keeping line breaks), normalises, trims, bounds. */
export function cleanText(value: string, max: number, multiline: boolean): string {
  let text = value.normalize("NFC").replace(/\r\n?/g, "\n");
  // C0/C1 controls, bidi overrides and isolates: invisible, and only good for mischief
  // eslint-disable-next-line no-control-regex -- removing control characters is the point
  text = text.replace(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, "");
  if (!multiline) text = text.replace(/\n/g, " ");
  text = text.replace(/\n{3,}/g, "\n\n").trim();
  return [...text].slice(0, max).join("");
}

/** A real calendar day: V8 rolls "2027-02-31" over to March, other engines refuse it, so check it comes back unchanged. */
const isISODate = (text: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const time = Date.parse(`${text}T00:00:00Z`);
  return !Number.isNaN(time) && new Date(time).toISOString().slice(0, 10) === text;
};

// Reject oversized substitutions before expanding any compact phrase.
function fitsField(value: unknown, key: keyof typeof LIMITS): value is string {
  const max = Math.floor(LIMITS[key] * 1.05);
  // A Unicode code point occupies at most two UTF-16 code units.
  return typeof value === "string" && value.length <= max * 2 && [...value].length <= max;
}

const KEYS = ["v", "o", "c", "to", "from", "h", "b", "m", "l", "p", "a", "d", "s"];

/** Checks a decoded object against version 1. Anything unexpected is refused, not repaired. */
export function validate(raw: unknown): Greeting | null {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  if (Object.keys(r).some((key) => !KEYS.includes(key))) return null;
  if (r.v !== 1) return null;
  for (const key of ["c", "from", "m", "d"]) if (Object.hasOwn(r, key) && typeof r[key] !== "string") return null;
  const str = (key: string) => (typeof r[key] === "string" ? (r[key] as string) : null);
  const fields = { o: str("o"), c: str("c") ?? "", to: str("to"), from: str("from") ?? "", h: str("h"), b: str("b"), m: str("m") ?? "", l: str("l"), p: str("p"), a: str("a"), d: str("d") ?? "" };
  if (!OCCASIONS.includes(fields.o as Occasion) || !LANGS.includes(fields.l as Lang) || !TONES.includes(fields.p as Tone) || !ARTS.includes(fields.a as ArtId)) return null;
  if (fields.to === null || fields.h === null || fields.b === null) return null;
  for (const key of ["to", "from", "c", "h", "b", "m"] as const) {
    if (!fitsField(fields[key], key)) return null;
  }
  if (fields.d && !isISODate(fields.d)) return null;
  const seed = r.s;
  if (typeof seed !== "number" || !Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) return null;
  const greeting: Greeting = {
    v: 1,
    o: fields.o as Occasion,
    c: cleanText(fields.c, LIMITS.c, false),
    to: cleanText(fields.to, LIMITS.to, false),
    from: cleanText(fields.from, LIMITS.from, false),
    h: cleanText(fields.h, LIMITS.h, false),
    b: cleanText(fields.b, LIMITS.b, true),
    m: cleanText(fields.m, LIMITS.m, true),
    l: fields.l as Lang,
    p: fields.p as Tone,
    a: fields.a as ArtId,
    d: fields.d,
    s: seed,
  };
  if (!greeting.to || !greeting.h) return null;
  return greeting;
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(text: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]*$/.test(text)) return null;
  try {
    const binary = atob(text.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((text.length + 3) % 4));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
  } catch {
    return null;
  }
}

const canCompress = () => typeof CompressionStream !== "undefined" && typeof DecompressionStream !== "undefined";

async function deflate(bytes: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([bytes as BlobPart]).stream().pipeThrough(new CompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** Inflates, giving up as soon as the output passes `limit` bytes. */
async function inflate(bytes: Uint8Array, limit: number): Promise<Uint8Array | "too-large" | "malformed"> {
  const reader = new Blob([bytes as BlobPart]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.length;
      if (total > limit) {
        await reader.cancel();
        return "too-large";
      }
      chunks.push(value);
    }
  } catch {
    return "malformed";
  }
  const out = new Uint8Array(total);
  let at = 0;
  for (const chunk of chunks) {
    out.set(chunk, at);
    at += chunk.length;
  }
  return out;
}

// ───────── version 2: sentences by number ─────────

/** Most lines a body can have: one character per line, a break between each, within the body's limit. */
const MAX_LINES = LIMITS.b + 50;
/** A line of up to ~950 characters can alternate sentences and single characters. */
const MAX_TOKENS = 500;

type Token = number | string;
/** A line of wording: one sentence by number, plain text, or a mix. */
type Line = number | string | Token[];

// Keep the original v2 substitution rules for links already sent. New wording
// that differs from these phrases travels literally through tokenize().
const fillFor = (to: string, custom: string) => {
  const name = to.trim() || "you";
  const what = custom.trim() || "this";
  return (text: string) => text.replace(/\{to\}/g, name).replace(/\{what\}/g, what).replace(/\{WHAT\}/g, what.toUpperCase());
};

/** Template sentences as they read in this greeting, longest first, so the longest match wins. */
function candidates(PHRASES: readonly string[], fill: (text: string) => string): { token: number; text: string }[] {
  const out: { token: number; text: string }[] = [];
  PHRASES.forEach((phrase, i) => {
    const text = fill(phrase);
    // short phrases would match by accident inside someone's own words
    if (text.length < 6) return;
    out.push({ token: i, text });
    const lowered = lowerFirst(text);
    if (lowered !== text) out.push({ token: -(i + 1), text: lowered });
  });
  return out.sort((a, b) => b.text.length - a.text.length);
}

function tokenize(line: string, known: { token: number; text: string }[]): Line {
  const tokens: Token[] = [];
  let literal = "";
  let at = 0;
  while (at < line.length) {
    const hit = known.find((c) => line.startsWith(c.text, at));
    if (hit) {
      if (literal) tokens.push(literal);
      literal = "";
      tokens.push(hit.token);
      at += hit.text.length;
    } else {
      literal += line[at++];
    }
  }
  if (literal) tokens.push(literal);
  if (tokens.length === 0) return "";
  return tokens.length === 1 ? tokens[0] : tokens;
}

function pack(greeting: Greeting, PHRASES: readonly string[]): unknown[] {
  const known = candidates(PHRASES, fillFor(greeting.to, greeting.c));
  const packed: unknown[] = [
    2,
    OCCASIONS.indexOf(greeting.o),
    LANGS.indexOf(greeting.l),
    TONES.indexOf(greeting.p),
    ARTS.indexOf(greeting.a),
    greeting.s,
    greeting.to,
    tokenize(greeting.h, known),
    greeting.b.split("\n").map((line) => tokenize(line, known)),
    greeting.from,
    greeting.c,
    greeting.d,
    greeting.m,
  ];
  // the optional fields are at the end: drop the empty ones
  while (packed.length > 9 && packed[packed.length - 1] === "") packed.pop();
  return packed;
}

/** Reads a version 2 array back into a greeting, or null if anything is off. */
function unpack(raw: unknown, PHRASES: readonly string[]): Greeting | null {
  if (!Array.isArray(raw) || raw.length < 9 || raw.length > 13 || raw[0] !== 2) return null;
  const [, o, l, p, a, s, to, h, b, from = "", c = "", d = "", m = ""] = raw as unknown[];
  const index = (value: unknown, list: readonly string[]) => (Number.isInteger(value) && (value as number) >= 0 && (value as number) < list.length ? list[value as number] : null);
  const occasion = index(o, OCCASIONS);
  const lang = index(l, LANGS);
  const tone = index(p, TONES);
  const art = index(a, ARTS);
  if (!occasion || !lang || !tone || !art) return null;
  if (!fitsField(to, "to") || !fitsField(c, "c") || !fitsField(from, "from") || !fitsField(m, "m") || typeof d !== "string") return null;
  // the lines of a body at its longest are one character each: bounded by the body's own limit, not by a guess at how many a person writes
  if (!Array.isArray(b) || b.length > MAX_LINES) return null;
  const fill = fillFor(to, c);
  let budget = 4000;
  const expand = (line: unknown): string | null => {
    const tokens = Array.isArray(line) ? line : [line];
    if (tokens.length > MAX_TOKENS) return null;
    let text = "";
    for (const token of tokens) {
      if (typeof token === "string") text += token;
      else if (Number.isInteger(token) && token >= 0 && token < PHRASES.length) text += fill(PHRASES[token]);
      else if (Number.isInteger(token) && token < 0 && -token - 1 < PHRASES.length) text += lowerFirst(fill(PHRASES[-token - 1]));
      else return null;
      if (text.length > budget) return null;
    }
    budget -= text.length;
    return text;
  };
  const headline = expand(h);
  if (headline === null) return null;
  const lines: string[] = [];
  for (const line of b) {
    const expanded = expand(line);
    if (expanded === null) return null;
    lines.push(expanded);
  }
  return validate({ v: 1, o: occasion, c, to, from, h: headline, b: lines.join("\n"), m, l: lang, p: tone, a: art, d, s });
}

/**
 * The table of template sentences is large and only needed when a link is
 * sealed or opened, both of which wait anyway: it arrives as a chunk of its
 * own, so the workshop's first paint doesn't carry it.
 */
export const loadPhrases = () => import("./phrases").then((m) => m.PHRASES);

export async function encode(greeting: Greeting): Promise<string> {
  const json = new TextEncoder().encode(JSON.stringify(pack(greeting, await loadPhrases())));
  const plain = `2.${toBase64Url(json)}`;
  if (!canCompress()) return plain;
  const packed = `2z.${toBase64Url(await deflate(json))}`;
  return packed.length < plain.length ? packed : plain;
}

export async function decode(fragment: string): Promise<{ ok: true; greeting: Greeting } | { ok: false; error: DecodeError }> {
  const text = fragment.replace(/^#/, "");
  if (!text) return { ok: false, error: "empty" };
  if (text.length > MAX_FRAGMENT) return { ok: false, error: "too-large" };
  const match = /^(\d+)(z?)\.(.*)$/.exec(text);
  if (!match) return { ok: false, error: "malformed" };
  if (match[1] !== "1" && match[1] !== "2") return { ok: false, error: "version" };
  const bytes = fromBase64Url(match[3]);
  if (!bytes) return { ok: false, error: "malformed" };
  let json: Uint8Array = bytes;
  if (match[2] === "z") {
    if (!canCompress()) return { ok: false, error: "malformed" };
    const inflated = await inflate(bytes, MAX_INFLATED);
    if (typeof inflated === "string") return { ok: false, error: inflated };
    json = inflated;
  } else if (bytes.length > MAX_INFLATED) {
    return { ok: false, error: "too-large" };
  }
  let raw: unknown;
  try {
    raw = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(json));
  } catch {
    return { ok: false, error: "malformed" };
  }
  let greeting: Greeting | null;
  if (match[1] === "2") {
    let phrases: readonly string[];
    try {
      phrases = await loadPhrases();
    } catch {
      return { ok: false, error: "unavailable" };
    }
    greeting = unpack(raw, phrases);
  } else greeting = validate(raw);
  return greeting ? { ok: true, greeting } : { ok: false, error: "invalid" };
}
