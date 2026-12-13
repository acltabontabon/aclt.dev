import { LINES } from "./lines";
import type { Beat, Line } from "./types";

/**
 * Who says what, and when not to repeat it. Every pool is a shuffle bag:
 * nothing comes round again until the rest of the pool has had its turn,
 * and lines heard on earlier visits wait at the back of the queue.
 */

/** A line as beats: a plain string is the chef talking. */
export const beats = (line: Line): Beat[] => (typeof line === "string" ? [["chef", line]] : [...line]);

/** A short, stable name for a line, to remember it by without storing its words. */
export function mark(line: Line): string {
  const words = typeof line === "string" ? line : line.map((beat) => beat[1]).join("|");
  let hash = 5381;
  for (let i = 0; i < words.length; i++) hash = ((hash << 5) + hash + words.charCodeAt(i)) | 0;
  return (hash >>> 0).toString(36);
}

const MUSINGS: [keyof typeof LINES.musings, number][] = [
  ["engineer", 3],
  ["corporate", 3],
  ["architecture", 3],
  ["unhinged", 3.2],
  ["quiet", 2.6],
  ["warm", 2.2],
  ["everyday", 3],
];

/** How many remembered lines are kept between visits. */
export const MEMORY = 260;

export interface Voice {
  /** The next line from a pool. */
  say: (pool: readonly Line[]) => Line;
  /** Something unprompted, from a different drawer than last time. */
  muse: () => Line;
  /** What has been said, oldest first, for next time. */
  heard: () => string[];
}

export function createVoice(remembered: readonly string[] = [], random: () => number = Math.random): Voice {
  const heard = new Set(remembered);
  const order = [...remembered];
  const bags = new Map<readonly Line[], Line[]>();
  let lastDrawer = "";

  const shuffled = <T>(items: readonly T[]): T[] => {
    const out = [...items];
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  };

  const say = (pool: readonly Line[]): Line => {
    let bag = bags.get(pool);
    if (!bag || bag.length === 0) {
      const fresh = pool.filter((line) => !heard.has(mark(line)));
      // popped from the end: lines never heard come first, the rest after
      bag = [...shuffled(pool.filter((line) => heard.has(mark(line)))), ...shuffled(fresh)];
      bags.set(pool, bag);
    }
    const line = bag.pop() as Line;
    const name = mark(line);
    if (!heard.has(name)) {
      heard.add(name);
      order.push(name);
    }
    return line;
  };

  const muse = (): Line => {
    const drawers = MUSINGS.filter(([name]) => name !== lastDrawer);
    let roll = random() * drawers.reduce((sum, [, weight]) => sum + weight, 0);
    let pick = drawers[0][0];
    for (const [name, weight] of drawers) {
      roll -= weight;
      if (roll <= 0) {
        pick = name;
        break;
      }
    }
    lastDrawer = pick;
    return say(LINES.musings[pick]);
  };

  return { say, muse, heard: () => order.slice(-MEMORY) };
}
