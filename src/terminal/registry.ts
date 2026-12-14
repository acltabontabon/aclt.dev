import { createElement, Fragment, lazy, type ComponentType, type LazyExoticComponent } from "react";
import { SKILL_PAGES, SKILLS, type Skill, type SkillViewProps } from "@/skills/catalog";
import SkillHeading from "@/skills/SkillHeading";
import CopingView from "@/skills/CopingView";
import { allTags } from "@/content/loader";
import type { BlogEntry } from "@/content/types";
import { site } from "@/site";
import { post, posts, project, projects, stack } from "./content";
import { EFFORTS } from "./flavor/efforts";
import { MODELS } from "./flavor/models";
import { THEMES } from "./flavor/runtime";
import type { CommandDef, ViewProps } from "./types";
import { AboutView, ContactView, ExperienceView, HireView, NowView, WhoamiView } from "./views/Person";
import { WelcomeView } from "./views/Welcome";
import { CONTRABAND_INTRO, ContrabandView, ContrabandItemView, HowView, StackView } from "./views/Contraband";
import { RELEASES_INTRO, ReleasesView } from "./views/Releases";
import {
  FallbackView,
  GreetingView,
  HelpView,
  LsView,
  MetaView,
  NotFoundView,
  OptionsView,
  SetView,
  ThanksView,
  TopicView,
} from "./views/System";
import { ARCHIVE_INTRO, ArchiveView, ArticleView, TagsView } from "./views/Archive";

/**
 * The command registry: every command the terminal understands, in one
 * place. Adding one is a matter of adding an entry here (and a row in HELP in
 * views/System.tsx if visitors should be told about it).
 *
 * A command with a `path` owns a URL. That URL is prerendered at build time
 * with the command already run, and running the command in the browser
 * navigates to it, so links, deep links and the back button all behave.
 */

// The easter eggs load on first use; nobody should pay for /microservices up front.
const Eggs = lazy(() => import("./views/Eggs"));
function egg(name: string): ComponentType<ViewProps> {
  const View = (props: ViewProps) => createElement(Eggs, { ...props, name });
  View.displayName = `Egg(${name})`;
  return View;
}

/** Hidden commands that are nothing but a few deadpan lines (and /noodles, a game). See views/Eggs.tsx. */
export const EGGS = [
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
export const FINDABLE: Record<string, string> = {
  noodles: "Dissociate responsibly",
};

// Each skill's interface is its own chunk, fetched the first time it is invoked.
const skillChunks = new Map<Skill["load"], LazyExoticComponent<ComponentType<SkillViewProps>>>();
/** A skill's view; a shortcut puts its mode in front of whatever was typed after it. */
function skillView(skill: Skill, name: string, mode?: string): ComponentType<ViewProps> {
  let Chunk = skillChunks.get(skill.load);
  if (!Chunk) {
    Chunk = lazy(skill.load);
    skillChunks.set(skill.load, Chunk);
  }
  const Loaded = Chunk;
  const View = (props: ViewProps) =>
    createElement(
      Fragment,
      null,
      createElement(SkillHeading, { name: skill.name }),
      createElement(Loaded, { command: skill.command, args: mode ? [mode, ...props.args] : props.args }),
    );
  View.displayName = `Skill(${name})`;
  return View;
}

/** The tools offered before anything is typed; the rest are a few letters away, and in /coping. */
const MENU_SKILLS = new Set(["escape", "focus", "json", "greet"]);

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
    menu: MENU_SKILLS.has(skill.command),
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
          seo: () => ({ title: skill.seo.title, description: skill.seo.description, image: skill.seo.image, path: `/${skill.command}` }),
        }
      : {}),
    View: skillView(skill, skill.command),
  };
  const shortcuts = (skill.shortcuts ?? []).map(
    (shortcut): CommandDef => ({
      name: shortcut.name,
      aliases: shortcut.aliases,
      summary: skill.line,
      group: shortcut.hidden || skill.hidden ? "hidden" : "shortcut",
      opens: skill.command,
      argHint: skill.argHint,
      topic: "general",
      raw: skill.raw,
      wide: skill.wide,
      skill: { id: skill.id, cooking: shortcut.cooking ?? skill.cooking },
      ...(shortcut.seo
        ? {
            path: (args: string[]) => (args.length === 0 ? `/${shortcut.name}` : null),
            seo: () => ({ title: shortcut.seo!.title, description: shortcut.seo!.description, path: `/${shortcut.name}` }),
          }
        : {}),
      View: skillView(skill, shortcut.name, shortcut.mode),
    }),
  );
  return [own, ...shortcuts];
});

