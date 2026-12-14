import { ARRAY, FALSE, NULL, NUMBER, OBJECT, STRING, TRUE, keyOf, type Tape } from "./tape";

/**
 * Facts about a valid document that a person may want to know before they
 * trust another tool with it: numbers JavaScript can't hold exactly, keys
 * that appear twice. Each one says what happens, never how bad it is.
 */

export type NoteCode = "unsafe-integer" | "precision" | "overflow" | "underflow" | "negative-zero" | "duplicate-key";

export interface Note {
  node: number;
  code: NoteCode;
  message: string;
  /** For numbers: what JSON.parse would turn it into. */
  js?: string;
}

/**
 * Exact equality of two JSON number literals, without floating point:
 * 1.0, 1 and 10e-1 are the same number; 0.1 and 0.10000000000000001 are not.
 */
export function numericEqual(a: string, b: string): boolean {
  return canonicalNumber(a) === canonicalNumber(b);
}

/** One spelling per number: sign, significant digits, exponent. -0 and 0 are the same value here. */
export function canonicalNumber(raw: string): string {
  const m = /^(-?)(\d+)(?:\.(\d+))?(?:[eE]([+-]?\d+))?$/.exec(raw);
  if (!m) return raw;
  const digits = (m[2] + (m[3] ?? "")).replace(/^0+/, "");
  if (digits === "") return "0";
  const trimmed = digits.replace(/0+$/, "");
  const exp = BigInt(m[4] ?? 0) - BigInt(m[3]?.length ?? 0) + BigInt(digits.length - trimmed.length);
  return `${m[1]}${trimmed}e${exp}`;
}

/** What JSON.parse turns a number into, and what that costs. */
export function numberNote(raw: string): { code: NoteCode; js: string; message: string } | null {
  const value = Number(raw);
  if (!Number.isFinite(value)) return { code: "overflow", js: "Infinity", message: "Too large for a JavaScript number: JSON.parse reads it as Infinity, which JSON can't even write back." };
  if (value === 0 && /[1-9]/.test(raw.replace(/[eE].*$/, ""))) return { code: "underflow", js: "0", message: "Too small for a JavaScript number: JSON.parse reads it as 0." };
  if (Object.is(value, -0)) return { code: "negative-zero", js: "-0", message: "Negative zero: JSON.parse keeps the sign, JSON.stringify quietly drops it." };
  const js = String(value);
  if (numericEqual(raw, js)) return null;
  if (/^-?\d+$/.test(raw) && !Number.isSafeInteger(value)) {
    return { code: "unsafe-integer", js, message: `Beyond 2⁵³: JSON.parse reads it as ${js}. Kept exactly here.` };
  }
  return { code: "precision", js, message: `More precise than a JavaScript number: JSON.parse rounds it to ${js}. Kept exactly here.` };
}

export function notes(tape: Tape, text: string, limit = 2000): Note[] {
  const out: Note[] = [];
  for (let k = 0; k < tape.count && out.length < limit; k++) {
    const kind = tape.kind[k];
    if (kind === NUMBER) {
      const note = numberNote(text.slice(tape.start[k], tape.end[k]));
      if (note) out.push({ node: k, ...note });
    } else if (kind === OBJECT && tape.size[k] > 1) {
      const seen = new Map<string, number>();
      for (let c = k + 1; c < tape.skip[k]; c = tape.skip[c]) {
        const key = keyOf(tape, text, c)!;
        const count = (seen.get(key) ?? 0) + 1;
        seen.set(key, count);
        if (count > 1) out.push({ node: c, code: "duplicate-key", message: `“${key.length > 40 ? key.slice(0, 39) + "…" : key}” appears ${count === 2 ? "twice" : `${count} times`} in this object. JSON.parse keeps only the last; both are kept here.` });
      }
    }
  }
  return out;
}

export interface Fingerprint {
  bytes: number;
  minified: number;
  lines: number;
  depth: number;
  objects: number;
  arrays: number;
  properties: number;
  strings: number;
  numbers: number;
  booleans: number;
  nulls: number;
  /** The most items in one array, and the most properties in one object. */
  longest: number;
  widest: number;
}

/** UTF-8 length without allocating an encoded copy. */
export function utf8Length(text: string): number {
  let bytes = 0;
  for (let k = 0; k < text.length; k++) {
    const c = text.charCodeAt(k);
    if (c < 0x80) bytes += 1;
    else if (c < 0x800) bytes += 2;
    else if (c >= 0xd800 && c <= 0xdbff && k + 1 < text.length && (text.charCodeAt(k + 1) & 0xfc00) === 0xdc00) {
      bytes += 4;
      k++;
    } else bytes += 3;
  }
  return bytes;
}

export function fingerprint(tape: Tape, text: string, bom: boolean): Fingerprint {
  const f: Fingerprint = { bytes: utf8Length(text), minified: 0, lines: 1, depth: tape.maxDepth + 1, objects: 0, arrays: 0, properties: 0, strings: 0, numbers: 0, booleans: 0, nulls: 0, longest: 0, widest: 0 };
  for (let k = text.indexOf("\n"); k >= 0; k = text.indexOf("\n", k + 1)) f.lines++;
  // Everything outside tokens is ASCII whitespace or punctuation, so the
  // minified size is the tokens, the punctuation, and the extra UTF-8 bytes,
  // all of which live inside strings.
  let chars = 0;
  for (let k = 0; k < tape.count; k++) {
    const kind = tape.kind[k];
    if (tape.key[k] >= 0) chars += tape.keyEnd[k] - tape.key[k] + 1;
    if (kind === OBJECT || kind === ARRAY) {
      chars += 2 + Math.max(0, tape.size[k] - 1);
      if (kind === OBJECT) {
        f.objects++;
        f.properties += tape.size[k];
        f.widest = Math.max(f.widest, tape.size[k]);
      } else {
        f.arrays++;
        f.longest = Math.max(f.longest, tape.size[k]);
      }
    } else {
      chars += tape.end[k] - tape.start[k];
      if (kind === STRING) f.strings++;
      else if (kind === NUMBER) f.numbers++;
      else if (kind === TRUE || kind === FALSE) f.booleans++;
      else if (kind === NULL) f.nulls++;
    }
  }
  f.minified = chars + (f.bytes - text.length) - (bom ? 2 : 0);
  return f;
}

export function size(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(bytes < 10 * 1024 ? 1 : 0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}

export const count = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;
