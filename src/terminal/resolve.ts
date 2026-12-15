import { BY_DAY, matchProject, profile, projects } from "./content";
import { parseEffort } from "./flavor/efforts";
import { parseModel } from "./flavor/models";
import { parseTheme } from "./flavor/runtime";
import { distance } from "./lib/seed";
import { SKILLS } from "@/skills/catalog";
import { clarify } from "./clarify";
import { COMMANDS, findCommand, KNOWN_WORDS, SECRETS } from "./registry";

/**
 * Turns what a visitor typed into a command and its arguments.
 *
 * This is deliberately not clever: slash commands, a few shell habits, then
 * keyword scoring over the site's own vocabulary. There is no model here and
 * nothing is ever executed; the worst an input can do is fail to match.
 */
export interface Resolved {
  name: string;
  args: string[];
}

export interface ResolveContext {
  /** Slug of the project last looked at, for "how does it work?". */
  entity?: string;
}

const STOP = new Set(
  "a an the and or but of to in on at for with from by is are was were be been am do does did have has had i me my you your yours it its this that these those what which who whom how why when where can could would should will shall may might tell show give me about please some any all so if then than there here just really very also more most much many us our we they them he she his her not no yes ok okay".split(
    " ",
  ),
);

/** Words that point at a command. Longer phrases count for more. */
const INTENTS: Record<string, string[]> = {
  contraband: [
    "free", "contraband", "free stuff", "freebies", "freeware", "download", "downloads", "software", "apps", "app",
    "project", "projects", "built", "build", "building", "made", "make", "making", "side project", "side projects",
    "did you ship", "you shipped", "latest version", "latest release", "changelog", "repositories", "source code",
    "portfolio", "products", "open source", "open-source", "opensource",
  ],
  coping: ["coping", "cope", "coping mechanism", "coping mechanisms", "tools", "tool", "utilities", "utility", "toolbox", "something useful", "useful", "in my browser", "browser tools"],
  about: [
    "about you", "about yourself", "who are you", "yourself", "bio", "introduce", "introduction", "alvin", "cris", "who is",
    "stack", "tech", "technology", "technologies", "language", "languages", "framework", "frameworks", "skills", "what do you use", "tech stack",
  ],
  contact: ["contact", "reach", "email", "e-mail", "mail", "message", "linkedin", "get in touch", "touch", "connect", "talk to you"],
  help: ["help", "commands", "command", "options", "menu", "what can you do", "what can i ask", "how do i use"],
  hire: ["hire", "hiring", "recruit", "recruiter", "job offer", "available for work", "freelance"],
  noodles: ["show me noodles", "bowl of noodles"],
};

const META = [
  /\b(are|r)\s+(you|u)\s+(an?\s+)?(ai|real|human|bot|robot|llm|person|alive|sentient)\b/,
  /\bwhat\s+(are|r)\s+(you|u)\b/,
  /\bwho\s+(made|built|created)\s+(you|this)\b/,
  /\bhow\s+(do|does)\s+(you|this|the site|crisgpt)\s+work\b/,
  /\b(chatgpt|gpt|llm|language model|neural|crisgpt|artificial intelligence|\bai\b)\b/,
  /\bis\s+this\s+(real|an?\s+ai|fake)\b/,
];

