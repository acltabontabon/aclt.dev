import type { Mood } from "./scene";

/**
 * What /focus says, which is very little. One line at most, picked by the
 * session's seed so it stays put while the session lasts, and gone again
 * after the first minute of a focus session: silence is the point.
 */

const LINES: Record<Mood | "paused", readonly string[]> = {
  ready: ["The world can wait.", "One thing at a time.", "Be unavailable for a while.", "Nothing else needs you right now."],
  rested: ["Whenever you're ready.", "The ridge is waiting. It's good at that.", "Back to it, or not yet. Both are fine."],
  focus: [
    "The world can wait.",
    "Nothing else needs you right now.",
    "Somewhere, a meeting continues without you.",
    "A small rebellion against context switching.",
    "One thing at a time.",
    "Productivity, allegedly.",
  ],
  paused: ["Paused. The mountains don't mind.", "Holding still.", "Paused. Take the time you need."],
  done: ["That was yours.", "Done. Nobody needed you after all.", "Finished. The ridge is complete."],
  short: ["Look at something far away.", "Stand up. The screen will keep.", "Rest your eyes on something further than this."],
  long: ["Go somewhere without a screen.", "A long rest. Eat something real.", "Step outside. The stars here are only dots."],
};

export function lineFor(mood: Mood, paused: boolean, seed: number): string {
  const pool = LINES[paused ? "paused" : mood];
  return pool[seed % pool.length];
}

export const PLACEHOLDER = "What deserves your attention?";

export const PHASE_NAME = { focus: "focus", short: "short rest", long: "long rest" } as const;
