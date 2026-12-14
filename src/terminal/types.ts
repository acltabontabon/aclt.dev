import type { ComponentType } from "react";

export type EffortId = "instant" | "aldente" | "slow" | "spicy" | "forbidden";
export type ModelId = "crisgpt" | "architect" | "overthinking" | "uncaffeinated" | "unhinged" | "2am";
export type ThemeId = "black" | "phosphor" | "midnight" | "paper" | "broth";

/** What a response is about; picks the pool of cooking messages and asides. */
export type Topic = "general" | "projects" | "architecture" | "writing" | "personal" | "system";

/** 0 instant · 1 al dente · 2 slow-cooked · 3 extra spicy and beyond. */
export type Depth = 0 | 1 | 2 | 3;

export interface Prefs {
  theme: ThemeId;
  model: ModelId;
  effort: EffortId;
  /** Hidden things the visitor has found: "forbidden", "2am", "broth". */
  unlocked: string[];
}

export interface Cooking {
  head: string;
  tail: string[];
}

/** One prompt and its response in the transcript. */
export interface Block {
  /** The history entry's key for commands that own a URL, otherwise local. */
  id: string;
  /** What was typed, as typed. Empty for the welcome. */
  input: string;
  name: string;
  args: string[];
  /** The voice and depth this block was cooked with; it never changes after. */
  model: ModelId;
  effort: EffortId;
  /** Loader or lazily fetched data the view needs. */
  data?: unknown;
  cooking?: Cooking;
  seed: number;
  /** True until its reveal has played (or been skipped). */
  fresh: boolean;
  /** How many times this exact command had already been run this session. */
  repeat: number;
}

export interface ArgOption {
  value: string;
  label?: string;
  hint?: string;
}

export interface ViewProps {
  args: string[];
  data: unknown;
}

export interface SeoMeta {
  title?: string;
  description?: string;
  path: string;
  image?: string;
  type?: "website" | "article";
  noindex?: boolean;
}

export interface CommandDef {
  name: string;
  aliases?: string[];
  summary: string;
  /** "shortcut": a familiar name for a skill's mode (`/holidays`); works, never listed. */
  group: "explore" | "coping" | "runtime" | "session" | "hidden" | "shortcut";
  argHint?: string;
  args?: (prefs: Prefs) => ArgOption[];
  /** The URL this command owns, if any. Returning null means "no page for these args". */
  path?: (args: string[]) => string | null;
  topic: Topic;
  seo?: (args: string[], data: unknown) => SeoMeta;
  View: ComponentType<ViewProps>;
  /** Fetches what the view needs before the block is added. */
  prepare?: (args: string[]) => Promise<unknown>;
  /** Remembered so "how does it work?" has something to refer to. */
  entity?: (args: string[]) => string | undefined;
  /** Set for the tools (src/skills): the invocation line and its status messages. */
  skill?: { id: string; cooking: string[] };
  /** For a shortcut: the skill command it opens, shown in the autocomplete hint. */
  opens?: string;
  /** Arguments are passed through as one untouched string (JSON, regexes, tokens). */
  raw?: boolean;
  /** Offered in the command menu before anything is typed. Everything visible is still found by typing. */
  menu?: boolean;
  /** A workspace rather than a reading column: tables, calendars, editors. */
  wide?: boolean;
  /** Sincere (/sos): no cooking line, byline, noodle count, reveal or remarks around it; a workshop. */
  plain?: boolean;
}
