import { createElement, Fragment, type ComponentType } from "react";
import { reloadable } from "./chunks";
import { SKILL_PAGES, SKILLS, type Skill, type SkillViewProps } from "@/skills/catalog";
import SkillHeading from "@/skills/SkillHeading";
import CopingView from "@/skills/CopingView";
import { site } from "@/site";
import { project, projects } from "./content";
import { EFFORTS } from "./flavor/efforts";
import { MODELS } from "./flavor/models";
import { THEMES } from "./flavor/runtime";
import type { CommandDef, ViewProps } from "./types";
import { AboutView } from "./about/About";
import { ContactView, HireView, WhoamiView } from "./views/Person";
import { WelcomeView } from "./views/Welcome";
import { FreeshitView } from "./freeshit/Catalogue";
import { INTRO as FREESHIT_INTRO, NAME } from "./freeshit/words";
import { HowView } from "./views/How";
import {
  ClarifyView,
  FallbackView,
  GreetingView,
  HelpView,
  JokeView,
  LsView,
  MetaView,
  NotFoundView,
  ThanksView,
  TopicView,
} from "./views/System";

/**
 * The command registry: every command the terminal understands, in one
 * place. Adding one is a matter of adding an entry here; the `/` menu and
 * /help list whatever isn't hidden.
 *
 * A command with `pref` only changes a preference (/model, /effort, /theme):
 * it never makes a block, so it has no view.
 *
 * A command with a `path` owns a URL. That URL is prerendered at build time
 * with the command already run, and running the command in the browser
 * navigates to it, so links, deep links and the back button all behave.
 */

// The easter eggs load on first use; nobody should pay for /microservices up front.
const Eggs = reloadable(() => import("./views/Eggs"), "Eggs");
function egg(name: string): ComponentType<ViewProps> {
  const View = (props: ViewProps) => createElement(Eggs, { ...props, name });
  View.displayName = `Egg(${name})`;
  return View;
}

/** Hidden commands that are nothing but a few deadpan lines (and /noodles, a game). See views/Eggs.tsx. */
const EGGS = [
  "sudo",
  "noodles",
  "coffee",
  "therapy",
  "microservices",
  "rust",
  "kafka",
  "exit",
  "game",
  "forbidden",
  "2am",
  "vim",
  "rm",
  "git",
  "ping",
  "date",
  "echo",
  "pwd",
  "konami",
];

/**
 * Hidden, but not secret: offered in the menu once the first few letters are
 * typed, never listed. A little surprise for whoever goes looking.
 */
const FINDABLE: Record<string, string> = {
  noodles: "Dissociate responsibly",
};

// Each skill's interface is its own chunk, fetched the first time it is invoked
// (by any of its commands: one download, shared) and fetched afresh if that failed.
const skillChunks = new Map<Skill["load"], ComponentType<SkillViewProps>>();
/** A skill's view; a shortcut puts its mode in front of whatever was typed after it. */
function skillView(skill: Skill, name: string, mode?: string): ComponentType<ViewProps> {
  let Chunk = skillChunks.get(skill.load);
  if (!Chunk) {
    Chunk = reloadable(skill.load, skill.command);
    skillChunks.set(skill.load, Chunk);
  }
  const Loaded = Chunk;
  const View = (props: ViewProps) =>
    createElement(
      Fragment,
      null,
      // Privacy already renders its own visible page heading.
      skill.command !== "privacy" && createElement(SkillHeading, { name: skill.name }),
      createElement(Loaded, { command: skill.command, args: mode ? [mode, ...props.args] : props.args }),
    );
  View.displayName = `Skill(${name})`;
  return View;
}

const skillCommands: CommandDef[] = SKILLS.flatMap((skill): CommandDef[] => {
  const pages = (skill.shortcuts ?? []).filter((s) => s.seo);
  const own: CommandDef = {
    name: skill.command,
    aliases: skill.aliases,
    summary: skill.line,
    group: skill.hidden ? "hidden" : "coping",
    argHint: skill.argHint,
    args: skill.args,
    topic: "general",
    raw: skill.raw,
    wide: skill.wide,
    plain: skill.plain,
    skill: { id: skill.id, cooking: skill.cooking },
    ...(skill.page
      ? {
          // `/escape holidays` is the same page as `/holidays`
          path: (args: string[]) => {
            if (args.length === 0) return `/${skill.command}`;
            const page = args.length === 1 ? pages.find((s) => s.mode === args[0].toLowerCase()) : undefined;
            return page ? `/${page.name}` : null;
          },
          seo: () => ({
            title: skill.seo.title,
            description: skill.seo.description,
            image: skill.seo.image,
            path: `/${skill.command}`,
          }),
        }
      : {}),
    View: skillView(skill, skill.command),
  };
  const shortcuts = (skill.shortcuts ?? []).map((shortcut): CommandDef => ({
    name: shortcut.name,
    aliases: shortcut.aliases,
    summary: skill.line,
    group: shortcut.hidden || skill.hidden ? "hidden" : "shortcut",
    opens: skill.command,
    argHint: skill.argHint,
    topic: "general",
    raw: skill.raw,
    wide: skill.wide,
    plain: skill.plain,
    skill: { id: skill.id, cooking: shortcut.cooking ?? skill.cooking },
    ...(shortcut.seo
      ? {
          path: (args: string[]) => (args.length === 0 ? `/${shortcut.name}` : null),
          seo: () => ({
            title: shortcut.seo!.title,
            description: shortcut.seo!.description,
            path: `/${shortcut.name}`,
          }),
        }
      : {}),
    View: skillView(skill, shortcut.name, shortcut.mode),
  }));
  return [own, ...shortcuts];
});

