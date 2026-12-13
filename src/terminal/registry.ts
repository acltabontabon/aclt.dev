import { createElement, Fragment, lazy, type ComponentType, type LazyExoticComponent } from "react";
import { SKILL_COMMANDS, SKILL_PAGES, type Skill, type SkillViewProps } from "@/skills/catalog";
import SkillHeading from "@/skills/SkillHeading";
import SkillsView from "@/skills/SkillsView";
import { allTags } from "@/content/loader";
import type { BlogEntry } from "@/content/types";
import { site } from "@/site";
import { post, posts, project, projects, stack } from "./content";
import { EFFORTS } from "./flavor/efforts";
import { MODELS } from "./flavor/models";
import { THEMES } from "./flavor/runtime";
import type { CommandDef, ViewProps } from "./types";
import { AboutView, ContactView, ExperienceView, GithubView, HireView, NowView, WelcomeView, WhoamiView } from "./views/Person";
import { GARAGE_INTRO, HowView, ProjectsView, ProjectView, StackView } from "./views/Projects";
import {
  FallbackView,
  GreetingView,
  HelpView,
  LsView,
  MetaView,
  NotFoundView,
  OptionsView,
  SearchView,
  SetView,
  ThanksView,
  TopicView,
} from "./views/System";
import { ArticleView, TagsView, WRITING_INTRO, WritingView } from "./views/Writing";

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

/** Hidden commands that are nothing but a few deadpan lines. See views/Eggs.tsx. */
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

// Each skill's interface is its own chunk, fetched the first time it is invoked.
const skillChunks = new Map<Skill["load"], LazyExoticComponent<ComponentType<SkillViewProps>>>();
function skillView(skill: Skill, command: string): ComponentType<ViewProps> {
  let Chunk = skillChunks.get(skill.load);
  if (!Chunk) {
    Chunk = lazy(skill.load);
    skillChunks.set(skill.load, Chunk);
  }
  const Loaded = Chunk;
  const View = (props: ViewProps) =>
    createElement(Fragment, null, createElement(SkillHeading, { name: skill.name }), createElement(Loaded, { command, args: props.args }));
  View.displayName = `Skill(${command})`;
  return View;
}

const skillCommands: CommandDef[] = SKILL_COMMANDS.map(({ skill, command }) => ({
  name: command.name,
  aliases: command.aliases,
  summary: command.summary,
  group: command.hidden || skill.hidden ? "hidden" : "skills",
  argHint: command.argHint,
  args: command.args,
  topic: "general",
  raw: command.raw,
  skill: { id: skill.id, cooking: skill.cooking },
  ...(command.page
    ? {
        path: (args: string[]) => (args.length === 0 ? `/${command.name}` : null),
        seo: () => ({ title: skill.seo.title, description: skill.seo.description, image: skill.seo.image, path: `/${command.name}` }),
      }
    : {}),
  View: skillView(skill, command.name),
}));

/** Hidden skills behave like the eggs: found by typing, shareable as /#name. */
export const SECRETS = [...EGGS, ...SKILL_COMMANDS.filter(({ command, skill }) => command.hidden || skill.hidden).map(({ command }) => command.name)];

const ProjectsOrOne = (props: ViewProps) => (props.args.length > 0 ? createElement(ProjectView, props) : createElement(ProjectsView));
const WritingOrOne = (props: ViewProps) => (props.args.length > 0 ? createElement(ArticleView, props) : createElement(WritingView));

