/**
 * Fair randomness for dice, coins and picks. Values come from the browser's
 * cryptographic generator, and ranges that don't divide 2^32 evenly are
 * handled by rejection sampling, so no face is more likely than another.
 * (A plain `value % 6` would favour the low faces by about one in a billion.
 * Small, but this is the one tool here whose whole job is being fair.)
 */

/** Fills a buffer with uniformly random 32-bit values. Injectable for tests. */
export type Fill = (buffer: Uint32Array) => void;

const RANGE = 2 ** 32;

const cryptoFill: Fill = (buffer) => {
  globalThis.crypto.getRandomValues(buffer);
};

/** A uniform integer in [0, n). */
export function randomInt(n: number, fill: Fill = cryptoFill): number {
  if (!Number.isInteger(n) || n < 1 || n > RANGE) throw new RangeError(`randomInt needs a whole number from 1 to 2^32, got ${n}`);
  if (n === 1) return 0;
  // the largest multiple of n that fits; anything at or above it is thrown away
  const limit = RANGE - (RANGE % n);
  const buffer = new Uint32Array(1);
  // each attempt succeeds with probability > 1/2, so 128 failures means the source is broken
  for (let attempt = 0; attempt < 128; attempt++) {
    fill(buffer);
    if (buffer[0] < limit) return buffer[0] % n;
  }
  throw new Error("The random source keeps returning out-of-range values.");
}

/** A fair die roll, 1..sides. */
export function rollDie(sides: number, fill?: Fill): number {
  return randomInt(sides, fill) + 1;
}

/** A uniformly random permutation (Fisher–Yates). Returns a new array. */
export function shuffle<T>(items: readonly T[], fill?: Fill): T[] {
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = randomInt(i + 1, fill);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export interface Dice {
  count: number;
  sides: number;
  modifier: number;
}

export const DICE_LIMITS = { count: 12, sides: 1000, modifier: 1000 } as const;

/** "2d6", "d20", "3d8+2", "d%", "20" (one d20). Spaces are ignored. Undefined when unreadable or out of range. */
export function parseDice(text: string): Dice | undefined {
  const compact = text.replace(/\s+/g, "").toLowerCase();
  if (compact === "") return undefined;
  if (/^\d+$/.test(compact)) {
    const sides = Number(compact);
    return sides >= 2 && sides <= DICE_LIMITS.sides ? { count: 1, sides, modifier: 0 } : undefined;
  }
  const match = /^(\d*)d(\d+|%)([+-]\d+)?$/.exec(compact);
  if (!match) return undefined;
  const count = match[1] === "" ? 1 : Number(match[1]);
  const sides = match[2] === "%" ? 100 : Number(match[2]);
  const modifier = match[3] ? Number(match[3]) : 0;
  if (count < 1 || count > DICE_LIMITS.count) return undefined;
  if (sides < 2 || sides > DICE_LIMITS.sides) return undefined;
  if (Math.abs(modifier) > DICE_LIMITS.modifier) return undefined;
  return { count, sides, modifier };
}

export function diceLabel({ count, sides, modifier }: Dice): string {
  return `${count}d${sides}${modifier > 0 ? `+${modifier}` : modifier < 0 ? `${modifier}` : ""}`;
}

export const LIST_LIMITS = { items: 30, length: 80 } as const;

/**
 * "adobo, sinigang, ramen", "tea or coffee", one per line. Empty entries are
 * dropped, long ones cut, duplicates (ignoring case) kept once so no option
 * gets two tickets.
 */
export function parseList(text: string): string[] {
  const parts = text
    .split(/\n|,|;|\s+or\s+|\s+vs\.?\s+|\s+versus\s+/i)
    .map((part) => part.trim().replace(/\s+/g, " ").slice(0, LIST_LIMITS.length))
    .filter(Boolean);
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of parts) {
    const key = part.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(part);
    if (out.length >= LIST_LIMITS.items) break;
  }
  return out;
}
