import { createContext, useContext } from "react";
import type { Effort } from "./flavor/efforts";
import type { Model } from "./flavor/models";
import type { Expression } from "./about/Portrait";
import type { Block, Depth as DepthLevel, Prefs } from "./types";

/** What a view can ask the terminal to do. */
export interface TerminalApi {
  run: (input: string) => void;
  /** The URL a command owns, so links stay real links. */
  hrefFor: (input: string) => string | undefined;
  prefs: Prefs;
  setPrefs: (patch: Partial<Prefs>) => void;
  openPanel: (panel: "commands" | "effort" | "model" | "theme") => void;
  /** The portrait's current expression: it reacts to some commands. */
  mood: Expression;
}

export interface BlockCtx {
  block: Block;
  /** Effort depth after the model has had its say. */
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
