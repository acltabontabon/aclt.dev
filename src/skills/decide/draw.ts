import { openQuestion } from "./docket";

/**
 * The draw: the only part of the Accountability Delegation Engine that
 * decides anything. Every value comes from the browser's cryptographic
 * generator; ranges that don't divide 2^32 evenly are handled by rejection
 * sampling, so every candidate has exactly the same chance. The draw happens
 * once, the moment the visitor delegates, before any of the theatre starts,
 * and nothing the machine draws afterwards can change it.
 */

/** Fills a buffer with uniformly random 32-bit values. Injectable for tests. */
export type Fill = (buffer: Uint32Array<ArrayBuffer>) => void;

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

/** A uniformly random permutation of 0..n-1 (Fisher–Yates). */
export function permutation(n: number, fill?: Fill): number[] {
  const out = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = randomInt(i + 1, fill);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** k distinct indices of 0..n-1, uniformly, in the order drawn (a partial Fisher–Yates). */
export function sample(n: number, k: number, fill?: Fill): number[] {
  const take = Math.max(0, Math.min(n, Math.floor(k)));
  const pool = Array.from({ length: n }, (_, i) => i);
  for (let i = 0; i < take; i++) {
    const j = i + randomInt(n - i, fill);
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, take);
}

/**
 * 0..n-1 dealt into k teams from a uniformly random order, round-robin, so
 * sizes differ by at most one. Each team keeps the order it was dealt in.
 */
export function teams(n: number, k: number, fill?: Fill): number[][] {
  const count = Math.max(1, Math.min(n, Math.floor(k)));
  const out: number[][] = Array.from({ length: count }, () => []);
  permutation(n, fill).forEach((index, i) => out[i % count].push(index));
  return out;
}

export type Mode = "one" | "council" | "order" | "teams";

export const MODES: readonly Mode[] = ["one", "council", "order", "teams"];

/** What the machine was asked to do with how many candidates. */
export interface Ask {
  mode: Mode;
  /** Candidates on the docket. */
  count: number;
  /** The council's size, or how many teams. */
  size: number;
}

/** What the draw produced: indices into the docket. `exec` is a yes or no. */
export type Draw =
  | { kind: "one"; index: number }
  | { kind: "exec"; yes: boolean }
  | { kind: "council"; indices: number[] }
  | { kind: "order"; order: number[] }
  | { kind: "teams"; teams: number[][] };

/** The council can't be everyone, and teams can't outnumber people. */
export function sizeRange(mode: Mode, count: number): [number, number] {
  if (mode === "council") return [2, Math.max(2, count - 1)];
  if (mode === "teams") return [2, Math.max(2, Math.min(8, count))];
  return [1, 1];
}

/**
 * Whether the machine can take the case, and why not. With no candidates, or
 * one, choosing one becomes a yes or no; the other modes need a crowd.
 */
export function ready({ mode, count, size }: Ask, question: string): { ok: true } | { ok: false; reason: string } {
  if (mode === "one") {
    if (count > 0) return { ok: true };
    if (!question.trim()) return { ok: false, reason: "Ask something, or add a few candidates." };
    return openQuestion(question) ? { ok: false, reason: "That isn't a yes-or-no question. Add a few candidates." } : { ok: true };
  }
  if (mode === "order") return count >= 2 ? { ok: true } : { ok: false, reason: "An order needs at least two candidates." };
  if (mode === "council") {
    if (count < 3) return { ok: false, reason: "A council needs at least three candidates. Otherwise it's just everyone." };
    return size >= 2 && size < count ? { ok: true } : { ok: false, reason: `A council here is 2 to ${count - 1} people.` };
  }
  if (count < 2) return { ok: false, reason: "Teams need at least two candidates." };
  return size >= 2 && size <= count ? { ok: true } : { ok: false, reason: `That's 2 to ${Math.min(8, count)} teams.` };
}

/** The draw itself. Call it once per delegation, before anything is animated. */
export function draw(ask: Ask, fill?: Fill): Draw {
  const { mode, count } = ask;
  if (mode === "one") return count >= 2 ? { kind: "one", index: randomInt(count, fill) } : { kind: "exec", yes: randomInt(2, fill) === 0 };
  if (mode === "council") return { kind: "council", indices: sample(count, ask.size, fill) };
  if (mode === "order") return { kind: "order", order: permutation(count, fill) };
  return { kind: "teams", teams: teams(count, ask.size, fill) };
}