const normalise = (text: string) =>
  text
    .toLowerCase()
    .replace(/[’']/g, "")
    .replace(/[^a-z0-9\s./+#-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

function tokens(text: string): string[] {
  return normalise(text)
    .split(" ")
    .map((word) => word.replace(/^[.\-/]+|[.\-/]+$/g, ""))
    .filter((word) => word.length > 1 && !STOP.has(word));
}

/** True when `phrase` appears in `text` as whole words. */
function hasPhrase(text: string, phrase: string): boolean {
  return ` ${text} `.includes(` ${phrase} `);
}

function projectIn(input: string) {
  // Strip possessives before normalisation turns “Habi’s” into “habis”.
  const text = normalise(input.replace(/[’']s\b/gi, ""));
  const plain = ` ${text.replace(/[-/.]/g, " ").replace(/\s+/g, " ")} `;
  return projects.find((p) => {
    const title = normalise(p.meta.title).replace(/-/g, " ");
    const first = title.split(" ")[0];
    return plain.includes(` ${title} `) || plain.includes(` ${p.slug.replace(/-/g, " ")} `) || (first.length >= 6 && plain.includes(` ${first} `));
  });
}

const technologies = [...new Set([...BY_DAY, ...projects.flatMap((p) => p.meta.tech)])]
  .map((name) => normalise(name).replace(/[-.]/g, " "));

function mentionsTechnology(text: string) {
  const plain = text.replace(/[-.]/g, " ");
  return technologies.some((name) => hasPhrase(plain, name));
}

function nearest(word: string): string {
  let best = "";
  let bestDistance = 3;
  for (const known of KNOWN_WORDS) {
    const d = distance(word, known);
    if (d < bestDistance || (d === bestDistance && known.startsWith(word[0] ?? "") && !best.startsWith(word[0] ?? ""))) {
      best = known;
      bestDistance = d;
    }
  }
  if (!best && word.length >= 3) best = KNOWN_WORDS.find((known) => known.startsWith(word)) ?? "";
  return best ? `/${findCommand(best)?.name ?? best}` : "";
}

/** Normalises a command's arguments: "/contraband Draft Canvas" → ["draft-canvas"]. */
function withArgs(name: string, rest: string): Resolved {
  const text = rest.trim();
  if (!text) return { name, args: [] };
  // pasted JSON, or a regex: passed through exactly as typed
  if (COMMANDS[name]?.raw) return { name, args: [text] };
  switch (name) {
    case "contraband": {
      const found = matchProject(text);
      return { name, args: [found?.slug ?? text] };
    }
    case "effort":
      return { name, args: [parseEffort(text) ?? `?${text}`] };
    case "model":
      return { name, args: [parseModel(text) ?? `?${text}`] };
    case "theme":
      return { name, args: [parseTheme(text) ?? `?${text}`] };
    case "how": {
      const found = matchProject(text);
      return found ? { name, args: [found.slug] } : { name: "contraband", args: [text] };
    }
    case "home":
    case "help":
    case "clear":
      return { name, args: [] };
    default:
      return { name, args: text.split(/\s+/) };
  }
}

function slash(input: string): Resolved {
  const [head, ...rest] = input.slice(1).trim().split(/\s+/);
  const word = (head ?? "").toLowerCase();
  if (!word) return { name: "help", args: [] };
  const def = findCommand(word);
  if (def) return withArgs(def.name, def.raw ? input.slice(1).trim().slice(head.length) : rest.join(" "));
  return { name: "notfound", args: [`/${word}`, nearest(word)] };
}

/** `ls`, `cd contraband`, `cat about.txt`, `sudo …`: habits worth honouring. */
function shell(text: string): Resolved | undefined {
  const [head, ...rest] = text.split(" ");
  const arg = rest.join(" ");
  if (head === "sudo") return { name: "sudo", args: rest };
  if (head === "cd" || head === "cat" || head === "open" || head === "less" || head === "man") {
    const target = arg.replace(/^[~./]+/, "").replace(/\.[a-z]+$/, "").replace(/\/$/, "");
    if (!target) return head === "man" ? { name: "help", args: [] } : { name: "home", args: [] };
    if (target === "home") return { name: "home", args: [] };
    const [first, ...more] = target.split(/[\s/]+/);
    const def = findCommand(first);
    if (def) return withArgs(def.name, more.join(" "));
    const found = matchProject(target);
    if (found) return { name: "contraband", args: [found.slug] };
    // only `cd` is purely a shell habit; "open source projects" or "cat videos" are questions
    if (head !== "cd") return undefined;
    return { name: "notfound", args: [`${head} ${arg}`, nearest(first)] };
  }
  if (head === "rm" || head === "git" || head === "ping" || head === "echo" || head === "vim" || head === "vi" || head === "nano" || head === "emacs") {
    const name = head === "vi" || head === "nano" || head === "emacs" ? "vim" : head;
    return { name, args: rest };
  }
  // a bare command word, with or without its argument: "contraband", "contraband habi", "help"
  const def = findCommand(head);
  // …but a plain word that is only an alias ("salary") could mean several things: ask instead
  if (def && def.name !== head && clarify(text)) return undefined;
  // the text has been normalised by now, which would mangle a raw argument
  if (def?.raw && rest.length > 0) return undefined;
  if (def && (rest.length === 0 || (def.args && rest.length <= 3 && !STOP.has(rest[0])))) {
    if (rest.length === 0 && def.group === "hidden" && !SECRETS.includes(def.name) && !["whoami", "ls", "hire", "meta"].includes(def.name)) {
      return undefined;
    }
    return withArgs(def.name, arg);
  }
  return undefined;
}

export function resolve(raw: string, context: ResolveContext = {}): Resolved {
  const input = raw.trim();
  if (!input) return { name: "help", args: [] };
  if (input.startsWith("/")) return slash(input);

  const text = normalise(input);
  if (!text) return { name: "fallback", args: [] };

  const viaShell = shell(text);
  if (viaShell) return viaShell;

  if (/^(hi|hello|hey|yo|hiya|kumusta|kamusta|good (morning|afternoon|evening))\b/.test(text) && text.split(" ").length <= 4) {
    return { name: "greeting", args: [] };
  }
  if (/^(thanks|thank you|thx|ty|salamat|cheers)\b/.test(text)) return { name: "thanks", args: [] };
  // the personalities have plenty of jokes; this is the one thing they'll happily make up on request
  if (/\b(tell me a joke|a joke|make me laugh|say something funny|be funny)\b/.test(text)) return { name: "joke", args: [] };
  if (/\b2\s?am\b/.test(text)) return { name: "2am", args: [] };

  // Things on the site, named outright.
  const namedProject = projectIn(input);
  const asksHow = /\bhow\b.*\b(work|works|built|made|build)\b|under the hood|internals|built with|made (of|with)|what is it (built|made)/.test(text);
  const asksTech = /\b(stack|tech|technology|technologies|frameworks?|languages?)\b/.test(text);
  const refersBack = /\b(it|this|that|its)\b/.test(text) || asksHow;

  if (namedProject) return { name: asksHow || asksTech ? "how" : "contraband", args: [namedProject.slug] };

  if (META.some((pattern) => pattern.test(text))) return { name: "meta", args: [] };

  // Questions a skill can answer: "best time to take a vacation next year?"
  for (const skill of SKILLS) {
    for (const intent of skill.intents ?? []) {
      if (intent.pattern.test(text)) return { name: skill.command, args: intent.args?.(text) ?? [] };
    }
  }

  // Words that could mean more than one thing here: ask, don't guess.
  const unclear = clarify(text);
  if (unclear) return { name: "clarify", args: [unclear.id] };

  // "How does it work?" after looking at a project.
  if (context.entity && refersBack) {
    if (asksHow || asksTech) return { name: "how", args: [context.entity] };
    if (/\b(source|code|repo|github)\b/.test(text)) return { name: "how", args: [context.entity] };
    if (text.split(" ").length <= 6) return { name: "contraband", args: [context.entity] };
  }

  const words = tokens(input);

  // Command intents and topics are scored the same way; the higher one wins,
  // a command taking the tie.
  let command = "";
  let commandScore = 0;
  for (const [name, phrases] of Object.entries(INTENTS)) {
    let score = 0;
    for (const phrase of phrases) {
      if (hasPhrase(text, phrase)) score += phrase.includes(" ") ? 2.5 : 1;
    }
    if (score > commandScore) {
      command = name;
      commandScore = score;
    }
  }

  let topic = "";
  let topicScore = 0;
  for (const entry of profile.topics) {
    const score = entry.match.filter((word) => words.includes(word) || hasPhrase(text, word)).length;
    if (score > topicScore) {
      topic = entry.id;
      topicScore = score;
    }
  }

  if (commandScore <= 1.5 && topicScore <= 1 && mentionsTechnology(text)) return { name: "about", args: [] };

  if (commandScore > 0 && commandScore >= topicScore) {
    return COMMANDS[command] ? { name: command, args: [] } : { name: "fallback", args: [] };
  }
  if (topicScore > 0) return { name: "topic", args: [topic] };

  // Nothing matched: say so, and point at what might help. Never guess.
  return { name: "fallback", args: words };
}

/** The URL an input would navigate to, if the command it resolves to owns one. */
export function hrefFor(input: string): string | undefined {
  const { name, args } = resolve(input);
  return COMMANDS[name]?.path?.(args) ?? undefined;
}

/** The canonical way to write a resolved command, shown in the transcript for deep links. */
export function canonical(name: string, args: string[]): string {
  return `/${name}${args.length > 0 ? ` ${args.join(" ")}` : ""}`;
}
