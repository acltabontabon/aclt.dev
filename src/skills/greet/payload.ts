/**
 * A greeting travels entirely inside its link, in the URL fragment (the part
 * after #), which browsers never send to the server. No database, no
 * shortener, nothing to revoke: the link *is* the greeting.
 *
 *   https://acltabontabon.com/greet#1z.<base64url of deflated JSON>
 *
 * "1." is schema version 1, uncompressed; "1z." is the same, deflated. The
 * approved wording is stored in full, so changing the templates later never
 * changes a greeting someone already received.
 *
 * Everything decoded is untrusted: lengths are bounded before and after
 * decompression, every field is checked against a strict schema, and the
 * result is only ever rendered as text.
 */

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
export const ARTS = ["cake", "tree", "fireworks", "flowers", "hearts", "gift", "trophy", "sky"] as const;
export const RELATIONS = ["friend", "colleague", "family", "partner", "someone"] as const;

export type Occasion = (typeof OCCASIONS)[number];
export type Lang = (typeof LANGS)[number];
export type Tone = (typeof TONES)[number];
export type ArtId = (typeof ARTS)[number];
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
/** The longest fragment accepted, and the most bytes a fragment may inflate to. */
export const MAX_FRAGMENT = 6000;
const MAX_INFLATED = 16 * 1024;

export type DecodeError = "empty" | "version" | "malformed" | "too-large" | "invalid";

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

const isISODate = (text: string) => /^\d{4}-\d{2}-\d{2}$/.test(text) && !Number.isNaN(Date.parse(`${text}T00:00:00Z`));

const KEYS = ["v", "o", "c", "to", "from", "h", "b", "m", "l", "p", "a", "d", "s"];

/** Checks a decoded object against version 1. Anything unexpected is refused, not repaired. */
export function validate(raw: unknown): Greeting | null {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  if (Object.keys(r).some((key) => !KEYS.includes(key))) return null;
  if (r.v !== 1) return null;
  const str = (key: string) => (typeof r[key] === "string" ? (r[key] as string) : null);
  const fields = { o: str("o"), c: str("c") ?? "", to: str("to"), from: str("from") ?? "", h: str("h"), b: str("b"), m: str("m") ?? "", l: str("l"), p: str("p"), a: str("a"), d: str("d") ?? "" };
  if (!OCCASIONS.includes(fields.o as Occasion) || !LANGS.includes(fields.l as Lang) || !TONES.includes(fields.p as Tone) || !ARTS.includes(fields.a as ArtId)) return null;
  if (fields.to === null || fields.h === null || fields.b === null) return null;
  for (const key of ["to", "from", "c", "h", "b", "m"] as const) {
    if ([...(fields[key] as string)].length > LIMITS[key] * 1.05) return null;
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

export async function encode(greeting: Greeting): Promise<string> {
  const json = new TextEncoder().encode(JSON.stringify(greeting));
  const plain = `1.${toBase64Url(json)}`;
  if (!canCompress()) return plain;
  const packed = `1z.${toBase64Url(await deflate(json))}`;
  return packed.length < plain.length ? packed : plain;
}

export async function decode(fragment: string): Promise<{ ok: true; greeting: Greeting } | { ok: false; error: DecodeError }> {
  const text = fragment.replace(/^#/, "");
  if (!text) return { ok: false, error: "empty" };
  if (text.length > MAX_FRAGMENT) return { ok: false, error: "too-large" };
  const match = /^(\d+)(z?)\.(.*)$/.exec(text);
  if (!match) return { ok: false, error: "malformed" };
  if (match[1] !== "1") return { ok: false, error: "version" };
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
  const greeting = validate(raw);
  return greeting ? { ok: true, greeting } : { ok: false, error: "invalid" };
}

/** Whether a URL fragment looks like a greeting at all (cheap, synchronous). */
export function looksLikeGreeting(fragment: string): boolean {
  return /^#?\d+z?\.[A-Za-z0-9_-]{8,}$/.test(fragment) && fragment.length <= MAX_FRAGMENT + 1;
}

/**
 * Where a greeting link's payload is: in the address bar when the link is
 * first opened, in this tab's history entry once the page has tidied the
 * address (Stage.tsx). Browser only.
 */
export function giftFragment(): string {
  const kept = (window.history.state as { gift?: unknown } | null)?.gift;
  return window.location.hash || (typeof kept === "string" ? `#${kept}` : "");
}