/** Hidden skills behave like the eggs: found by typing, shareable as /#name. */
export const SECRETS = [...EGGS, ...skillCommands.filter((def) => def.group === "hidden").map((def) => def.name)];

const ContrabandOrOne = (props: ViewProps) => (props.args.length > 0 ? createElement(ContrabandItemView, props) : createElement(ContrabandView));
const ArchiveOrOne = (props: ViewProps) => (props.args.length > 0 ? createElement(ArticleView, props) : createElement(ArchiveView));

const list: CommandDef[] = [
  {
    name: "home",
    summary: "Back to the beginning",
    group: "session",
    menu: true,
    topic: "general",
    path: () => "/",
    seo: () => ({ path: "/" }),
    View: WelcomeView,
  },
  {
    name: "contraband",
    summary: "Free software, no questions asked",
    group: "explore",
    menu: true,
    wide: true,
    argHint: "[name]",
    topic: "projects",
    args: () => projects.map((p) => ({ value: p.slug, label: p.meta.title, hint: p.meta.hook })),
    path: (args) => (args.length === 0 ? "/contraband" : project(args[0]) ? `/contraband/${args[0]}` : null),
    entity: (args) => (project(args[0]) ? args[0] : undefined),
    seo: (args) => {
      const entry = project(args[0]);
      return entry
        ? {
            title: entry.meta.title,
            description: entry.meta.description,
            path: `/contraband/${entry.slug}`,
            image: entry.meta.screenshot,
            type: "article",
          }
        : { title: "Contraband", description: CONTRABAND_INTRO, path: "/contraband" };
    },
    View: ContrabandOrOne,
  },
  {
    // The old notebook: its URLs still work, nothing in the terminal points at it.
    name: "archive",
    summary: "",
    group: "hidden",
    topic: "writing",
    args: () => posts.map((p) => ({ value: p.slug, label: p.meta.title })),
    path: (args) => (args.length === 0 ? "/blog" : post(args[0]) ? `/blog/${args[0]}` : null),
    seo: (args, data) => {
      const entry = (data as BlogEntry | null) ?? post(args[0]);
      return entry && args.length > 0
        ? {
            title: entry.meta.title,
            description: entry.meta.description,
            path: `/blog/${entry.slug}`,
            image: entry.meta.image,
            type: "article",
          }
        : { title: "Blog", description: ARCHIVE_INTRO, path: "/blog" };
    },
    View: ArchiveOrOne,
  },
  {
    name: "about",
    aliases: ["bio", "me"],
    summary: "The human responsible for all this",
    group: "explore",
    menu: true,
    topic: "personal",
    path: () => "/about",
    seo: () => ({
      title: "About",
      path: "/about",
      description: `A little about ${site.shortName} — software, side projects, and life away from the keyboard.`,
    }),
    View: AboutView,
  },
  {
    name: "experience",
    aliases: ["career", "resume", "cv"],
    summary: "The professional journey",
    group: "explore",
    topic: "personal",
    path: () => "/experience",
    seo: () => ({
      title: "Experience",
      path: "/experience",
      description: `Where ${site.shortName} has worked, told through what he wrote at the time.`,
    }),
    View: ExperienceView,
  },
  {
    name: "stack",
    aliases: ["tech"],
    summary: "What the work is made of",
    group: "explore",
    argHint: "[tech]",
    topic: "architecture",
    args: () => stack().map((t) => ({ value: t.name.toLowerCase(), label: t.name, hint: `${t.projects.length} in /contraband` })),
    path: (args) => (args.length === 0 ? "/stack" : null),
    seo: () => ({
      title: "Stack",
      path: "/stack",
      description: `The technologies ${site.shortName} works with, and the projects that use each one.`,
    }),
    View: StackView,
  },
  {
    name: "now",
    aliases: ["status"],
    summary: "What I'm building lately",
    group: "explore",
    topic: "projects",
    path: () => "/now",
    seo: () => ({
      title: "Now",
      path: "/now",
      description: `What ${site.shortName} has shipped lately and where the repositories have been busy, from GitHub.`,
    }),
    View: NowView,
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
    name: "releases",
    aliases: ["release", "shipped", "changelog", "github", "gh", "repos", "versions"],
    summary: "Every release, with what changed",
    group: "explore",
    menu: true,
    wide: true,
    topic: "projects",
    path: () => "/releases",
    seo: () => ({ title: "Releases", path: "/releases", description: RELEASES_INTRO }),
    View: ReleasesView,
  },
  {
    name: "tags",
    aliases: ["tag"],
    summary: "Everything, grouped by topic",
    group: "hidden",
    argHint: "[tag]",
    topic: "writing",
    args: () => allTags().map((tag) => ({ value: tag })),
    path: (args) => (args.length === 0 ? "/tags" : `/tags/${encodeURIComponent(args[0])}`),
    seo: (args) =>
      args[0]
        ? { title: `#${args[0]}`, path: `/tags/${encodeURIComponent(args[0])}`, description: `Everything tagged "${args[0]}".` }
        : { title: "Tags", path: "/tags", description: "Everything on this site, grouped by topic." },
    View: TagsView,
  },
  {
    name: "model",
    aliases: ["models"],
    summary: "Change CrisGPT's personality",
    group: "runtime",
    argHint: "[name]",
    topic: "system",
    args: (prefs) =>
      MODELS.filter((m) => !m.hidden || prefs.unlocked.includes(m.id)).map((m) => ({
        value: m.id,
        label: m.label,
        hint: m.tagline,
      })),
    View: OptionsView,
  },
  {
    name: "effort",
    aliases: ["noodle", "reasoning"],
    summary: "Change noodle effort",
    group: "runtime",
    argHint: "[level]",
    topic: "system",
    args: (prefs) =>
      EFFORTS.filter((e) => !e.hidden || prefs.unlocked.includes(e.id)).map((e) => ({
        value: e.id,
        label: e.label,
        hint: e.descriptions[0],
      })),
    View: OptionsView,
  },
  {
    name: "theme",
    aliases: ["themes"],
    summary: "Change the terminal theme",
    group: "runtime",
    argHint: "[name]",
    topic: "system",
    args: (prefs) =>
      THEMES.filter((t) => !t.hidden || prefs.unlocked.includes(t.id)).map((t) => ({
        value: t.id,
        label: t.label,
        hint: t.note,
      })),
    View: OptionsView,
  },
  {
    name: "coping",
    summary: "Every tool, for problems you didn't sign up for",
    group: "coping",
    menu: true,
    topic: "general",
    path: () => "/coping",
    seo: () => ({
      title: "Coping mechanisms",
      path: "/coping",
      description: "Coping mechanisms that run in your browser: a leave planner for Philippine holidays, a focus timer, time zones, a JSON workbench, greetings, a decision machine and more. Nothing you type leaves the page.",
    }),
    View: CopingView,
  },
  ...skillCommands,
  { name: "help", aliases: ["?", "commands", "man"], summary: "How this works", group: "session", menu: true, topic: "system", View: HelpView },
  { name: "clear", aliases: ["cls", "reset"], summary: "Clear the session", group: "session", menu: true, topic: "system", View: FallbackView },

  // Reached by asking, not by name.
  { name: "how", summary: "", group: "hidden", topic: "architecture", entity: (args) => args[0], View: HowView },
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
  { name: "set", summary: "", group: "hidden", topic: "system", View: SetView },
  { name: "ls", aliases: ["dir", "ll", "tree"], summary: "", group: "hidden", topic: "system", View: LsView },
  { name: "whoami", aliases: ["id"], summary: "", group: "hidden", topic: "personal", View: WhoamiView },
  { name: "hire", aliases: ["hiring", "recruit"], summary: "", group: "hidden", topic: "personal", View: HireView },

  ...EGGS.map(
    (name): CommandDef => ({
      name,
      summary: FINDABLE[name] ?? "",
      group: "hidden",
      topic: name === "microservices" || name === "kafka" || name === "rust" ? "architecture" : "general",
      View: egg(name),
    }),
  ),
];

