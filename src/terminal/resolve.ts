import { BY_DAY, matchProject, profile, projects } from "./content";
import { parseEffort } from "./flavor/efforts";
import { parseModel } from "./flavor/models";
import { parseTheme } from "./flavor/runtime";
import { distance } from "./lib/seed";
import { nameIn, SKILLS } from "@/skills/catalog";
import { urgent } from "@/skills/urgent";
import { clarify } from "./clarify";
import { COMMANDS, findCommand, KNOWN_WORDS, SECRETS, shared } from "./registry";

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
  freeshit: [
    "free", "free shit", "free stuff", "freebies", "freeware", "download", "downloads", "software", "apps", "app",
    "project", "projects", "built", "build", "building", "made", "make", "making", "side project", "side projects",
    "did you ship", "you shipped", "latest version", "latest release", "changelog", "repositories", "source code",
    "portfolio", "products", "open source", "open-source", "opensource", "github", "repo", "repos",
  ],
  coping: ["coping", "cope", "coping mechanism", "coping mechanisms", "tools", "tool", "utilities", "utility", "toolbox", "something useful", "useful", "in my browser", "browser tools"],
  about: [
    "about you", "about yourself", "who are you", "yourself", "bio", "resume", "cv", "curriculum vitae", "you working on", "you been up to", "introduce", "introduction", "alvin", "cris", "who is",
    "stack", "tech", "technology", "technologies", "language", "languages", "framework", "frameworks", "skills", "what do you use", "tech stack",
  ],
  contact: ["contact", "reach", "email", "e-mail", "mail", "message", "linkedin", "get in touch", "touch", "connect", "talk to you"],
  help: [
    "help", "commands", "command", "options", "menu", "instructions", "tutorial", "guide", "features", "show me everything",
    "what can you do", "what do you do", "what can i do", "what can i ask", "how do i use", "how to use", "paano gamitin", "paano to", "tulong",
  ],
  hire: ["hire", "hiring", "recruit", "recruiter", "job offer", "available for work", "freelance"],
  noodles: ["show me noodles", "bowl of noodles"],
};

const META = [
  /\b(are|r)\s+(you|u)\s+(an?\s+)?(ai|real|human|bot|robot|llm|person|alive|sentient)\b/,
  /\bwhat\s+(are|r)\s+(you|u)(\s+(really|exactly|actually|even|anyway|made of|supposed to be))*$/,
  /\bwho\s+(made|built|created)\s+(you|this)\b/,
  /\bhow\s+(do|does)\s+(you|this|the site|crisgpt)\s+work\b/,
  /\b(chatgpt|gpt|llm|language model|neural|crisgpt|artificial intelligence|\bai\b)\b/,
  /\bis\s+this\s+(real|an?\s+ai|fake)\b/,
];

/** What the page itself is, asked by someone who just got here. */
const HERE = /^((so|ok|okay|wait|um) )*(whats|what is|what does|what the (hell|heck|fuck) is|wtf is|ano( ba)?|para saan) (this|ito|to)( (site|place|website|page|app|thing|do|for|about|all about|even|ba))*$/;

/** The theme, asked for in plain words; an empty one opens the picker. */
const LOOKS: [RegExp, string][] = [
  [/\b(dark|night|black) (mode|theme)\b/, "black"],
  [/\b(light|day|white) (mode|theme)\b/, "paper"],
  [/\b(change|switch|pick|choose|set) (the |a |my |your )?(themes?|colou?rs?|background)\b|\b(too|make (it|this)) (bright|dark|light)(er)?\b|\b(brighter|darker)\b/, ""],
];

