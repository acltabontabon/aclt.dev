import type { ComponentType } from "react";
import type { ArgOption } from "@/terminal/types";

/**
 * CrisGPT Skills: useful tools with a straight face. This file is the whole
 * catalogue and it stays light, because the terminal imports it up front;
 * each skill's interface is a separate chunk that loads when it is invoked.
 *
 * Adding a skill: add an entry here and a `View.tsx` in its folder. The
 * terminal turns every command below into a command of its own (see
 * registry.ts), a page at /<command> if `page` is set, and a row in /skills.
 */

export type CategoryId = "corporate" | "engineering" | "human" | "decisions" | "side-quests" | "unnecessary";

export const CATEGORIES: { id: CategoryId; label: string; note: string }[] = [
  { id: "corporate", label: "Corporate Survival", note: "For the employed and the tired." },
  { id: "engineering", label: "Engineering Survival", note: "Small tools for the parts of the job nobody demos." },
  { id: "human", label: "Human Connection", note: "Attempting to express human emotions." },
  { id: "decisions", label: "Questionable Decision Making", note: "Evidence, ducks and dice." },
  { id: "side-quests", label: "Side Quests", note: "Games. Educational, allegedly." },
  { id: "unnecessary", label: "Completely Unnecessary Capabilities", note: "Nobody asked. Here they are." },
];

export interface SkillViewProps {
  /** The command that was run: one skill can answer to several. */
  command: string;
  args: string[];
}

export interface SkillCommand {
  name: string;
  aliases?: string[];
  summary: string;
  argHint?: string;
  args?: () => ArgOption[];
  /** Run with no arguments, the command has a page of its own at /<name>. */
  page?: boolean;
  /** Not in the menu or /help; found by typing it. */
  hidden?: boolean;
  /** Pass everything after the command word through untouched (JSON, regexes, tokens). */
  raw?: boolean;
}

export interface Intent {
  /** Tested against the lower-cased question with punctuation removed. */
  pattern: RegExp;
  command: string;
  args?: (text: string) => string[];
}