/** Hidden skills behave like the eggs: found by typing, shareable as /#name. */
export const SECRETS = [
  ...EGGS,
  ...skillCommands.filter((def) => def.group === "hidden").map((def) => def.name),
];

const list: CommandDef[] = [
  {
    name: "home",
    aliases: ["back", "start"],
    summary: "Back to the beginning. Nothing you typed is lost",
    group: "session",
    topic: "general",
    path: () => "/",
    seo: () => ({ path: "/" }),
    View: WelcomeView,
  },
  {
    name: "freeshit",
    summary: "Software I made. It's free. Take it",
    group: "explore",
    wide: true,
    // an exhibition of its own: no cooking line, and the prompt waits at the end of the page instead of over the pieces
    plain: true,
    argHint: "[name]",
    topic: "projects",
    args: () =>
      projects.map((p) => ({ value: p.slug, label: p.meta.title, hint: p.meta.hook ?? p.meta.line })),
    path: (args) => (args.length === 0 ? "/freeshit" : project(args[0]) ? `/freeshit/${args[0]}` : null),
    entity: (args) => (project(args[0]) ? args[0] : undefined),
    seo: (args) => {
      const entry = project(args[0]);
      return entry
        ? {
            title: entry.meta.title,
            description: entry.meta.description,
            path: `/freeshit/${entry.slug}`,
            image: entry.meta.socialImage ?? entry.shots[0]?.src,
            type: "article",
          }
        : { title: NAME, description: FREESHIT_INTRO, path: "/freeshit" };
    },
    // one page for the whole collection; /freeshit/<slug> opens it with that piece selected
    View: FreeshitView,
  },
  {
    name: "about",
    aliases: ["bio", "me"],
    summary: "The human responsible for all this",
    group: "explore",
    topic: "personal",
    path: () => "/about",
    seo: () => ({
      title: "About",
      path: "/about",
      description: `${site.name}: a backend engineer in the Philippines, and a year of public commits, releases and side projects, read from GitHub.`,
    }),
    wide: true,
    plain: true,
    View: AboutView,
  },
  {
    name: "contact",
    aliases: ["email", "reach"],
    summary: "Ways to reach me",
    group: "explore",
    topic: "personal",
    path: () => "/contact",
    seo: () => ({ title: "Contact", path: "/contact", description: `How to reach ${site.name}.` }),
    View: ContactView,
  },
  {
    name: "model",
    aliases: ["models"],
    summary: "Who answers: CrisGPT, Architect or Unhinged",
    group: "runtime",
    pref: "model",
    topic: "system",
    args: () => MODELS.map((m) => ({ value: m.id, label: m.label, hint: m.tagline })),
  },
  {
    name: "effort",
    aliases: ["noodle", "reasoning"],
    summary: "How much detail: Instant, Al dente or Slow-cooked",
    group: "runtime",
    pref: "effort",
    topic: "system",
    args: () => EFFORTS.map((e) => ({ value: e.id, label: e.label, hint: e.note })),
  },
  {
    name: "theme",
    aliases: ["themes"],
    summary: "How the terminal looks",
    group: "runtime",
    pref: "theme",
    topic: "system",
    args: (prefs) =>
      THEMES.filter((t) => !t.hidden || prefs.unlocked.includes("forbidden")).map((t) => ({
        value: t.id,
        label: t.label,
        hint: t.note,
      })),
  },
  {
    name: "coping",
    summary: "Every tool, for problems you didn't sign up for",
    group: "coping",
    topic: "general",
    path: () => "/coping",
    seo: () => ({
      title: "Coping mechanisms",
      path: "/coping",
      description:
        "Coping mechanisms that run in your browser: a leave planner for Philippine holidays, a focus timer, time zones, a JSON workbench, greetings, a decision machine and more. Nothing you type leaves the page.",
    }),
    View: CopingView,
  },
  ...skillCommands,
  {
    name: "help",
    aliases: ["?", "commands", "man"],
    summary: "How this works",
    group: "session",
    topic: "system",
    path: () => "/help",
    seo: () => ({ title: "Help", path: "/help", description: "Everything this terminal answers to: free software, small tools that run in your browser, and how to ask for any of it in plain words." }),
    View: HelpView,
  },
  {
    name: "clear",
    aliases: ["cls", "reset"],
    summary: "Clear the session",
    group: "session",
    topic: "system",
  },

  // Reached by asking, not by name.
  {
    name: "how",
    summary: "",
    group: "hidden",
    topic: "architecture",
    entity: (args) => args[0],
    View: HowView,
  },
  { name: "topic", summary: "", group: "hidden", topic: "personal", View: TopicView },
  { name: "meta", aliases: ["model-card"], summary: "", group: "hidden", topic: "system", View: MetaView },
  { name: "greeting", summary: "", group: "hidden", topic: "general", View: GreetingView },
  { name: "thanks", summary: "", group: "hidden", topic: "general", View: ThanksView },
  { name: "fallback", summary: "", group: "hidden", topic: "general", View: FallbackView },
  {
    name: "notfound",
    summary: "",
    group: "hidden",
    topic: "system",
    seo: () => ({ title: "Page not found", description: "Nothing here.", path: "/404", noindex: true }),
    View: NotFoundView,
  },
  { name: "clarify", summary: "", group: "hidden", topic: "general", View: ClarifyView },
  { name: "joke", summary: "", group: "hidden", topic: "general", View: JokeView },
  { name: "ls", aliases: ["dir", "ll", "tree"], summary: "", group: "hidden", topic: "system", View: LsView },
  { name: "whoami", aliases: ["id"], summary: "", group: "hidden", topic: "personal", View: WhoamiView },
  {
    name: "hire",
    aliases: ["hiring", "recruit"],
    summary: "",
    group: "hidden",
    topic: "personal",
    View: HireView,
  },

  ...EGGS.map((name): CommandDef => ({
    name,
    summary: FINDABLE[name] ?? "",
    group: "hidden",
    topic: name === "microservices" || name === "kafka" || name === "rust" ? "architecture" : "general",
    View: egg(name),
  })),
];

