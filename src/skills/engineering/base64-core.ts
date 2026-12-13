/**
 * Base64 and Base64URL (RFC 4648), by hand so errors can say where and why.
 * Text goes through UTF-8 both ways; bytes that aren't UTF-8 are reported,
 * not replaced with question marks.
 */

const STANDARD = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
const URL_SAFE = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

export type Alphabet = "standard" | "url";

export function encodeBytes(bytes: Uint8Array, alphabet: Alphabet = "standard", pad = true): string {
  const table = alphabet === "url" ? URL_SAFE : STANDARD;
  let out = "";
  let i = 0;
  for (; i + 2 < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | (bytes[i + 1] << 8) | bytes[i + 2];
    out += table[(n >> 18) & 63] + table[(n >> 12) & 63] + table[(n >> 6) & 63] + table[n & 63];
  }
  const rest = bytes.length - i;
  if (rest === 1) {
    const n = bytes[i] << 16;
    out += table[(n >> 18) & 63] + table[(n >> 12) & 63] + (pad ? "==" : "");
  } else if (rest === 2) {
    const n = (bytes[i] << 16) | (bytes[i + 1] << 8);
    out += table[(n >> 18) & 63] + table[(n >> 12) & 63] + table[(n >> 6) & 63] + (pad ? "=" : "");
  }
  return out;
}

export function encodeText(text: string, alphabet: Alphabet = "standard", pad = true): string {
  return encodeBytes(new TextEncoder().encode(text), alphabet, pad);
}

export type Decoded =
  | {
      ok: true;
      bytes: Uint8Array;
      /** Which alphabet the input used: "either" when it had none of + / - _. */
      alphabet: Alphabet | "either";
      /** Things tolerated on the way, worth mentioning. */
      notes: string[];
    }
  | { ok: false; error: string; /** 0-based position in the original input. */ at?: number };

const VALUE = new Int16Array(128).fill(-1);
for (let i = 0; i < 64; i++) VALUE[STANDARD.charCodeAt(i)] = i;
VALUE["-".charCodeAt(0)] = 62;
VALUE["_".charCodeAt(0)] = 63;

/**
 * Decodes standard or URL-safe Base64. Tolerates missing padding,
 * whitespace and line breaks, and a data: URL prefix; refuses mixed
 * alphabets, stray characters and impossible lengths.
 */
export function decode(input: string): Decoded {
  const notes: string[] = [];
  let text = input;
  let shift = 0;
  const dataUrl = /^\s*data:([^,]*?);base64,/i.exec(text);
  if (dataUrl) {
    shift = dataUrl[0].length;
    text = text.slice(shift);
    notes.push(`Skipped the data: URL prefix${dataUrl[1] ? ` (${dataUrl[1]})` : ""}.`);
  }
  let sawStandard = false;
  let sawUrl = false;
  let sawSpace = false;
  const values: number[] = [];
  let padding = 0;
  let padAt = -1;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const code = text.charCodeAt(i);
    if (ch === " " || ch === "\n" || ch === "\r" || ch === "\t") {
      sawSpace = true;
      continue;
    }
    if (ch === "=") {
      if (padAt < 0) padAt = i;
      padding++;
      continue;
    }
    if (padAt >= 0) return { ok: false, error: `"${ch}" after the = padding. Padding only goes at the end.`, at: shift + i };
    const value = code < 128 ? VALUE[code] : -1;
    if (value < 0) {
      const shown = code < 32 || code === 127 ? `U+${code.toString(16).toUpperCase().padStart(4, "0")}` : `"${String.fromCodePoint(text.codePointAt(i)!)}"`;
      return { ok: false, error: `${shown} isn't a Base64 character.`, at: shift + i };
    }
    if (ch === "+" || ch === "/") sawStandard = true;
    if (ch === "-" || ch === "_") sawUrl = true;
    values.push(value);
  }
  if (sawStandard && sawUrl) return { ok: false, error: "This mixes the standard alphabet (+ /) with the URL-safe one (- _). It has to be one or the other." };
  if (values.length === 0) {
    if (padding > 0) return { ok: false, error: "Only padding. There is nothing here to decode." };
    return { ok: true, bytes: new Uint8Array(0), alphabet: "either", notes };
  }
  const rem = values.length % 4;
  if (rem === 1) return { ok: false, error: `${values.length} Base64 characters can't be right: one character more or less than a whole number of bytes. Something was cut off or added.` };
  if (padding > 2) return { ok: false, error: `${padding} padding characters. There are never more than two.` };
  if (padding > 0 && (values.length + padding) % 4 !== 0) return { ok: false, error: "The padding doesn't match the length. Remove the = signs and I'll work it out." };
  if (padding === 0 && rem !== 0) notes.push("No padding. That's normal for Base64URL and fine to decode.");
  if (sawSpace) notes.push("Ignored whitespace and line breaks.");

  const bytes = new Uint8Array(Math.floor((values.length * 6) / 8));
  let o = 0;
  let i = 0;
  for (; i + 3 < values.length; i += 4) {
    const n = (values[i] << 18) | (values[i + 1] << 12) | (values[i + 2] << 6) | values[i + 3];
    bytes[o++] = (n >> 16) & 255;
    bytes[o++] = (n >> 8) & 255;
    bytes[o++] = n & 255;
  }
  let leftoverBits = 0;
  if (rem === 2) {
    const n = (values[i] << 18) | (values[i + 1] << 12);
    bytes[o++] = (n >> 16) & 255;
    leftoverBits = values[i + 1] & 15;
  } else if (rem === 3) {
    const n = (values[i] << 18) | (values[i + 1] << 12) | (values[i + 2] << 6);
    bytes[o++] = (n >> 16) & 255;
    bytes[o++] = (n >> 8) & 255;
    leftoverBits = values[i + 2] & 3;
  }
  if (leftoverBits) notes.push("The last character has stray bits set. Decoded anyway; the input may not have come from a strict encoder.");
  return { ok: true, bytes, alphabet: sawUrl ? "url" : sawStandard ? "standard" : "either", notes };
}

