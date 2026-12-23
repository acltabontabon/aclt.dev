import { createContext, useContext } from "react";
import type { Effort } from "./flavor/efforts";
import type { Model } from "./flavor/models";
import type { Expression } from "./about/Portrait";
import type { Block, Depth as DepthLevel, PrefKind, Prefs } from "./types";

/** What a view can ask the terminal to do. */
export interface TerminalApi {
  run: (input: string) => void;
  /** The URL a command owns, so links stay real links. */
  hrefFor: (input: string) => string | undefined;
  prefs: Prefs;
  /** Quiet bookkeeping (secrets found). Visitors' choices go through `configure`. */
  setPrefs: (patch: Partial<Prefs>) => void;
  /** Change a preference the way the pickers do: no block, a quiet notice. */
  configure: (kind: PrefKind, value: string) => void;
  openPanel: (panel: "commands" | "effort" | "model" | "theme") => void;
  /** The portrait's current expression: it reacts to some commands. */
  mood: Expression;
  /**
   * For a block that needs a newer deployment: whether loading the page again
   * would lose nothing typed into the page (`safe`), whether it would land
   * straight back on this block's own URL (`lands`), and that URL (`to`).
   */
  reloadPlan: (blockId: string) => { safe: boolean; lands: boolean; to?: string };
}

export interface BlockCtx {
  block: Block;
  /** How much to show: the effort's depth, and nothing else's. */
  depth: DepthLevel;
  model: Model;
  effort: Effort;
  /** The first block on the page owns the <h1>. */
  first: boolean;
}

export const TerminalContext = createContext<TerminalApi | null>(null);
export const BlockContext = createContext<BlockCtx | null>(null);

export function useTerminal(): TerminalApi {
  const api = useContext(TerminalContext);
  if (!api) throw new Error("useTerminal outside the terminal");
  return api;
}

export function useBlock(): BlockCtx {
  const ctx = useContext(BlockContext);
  if (!ctx) throw new Error("useBlock outside a block");
  return ctx;
}