export const COMMANDS: Record<string, CommandDef> = Object.fromEntries(list.map((def) => [def.name, def]));

const byAlias = new Map<string, CommandDef>();
for (const def of list) {
  // the terminal's own "hello" is reached by saying it; typed, /greeting means the greeting maker
  if (def.name !== "greeting") byAlias.set(def.name, def);
  for (const alias of def.aliases ?? []) if (!byAlias.has(alias)) byAlias.set(alias, def);
}

export function findCommand(word: string): CommandDef | undefined {
  return byAlias.get(word.toLowerCase());
}

/** Whether a word is a nickname of more than one command ("salary"): then it stands for none of them. */
export function shared(word: string): boolean {
  return !(word in COMMANDS) && list.filter((def) => def.aliases?.includes(word)).length > 1;
}

/** The commands found by typing in the menu, by group. Shortcuts are only offered once typed. */
const GROUP_ORDER = ["coping", "explore", "runtime", "session"];
export const VISIBLE = list
  .filter((def) => def.group !== "hidden" && def.group !== "shortcut")
  .sort((a, b) => GROUP_ORDER.indexOf(a.group) - GROUP_ORDER.indexOf(b.group));
/** Shortcuts, found when their name is typed: `/holi` offers `/holidays`, which opens /escape. */
export const SHORTCUT_DEFS = list.filter((def) => def.group === "shortcut");
/** The findable hidden ones, the same way: `/noo` offers `/noodles`. */
export const FINDABLE_DEFS = list.filter((def) => def.name in FINDABLE);
/** Every name and alias a visitor could have meant, for "did you mean". */
export const KNOWN_WORDS = [...byAlias.entries()]
  .filter(
    ([, def]) =>
      def.summary !== "" || SECRETS.includes(def.name) || ["whoami", "hire", "ls"].includes(def.name),
  )
  .map(([word]) => word);

/** The command a URL stands for: the reverse of `path`. */
export function fromPath(pathname: string): { name: string; args: string[] } {
  let path: string;
  try {
    path = decodeURIComponent(pathname);
  } catch {
    path = pathname;
  }
  const parts = path.replace(/\/+$/, "").split("/").filter(Boolean);
  if (parts.length === 0) return { name: "home", args: [] };
  const [head, arg, ...extra] = parts;
  if (extra.length === 0) {
    if (head === "freeshit")
      return arg === undefined || project(arg)
        ? { name: "freeshit", args: arg ? [arg] : [] }
        : unknown(path);
    if (arg === undefined && ["about", "contact", "help"].includes(head))
      return { name: head, args: [] };
    if (arg === undefined && SKILL_PAGES.includes(head)) return { name: head, args: [] };
  }
  return unknown(path);
}

/** No such page. What might have been meant is worked out by the terminal (`lost` in resolve.ts), once it can. */
function unknown(path: string): { name: string; args: string[] } {
  return { name: "notfound", args: path === "/404" ? ["", ""] : [path, ""] };
}