export const COMMANDS: Record<string, CommandDef> = Object.fromEntries(list.map((def) => [def.name, def]));

const byAlias = new Map<string, CommandDef>();
for (const def of list) {
  byAlias.set(def.name, def);
  for (const alias of def.aliases ?? []) if (!byAlias.has(alias)) byAlias.set(alias, def);
}

export function findCommand(word: string): CommandDef | undefined {
  return byAlias.get(word.toLowerCase());
}

/** The commands found by typing in the menu, by group. Shortcuts are only offered once typed. */
const GROUP_ORDER = ["explore", "coping", "runtime", "session"];
export const VISIBLE = list
  .filter((def) => def.group !== "hidden" && def.group !== "shortcut")
  .sort((a, b) => GROUP_ORDER.indexOf(a.group) - GROUP_ORDER.indexOf(b.group));
/** Shortcuts, found when their name is typed: `/holi` offers `/holidays`, which opens /escape. */
export const SHORTCUT_DEFS = list.filter((def) => def.group === "shortcut");
/** The findable hidden ones, the same way: `/noo` offers `/noodles`. */
export const FINDABLE_DEFS = list.filter((def) => def.name in FINDABLE);
/** The short list offered before anything is typed, in this order. */
const MENU_ORDER = ["contraband", "releases", "about", "coping", "escape", "focus", "json", "greet", "help", "home", "clear"];
export const MENU = MENU_ORDER.map((name) => list.find((def) => def.name === name)).filter((def): def is CommandDef => Boolean(def?.menu));