const list: CommandDef[] = [
  {
    name: "home",
    summary: "Back to the welcome",
    group: "session",
    topic: "general",
    path: () => "/",
    seo: () => ({ path: "/" }),
    View: WelcomeView,
  },
  {
    name: "projects",
    aliases: ["garage", "project", "work"],
    summary: "The Garage: things I've built",
    group: "explore",
    argHint: "[name]",
    topic: "projects",
    args: () => projects.map((p) => ({ value: p.slug, label: p.meta.title, hint: p.meta.hook })),
    path: (args) => (args.length === 0 ? "/garage" : project(args[0]) ? `/garage/${args[0]}` : null),
    entity: (args) => (project(args[0]) ? args[0] : undefined),
    seo: (args) => {
      const entry = project(args[0]);
      return entry
        ? {
            title: entry.meta.title,
            description: entry.meta.description,
            path: `/garage/${entry.slug}`,
            image: entry.meta.screenshot,
            type: "article",
          }
        : { title: "Garage", description: GARAGE_INTRO, path: "/garage" };
    },
    View: ProjectsOrOne,
  },
  {
    name: "writing",
    aliases: ["blog", "posts", "notes", "read"],
    summary: "Articles and thoughts",
    group: "explore",
    argHint: "[note]",
    topic: "writing",
    args: () => posts.map((p) => ({ value: p.slug, label: p.meta.title, hint: p.meta.description })),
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
        : { title: "Blog", description: WRITING_INTRO, path: "/blog" };
    },
    View: WritingOrOne,
  },
  {
    name: "about",
    aliases: ["bio", "me"],
    summary: "Who this is",
    group: "explore",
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
    args: () => stack().map((t) => ({ value: t.name.toLowerCase(), label: t.name, hint: `${t.projects.length} in the garage` })),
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
    summary: "What's shipping and what's still cooking",
    group: "explore",
    topic: "projects",
    path: () => "/now",
    seo: () => ({
      title: "Now",
      path: "/now",
      description: `What ${site.shortName} shipped most recently and what is still in progress.`,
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
    name: "github",
    aliases: ["gh", "repos", "source"],
    summary: "Where the code lives",
    group: "explore",
    topic: "projects",
    View: GithubView,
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
    name: "skills",
    aliases: ["skill", "tools", "toolbox", "apps"],
    summary: "Useful side quests: tools that run in your browser",
    group: "skills",
    topic: "general",
    path: () => "/skills",
    seo: () => ({
      title: "Skills",
      path: "/skills",
      description: "CrisGPT Skills: a vacation planner for Philippine holidays, a focus timer, a JSON formatter, greetings and more. Everything runs in your browser.",
    }),
    View: SkillsView,
  },
  ...skillCommands,
  { name: "help", aliases: ["?", "commands", "man"], summary: "Every command", group: "session", topic: "system", View: HelpView },
  { name: "clear", aliases: ["cls", "reset"], summary: "Clear the session", group: "session", topic: "system", View: FallbackView },

  // Reached by asking, not by name.
  { name: "how", summary: "", group: "hidden", topic: "architecture", entity: (args) => args[0], View: HowView },
  { name: "topic", summary: "", group: "hidden", topic: "personal", View: TopicView },
  { name: "meta", aliases: ["model-card"], summary: "", group: "hidden", topic: "system", View: MetaView },
  { name: "greeting", summary: "", group: "hidden", topic: "general", View: GreetingView },
  { name: "thanks", summary: "", group: "hidden", topic: "general", View: ThanksView },
  { name: "search", aliases: ["grep", "find"], summary: "", group: "hidden", topic: "writing", View: SearchView },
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
      summary: "",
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

/** The commands shown in the menu and in /help. */
const GROUP_ORDER = ["explore", "skills", "runtime", "session"];
export const VISIBLE = list
  .filter((def) => def.group !== "hidden")
  .sort((a, b) => GROUP_ORDER.indexOf(a.group) - GROUP_ORDER.indexOf(b.group));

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
    if (head === "garage") return arg === undefined || project(arg) ? { name: "projects", args: arg ? [arg] : [] } : unknown(path);
    if (head === "blog") return arg === undefined || post(arg) ? { name: "writing", args: arg ? [arg] : [] } : unknown(path);
    if (head === "tags") return { name: "tags", args: arg ? [arg] : [] };
    if (arg === undefined && ["about", "experience", "stack", "now", "contact"].includes(head)) return { name: head, args: [] };
    if (arg === undefined && SKILL_PAGES.includes(head)) return { name: head, args: [] };
  }
  return unknown(path);
}

function unknown(path: string): { name: string; args: string[] } {
  const word = path.replace(/\/+$/, "").split("/").filter(Boolean)[0] ?? "";
  // "/projects" isn't a page, but it is a command: say so
  const def = findCommand(word);
  const suggestion = def && def.group !== "hidden" ? `/${def.name}` : "";
  return { name: "notfound", args: path === "/404" ? ["", ""] : [path, suggestion] };
}
