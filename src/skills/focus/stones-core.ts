import type { FocusPrefs, Phase } from "./engine";

/**
 * One round of the timer laid out along a line, pure: a piece per focus
 * session as long as its minutes, one per short rest, and the long rest at
 * the end. Positions are shares of the round's whole length. Round.tsx draws
 * them as suns' arcs, dots of dusk and a moon. Tested in engine.test.ts.
 */

export interface Piece {
  kind: "focus" | "short" | "long";
  /** Which session or rest of the round, from 0. */
  n: number;
  from: number;
  to: number;
}

export function round(prefs: Pick<FocusPrefs, "focus" | "short" | "long" | "longEvery">): Piece[] {
  const sessions = Math.max(1, prefs.longEvery);
  const total = sessions * prefs.focus + (sessions - 1) * prefs.short + prefs.long;
  const out: Piece[] = [];
  let t = 0;
  const add = (kind: Piece["kind"], n: number, minutes: number) => {
    out.push({ kind, n, from: t / total, to: (t + minutes) / total });
    t += minutes;
  };
  for (let i = 0; i < sessions; i++) {
    add("focus", i, prefs.focus);
    add(i < sessions - 1 ? "short" : "long", i, i < sessions - 1 ? prefs.short : prefs.long);
  }
  return out;
}

/**
 * Which piece the timer is on. A focus session's streak counts the sessions
 * already done; a rest's counts the one just finished.
 */
export function current(phase: Phase, streak: number, longEvery: number): { kind: Piece["kind"]; n: number } {
  const n = Math.max(1, longEvery);
  if (phase === "focus") return { kind: "focus", n: streak % n };
  if (phase === "long") return { kind: "long", n: n - 1 };
  return { kind: "short", n: (((streak - 1) % n) + n) % n };
}