const normalise = (text: string) =>
  text
    .toLowerCase()
    // "São Paulo", "José": found with or without the accents
    .normalize("NFD")
    .replace(/[’']|\p{M}/gu, "")
    .replace(/[^a-z0-9\s./+#:-]/g, " ")
    // a colon only between digits ("9:30"), a full stop only inside a word ("aclt.dev")
    .replace(/(^|[^0-9]):+|:(?![0-9])/g, "$1 ")
    .replace(/\.+(?=\s|$)/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** The same, hyphens read as spaces: "take-home", "stand-up", "self-harm", with or without. */
const spoken = (text: string) => normalise(text).replace(/-/g, " ").replace(/\s+/g, " ").trim();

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

/** The command a word is a slip away from (two, in a long one), or the start of. Anything further would be a guess. */
function nearest(word: string): string {
  if (word.length < 3) return "";
  let best = "";
  let bestDistance = word.length >= 7 ? 3 : 2;
  for (const known of KNOWN_WORDS) {
    const d = distance(word, known);
    if (d < bestDistance || (d === bestDistance && best && known[0] === word[0] && best[0] !== word[0])) {
      best = known;
      bestDistance = d;
    }
  }
  // "/cap", and "/jsonformatter"
  best ||= KNOWN_WORDS.find((known) => known.startsWith(word)) ?? KNOWN_WORDS.find((known) => known.length >= 4 && word.startsWith(known)) ?? "";
  if (!best) return "";
  // a nickname several tools share ("/salry") is asked about under its own name
  return `/${shared(best) ? best : (findCommand(best)?.name ?? best)}`;
}

/** What the words themselves ask for, when nothing is spelled like them: "/projects" is a question /freeshit answers. */
function meant(said: string): string {
  const { name, args } = resolve(said);
  const def = COMMANDS[name];
  if (name === "exit") return "/exit";
  if (!def || def.group === "hidden") return "";
  const page = def.path?.(args);
  return page && page !== "/" ? page : `/${name}`;
}

/** Normalises a command's arguments: "/freeshit Draft Canvas" → ["draft-canvas"]. */
function withArgs(name: string, rest: string): Resolved {
  const text = rest.trim();
  if (!text) return { name, args: [] };
  // pasted JSON, or a regex: passed through exactly as typed
  if (COMMANDS[name]?.raw) return { name, args: [text] };
  switch (name) {
    case "freeshit": {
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
      // "/how much is 50k after tax" is a question with a slash in front of it
      return found ? { name, args: [found.slug] } : resolve(`how ${text}`);
    }
    case "greet": {
      // "/greet birthday for Ana"
      const who = text.includes("--to") ? "" : nameIn(text);
      const words = text.split(/\s+/);
      return { name, args: who ? [...(words[0].toLowerCase() === "for" ? [] : [words[0]]), "--to", who] : words };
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
  const said = spoken(input.slice(1));
  // "/ambulance", "/fire": someone in a hurry who saw that everything here starts with a slash
  if (!def || (def.name === "sos" && word !== "sos")) {
    const situation = urgent(said);
    if (situation !== undefined) return { name: "sos", args: situation ? [situation] : [] };
  }
  // "/pay day": the same letters, with a space in them
  const joined = !def && rest.length > 0 ? findCommand(said.replace(/ /g, "")) : undefined;
  if (joined) return { name: joined.name, args: [] };
  // a nickname more than one tool answers to ("/salary"), or words that could mean several things ("/bored"): ask
  const unclear = def ? def.name !== word && rest.length === 0 && clarify(said) : clarify(said);
  if (unclear) return { name: "clarify", args: [unclear.id] };
  if (def) return withArgs(def.name, def.raw ? input.slice(1).trim().slice(head.length) : rest.join(" "));
  // a whole sentence isn't a command, whatever it starts with
  if (rest.length > 1) {
    const asked = resolve(input.slice(1));
    if (asked.name !== "fallback") return asked;
  }
  return { name: "notfound", args: [`/${word}`, nearest(word) || meant(said)] };
}

/**
 * What an address nobody published was after. A command that works when typed
 * but has no page of its own ("/pomodoro", "/theme") is that command, and so
 * is anything urgent; one that has a page is only suggested, since this isn't it.
 */
export function lost(pathname: string): Resolved {
  const asked = slash(`/${pathname.split("/").filter(Boolean).join(" ")}`);
  if (asked.name === "notfound") return { name: "notfound", args: [pathname, asked.args[1]] };
  const own = COMMANDS[asked.name]?.path?.([]);
  return own && asked.name !== "sos" ? { name: "notfound", args: [pathname, own === "/" ? "/home" : own] } : asked;
}

/** `ls`, `cd freeshit`, `cat about.txt`, `sudo …`: habits worth honouring. */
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
    if (found) return { name: "freeshit", args: [found.slug] };
    // only `cd` is purely a shell habit; "open source projects" or "cat videos" are questions
    if (head !== "cd") return undefined;
    return { name: "notfound", args: [`${head} ${arg}`, nearest(first)] };
  }
  if (head === "rm" || head === "git" || head === "ping" || head === "echo" || head === "vim" || head === "vi" || head === "nano" || head === "emacs") {
    const name = head === "vi" || head === "nano" || head === "emacs" ? "vim" : head;
    return { name, args: rest };
  }
  // a bare command word, with or without its argument: "freeshit", "freeshit habi", "help"
  const def = findCommand(head);
  // …but a plain word that is only an alias ("salary") could mean several things: ask instead. And "emergency"
  // with more after it ("emergency leave") is a question; the real ones have been answered by now.
  if (def && def.name !== head && (clarify(text) || (def.name === "sos" && rest.length > 0))) return undefined;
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

  // pasted straight into the prompt: a payload, or a Unix timestamp
  if (/^(\{\s*("[\s\S]*)?\}|\[\s*([{["\d-][\s\S]*)?\])$/.test(input)) return { name: "json", args: [input] };
  if (/^[12]\d{9}(\d{3})?$/.test(input)) return { name: "meanwhile", args: ["timestamp", input] };

  // a question mark on its own is a question
  if (/^[?\s]+$/.test(input)) return { name: "help", args: [] };
  const text = normalise(input);
  if (!text) return { name: "fallback", args: [] };
  const said = spoken(input);

  // before a greeting, a joke or anything else: someone may need help now
  const situation = urgent(said);
  if (situation !== undefined) return { name: "sos", args: situation ? [situation] : [] };

  const viaShell = shell(text);
  if (viaShell) return viaShell;

  if (/^(hi|hello|hey|yo|hiya|kumusta|kamusta|good (morning|afternoon|evening))\b/.test(text) && text.split(" ").length <= 4) {
    return { name: "greeting", args: [] };
  }
  if (/^(thanks|thank you|thx|ty|salamat|cheers)\b(?!.*\b(card|note|message|letter|greeting)\b)/.test(text)) return { name: "thanks", args: [] };
  if (/^(quit|close|bye|goodbye|good ?night|log ?out)$/.test(text)) return { name: "exit", args: [] };
  if (/^(go )?(back|home)( home| to (the )?(start|home|home ?page))?$|^(main|home|front) ?page$|^start over$/.test(text)) return { name: "home", args: [] };
  const look = LOOKS.find(([pattern]) => pattern.test(said));
  if (look) return { name: "theme", args: look[1] ? [look[1]] : [] };
  // the personalities have plenty of jokes; this is the one thing they'll happily make up on request
  if (/\b(tell me a joke|a joke|make me laugh|say something funny|be funny)\b/.test(text)) return { name: "joke", args: [] };
  // Things on the site, named outright.
  const namedProject = projectIn(input);
  const asksHow = /\bhow\b.*\b(work|works|built|made|build)\b|under the hood|internals|built with|made (of|with)|what is it (built|made)/.test(text);
  const asksTech = /\b(stack|tech|technology|technologies|frameworks?|languages?)\b/.test(text);
  const refersBack = /\b(it|this|that|its)\b/.test(text) || asksHow;

  if (namedProject) return { name: asksHow || asksTech ? "how" : "freeshit", args: [namedProject.slug] };

  if (META.some((pattern) => pattern.test(text))) return { name: "meta", args: [] };

  // Questions a skill can answer: "best time to take a vacation next year?"
  for (const skill of SKILLS) {
    for (const intent of skill.intents ?? []) {
      if (intent.pattern.test(said)) return { name: skill.command, args: intent.args?.(said, input) ?? [] };
    }
  }

  // an hour with nowhere to convert it to is just late
  if (/\b2\s?am\b/.test(text)) return { name: "2am", args: [] };

  // Words that could mean more than one thing here: ask, don't guess.
  const unclear = clarify(said);
  if (unclear) return { name: "clarify", args: [unclear.id] };

  // "How does it work?" after looking at a project.
  if (context.entity && refersBack) {
    if (asksHow || asksTech) return { name: "how", args: [context.entity] };
    if (/\b(source|code|repo|github)\b/.test(text)) return { name: "how", args: [context.entity] };
    if (text.split(" ").length <= 6) return { name: "freeshit", args: [context.entity] };
  }

  // with nothing looked at yet, "what is this?" is about the site
  if (HERE.test(said)) return { name: "topic", args: ["site"] };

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