export type Utf8 = { ok: true; text: string } | { ok: false; /** Byte offset of the first bad sequence. */ at: number };

export function utf8(bytes: Uint8Array): Utf8 {
  try {
    return { ok: true, text: new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes) };
  } catch {
    return { ok: false, at: firstInvalid(bytes) };
  }
}

/** Offset of the first byte that doesn't start a valid UTF-8 sequence. */
function firstInvalid(bytes: Uint8Array): number {
  for (let i = 0; i < bytes.length; ) {
    const b = bytes[i];
    const len = b < 0x80 ? 1 : b >= 0xc2 && b < 0xe0 ? 2 : b >= 0xe0 && b < 0xf0 ? 3 : b >= 0xf0 && b < 0xf5 ? 4 : 0;
    if (len === 0 || i + len > bytes.length) return i;
    try {
      new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(i, i + len));
    } catch {
      return i;
    }
    i += len;
  }
  return bytes.length;
}

export function toHex(bytes: Uint8Array, group = true): string {
  let out = "";
  for (let i = 0; i < bytes.length; i++) {
    if (group && i > 0) out += i % 16 === 0 ? "\n" : " ";
    out += bytes[i].toString(16).padStart(2, "0");
  }
  return out;
}

/** Control characters other than tab and newlines: a sign the "text" is binary. */
export function looksBinary(text: string): boolean {
  // eslint-disable-next-line no-control-regex
  return /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(text);
}

export type Mode = "encode" | "decode";

/**
 * `/base64 [encode|decode] [text]`, raw. The first word picks the mode if it
 * is one; otherwise text that is plausibly Base64 of readable UTF-8 is
 * decoded and anything else is encoded.
 */
export function parseBase64Args(raw: string): { mode: Mode; text: string; guessed: boolean } {
  const m = /^\s*(encode|enc|e|-e|--encode|decode|dec|d|-d|--decode)(?:\s|$)/i.exec(raw);
  if (m) {
    const mode: Mode = /^-*e/i.test(m[1]) ? "encode" : "decode";
    // keep the text exactly, minus the one separator after the mode word
    return { mode, text: raw.slice(m[0].length), guessed: false };
  }
  const text = raw.trim();
  if (text === "") return { mode: "encode", text: "", guessed: false };
  return { mode: looksLikeBase64(text) ? "decode" : "encode", text, guessed: true };
}

export function looksLikeBase64(text: string): boolean {
  const t = text.trim();
  if (t.length < 4 || !/^[A-Za-z0-9+/\-_]+={0,2}$/.test(t)) return false;
  // plain words are valid Base64 alphabet too: insist on something encoders produce
  if (/^[a-z]+$/i.test(t) && t.length % 4 !== 0) return false;
  const d = decode(t);
  if (!d.ok || d.bytes.length === 0) return false;
  const u = utf8(d.bytes);
  return u.ok && !looksBinary(u.text);
}
