import { projects } from "./content";
import { FINDABLE_DEFS, findCommand, MENU, SHORTCUT_DEFS, VISIBLE } from "./registry";
import type { Prefs } from "./types";

/** One row in the autocomplete menu. */
export interface Suggestion {
  /** The full input this suggestion stands for. */
  insert: string;
  label: string;
  hint: string;
  group?: string;
  /** Shown after the label, dimmed: "[name]". */
  arg?: string;
}

export interface Completion {
  mode: "command" | "argument" | "prompt" | "none";
  items: Suggestion[];
  /** Index that should start highlighted, or -1 to leave the typed text in charge. */
  initial: number;
}

/** Things worth asking, offered as ghost text once a few letters match. */
const PROMPTS = [
  "what have you been building?",
  "what did you ship lately?",
  "what are you working on now?",
  "when is the next long weekend?",
  "when is the next holiday?",
  "help me plan my vacation",
  "convert 9am manila to london",
  "decode this jwt",
  "i need to focus for 25 minutes",
  "create a birthday greeting",
  "format my json",
  "what technologies do you use?",
  "what do you think about software architecture?",
  "what makes a good team?",
  "how can I reach you?",
  "how does it work?",
  "why noodles?",
  "where have you worked?",
  "are you an AI?",
  ...projects.map((p) => `tell me about ${p.meta.title}`),
  ...projects.map((p) => `what's the latest version of ${p.meta.title}?`),
];

const squash = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, "");

/** Letters of `needle` appear in `text` in order: "cbd" matches "contraband". */
function subsequence(needle: string, text: string): boolean {
  let i = 0;
  for (const char of text) if (char === needle[i]) i++;
  return i === needle.length;
}

export function complete(input: string, prefs: Prefs): Completion {
  if (!input) return { mode: "none", items: [], initial: -1 };

  if (input.startsWith("/")) {
    const space = input.indexOf(" ");
    if (space === -1) {
      const typed = input.slice(1).toLowerCase();
      // nothing typed yet: a short, curated list rather than every command there is
      if (!typed) {
        const items = MENU.map((def) => ({ insert: `/${def.name}`, label: `/${def.name}`, hint: def.summary, group: def.group }));
        return { mode: "command", items, initial: 0 };
      }
      const starts = VISIBLE.filter((def) => def.name.startsWith(typed));
      const aliased = VISIBLE.filter((def) => !starts.includes(def) && def.aliases?.some((alias) => alias.startsWith(typed) && typed.length > 0));
      const loose = VISIBLE.filter((def) => !starts.includes(def) && !aliased.includes(def) && typed.length > 1 && subsequence(typed, def.name));
      const items: Suggestion[] = [...starts, ...aliased, ...loose].map((def) => ({
        insert: `/${def.name}`,
        label: `/${def.name}`,
        hint: def.summary,
        group: def.group,
        arg: def.argHint,
      }));
      // A familiar name (`/holidays`, `/jwt`) still works: offer it once it's clearly what's being typed,
      // after the tools, and say which tool it opens.
      const shown = new Set([...starts, ...aliased, ...loose].map((def) => def.name));
      const shortcuts = typed.length >= 3 ? SHORTCUT_DEFS.filter((def) => def.name.startsWith(typed) && !shown.has(def.name)) : [];
      for (const def of shortcuts) {
        items.splice(starts.length + aliased.length, 0, { insert: `/${def.name}`, label: `/${def.name}`, hint: `opens /${def.opens}`, group: "coping" });
      }
      // and the odd thing that isn't listed anywhere, for whoever goes looking
      if (typed.length >= 3) {
        for (const def of FINDABLE_DEFS) if (def.name.startsWith(typed)) items.push({ insert: `/${def.name}`, label: `/${def.name}`, hint: def.summary });
      }
      const listed = items.slice(0, 12);
      // A complete command is what was meant: `/ping` is not `/coping`, `/time` is not `/focus` (its alias "timer").
      // Highlight it if it is listed, otherwise leave the typed text in charge.
      const exact = findCommand(typed);
      const initial = exact ? listed.findIndex((item) => item.insert === `/${exact.name}`) : listed.length > 0 ? 0 : -1;
      return { mode: "command", items: listed, initial };
    }

    const def = findCommand(input.slice(1, space));
    const typed = squash(input.slice(space + 1));
    if (!def?.args) return { mode: "none", items: [], initial: -1 };
    const items = def
      .args(prefs)
      .filter((option) => !typed || squash(option.value).startsWith(typed) || squash(option.label ?? "").startsWith(typed) || squash(option.label ?? "").includes(typed))
      .map((option) => ({
        insert: `/${def.name} ${option.value}`,
        label: option.label ?? option.value,
        hint: option.hint ?? "",
      }));
    // with nothing typed after the space, Enter should still run the bare command
    return { mode: "argument", items, initial: typed && items.length > 0 ? 0 : -1 };
  }

  if (input.length < 2) return { mode: "none", items: [], initial: -1 };
  const lower = input.toLowerCase();
  const items = PROMPTS.filter((prompt) => prompt.toLowerCase().startsWith(lower) && prompt.length > input.length)
    .slice(0, 1)
    .map((prompt) => ({ insert: prompt, label: prompt, hint: "" }));
  return { mode: "prompt", items, initial: -1 };
}

/** The dimmed remainder shown after the caret, if the best suggestion extends what's typed. */
export function ghostOf(input: string, completion: Completion): string {
  const best = completion.items[Math.max(0, completion.initial)];
  // a lone "/" is a request for the menu, not for the first command in it
  if (!best || input.length < 2) return "";
  if (completion.mode === "argument" && completion.initial === -1) return "";
  return best.insert.toLowerCase().startsWith(input.toLowerCase()) ? best.insert.slice(input.length) : "";
}
