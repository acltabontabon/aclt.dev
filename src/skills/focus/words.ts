import type { Mood } from "./scene";

/**
 * What /focus says, which is very little. One line at most, picked by the
 * session's seed so it stays put while the session lasts, and gone again
 * after the first minute of a focus session: silence is the point.
 */

const LINES: Record<Mood | "paused", readonly string[]> = {
  ready: [
    "The world can wait.",
    "One thing at a time.",
    "Be unavailable for a while.",
    "Nothing else needs you right now.",
    "Say what it's for. You'll start sooner.",
    "Close the other tabs. They're tiny meetings.",
  ],
  rested: ["Whenever you're ready.", "The mountains are waiting. They're good at that.", "Back to it, or not yet. Both are fine."],
  focus: [
    "The world can wait.",
    "Nothing else needs you right now.",
    "Somewhere, a meeting continues without you.",
    "A small rebellion against context switching.",
    "One thing at a time.",
    "Productivity, allegedly.",
  ],
  paused: ["Paused. The mountains don't mind.", "Holding still.", "Paused. Take the time you need."],
  done: ["That was yours.", "Done. Nobody needed you after all.", "Finished. The sun went down on it."],
  short: [
    "Look at something six metres away for twenty seconds. Your eyes asked.",
    "Look out a window. Green counts double. That's peer-reviewed.",
    "Stand up. Walk somewhere. Come back.",
    "Drink some water. You're mostly water anyway.",
    "Not your phone. That's just a smaller screen with more meetings in it.",
    "Close your eyes for a minute. That's the whole task.",
  ],
  long: [
    "Go outside if you can. Look at trees. Science says so.",
    "Eat something real, away from this.",
    "Walk. No podcast. Let your mind wander on purpose.",
    "A long rest. Every screen counts, including that one.",
    "Step outside. The stars here are only dots.",
  ],
};

export function lineFor(mood: Mood, paused: boolean, seed: number): string {
  const pool = LINES[paused ? "paused" : mood];
  return pool[seed % pool.length];
}

export const PLACEHOLDER = "What deserves your attention?";

/** The breath before a session, one cyclic sigh at a time. */
export const BREATH = { in: "breathe in through your nose", again: "and a little more", out: "now out, slowly, through your mouth" } as const;

export const PHASE_NAME = { focus: "focus", short: "short rest", long: "long rest" } as const;
