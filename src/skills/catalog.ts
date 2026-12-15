import type { ComponentType } from "react";
import type { ArgOption } from "@/terminal/types";

/**
 * The coping mechanisms (/coping; "skills" in the code): useful things with a straight face. This file is the whole
 * catalogue and it stays light, because the terminal imports it up front;
 * each skill's interface is a separate chunk that loads when it is invoked.
 *
 * One purpose, one skill, one command. A skill's other views are modes, picked
 * by the first argument (`/meanwhile meeting`) or inside the view itself. Commands
 * people already know (`/holidays`, `/meeting`, `/dice`) are shortcuts: they open
 * the skill in a mode, keep their old URL if they had one, and are never
 * listed. Adding a skill: an entry here and a `View.tsx` in its folder.
 */

export type CategoryId = "life" | "engineering" | "human";

export const CATEGORIES: { id: CategoryId; label: string }[] = [
  { id: "life", label: "Life outside production" },
  { id: "engineering", label: "Engineering survival" },
  { id: "human", label: "Human things" },
];

export interface SkillViewProps {
  /** The skill's own command. */
  command: string;
  /** What followed it; a shortcut puts its mode first: `/holidays 2027` → ["holidays", "2027"]. */
  args: string[];
}

/** A command of its own that opens a skill in one of its modes. */
interface Shortcut {
  name: string;
  aliases?: string[];
  /** The first argument it stands for; "" for none: the skill just as it is. */
  mode: string;
  /** Keeps a prerendered page at /<name>, with its own title. */
  seo?: { title: string; description: string };
  /** A secret: found by typing, shareable as /#name. */
  hidden?: boolean;
  cooking?: string[];
}

interface Intent {
  /** Tested against the lower-cased question with punctuation removed. */
  pattern: RegExp;
  args?: (text: string) => string[];
}

export interface Skill {
  id: string;
  name: string;
  /** Where it sits in /coping. Without one it is reachable but not listed. */
  category?: CategoryId;
  /** One or two characters in the catalogue's margin. ASCII only: the font has to have it. */
  glyph: string;
  /** What it does, in a few words: /coping and the autocomplete hint. */
  line: string;
  command: string;
  aliases?: string[];
  argHint?: string;
  /** Suggestions after the command and a space. */
  args?: () => ArgOption[];
  /** Pass everything after the command word through untouched (JSON, regexes, tokens). */
  raw?: boolean;
  /** Owns the page /<command>. */
  page?: boolean;
  /** A workspace: the full width rather than the reading column. */
  wide?: boolean;
  /** Sincere: no cooking line, byline, noodle count, reveal or remark around it, and the prompt tucks away. */
  plain?: boolean;
  shortcuts?: Shortcut[];
  /** Plain questions it answers; the arguments it is opened with. */
  intents?: Intent[];
  /** Shown while it "invokes"; the number shown grows with noodle effort. */
  cooking: string[];
  seo: { title: string; description: string; image?: string };
  /** Found by typing, never offered. */
  hidden?: boolean;
  entry: string;
  load: () => Promise<{ default: ComponentType<SkillViewProps> }>;
}

// Keep lazy imports and the static build’s CSS entry points in one catalogue.
const views = import.meta.glob<{ default: ComponentType<SkillViewProps> }>([
  "./*/View.tsx", "./Privacy.tsx", "./engineering/{Regex,Http}.tsx", "./games/Deploy.tsx",
]);

function view(path: string) {
  const load = views["./" + path + ".tsx"];
  if (!load) throw new Error("Missing skill view " + path);
  return { entry: "src/skills/" + path + ".tsx", load };
}