/** Every name and alias a visitor could have meant, for "did you mean". */
export const KNOWN_WORDS = [...byAlias.entries()]
  .filter(([, def]) => def.summary !== "" || SECRETS.includes(def.name) || ["whoami", "hire", "ls"].includes(def.name))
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
    if (head === "contraband") return arg === undefined || project(arg) ? { name: "contraband", args: arg ? [arg] : [] } : unknown(path);
    if (head === "blog") return arg === undefined || post(arg) ? { name: "archive", args: arg ? [arg] : [] } : unknown(path);
    if (head === "tags") return { name: "tags", args: arg ? [arg] : [] };
    if (arg === undefined && ["about", "experience", "stack", "now", "contact", "releases"].includes(head)) return { name: head, args: [] };
    if (arg === undefined && SKILL_PAGES.includes(head)) return { name: head, args: [] };
  }
  return unknown(path);
}

function unknown(path: string): { name: string; args: string[] } {
  const word = path.replace(/\/+$/, "").split("/").filter(Boolean)[0] ?? "";
  // "/help" isn't a page, but it is a command: say so
  const def = findCommand(word);
  const suggestion = def && def.group !== "hidden" ? `/${def.name}` : "";
  return { name: "notfound", args: path === "/404" ? ["", ""] : [path, suggestion] };
}
