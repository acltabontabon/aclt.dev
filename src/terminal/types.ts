import type { ComponentType } from "react";

/** How much of what's there a response shows. Never anything that isn't there. */
export type EffortId = "instant" | "aldente" | "slow";
/** Who is talking: a voice and an order, never different facts. */
export type ModelId = "crisgpt" | "architect" | "unhinged";
export type ThemeId = "black" | "phosphor" | "midnight" | "paper" | "broth";

/** What a response is about; picks the pool of cooking messages and asides. */
export type Topic = "general" | "projects" | "architecture" | "personal" | "system";

/** 0 instant · 1 al dente · 2 slow-cooked. */
export type Depth = 0 | 1 | 2;

export interface Prefs {
  theme: ThemeId;
  model: ModelId;
  effort: EffortId;
  /** Hidden things the visitor has found: "forbidden" (the broth theme and noodles), "skill:…". */
  unlocked: string[];
}

/** The three preferences a visitor can change from the prompt. */
export type PrefKind = "model" | "effort" | "theme";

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
  /** The line it was cooked with; none at Instant, which doesn't pretend to cook. */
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
}

interface SeoMeta {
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
  seo?: (args: string[]) => SeoMeta;
  /** None for a preference (/model, /effort, /theme): those change a setting, never the transcript. */
  View?: ComponentType<ViewProps>;
  /** Set for the commands that only change a preference. */
  pref?: PrefKind;
  /** Remembered so "how does it work?" has something to refer to. */
  entity?: (args: string[]) => string | undefined;
  /** Set for the tools (src/skills): the invocation line and its status messages. */
  skill?: { id: string; cooking: string[] };
  /** For a shortcut: the skill command it opens, shown in the autocomplete hint. */
  opens?: string;
  /** Arguments are passed through as one untouched string (JSON, regexes, tokens). */
  raw?: boolean;
  /** A workspace rather than a reading column: tables, calendars, editors. */
  wide?: boolean;
  /** Sincere (/sos): no cooking line, byline, noodle count, reveal or remarks around it; a workshop. */
  plain?: boolean;
}