/** Splits a skill's arguments into a mode word and the rest, as typed. */
export function modeOf<M extends string>(args: readonly string[], modes: readonly M[]): { mode: M | undefined; rest: string; restArgs: string[] } {
  const text = args.join(" ").replace(/^\s+/, "");
  const match = /^(\S+)\s*([\s\S]*)$/.exec(text);
  const first = match?.[1].toLowerCase() as M | undefined;
  if (match && first && modes.includes(first)) return { mode: first, rest: match[2], restArgs: args.length > 1 ? args.slice(1) : match[2] ? [match[2]] : [] };
  return { mode: undefined, rest: text, restArgs: [...args] };
}

const MONTH_WORD = /\b(january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|sept|oct|nov|dec)\b/;

function yearAndMonth(text: string): string[] {
  const args: string[] = [];
  const year = /\b(20\d\d)\b/.exec(text);
  if (year) args.push(year[1]);
  else if (/\bnext year\b/.test(text)) args.push("next");
  const month = MONTH_WORD.exec(text);
  if (month) args.push("--month", month[1]);
  const budget = /\b(\d{1,2})\s*(leave|leaves|vl|vacation leave|days? of leave|credits?)\b/.exec(text);
  if (budget) args.push("--budget", budget[1]);
  return args;
}

/** Words of a question about time that aren't places. */
const NOT_PLACES = new Set(
  "convert conversion what whats is it time times in to from and the a an for between zone zones timezone timezones meeting meetings schedule find when difference right now today tomorrow at of me please call meanwhile day night where morning".split(" "),
);

function placesIn(text: string): string[] {
  return text
    .split(" ")
    .map((word) => word.replace(/^[.,]+|[.,?!]+$/g, ""))
    .filter((word) => word && !NOT_PLACES.has(word));
}

/** /sos's situations (src/skills/sos/situations.ts ids), offered after the command; kept here so the catalogue stays light. */
const SOS_ARGS: ArgOption[] = [
  { value: "medical", hint: "someone needs medical help" },
  { value: "fire", hint: "there's a fire" },
  { value: "danger", hint: "police, immediate danger" },
  { value: "disaster", hint: "flood, typhoon, earthquake" },
  { value: "crisis", hint: "mental health and crisis support" },
  { value: "where", hint: "share where I am" },
];

/** Plain questions that mean someone is looking for emergency numbers. Never "help": that's /help. */
const SOS_WORDS =
  /\b(emergency|emergencies|emergency (number|hotline)s?|hotlines?|911|ambulance|rescue|saklolo|tulungan|call (the )?(police|fire|ambulance)|pulis|bumbero|sunog|lindol|baha|suicide|suicidal|crisis (line|hotline)|red cross|coast guard)\b/;

const SOS_SITUATION_WORDS: [RegExp, string][] = [
  [/\b(ambulance|red cross|medical|injured|bleeding)\b/, "medical"],
  [/\b(fire|sunog|bumbero)\b/, "fire"],
  [/\b(police|pulis|crime|unsafe)\b/, "danger"],
  [/\b(flood|baha|typhoon|bagyo|earthquake|lindol|landslide|disaster)\b/, "disaster"],
  [/\b(suicide|suicidal|crisis|mental health)\b/, "crisis"],
  [/\b(coast guard|stranded)\b/, "transport"],
];

