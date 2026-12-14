import { effortOf, TAILS } from "./flavor/efforts";
import { rng } from "./lib/seed";
import type { Block, Cooking, EffortId, ModelId, Topic } from "./types";

/**
 * The transcript. Lives in memory for the length of a visit: nothing here is
 * persisted, and nothing a visitor types is ever evaluated, only matched
 * against the command registry.
 */
export interface Session {
  blocks: Block[];
  /** What was typed, oldest first, for ↑ and ↓. */
  history: string[];
  /** The project or post last looked at, so "how does it work?" has a subject. */
  entity?: string;
  /** Words shown per block: the session's "noodles consumed". */
  noodles: Record<string, number>;
  /** Times each resolved command has run, for the repeat reactions. */
  counts: Record<string, number>;
  /** Recent cooking lines, so the same joke doesn't come round twice in a row. */
  recent: string[];
}

export type Action =
  | { type: "add"; block: Block; entity?: string }
  | { type: "reset"; blocks: Block[] }
  | { type: "settle"; id?: string }
  | { type: "recook"; id: string; model: ModelId; effort: EffortId; cooking: Cooking }
  | { type: "noodles"; id: string; count: number }
  | { type: "history"; input: string };

export const EMPTY: Session = { blocks: [], history: [], noodles: {}, counts: {}, recent: [] };

export function reducer(state: Session, action: Action): Session {
  switch (action.type) {
    case "add": {
      if (state.blocks.some((b) => b.id === action.block.id)) return state;
      const key = `${action.block.name} ${action.block.args.join(" ")}`.trim();
      return {
        ...state,
        // an older response stops animating the moment a new one arrives
        blocks: [...state.blocks.map((b) => (b.fresh ? { ...b, fresh: false } : b)), action.block],
        entity: action.entity ?? state.entity,
        counts: { ...state.counts, [key]: (state.counts[key] ?? 0) + 1 },
        recent: action.block.cooking ? [...state.recent, action.block.cooking.head, ...action.block.cooking.tail].slice(-12) : state.recent,
      };
    }
    case "reset":
      if (!action.blocks.length) return EMPTY;
      return { ...state, blocks: action.blocks, noodles: {}, entity: undefined };
    case "settle":
      if (!state.blocks.some((b) => b.fresh && (!action.id || b.id === action.id))) return state;
      return {
        ...state,
        blocks: state.blocks.map((b) => (b.fresh && (!action.id || b.id === action.id) ? { ...b, fresh: false } : b)),
      };
    case "recook":
      return {
        ...state,
        blocks: state.blocks.map((b) =>
          b.id === action.id
            ? { ...b, model: action.model, effort: action.effort, cooking: action.cooking, fresh: true, seed: b.seed + 1 }
            : b,
        ),
      };
    case "noodles":
      if (state.noodles[action.id] === action.count) return state;
      return { ...state, noodles: { ...state.noodles, [action.id]: action.count } };
    case "history":
      if (state.history[state.history.length - 1] === action.input) return state;
      return { ...state, history: [...state.history, action.input].slice(-50) };
  }
}

/**
 * Picks the line shown while a response "cooks": by effort and topic, seeded
 * so the server and the browser agree, and steering clear of recent ones.
 */
export function cook(
  effortId: EffortId,
  topic: Topic,
  seed: number,
  recent: readonly string[] = [],
  skill?: { id: string; cooking: string[] },
): Cooking {
  const effort = effortOf(effortId);
  const random = rng(seed);
  // A skill announces itself; how much of its status it narrates grows with effort.
  if (skill) {
    const count = Math.min(skill.cooking.length, [0, 1, 2, 3][effort.depth] ?? 1);
    const pool = [...skill.cooking];
    const tail: string[] = [];
    while (tail.length < count && pool.length > 0) {
      const fresh = pool.filter((line) => !recent.includes(line));
      const from = fresh.length > 0 ? fresh : pool;
      const line = from[Math.floor(random() * from.length) % from.length];
      tail.push(line);
      pool.splice(pool.indexOf(line), 1);
    }
    return { head: `Deploying coping mechanism: ${skill.id}`, tail };
  }
  // half the time, prefer a line about the subject at hand
  const specific = effort.messages[topic];
  const pool = specific && specific.length > 0 && random() < 0.55 ? specific : effort.messages.general;
  const unused = pool.filter((line) => !recent.includes(line));
  const from = unused.length > 0 ? unused : pool;
  const head = from[Math.floor(random() * from.length) % from.length];

  const tails = TAILS[effortId];
  const tail = tails.length > 0 && random() < effort.tailChance ? tails[Math.floor(random() * tails.length) % tails.length] : [];
  return { head, tail };
}

export function totalNoodles(session: Session): number {
  return Object.values(session.noodles).reduce((sum, n) => sum + n, 0);
}

/** The "context window". A long session fills it; /clear empties it. */
const ATTENTION_SPAN = 3200;

export function attention(session: Session): number {
  return Math.min(100, Math.round((totalNoodles(session) / ATTENTION_SPAN) * 100));
}