export interface Skill {
  id: string;
  name: string;
  category: CategoryId;
  /** What it is genuinely for, plainly. */
  summary: string;
  /** The deadpan line. */
  tagline: string;
  commands: SkillCommand[];
  examples: string[];
  intents?: Intent[];
  /** Shown while it "invokes"; the number shown grows with noodle effort. */
  cooking: string[];
  seo: { title: string; description: string; image?: string };
  hidden?: boolean;
  load: () => Promise<{ default: ComponentType<SkillViewProps> }>;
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

const escapeLoad = () => import("./escape/View");

export const SKILLS: Skill[] = [
  {
    id: "strategic-disappearance",
    name: "Strategic Disappearance Plan",
    category: "corporate",
    summary: "Finds the Philippine long weekends and the leave days that turn them into real vacations.",
    tagline: "Treating annual leave as a finite computational resource.",
    commands: [
      {
        name: "escape",
        aliases: ["vacation", "bakasyon", "pto"],
        summary: "Plan your leave around Philippine holidays",
        argHint: "[year]",
        page: true,
        args: () => [
          { value: "next", label: "next year", hint: "the whole of next year" },
          { value: "--budget 5", label: "--budget 5", hint: "five leave credits to spend" },
          { value: "--month december", label: "--month december", hint: "only breaks that start in December" },
          { value: "--strategy fiscal", label: "--strategy fiscal", hint: "most days off per leave credit" },
        ],
      },
      { name: "leaves", aliases: ["leave"], summary: "A whole year's leave plan", argHint: "[year]" },
      { name: "longweekends", aliases: ["long-weekends", "longweekend"], summary: "Long weekends that cost no leave", argHint: "[year]", page: true },
    ],
    examples: ["/escape", "/escape 2027 --budget 5", "/escape --month december", "/leaves", "/longweekends"],
    intents: [
      {
        pattern: /\b(vacation|bakasyon|holiday trip|time off|days off|day off|leave credits?|vacation leave|file (a )?leave|take (a )?leave|pto|disappear|escape)\b/,
        command: "escape",
        args: yearAndMonth,
      },
      { pattern: /\blong weekends?\b/, command: "longweekends", args: yearAndMonth },
    ],
    cooking: [
      "Loading Philippine holiday calendar.",
      "Minimizing corporate exposure.",
      "Achieving eventual work-life balance.",
      "Maximizing vacation throughput.",
      "Consulting the annual leave gods.",
      "Applying dynamic programming to your work-life balance.",
      "Discovering loopholes in the Gregorian calendar.",
      "Simulating your manager's disappointment.",
      "Calculating the optimal time to become unreachable.",
      "Treating annual leave as a finite computational resource.",
      "Provisioning a temporary life outside Jira.",
      "Disconnecting from the corporate multiverse.",
      "Optimizing shareholder disappointment.",
    ],
    seo: {
      title: "Strategic Disappearance Plan",
      description:
        "Plan vacation leave around Philippine holidays: long weekends, the exact dates to file leave, and a whole-year plan. Runs in your browser.",
    },
    load: escapeLoad,
  },
  {
    id: "holidays",
    name: "Calendar of Sanctioned Absence",
    category: "corporate",
    summary: "Philippine national holidays, straight from the proclamations, with what kind of day each one is.",
    tagline: "Days the government has personally excused you from.",
    commands: [
      {
        name: "holidays",
        aliases: ["holiday", "pista"],
        summary: "Philippine holidays and what kind each is",
        argHint: "[year]",
        page: true,
        args: () => [
          { value: "next", label: "next", hint: "the next one, and how far away it is" },
          { value: "2026", label: "2026" },
          { value: "2027", label: "2027" },
        ],
      },
    ],
    examples: ["/holidays", "/holidays next", "/holidays 2027"],
    intents: [
      {
        pattern: /\b(holidays?|pista opisyal|regular holiday|special (non )?working)\b/,
        command: "holidays",
        args: (text) => {
          const year = /\b(20\d\d)\b/.exec(text);
          if (year) return [year[1]];
          return /\b(next|upcoming|coming)\b/.test(text) ? ["next"] : [];
        },
      },
    ],
    cooking: [
      "Reading the proclamations so you don't have to.",
      "Separating regular holidays from special ones. Again.",
      "Checking which holidays fell on a Saturday. Condolences.",
      "Rereading the proclamations. Slowly.",
    ],
    seo: {
      title: "Philippine Holidays",
      description: "Philippine regular holidays, special non-working days and special working days, with the proclamation each comes from.",
    },
    load: () => import("./holidays/View"),
  },
  {
    id: "focus",
    name: "Productivity, Allegedly",
    category: "corporate",
    summary: "A focus timer that survives refreshes, sleeping laptops and your other tabs.",
    tagline: "Do one thing. Resist the urge to create another side project.",
    commands: [
      {
        name: "focus",
        aliases: ["timer", "deepwork"],
        summary: "A focus timer that keeps running while you browse",
        argHint: "[minutes]",
        page: true,
        args: () => [
          { value: "25", label: "25", hint: "the classic" },
          { value: "45", label: "45", hint: "for the confident" },
          { value: "stats", label: "stats", hint: "what you actually did today" },
        ],
      },
      { name: "pomodoro", summary: "25 minutes, then a break", hidden: false },
      { name: "break", aliases: ["rest"], summary: "Take a short break, on purpose" },
    ],
    examples: ["/focus", "/focus 45", "/pomodoro", "/break", "/focus stats"],
    intents: [
      {
        pattern: /\b(pomodoro|focus timer|start (a )?timer|deep work|need to focus|help me focus|focus for)\b/,
        command: "focus",
        // "focus for 25 minutes": the number, when there is one
        args: (text) => [/\b(\d{1,3})\s*(m|min|mins|minutes?)\b/.exec(text)?.[1] ?? ""].filter(Boolean),
      },
      { pattern: /\b(take a break|need a break|break time)\b/, command: "break" },
    ],
    cooking: [
      "Attempting to become a productive member of society.",
      "Establishing a temporary boundary with civilization.",
      "Moving distracting thoughts to the backlog.",
      "Grounding the architecture astronauts.",
      "Suspending unnecessary framework migrations.",
    ],
    seo: {
      title: "Focus Timer",
      description: "A calm Pomodoro and focus timer that survives refreshes and sleeping laptops. History stays in your browser.",
    },
    load: () => import("./focus/View"),
  },
  {
    id: "financial-respawn",
    name: "Financial Respawn",
    category: "corporate",
    summary: "Counts down to your next payday, by your employer's actual rules.",
    tagline: "Economic recovery remains eventually consistent.",
    commands: [
      {
        name: "payday",
        aliases: ["sweldo", "salary"],
        summary: "Countdown to your next payday",

        page: true,
        args: () => [{ value: "configure", hint: "change the pay rule" }],
      },
    ],
    examples: ["/payday", "/payday configure"],
    intents: [{ pattern: /\b(payday|pay day|sweldo|salary day|when do i get paid|next pay)\b/, command: "payday" }],
    cooking: [
      "Calculating time until financial respawn.",
      "Checking remaining economic stamina.",
      "Subscription services are circling.",
      "Survival mode enabled until the next payroll event.",
      "Your next side project remains financially possible.",
      "Economic recovery remains eventually consistent.",
    ],
    seo: { title: "Payday Countdown", description: "Count down to your next payday with semi-monthly, monthly or biweekly schedules and weekend rules." },
    load: () => import("./payday/View"),
  },
  {
    id: "meeting-without-borders",
    name: "Meeting Without Borders",
    category: "corporate",
    summary: "Converts times between places and finds the hours that ruin the fewest lives.",
    tagline: "Coordinating a distributed system made entirely of tired humans.",
    commands: [
      { name: "timezone", aliases: ["tz", "time"], summary: "Convert a time between places", argHint: "[time] [places…]", page: true },
      { name: "meeting", summary: "Find a meeting time across places", argHint: "[places…]" },
    ],
    examples: ["/timezone Manila London", "/timezone 9am Manila New York", "/meeting Manila Singapore London"],
    intents: [
      { pattern: /\b(time ?zones?|what time is it in|meeting time|time difference)\b/, command: "timezone" },
    ],
    cooking: [
      "Negotiating with the rotation of the Earth.",
      "Finding a meeting time that ruins the fewest lives.",
      "Synchronizing humans across availability zones.",
      "Minimizing international sleep deprivation.",
      "Computing globally distributed suffering.",
      "Investigating why this could not have been an email.",
    ],
    seo: { title: "Time Zones and Meetings", description: "Convert times between cities and find meeting hours that work across time zones, daylight saving included." },
    load: () => import("./timezone/View"),
  },
  {
    id: "json-rehabilitation",
    name: "JSON Rehabilitation Center",
    category: "engineering",
    summary: "Formats, validates, minifies, explores and compares JSON without changing a single number.",
    tagline: "Somewhere, a backend developer is responsible for this.",
    commands: [
      {
        name: "json",
        aliases: ["jq"],
        summary: "Format, validate, explore and compare JSON",
        argHint: "[json]",
        page: true,
        raw: true,
        args: () => [
          { value: "format", hint: "pretty-print it" },
          { value: "validate", hint: "only tell me what is wrong" },
          { value: "minify", hint: "remove every unnecessary byte" },
          { value: "compare", hint: "what changed between two documents" },
        ],
      },
    ],
    examples: ["/json", '/json {"broken": true,}', "/json compare", "/json --indent 4"],
    intents: [{ pattern: /\b(format|validate|pretty ?print|beautify|minify|fix) (my |this |some )?json\b|\bjson (formatter|validator)\b/, command: "json" }],
    cooking: [
      "Investigating crimes against indentation.",
      "Searching for a missing comma and the will to live.",
      "Negotiating with emotionally unavailable brackets.",
      "Establishing diplomatic relations between keys and values.",
      "Attempting to preserve what remains of the API contract.",
      "Rehabilitating questionable serialization decisions.",
    ],
    seo: { title: "JSON Formatter and Validator", description: "Format, validate, minify, explore and compare JSON in your browser. Big numbers stay exact; nothing is uploaded." },
    load: () => import("./json/View"),
  },
  {
    id: "chronological-witchcraft",
    name: "Chronological Witchcraft",
    category: "engineering",
    summary: "Explains cron expressions in English and lists when they will actually run.",
    tagline: "Time is an illusion. Batch jobs are not.",
    commands: [
      {
        name: "cron",
        aliases: ["crontab"],
        summary: "Explain a cron expression and its next runs",
        argHint: '["expr"]',
        page: true,
        raw: true,
        args: () => [
          { value: "next", hint: "list the next runs first" },
          { value: "explain", hint: "field by field" },
        ],
      },
    ],
    examples: ['/cron "0 9 * * MON-FRI"', '/cron "0 0/15 * * * *"', "/cron @daily"],
    intents: [{ pattern: /\bcron\b|\bcrontab\b/, command: "cron" }],
    cooking: [
      "Deciphering ancient scheduling rituals.",
      "Discovering why production jobs run at 3 AM.",
      "Translating forbidden asterisks into human language.",
      "Scheduling future disappointment with mathematical precision.",
    ],
    seo: { title: "Cron Expression Explainer", description: "Explain Unix and Spring cron expressions in plain English and preview the next runs in any time zone." },
    load: () => import("./cron/View"),
  },
  {
    id: "identity-crisis",
    name: "Identity Crisis",
    category: "engineering",
    summary: "Generates UUIDs (v4 and v7) with the browser's cryptographic random source.",
    tagline: "Generating identities without finding yourself.",
    commands: [{ name: "uuid", aliases: ["guid"], summary: "Generate UUIDs", argHint: "[count]", page: true }],
    examples: ["/uuid", "/uuid 10", "/uuid 10 --v7"],
    cooking: ["Generating identities without finding yourself.", "Consulting the entropy pool."],
    seo: { title: "UUID Generator", description: "Generate v4 and v7 UUIDs in your browser with a cryptographic random source." },
    load: () => import("./engineering/Uuid"),
  },
  {
    id: "time-is-a-construct",
    name: "Time Is a Construct",
    category: "engineering",
    summary: "Converts Unix timestamps to dates and back, in seconds or milliseconds, in any time zone.",
    tagline: "Converting machine time into existential awareness.",
    commands: [{ name: "epoch", aliases: ["timestamp", "unix"], summary: "Convert Unix timestamps and dates", argHint: "[timestamp|date]", page: true, raw: true }],
    examples: ["/epoch", "/epoch 1767225600", "/epoch 2027-01-01T09:00+08:00"],
    cooking: ["Converting machine time into existential awareness.", "Counting seconds since 1970. Again."],
    seo: { title: "Unix Timestamp Converter", description: "Convert Unix timestamps in seconds or milliseconds to dates and back, with time zones." },
    load: () => import("./engineering/Epoch"),
  },
  {
    id: "spot-the-damage",
    name: "Spot the Damage",
    category: "engineering",
    summary: "Compares two texts line by line, with the changed characters marked.",
    tagline: "Investigating which line ruined everyone's afternoon.",
    commands: [{ name: "diff", summary: "Compare two pieces of text", page: true }],
    examples: ["/diff"],
    cooking: ["Identifying what changed and questioning why.", "Locating the source of your trust issues."],
    seo: { title: "Text Diff", description: "Compare two texts side by side or inline, with line and character changes. Runs in your browser." },
    load: () => import("./engineering/Diff"),
  },
  {
    id: "regex-demon",
    name: "Summon the Regex Demon",
    category: "engineering",
    summary: "A regular expression playground with matches, groups and a timeout for patterns that never end.",
    tagline: "Sacrificing readability for pattern recognition.",
    commands: [{ name: "regex", aliases: ["regexp", "re"], summary: "Test a regular expression", argHint: "[/pattern/flags]", page: true, raw: true }],
    examples: ["/regex", "/regex /(\\d{4})-(\\d{2})/g 2027-01 and 2028-12"],
    cooking: ["Summoning an ancient language nobody admits to understanding.", "Consulting the forbidden symbols."],
    seo: { title: "Regex Tester", description: "Test JavaScript regular expressions with highlighted matches and capture groups, safely sandboxed in a worker." },
    load: () => import("./engineering/Regex"),
  },
  {
    id: "questionable-encryption",
    name: "Questionable Encryption",
    category: "engineering",
    summary: "Base64 encoding and decoding with proper Unicode. It is encoding, not encryption.",
    tagline: "Making data look mysterious without making it secure.",
    commands: [{ name: "base64", aliases: ["b64"], summary: "Encode or decode Base64", argHint: "[text]", page: true, raw: true }],
    examples: ["/base64 encode kumusta", "/base64 decode a3VtdXN0YQ=="],
    cooking: ["Making data look mysterious without making it secure."],
    seo: { title: "Base64 Encoder and Decoder", description: "Encode and decode Base64 and Base64URL with proper Unicode handling, in your browser." },
    load: () => import("./engineering/Base64"),
  },
  {
    id: "trust-issues",
    name: "Trust Issues",
    category: "engineering",
    summary: "Decodes a JWT's header and claims locally. Decoding is not verifying, and it says so.",
    tagline: "Inspecting claims. Trust has not been established.",
    commands: [{ name: "jwt", summary: "Decode a JWT (without trusting it)", argHint: "[token]", page: true, raw: true }],
    examples: ["/jwt", "/jwt eyJhbGciOi…"],
    cooking: ["Inspecting claims. Trust has not been established.", "Investigating someone else's interpretation of identity."],
    seo: { title: "JWT Decoder", description: "Decode JSON Web Token headers and claims locally, with expiry in plain dates. Never uploaded, never stored." },
    load: () => import("./engineering/Jwt"),
  },
  {
    id: "emotional-status-codes",
    name: "Emotional Status Codes",
    category: "engineering",
    summary: "What each HTTP status code means and when to use it, with a second opinion.",
    tagline: "404: much like my work-life balance.",
    commands: [
      {
        name: "http",
        aliases: ["statuscode"],
        summary: "HTTP status codes, explained",
        argHint: "[code|4xx]",
        page: true,
        args: () => ["200", "204", "301", "400", "401", "403", "404", "409", "418", "429", "500", "502", "503", "504"].map((value) => ({ value })),
      },
    ],
    examples: ["/http", "/http 418", "/http 5xx"],
    intents: [{ pattern: /\b(http|status) (status )?code\b|\b(what is|what does) (http )?[1-5]\d\d\b/, command: "http", args: (text) => [/\b([1-5]\d\d)\b/.exec(text)?.[1] ?? ""].filter(Boolean) }],
    cooking: ["Looking up what the server meant.", "Translating status codes into feelings."],
    seo: { title: "HTTP Status Codes", description: "Every common HTTP status code with what it means and when to use it." },
    load: () => import("./engineering/Http"),
  },
  {
    id: "irreversible-decisions",
    name: "Irreversible Decisions",
    category: "engineering",
    summary: "SHA-256, SHA-384, SHA-512 and SHA-1 digests of text or files, computed locally.",
    tagline: "Making irreversible decisions with mathematical confidence.",
    commands: [{ name: "hash", aliases: ["sha", "sha256", "digest"], summary: "Hash text or a file", argHint: "[text]", page: true, raw: true }],
    examples: ["/hash", "/hash noodles"],
    cooking: ["Making irreversible decisions with mathematical confidence."],
    seo: { title: "SHA Hash Generator", description: "Compute SHA-256, SHA-384, SHA-512 and SHA-1 hashes of text or files in your browser." },
    load: () => import("./engineering/Hash"),
  },
  {
    id: "human-connection-protocol",
    name: "Human Connection Protocol",
    category: "human",
    summary: "Makes a small personal greeting you can send as a link. Nothing is stored on any server.",
    tagline: "Attempting to express human emotions.",
    commands: [
      {
        name: "greet",
        aliases: ["greeting-card", "card"],
        summary: "Make a greeting someone can open as a link",
        argHint: "[occasion]",
        page: true,
        args: () =>
          ["birthday", "christmas", "new-year", "congratulations", "thank-you", "anniversary", "farewell", "get-well", "good-luck", "encouragement", "friendship", "just-because", "custom"].map(
            (value) => ({ value }),
          ),
      },
      { name: "wish", summary: "Make a wish", hidden: true },
    ],
    examples: ["/greet", "/greet birthday", "/greet thank-you"],
    intents: [
      {
        pattern: /\b(greeting|greet|birthday card|send (someone|a friend|my) (a )?(card|message)|congratulate|merry christmas card|thank you (card|note|message))\b/,
        command: "greet",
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
      "Suppressing the urge to turn this into a system design discussion.",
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
    load: () => import("./greet/View"),
  },
  {
    id: "architecture-review-board",
    name: "Architecture Review Board",
    category: "decisions",
    summary: "A weighted decision matrix that shows its working, plus an exportable decision record.",
    tagline: "Introducing evidence into an otherwise emotional discussion.",
    commands: [{ name: "decide", aliases: ["adr", "matrix"], summary: "Weigh options against criteria", argHint: "[option vs option]", page: true, raw: true }],
    examples: ["/decide", "/decide Postgres vs DynamoDB vs a spreadsheet"],
    intents: [{ pattern: /\b(help me (decide|choose)|decision matrix|should i (use|pick|choose))\b/, command: "decide" }],
    cooking: [
      "Convening an architecture review nobody requested.",
      "Evaluating trade-offs instead of arguing about frameworks.",
      "Attempting to prevent another religious war about programming languages.",
      "Searching for a solution that does not require another service.",
      "Resisting the urge to rewrite everything in Rust.",
      "Discovering that the existing solution might already be fine.",
    ],
    seo: { title: "Decision Matrix", description: "Weigh options against weighted criteria, see how sensitive the result is, and export a decision record." },
    load: () => import("./decisions/Decide"),
  },
  {
    id: "rubber-duck-therapy",
    name: "Rubber Duck Therapy",
    category: "decisions",
    summary: "Walks you through a bug with the questions that usually find it. The duck keeps no notes.",
    tagline: "The duck is already more affordable than a consultant.",
    commands: [{ name: "duck", aliases: ["rubberduck", "debug"], summary: "Debug out loud with a duck", page: true }],
    examples: ["/duck"],
    intents: [{ pattern: /\b(rubber duck|i have a bug|help me debug|stuck on a bug|why (is|does) (my|this) code)\b/, command: "duck" }],
    cooking: ["The duck is listening.", "Locating the duck.", "Reassuring the duck."],
    seo: { title: "Rubber Duck Debugging", description: "Work through a bug with structured debugging questions and an ASCII duck. Nothing you type is stored." },
    load: () => import("./decisions/Duck"),
  },
  {
    id: "delegated-accountability",
    name: "Delegated Accountability",
    category: "decisions",
    summary: "Fair dice, coins and random picks for low-stakes decisions.",
    tagline: "Consulting an unbiased but deeply unqualified third party.",
    commands: [
      { name: "dice", aliases: ["roll"], summary: "Roll dice", argHint: "[2d6]", page: true },
      { name: "coin", aliases: ["flip"], summary: "Flip a coin" },
      { name: "pick", aliases: ["choose"], summary: "Pick one of several options", argHint: "[a, b, c]", raw: true },
    ],
    examples: ["/dice", "/dice 2d20", "/coin", "/pick adobo, sinigang, ramen"],
    intents: [
      { pattern: /\b(roll (a |the )?dice|roll a d\d+)\b/, command: "dice" },
      { pattern: /\b(flip a coin|coin flip|heads or tails)\b/, command: "coin" },
    ],
    cooking: ["Delegating accountability to probability.", "Removing human judgment from the decision-making process.", "Consulting an unbiased but deeply unqualified third party."],
    seo: { title: "Dice, Coins and Random Picks", description: "Roll dice, flip coins and pick from a list with a fair, cryptographic random source." },
    load: () => import("./decisions/Dice"),
  },
  {
    id: "friday-deployment",
    name: "Friday Deployment Simulator",
    category: "side-quests",
    summary: "A short, branching game about shipping on a Friday and living with it.",
    tagline: "The rollback plan consists of optimism.",
    commands: [{ name: "deploy", aliases: ["ship", "friday"], summary: "Survive a Friday deployment", page: true }],
    examples: ["/deploy"],
    cooking: ["Monitoring is technically present.", "Rereading the release notes. They are optimistic.", "Locating the rollback plan."],
    seo: { title: "Friday Deployment Simulator", description: "A short branching game: ship a release on a Friday and make the calls that decide how the weekend goes." },
    load: () => import("./games/Deploy"),
  },
  {
    id: "outdoor-environment",
    name: "Outdoor Environment",
    category: "unnecessary",
    summary: "A small, quiet scene with nothing to do in it.",
    tagline: "You are allowed to exist without being productive.",
    commands: [{ name: "touch-grass", aliases: ["outside", "grass"], summary: "Go outside, virtually", hidden: true }],
    examples: ["/touch-grass"],
    cooking: ["Locating the outdoors.", "Turning off notifications that do not exist."],
    seo: { title: "Touch Grass", description: "A quiet ASCII scene." },
    hidden: true,
    load: () => import("./games/Grass"),
  },
  {
    id: "privacy",
    name: "What This Browser Remembers",
    category: "unnecessary",
    summary: "Shows everything this site has stored in your browser and clears it.",
    tagline: "No accounts. No telemetry. Only a few preferences.",
    commands: [{ name: "privacy", aliases: ["storage", "forget"], summary: "See and clear what this site stores", page: true }],
    examples: ["/privacy"],
    intents: [{ pattern: /\b(privacy|cookies|what do you (store|track|keep)|tracking|telemetry)\b/, command: "privacy" }],
    cooking: ["Inventorying local storage.", "Confirming the absence of telemetry."],
    seo: { title: "Privacy", description: "Everything this site keeps in your browser, and how to clear it. There are no accounts and no tracking." },
    load: () => import("./Privacy"),
  },
];

/** Every command a skill answers to, with its skill. */
export const SKILL_COMMANDS: { skill: Skill; command: SkillCommand }[] = SKILLS.flatMap((skill) =>
  skill.commands.map((command) => ({ skill, command })),
);

/** Commands with a page of their own, for the router. */
export const SKILL_PAGES: string[] = [
  "skills",
  ...SKILL_COMMANDS.filter(({ command }) => command.page).map(({ command }) => command.name),
];

export function skillOf(command: string): Skill | undefined {
  return SKILL_COMMANDS.find((entry) => entry.command.name === command)?.skill;
}