export const SKILLS: Skill[] = [
  {
    id: "strategic-disappearance",
    name: "Strategic Disappearance Plan",
    category: "life",
    glyph: "~>",
    line: "Plan your leave to work fewer days, legally",
    command: "escape",
    aliases: ["vacation", "bakasyon", "pto"],
    page: true,
    wide: true,
    args: () => [
      { value: "weekends", label: "long weekends", hint: "the ones that cost no leave" },
      { value: "holidays", hint: "Philippine holidays, as proclaimed" },
      { value: "next", label: "next year" },
    ],
    shortcuts: [
      {
        name: "holidays",
        aliases: ["holiday", "pista"],
        mode: "holidays",
        seo: {
          title: "Philippine Holidays",
          description: "Philippine regular holidays, special non-working days and special working days, with the proclamation each comes from.",
        },
        cooking: ["Reading the proclamations so you don't have to.", "Separating regular holidays from special ones. Again.", "Checking which holidays fell on a Saturday. Condolences."],
      },
      {
        name: "longweekends",
        aliases: ["long-weekends", "longweekend"],
        mode: "weekends",
        seo: { title: "Philippine Long Weekends", description: "Every Philippine long weekend that needs no leave at all, from the official holiday proclamations." },
      },
      { name: "leaves", aliases: ["leave"], mode: "annual" },
    ],
    intents: [
      { pattern: /\blong weekends?\b/, args: (text) => ["weekends", ...yearAndMonth(text)] },
      {
        pattern: /\b(vacation|bakasyon|holiday trip|time off|days off|day off|leave credits?|vacation leave|file (a )?leave|take (a )?leave|pto|disappear|escape)\b/,
        args: yearAndMonth,
      },
      {
        pattern: /\b(holidays?|pista opisyal|regular holiday|special (non )?working)\b/,
        args: (text) => {
          const year = /\b(20\d\d)\b/.exec(text);
          return ["holidays", ...(year ? [year[1]] : /\b(next|upcoming|coming)\b/.test(text) ? ["next"] : [])];
        },
      },
    ],
    cooking: [
      "Loading Philippine holiday calendar.",
      "Minimizing corporate exposure.",
      "Maximizing vacation throughput.",
      "Consulting the annual leave gods.",
      "Applying dynamic programming to your work-life balance.",
      "Discovering loopholes in the Gregorian calendar.",
      "Simulating your manager's disappointment.",
      "Calculating the optimal time to become unreachable.",
      "Provisioning a temporary life outside Jira.",
      "Optimizing shareholder disappointment.",
    ],
    seo: {
      title: "Strategic Disappearance Plan",
      description:
        "Plan vacation leave around Philippine holidays: the exact dates to file leave, long weekends that cost nothing, and the holiday calendar. Runs in your browser.",
    },
    ...view("escape/View"),
  },
  {
    id: "focus",
    name: "Productivity, Allegedly",
    category: "life",
    glyph: "/\\",
    line: "Focus timer. Results not guaranteed",
    command: "focus",
    aliases: ["timer", "deepwork"],
    page: true,
    wide: true,
    args: () => [
      { value: "25", hint: "begin 25 minutes now" },
      { value: "45", hint: "begin 45 minutes now" },
      { value: "break", hint: "a short rest, now" },
      { value: "week", hint: "the week's record" },
    ],
    shortcuts: [
      { name: "pomodoro", mode: "pomodoro" },
      { name: "break", aliases: ["rest"], mode: "break" },
    ],
    intents: [
      { pattern: /\b(take a break|need a break|break time)\b/, args: () => ["break"] },
      {
        pattern: /\b(pomodoro|focus timer|start (a )?timer|deep work|need to focus|help me focus|focus for)\b/,
        // "focus for 25 minutes": the number, when there is one
        args: (text) => [/\b(\d{1,3})\s*(m|min|mins|minutes?)\b/.exec(text)?.[1] ?? ""].filter(Boolean),
      },
    ],
    cooking: [],
    seo: {
      title: "Focus Timer",
      description: "A quiet focus timer: each session paints an ink landscape, ridge by ridge, while you work. Survives refreshes and sleeping laptops; the record stays in your browser.",
    },
    ...view("focus/View"),
  },
  {
    id: "financial-respawn",
    name: "Financial Respawn",
    category: "life",
    glyph: "$",
    line: "Countdown to payday, and brief solvency",
    command: "payday",
    aliases: ["sweldo", "salary"],
    page: true,
    wide: true,
    intents: [{ pattern: /\b(payday|pay day|sweldo|salary day|when do i get paid|next pay)\b/ }],
    cooking: [],
    seo: {
      title: "Payday Countdown",
      description: "A countdown to your next payday as a living seascape: twice-a-month, monthly, biweekly or weekly, moved around weekends and Philippine holidays.",
    },
    ...view("payday/View"),
  },
  {
    id: "cost-of-existing",
    name: "The Cost of Existing",
    category: "life",
    glyph: "-%",
    line: "Financial literacy, against your will",
    command: "capitalism",
    page: true,
    wide: true,
    intents: [
      {
        pattern:
          /\b(take ?home( pay)?|net pay|salary (after tax|calculator|computation|breakdown)|after tax|withholding tax|income tax|tax refund|tax|taxes|deductions|payslip|survives? (tax|taxes|deductions)|13th month|thirteenth month|(sss|philhealth|pag ?ibig) (contribution|deduction)s?|purchasing power|inflation|cost of living|can i afford|capitalism)\b/,
      },
    ],
    cooking: [
      "Consulting the withholding tax table. It consulted back.",
      "Indexing your suffering to 2018 prices.",
      "Locating the 13th month. It was in December all along.",
      "Calculating the cost of consciousness, per minute.",
      "Subtracting the government. Respectfully.",
    ],
    seo: {
      title: "The Cost of Existing",
      description:
        "A Philippine salary reality check: take-home pay after tax, SSS, PhilHealth and Pag-IBIG, your 13th month, the year's tax refund, and what inflation did to it. Runs in your browser; nothing is sent.",
    },
    ...view("capitalism/View"),
  },
  {
    id: "loyalty-tax",
    name: "The Loyalty Tax",
    category: "life",
    glyph: "~$",
    line: "Discover the cost of being a team player",
    command: "underpaid",
    page: true,
    wide: true,
    raw: true,
    argHint: "[occupation] [country]",
    args: () => [
      { value: "software developer", hint: "the usual suspects" },
      { value: "nurse", hint: "and where it pays" },
      { value: "accountant singapore", hint: "an occupation, elsewhere" },
    ],
    intents: [
      {
        pattern:
          /\b(am i underpaid|underpaid|is my (pay|salary) fair|paid fairly|fair (pay|salary)|salary (benchmark|comparison|range)s?|market (rate|value|salary)|how much (do|does|should) (a |an )?[a-z ]+ (make|earn|get paid)|average salary (of|for)|median salary|what (do|does) [a-z ]+ earn|pay (gap|benchmark))\b/,
        args: (text) => {
          const m = /\b(?:a|an)\s+([a-z ]+?)\s+(?:make|earn|get paid)\b/.exec(text) ?? /\bsalary (?:of|for) (?:a |an )?([a-z ]+)$/.exec(text);
          return m ? [m[1]] : [];
        },
      },
    ],
    cooking: [
      "Retrieving evidence of your professional generosity.",
      "Cross-referencing your loyalty with published statistics.",
      "The spreadsheet has chosen violence.",
      "Adjusting your optimism for available data.",
    ],
    seo: {
      title: "The Loyalty Tax",
      description:
        "How a salary compares with published pay for the same occupation: official statistics from the Philippines, Singapore, Japan, Australia, Canada, the UK and the US, by region, industry and country. Runs in your browser.",
    },
    ...view("underpaid/View"),
  },
  {
    id: "meanwhile",
    name: "Meanwhile, Elsewhere",
    category: "life",
    glyph: "()",
    line: "Time zones, and a meeting time nobody hates",
    command: "meanwhile",
    aliases: ["elsewhere"],
    page: true,
    wide: true,
    raw: true,
    argHint: "[time] [places…]",
    args: () => [
      { value: "Tokyo", hint: "what it's like there, now" },
      { value: "9am Manila London", hint: "a time, seen elsewhere" },
      { value: "meeting", hint: "the next hours everyone shares" },
    ],
    shortcuts: [
      {
        // the old name keeps its page
        name: "time",
        mode: "",
        seo: { title: "Time Zones, Meanwhile", description: "What time it is for everyone you care about, on a map lit by the real sun. Find the hours you share. Daylight saving included." },
      },
      {
        name: "timezone",
        aliases: ["tz", "timezones"],
        mode: "",
        seo: { title: "Time Zones", description: "Convert a time between cities by dragging the daylight across a map, daylight saving included." },
      },
      { name: "meeting", aliases: ["meet"], mode: "meeting", cooking: ["Finding a meeting time that ruins the fewest lives.", "Investigating why this could not have been an email.", "Minimizing international sleep deprivation."] },
      {
        name: "epoch",
        aliases: ["timestamp", "unix"],
        mode: "timestamp",
        seo: { title: "Unix Timestamp Converter", description: "Turn a Unix timestamp (seconds or milliseconds) into a date, and see that moment on a map lit by the sun." },
        cooking: ["Converting machine time into existential awareness.", "Counting seconds since 1970. Again."],
      },
    ],
    intents: [
      { pattern: /\b(unix time|unix timestamp|epoch time|timestamp)\b/, args: (text) => ["timestamp", ...(/\b(\d{9,16})\b/.exec(text)?.slice(1) ?? [])] },
      { pattern: /\b(meeting time|schedule a meeting|find a time|time for a (call|meeting)|meeting (across|between))\b/, args: (text) => ["meeting", ...placesIn(text)] },
      {
        pattern: /\b(time ?zones?|what time is it in|time difference|meanwhile|day and night|where is it (day|night|morning))\b|(^|\b(whats the|what is the|current|local) )time (in|at) [a-z]{3,}|\bconvert\b.*\b(time|\d{1,2}(:\d\d)? ?(am|pm)|noon|midnight)\b/,
        args: placesIn,
      },
    ],
    cooking: [
      "Negotiating with the rotation of the Earth.",
      "Locating the sun. It was where we left it.",
      "Asking everyone what time it is. Again.",
      "Synchronizing humans across availability zones.",
    ],
    seo: {
      title: "Meanwhile, Elsewhere",
      description: "The same moment in every place you care about, on a braille map of the Earth lit by the real sun. Drag the daylight to move through time; find the hours everyone shares.",
    },
    ...view("meanwhile/View"),
  },
  {
    id: "proof-of-employment",
    name: "Proof of Employment",
    category: "engineering",
    glyph: "≡",
    line: "Remember what you did before someone asks.",
    command: "dsm",
    page: true,
    plain: true,
    wide: true,
    args: () => [
      { value: "standup", hint: "the morning briefing, already written" },
      { value: "archive", hint: "every working day on record" },
    ],
    intents: [
      { pattern: /\bwhat did i (do|work on) (yesterday|on friday|last week)\b|\bstand ?up (update|notes)\b/, args: () => ["standup"] },
      { pattern: /\b(daily stand ?up|work journal|work log|proof of employment)\b/ },
    ],
    cooking: [],
    seo: {
      title: "Proof of Employment",
      description: "Remember what you did before someone asks. A work journal that writes your stand-up for you, remembers where you left off and keeps a searchable archive, all in this browser.",
    },
    ...view("dsm/View"),
  },
  {
    id: "json-rehabilitation",
    name: "JSON Rehabilitation Center",
    category: "engineering",
    glyph: "{}",
    line: "Format, validate and diff that JSON mess",
    command: "json",
    aliases: ["jq"],
    page: true,
    wide: true,
    raw: true,
    argHint: "[json]",
    args: () => [
      { value: "minify", hint: "and take out every byte it doesn't need" },
      { value: "explore", hint: "open it in the structure lens" },
      { value: "compare", hint: "what changed between two documents" },
    ],
    intents: [{ pattern: /\b(format|validate|pretty ?print|beautify|minify|fix|repair|explore|inspect) (my |this |some |a )?json\b|\bjson (formatter|validator|viewer|diff)\b|\bcompare (two )?json\b/ }],
    cooking: ["Investigating crimes against indentation."],
    seo: {
      title: "JSON Formatter, Validator and Diff",
      description: "Format, validate, repair, explore and compare JSON in your browser, with every number kept exactly as written. Your payload never leaves the tab.",
    },
    ...view("json/View"),
  },
  {
    id: "chronological-witchcraft",
    name: "Chronological Witchcraft",
    category: "engineering",
    glyph: "*/",
    line: "What that cron means, and when it'll run",
    command: "cron",
    aliases: ["crontab"],
    page: true,
    wide: true,
    raw: true,
    argHint: "[expression]",
    intents: [{ pattern: /\bcron\b|\bcrontab\b/ }],
    cooking: [
      "Deciphering ancient scheduling rituals.",
      "Discovering why production jobs run at 3 AM.",
      "Translating forbidden asterisks into human language.",
      "Scheduling future disappointment with mathematical precision.",
    ],
    seo: { title: "Cron Expression Explainer", description: "Explain Unix and Spring cron expressions in plain English and preview the next runs in any time zone." },
    ...view("cron/View"),
  },
  {
    id: "regex-demon",
    name: "Summon the Regex Demon",
    category: "engineering",
    glyph: ".*",
    line: "Test a regex before it ruins your weekend",
    command: "regex",
    aliases: ["regexp", "re"],
    page: true,
    wide: true,
    raw: true,
    argHint: "[/pattern/flags text]",
    intents: [{ pattern: /\b(test (a |my |this )?regex|regex tester|regular expression)\b/ }],
    cooking: ["Summoning an ancient language nobody admits to understanding.", "Consulting the forbidden symbols."],
    seo: { title: "Regex Tester", description: "Test JavaScript regular expressions with highlighted matches and capture groups, safely sandboxed in a worker." },
    ...view("engineering/Regex"),
  },
  {
    id: "rubber-duck-therapy",
    name: "Rubber Duck Therapy",
    category: "engineering",
    glyph: "<o",
    line: "Explain the bug to a duck. It listens",
    command: "duck",
    aliases: ["rubberduck", "debug"],
    page: true,
    wide: true,
    raw: true,
    argHint: "[what's on your mind]",
    args: () => ["bug", "decision", "stuck", "simplify"].map((value) => ({ value })),
    intents: [{ pattern: /\b(rubber duck|i have a bug|help me debug|stuck on a bug|why (is|does) (my|this) code|think (it|this) through|talk it through)\b/ }],
    cooking: ["The duck is listening.", "Locating the duck.", "Reassuring the duck."],
    seo: {
      title: "Rubber Duck Debugging",
      description: "A quiet pond to think out loud beside: explain the problem to a duck, ask for a question when one would help, leave with your own notes. Nothing you write is stored.",
    },
    ...view("duck/View"),
  },
  {
    id: "human-connection-protocol",
    name: "Human Connection Protocol",
    category: "human",
    glyph: "<3",
    line: "Feelings, delivered as a link",
    command: "greet",
    aliases: ["greeting-card", "card"],
    page: true,
    wide: true,
    argHint: "[occasion]",
    args: () =>
      ["birthday", "christmas", "new-year", "congratulations", "thank-you", "anniversary", "farewell", "get-well", "good-luck", "encouragement", "friendship", "just-because", "custom"].map(
        (value) => ({ value }),
      ),
    shortcuts: [{ name: "wish", mode: "wish", hidden: true }],
    intents: [
      {
        pattern: /\b(greeting|greet|birthday card|send (someone|a friend|my) (a )?(card|message)|congratulate|merry christmas card|thank you (card|note|message))\b/,
        args: (text) => {
          const map: [RegExp, string][] = [
            [/\bbirthday|bday|kaarawan\b/, "birthday"],
            [/\bchristmas|pasko\b/, "christmas"],
            [/\bnew year\b/, "new-year"],
            [/\bcongrat/, "congratulations"],
            [/\bthank/, "thank-you"],
            [/\banniversary\b/, "anniversary"],
            [/\bfarewell|goodbye|leaving\b/, "farewell"],
            [/\bget well|sick\b/, "get-well"],
            [/\bgood luck\b/, "good-luck"],
          ];
          const args = map.filter(([p]) => p.test(text)).slice(0, 1).map(([, occasion]) => occasion);
          const name = /\bfor ([a-z]{2,20})\b/.exec(text)?.[1];
          if (name && !["a", "my", "someone", "somebody", "colleague", "friend", "him", "her", "them", "me", "the", "our", "this"].includes(name)) args.push("--to", name);
          return args;
        },
      },
    ],
    cooking: [
      "Vulnerability detected: genuine human emotion.",
      "Attempting to express human emotions.",
      "Emotional intelligence module loaded. Unexpectedly.",
      "Translating feelings into machine-readable format.",
      "Establishing a connection without opening a Jira ticket.",
      "Searching for appropriate human words.",
      "Temporarily suspending sarcasm.",
      "Attempting to communicate without an architecture diagram.",
    ],
    seo: {
      title: "Human Connection Protocol",
      description: "Make a small, personal greeting for a birthday, Christmas or a thank-you, and send it as a link. Made in your browser.",
      // generic on purpose: the personal part lives in the URL fragment, which no preview can see
      image: "/images/social-greet.png",
    },
    ...view("greet/View"),
  },
  {
    id: "delegated-accountability",
    name: "Delegated Accountability",
    category: "human",
    glyph: "?:",
    line: "Let chance decide, then blame it",
    command: "decide",
    page: true,
    wide: true,
    raw: true,
    argHint: "[candidates]",
    args: () => [
      { value: "ramen, adobo, sinigang", hint: "pick one for me" },
      { value: "should I buy it?", hint: "yes or no" },
      { value: "order Ana, Ben, Carla", hint: "who goes first" },
      { value: "teams 2 Ana, Ben, Carla, Dee", hint: "split into teams" },
    ],
    shortcuts: [
      {
        name: "dice",
        aliases: ["roll"],
        mode: "dice",
        seo: { title: "Dice, Coins and Random Picks", description: "Roll a die, flip a coin or pick from a list. The Accountability Delegation Engine draws it fairly, with your browser's cryptographic random source." },
        cooking: ["Delegating accountability to probability.", "Consulting an unbiased but deeply unqualified third party."],
      },
      { name: "coin", aliases: ["flip"], mode: "coin", cooking: ["Delegating accountability to probability."] },
      { name: "pick", aliases: ["choose"], mode: "pick", cooking: ["Removing human judgment from the decision-making process."] },
    ],
    intents: [
      { pattern: /\b(roll (a |the )?dice|roll a d\d+)\b/, args: () => ["dice"] },
      { pattern: /\b(flip a coin|coin flip|heads or tails)\b/, args: () => ["coin"] },
      { pattern: /\b(random teams?|split (us|them|the team) into teams|make teams)\b/, args: () => ["teams"] },
      { pattern: /\b(who goes first|random order|shuffle (the|a|this) list)\b/, args: () => ["order"] },
      { pattern: /\b(pick (one )?for me|random pick|choose (one )?for me|decide for me|help me (decide|choose)|i cant decide|cant decide|yes or no)\b/ },
    ],
    cooking: [
      "Escalating your indecision.",
      "Locating someone else to blame.",
      "Convening a committee of one random number.",
      "Securing plausible deniability.",
    ],
    seo: {
      title: "Delegated Accountability",
      description: "Someone has to decide. Preferably not you. Give the Accountability Delegation Engine the options and it picks one, fairly, so you have something else to blame.",
    },
    ...view("decide/View"),
  },

  {
    id: "no-joke",
    name: "No Joke",
    category: "human",
    glyph: "!!",
    line: "Some things aren't side quests",
    command: "sos",
    page: true,
    wide: true,
    plain: true,
    args: () => SOS_ARGS,
    intents: [
      {
        pattern: SOS_WORDS,
        args: (text) => {
          const id = SOS_SITUATION_WORDS.find(([pattern]) => pattern.test(text))?.[1];
          return id ? [id] : [];
        },
      },
    ],
    cooking: [],
    seo: {
      title: "Emergency Hotlines, Philippines",
      description:
        "Who to call in an emergency in the Philippines: 911 first, then ambulance, fire, police, disaster and crisis lines, and Metro Manila's city and barangay numbers, each from an official source. Works offline once it has loaded.",
    },
    ...view("sos/View"),
  },

  // Not in the catalogue: linked from where it matters, or found by typing.
  {
    id: "privacy",
    name: "Bureau of Selective Amnesia",
    glyph: "..",
    line: "See and clear what this site stores",
    command: "privacy",
    aliases: ["storage", "forget"],
    page: true,
    intents: [{ pattern: /\b(privacy|cookies|what do you (store|track|keep)|tracking|telemetry)\b/ }],
    cooking: ["Redacting the gossip.", "Getting the duck to sign an NDA."],
    seo: { title: "Privacy", description: "Inspect and delete saved data on this device. See what stays in this tab, what gets shared and who handles requests." },
    ...view("Privacy"),
  },
  {
    id: "emotional-status-codes",
    name: "Emotional Status Codes",
    glyph: "4x",
    line: "HTTP status codes, explained",
    command: "http",
    aliases: ["statuscode"],
    page: true,
    hidden: true,
    argHint: "[code]",
    intents: [{ pattern: /\b(http|status) (status )?code\b|\b(what is|what does) (http )?[1-5]\d\d\b/, args: (text) => [/\b([1-5]\d\d)\b/.exec(text)?.[1] ?? ""].filter(Boolean) }],
    cooking: ["Looking up what the server meant.", "Translating status codes into feelings."],
    seo: { title: "HTTP Status Codes", description: "Every common HTTP status code with what it means and when to use it." },
    ...view("engineering/Http"),
  },
  {
    id: "friday-deployment",
    name: "Friday Deployment Simulator",
    glyph: "!?",
    line: "Survive a Friday deployment",
    command: "deploy",
    aliases: ["ship", "friday"],
    page: true,
    hidden: true,
    cooking: ["Monitoring is technically present.", "Rereading the release notes. They are optimistic.", "Locating the rollback plan."],
    seo: { title: "Friday Deployment Simulator", description: "A short branching game: ship a release on a Friday and make the calls that decide how the weekend goes." },
    ...view("games/Deploy"),
  },
  {
    id: "outdoor-environment",
    name: "Outdoor Environment",
    glyph: "..",
    line: "Go outside, apparently",
    command: "touch-grass",
    aliases: ["outside", "grass"],
    page: true,
    wide: true,
    hidden: true,
    cooking: ["Locating the outdoors.", "Turning off notifications that do not exist."],
    seo: { title: "Touch Grass", description: "A meadow set in type, for touching. The grass bends where you pass. Nothing is expected of you here." },
    ...view("grass/View"),
  },
];

/** Skills listed in /coping, in catalogue order. */
export const LISTED: Skill[] = SKILLS.filter((skill) => skill.category && !skill.hidden);

/** Every shortcut, with its skill. */
const SHORTCUTS: { skill: Skill; shortcut: Shortcut }[] = SKILLS.flatMap((skill) => (skill.shortcuts ?? []).map((shortcut) => ({ skill, shortcut })));

/** Commands with a page of their own, for the router. */
export const SKILL_PAGES: string[] = [
  "coping",
  ...SKILLS.filter((skill) => skill.page).map((skill) => skill.command),
  ...SHORTCUTS.filter(({ shortcut }) => shortcut.seo).map(({ shortcut }) => shortcut.name),
];

