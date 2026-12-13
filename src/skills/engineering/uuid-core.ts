/**
 * UUID v4 and v7, by hand where the platform doesn't help (RFC 9562).
 * Randomness is passed in, so the logic is testable and never runs during
 * prerendering by accident.
 */

export type UuidVersion = "v4" | "v7";

export const MAX_COUNT = 100;

/** Fills a byte array with random values: crypto.getRandomValues in the browser. */
export type RandomFill = (bytes: Uint8Array) => void;

const HEX = Array.from({ length: 256 }, (_, i) => i.toString(16).padStart(2, "0"));

export function formatUuid(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < 16; i++) {
    if (i === 4 || i === 6 || i === 8 || i === 10) out += "-";
    out += HEX[bytes[i]];
  }
  return out;
}

/** Sets the version nibble and the RFC 4122/9562 variant bits (10xx). */
function stamp(bytes: Uint8Array, version: number): void {
  bytes[6] = (bytes[6] & 0x0f) | (version << 4);
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
}

export function uuidV4(fill: RandomFill): string {
  const bytes = new Uint8Array(16);
  fill(bytes);
  stamp(bytes, 4);
  return formatUuid(bytes);
}

const MAX_MS = 2 ** 48 - 1;

/**
 * A v7 UUID: 48-bit big-endian Unix milliseconds, then 74 random bits
 * around the version and variant.
 */
export function uuidV7(ms: number, fill: RandomFill): string {
  return formatUuid(v7Bytes(ms, randomTail(fill)));
}

/** The 74 bits after the timestamp, as a number: 12 bits of rand_a, 62 of rand_b. */
const TAIL_BITS = 74n;
const TAIL_MAX = (1n << TAIL_BITS) - 1n;

function randomTail(fill: RandomFill): bigint {
  const r = new Uint8Array(10);
  fill(r);
  let value = 0n;
  for (const byte of r) value = (value << 8n) | BigInt(byte);
  return value & TAIL_MAX; // 80 random bits, keep 74
}

function v7Bytes(ms: number, tail: bigint): Uint8Array {
  if (!Number.isInteger(ms) || ms < 0 || ms > MAX_MS) throw new RangeError("timestamp out of range for UUID v7");
  const bytes = new Uint8Array(16);
  let t = ms;
  for (let i = 5; i >= 0; i--) {
    bytes[i] = t % 256;
    t = Math.floor(t / 256);
  }
  const randA = Number(tail >> 62n); // 12 bits
  const randB = tail & ((1n << 62n) - 1n);
  bytes[6] = 0x70 | (randA >> 8);
  bytes[7] = randA & 0xff;
  let b = randB;
  for (let i = 15; i >= 8; i--) {
    bytes[i] = Number(b & 0xffn);
    b >>= 8n;
  }
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  return bytes;
}

/**
 * Several v7 UUIDs that sort in the order they were made, even within one
 * millisecond: each one after the first in the same millisecond adds a
 * random increment to the previous tail (RFC 9562, section 6.2, method 2).
 */
export function uuidV7Batch(count: number, ms: number, fill: RandomFill): string[] {
  const out: string[] = [];
  let time = ms;
  let tail = randomTail(fill);
  for (let i = 0; i < count; i++) {
    if (i > 0) {
      const step = new Uint8Array(4);
      fill(step);
      const increment = 1n + BigInt(((step[0] << 24) | (step[1] << 16) | (step[2] << 8) | step[3]) >>> 0);
      tail += increment;
      if (tail > TAIL_MAX) {
        time += 1;
        tail = randomTail(fill) >> 1n; // leave room to grow again
      }
    }
    out.push(formatUuid(v7Bytes(time, tail)));
  }
  return out;
}

export function generate(version: UuidVersion, count: number, ms: number, fill: RandomFill): string[] {
  const n = clampCount(count);
  if (version === "v7") return uuidV7Batch(n, ms, fill);
  return Array.from({ length: n }, () => uuidV4(fill));
}

export function clampCount(count: number): number {
  if (!Number.isFinite(count)) return 1;
  return Math.max(1, Math.min(MAX_COUNT, Math.floor(count)));
}

export interface UuidInfo {
  version: number;
  /** "RFC 9562" for 10xx, otherwise what the bits say. */
  variant: "RFC 9562" | "NCS (reserved)" | "Microsoft (reserved)" | "future (reserved)";
  /** Unix milliseconds embedded in a v7 (or v6/v1-less, we only read v7). */
  ms?: number;
}

const UUID_RE = /^[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}$/i;

export function isUuid(text: string): boolean {
  return UUID_RE.test(text.trim().replace(/^\{|\}$/g, ""));
}

/** What a UUID's own bits say about it. */
export function inspectUuid(text: string): UuidInfo | null {
  const clean = text.trim().replace(/^\{|\}$/g, "");
  if (!UUID_RE.test(clean)) return null;
  const hex = clean.replace(/-/g, "").toLowerCase();
  const version = parseInt(hex[12], 16);
  const v = parseInt(hex[16], 16);
  const variant = v < 8 ? "NCS (reserved)" : v < 12 ? "RFC 9562" : v < 14 ? "Microsoft (reserved)" : "future (reserved)";
  const info: UuidInfo = { version, variant };
  if (version === 7) info.ms = parseInt(hex.slice(0, 12), 16);
  return info;
}

export interface UuidArgs {
  version: UuidVersion;
  count: number;
  /** Words I couldn't use, to say so rather than ignore them silently. */
  ignored: string[];
  /** A count was given but out of range. */
  clamped: boolean;
}

/** `/uuid [count] [--v7]`: also accepts v4/v7 as plain words, and `-n 5`. */
export function parseUuidArgs(args: readonly string[]): UuidArgs {
  let version: UuidVersion = "v4";
  let count = 1;
  let clamped = false;
  const ignored: string[] = [];
  for (let i = 0; i < args.length; i++) {
    const word = args[i].toLowerCase();
    if (/^-{0,2}v?7$/.test(word) && word !== "7") version = "v7";
    else if (/^-{0,2}v?4$/.test(word) && word !== "4") version = "v4";
    else if ((word === "-n" || word === "--count") && i + 1 < args.length && /^\d+$/.test(args[i + 1])) {
      const n = Number(args[++i]);
      count = clampCount(n);
      clamped = n !== count;
    } else if (/^\d+$/.test(word)) {
      const n = Number(word);
      count = clampCount(n);
      clamped = n !== count;
    } else ignored.push(args[i]);
  }
  return { version, count, ignored, clamped };
}
