import type { ComponentType } from "react";
import type { ArgOption } from "@/terminal/types";
import { minutesIn } from "./focus/length";
import { payIn } from "./underpaid/pay-words";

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
  /** `raw` is the question as it was typed, for the few things capitals and accents matter to: names. */
  args?: (text: string, raw: string) => string[];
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
  "./*/View.tsx", "./Privacy.tsx", "./engineering/Http.tsx", "./games/Deploy.tsx",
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

/** Jobs people ask about by name; anything else is still searched once the question is clearly about pay. */
const JOB =
  "(?:engineers?|developers?|programmers?|devs?|testers?|nurses?|teachers?|professors?|accountants?|auditors?|bookkeepers?|managers?|designers?|analysts?|scientists?|architects?|lawyers?|attorneys?|doctors?|physicians?|pharmacists?|dentists?|therapists?|caregivers?|drivers?|cooks?|chefs?|waiters?|waitress(?:es)?|cashiers?|clerks?|secretar(?:y|ies)|receptionists?|recruiters?|agents?|technicians?|technologists?|electricians?|plumbers?|welders?|carpenters?|mechanics?|guards?|janitors?|cleaners?|administrators?|assistants?|crew)";
/** Not a job: the person asking, or something that isn't a person at all. */
const NOBODY = "(?:i|you|we|they|he|she|it|this|that|these|those|people|someone|everyone|my|your|our|me|is|whats?|how)";
const PAID = "(?:make|makes|earn|earns|(?:be |get |gets )?paid|be earning|be making)";
/** Countries /underpaid has figures for, as people name them. */
const PAY_COUNTRY = /\bin (?:the )?(philippines|pilipinas|singapore|us|usa|america|united states|uk|britain|england|united kingdom|australia|canada|japan)$/;

/** The job in a question about what it pays, and the country when one is named: /underpaid reads both. */
function jobIn(text: string): string[] {
  const job =
    new RegExp(`\\bhow much (?:do|does|should|would|could|can|are|is) (?:a |an |the )?([a-z ]+?) ${PAID}\\b(.*)$`).exec(text) ??
    new RegExp(`\\bwhat (?:do|does|should|would|can) (?:a |an |the )?([a-z ]+?) ${PAID}\\b(.*)$`).exec(text) ??
    /\b(?:sahod|sweldo|kita) ng (?:mga |isang )?([a-z ]+)$/.exec(text) ??
    /\b(?:salary|salaries|pay|wages?|rate|value|good|enough|fair|low|decent) (?:of|for) (?:a |an |the )?([a-z ]+)$/.exec(text) ??
    /\b(?:underpaid|overpaid|enough|fairly) (?:as|being) (?:a |an |the )?([a-z ]+)$/.exec(text) ??
    /\bas (?:a |an |the )?([a-z ]+?)(?: (?:am i|is (?:that|this|it)|do i|should i)\b.*)?$/.exec(text) ??
    /^(?:the |average |median )*([a-z ]+?) (?:salary|salaries|sweldo|sahod|wages?|pay)\b(.*)$/.exec(text);
  const said = (job ? `${job[1]}${job[2] ?? ""}` : "")
    .replace(/\b(?:comparisons?|benchmarks?|ranges?|calculator|guide|check|today|now|per|a|month|year|monthly|yearly|20\d\d)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (said && !new RegExp(`^${NOBODY}\\b`).test(said)) return [said];
  // "how much would I earn in Japan": no job was named, but a country was
  const country = PAY_COUNTRY.exec(text);
  return country ? [country[1]] : [];
}

/** The same with the pay they mentioned, which goes along: "am I underpaid at 45k as a nurse". */
function jobAndPay(_said: string, raw: string): string[] {
  const { pay, rest } = payIn(raw);
  const words = rest.toLowerCase().replace(/[’']/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  return [...jobIn(words), ...(pay ? [pay.per ? `${pay.text} a ${pay.per}` : pay.text] : [])];
}

/** Words of a question about time that aren't places. */
const NOT_PLACES = new Set(
  "convert conversion what whats is it time times in to from and the a an for between zone zones timezone timezones meeting meetings schedule find when difference right now today tomorrow at of me please call meanwhile day night where morning converter world clock clocks there us my our and with vs now anong oras na sa ngayon".split(" "),
);

function placesIn(text: string): string[] {
  return text
    .split(" ")
    .map((word) => word.replace(/^[.,]+|[.,?!]+$/g, ""))
    .filter((word) => word && !NOT_PLACES.has(word));
}

/** Words after "a card for …" that aren't the name: people by what they are, and the occasion itself. */
const NOT_NAMES = new Set(
  ("a an the my our your his her their him them me us you it this that these those some someone somebody everyone everybody anyone all of " +
    "friend friends bestie colleague colleagues coworker coworkers teammate teammates officemate officemates boss manager team client clients teacher neighbor neighbour " +
    "mom mum mommy mama mother dad daddy papa father parents sister ate brother kuya son daughter anak child kid kids baby cousin aunt tita uncle tito grandma lola grandpa lolo family " +
    "wife husband partner girlfriend boyfriend fiance fiancee crush love asawa jowa " +
    "birthday bday kaarawan christmas xmas pasko new year years anniversary farewell graduation valentine valentines wedding holiday holidays promotion card greeting message " +
    "who whos that from in on at with and or because turning today tomorrow tonight later please now sana po naman").split(" "),
);

/** Who a card is for, spelled as they spelled it: "a birthday card for my friend José Luis" → "José Luis". Empty when nobody is named. */
export function nameIn(raw: string): string {
  const [, after = ""] = /\b(?:for|para kay|kay|(?:cards?|notes?|messages?|letters?|greetings?|wish(?:es)?|birthday|christmas|congratulations) to)\s+(.+)$/i.exec(raw) ?? [];
  const name: string[] = [];
  for (const said of after.split(/\s+/)) {
    const [, word = "", rest = ""] = /^(\p{L}[\p{L}\p{M}.-]*?(?:[’'](?!s\b)\p{L}+)?)((?:[’']s)?[.,!?;:]*)$/u.exec(said) ?? [];
    const known = NOT_NAMES.has(word.toLowerCase());
    if (!word || (known && name.length > 0)) break;
    // "for my friend Ana": the name comes after what they are
    if (known) continue;
    // a second name is one that was written like a name
    if (name.length > 0 && !/^\p{Lu}/u.test(word)) break;
    const title = rest === "." && /^(mr|ms|mrs|dr|engr|atty|fr|sr|st)$/i.test(word);
    name.push(title ? `${word}.` : word);
    if ((rest && !title) || name.length === 3) break;
  }
  return name.join(" ");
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

export const SKILLS: Skill[] = [
  {
    id: "strategic-disappearance",
    name: "Strategic Disappearance Plan",
    category: "life",
    glyph: "~>",
    line: "Plan your leave to work fewer days, legally",
    command: "escape",
    aliases: ["vacation", "bakasyon", "pto", "calendar"],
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
        pattern:
          /\b(vacation|bakasyon|holiday trip|time off|days off|day off|leave credits?|(vacation|sick|emergency|birthday|wellness|annual) leaves?|(file|take|plan|use|save|maximi[sz]e) (a |my |the |your )?leaves?|leave (plan|planner|planning|calendar|days?)|how many leaves?|mental health days?|mag ?leave|pto|disappear|escape)\b/,
        args: yearAndMonth,
      },
      {
        pattern: /\b(holidays?|pista opisyal|special (non )?working|(walang|may) pasok|holy week|semana santa|undas)\b/,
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
        "Plan vacation, birthday and other leave around Philippine holidays: the exact dates to file, long weekends that cost nothing, and the holiday calendar. Runs in your browser.",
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
      { pattern: /\b(take a break|need a (break|rest)|break time|im (so |very |really )?(tired|sleepy))\b/, args: () => ["break"] },
      {
        pattern:
          /\b(pomodoro|(focus|study) (timer|session|mode)|timer|deep work|(need|want|trying) to (focus|concentrate|study)|help me (focus|concentrate|study)|focus for|(cant|cannot) (focus|concentrate))\b/,
        // "focus for 25 minutes", "a 1 hour timer": the length, when there is one
        args: (text) => {
          const minutes = minutesIn(text);
          return minutes === undefined ? [] : [String(minutes)];
        },
      },
    ],
    cooking: [],
    seo: {
      title: "Focus Timer",
      description: "A quiet focus timer: the sun crosses a calm mountain lake while you work, and sets when the session ends. Survives refreshes and sleeping laptops; the record stays in your browser.",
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
    // on its own "salary" could be any of the three about money, so the menu offers all three and Enter asks which (resolve.ts)
    aliases: ["sweldo", "salary", "sahod"],
    page: true,
    wide: true,
    intents: [
      {
        pattern:
          /\b(pay ?day|(sweldo|sahod|salary) day|next (pay|paycheck|sweldo|sahod|salary)|(sweldo|sahod) na|(when|kailan|kelan)\b.*\b(paid|pay|paycheck|salary|[a-z]*(sweldo|sahod)))\b/,
      },
      // the same question the other way round ("sahod kailan"), and as a count of days
      { pattern: /\b(pay|salary|sweldo|sahod)\b.*\b(kailan|kelan|when$)/ },
      { pattern: /\b(ilang araw|(how (many days|long)|days( left)?) (until|till?|before|to))\b.*\b(pay|paid|paycheck|salary|[a-z]*(sweldo|sahod))\b/ },
    ],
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
    line: "What survives of your salary after deductions",
    command: "capitalism",
    aliases: ["tax", "taxes", "payslip", "sweldo", "salary", "sahod"],
    page: true,
    wide: true,
    intents: [
      {
        pattern:
          /\b(take ?home( pay)?|net pay|salary (after tax|calculator|computation|breakdown)|after tax|withholding|tax|taxes|deductions?|kaltas|payslip|gross to net|minimum wage|survives? (tax|taxes|deductions)|13th month|thirteenth month|sss|philhealth|pag ?ibig|buwis|purchasing power|inflation|cost of living|can i afford|capitalism)\b/,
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
    line: "Your pay against published statistics",
    command: "underpaid",
    aliases: ["salary", "sweldo", "sahod"],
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
          /\b(underpaid|underpaying|overpaid|is my (pay|salary) fair|(paid|earning|making) (enough|fairly|less|too little)|fair (pay|salary)|salary (benchmark|comparison|range)s?|market (rate|value|salary)|(average|median) (salary|pay)|pay (gap|benchmark)|(ask|asking) for a raise|deserve a raise|how much should i (earn|make|be (paid|earning|making))|people like me (earn|make|get paid))\b/,
        args: jobAndPay,
      },
      // what a job makes, whoever's asking: "what do nurses make", "how much are teachers paid in japan"
      {
        pattern: new RegExp(`\\b(?:how much (?:do|does|should|would|could|can|are|is)|what (?:do|does|should|would|can)) (?:a |an |the )?(?!${NOBODY}\\b)[a-z ]+ ${PAID}\\b`),
        args: jobAndPay,
      },
      { pattern: new RegExp(`\\b(?:how much|what) (?:would|could|can|should) i ${PAID} in\\b`), args: jobAndPay },
      { pattern: /\b(?:salary|salaries|wages?) (?:of|for) (?:an? |the )?(?!my\b|me\b|i\b)[a-z]+/, args: jobAndPay },
      { pattern: /\b(?:sahod|sweldo) ng (?!akin\b|ako\b)[a-z]+/, args: jobAndPay },
      // a job and its pay, without a question around them: "software engineer salary philippines", "is 30k good for a nurse"
      { pattern: new RegExp(`\\b${JOB}\\b.*\\b(?:salary|salaries|sweldo|sahod|wages?|pay)\\b`), args: jobAndPay },
      { pattern: new RegExp(`\\b(?:pay|good|enough|fair|low|decent) for (?:an? |the )?(?:[a-z]+ ){0,3}${JOB}\\b`), args: jobAndPay },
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
      {
        // "3pm manila to london", "2am in cebu to dubai"
        pattern: /\b(\d{1,2}(:\d\d)? ?(am|pm)|\d{1,2}:\d\d|noon|midnight) (in )?(?!(to|in|and|on|or|the)\b)[a-z]+( [a-z]+)? (to|in) [a-z]{3,}/,
        args: placesIn,
      },
      { pattern: /\b(meeting time|schedule a meeting|find a time|time for a (call|meeting)|meetings? (across|between|at|with))\b/, args: (text) => ["meeting", ...placesIn(text)] },
      {
        pattern: /\b(time ?zones?|what time is it in|time difference|meanwhile|day and night|where is it (day|night|morning))\b|(^|\b(whats the|what is the|current|local) )time (in|at) [a-z]{3,}|\b(world clock|what time is it|anong oras)\b|\bconvert\b.*\b(time|\d{1,2}(:\d\d)? ?(am|pm)|noon|midnight)\b/,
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
    line: "Remember what you did before someone asks",
    command: "dsm",
    page: true,
    plain: true,
    wide: true,
    args: () => [
      { value: "standup", hint: "the morning briefing, already written" },
      { value: "archive", hint: "every working day on record" },
    ],
    intents: [
      { pattern: /\bwhat did i (do|work on) (yesterday|on friday|last week)\b|\bstand ?ups?\b(?! comed)/, args: () => ["standup"] },
      { pattern: /\b(journal|work ?log|proof of employment)\b/ },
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
    intents: [{ pattern: /\b(format|validate|pretty ?print|beautify|minify|fix|repair|explore|inspect|parse|check|lint|compare|diff) (my |this |these |some |a |two )?json\b|\bjson (formatter|validator|viewer|diff|lint(er)?|parser|checker|editor|compare|comparison|minifier|beautifier)\b/ }],
    cooking: ["Investigating crimes against indentation."],
    seo: {
      title: "JSON Formatter, Validator and Diff",
      description: "Format, validate, repair, explore and compare JSON in your browser, with every number kept exactly as written. Your payload never leaves the tab.",
    },
    ...view("json/View"),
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
    intents: [
      { pattern: /\b(rubber duck|(have|found|got) a bug|(help me |need to )?debug(ging)?|stuck on a bug|why (is|does|wont|isnt|doesnt) (my|this) code|my code (is|does|wont|isnt|doesnt)|works on my machine|think (it|this) through|talk (it|this) through|talk to (a|the) duck)\b/ },
      { pattern: /\b(im|i am|were|feeling) stuck\b|^stuck$/, args: () => ["stuck"] },
    ],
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
    line: "Greeting cards: feelings, delivered as a link",
    command: "greet",
    aliases: ["greeting", "greetings", "greeting-card", "card"],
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
        pattern: /\b(greetings?|greet|congratulate|e ?card|(birthday|bday|christmas|xmas|new year|anniversary|farewell|get well|graduation|valentines?|thank you|congratulations?|good luck) (card|note|message|wish(es)?)|happy birthday|^(a )?card (for|to)|(make|send|write|create|need) (me |him |her |them |someone |somebody |a friend |my [a-z]+ )?(a |an )?(card|message for))\b/,
        args: (text, raw) => {
          const map: [RegExp, string][] = [
            [/\b(birthday|bday|kaarawan)\b/, "birthday"],
            [/\b(christmas|xmas|pasko)\b/, "christmas"],
            [/\bnew year\b/, "new-year"],
            [/\b(congrat|graduation)/, "congratulations"],
            [/\bthank/, "thank-you"],
            [/\banniversary\b/, "anniversary"],
            [/\b(farewell|goodbye|leaving)\b/, "farewell"],
            [/\b(get well|sick)\b/, "get-well"],
            [/\bgood luck\b/, "good-luck"],
          ];
          const args = map.filter(([p]) => p.test(text)).slice(0, 1).map(([, occasion]) => occasion);
          const name = nameIn(raw);
          if (name) args.push("--to", name);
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
      { pattern: /\broll (a |the |some )?(dice|die|d\d+)\b/, args: (text) => ["dice", ...(/\bd\d+\b/.exec(text) ?? [])] },
      { pattern: /\b(flip a coin|coin flip|heads or tails)\b/, args: () => ["coin"] },
      { pattern: /\b(random teams?|split .*\binto (\w+ )?(teams|groups)|make teams)\b/, args: () => ["teams"] },
      { pattern: /\b(who goes first|random order|shuffle (the|a|this) list)\b/, args: () => ["order"] },
      // the question itself comes along; the machine still needs to hear the options
      { pattern: /\b(where|what) (should|shall|do|are) (we|i) (going to |gonna )?(eat|eating|have for (lunch|dinner|breakfast))\b/, args: (text) => [text] },
      { pattern: /\b(pick (one |someone )?for me|random (pick|picker|choice|winner|person|name)|(pick|choose|draw) (a |one )?(random|winner)|(choose|decide) (one )?for me|help me (decide|choose|pick)|cant (decide|choose)|yes or no|raffle|spin (a|the) wheel)\b/ },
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
    line: "Emergency numbers for the Philippines",
    command: "sos",
    // what someone in a hurry might type first; urgent.ts then picks the situation
    aliases: ["emergency", "911", "hotline", "hotlines", "ambulance", "fire", "police"],
    page: true,
    wide: true,
    plain: true,
    args: () => SOS_ARGS,
    // no intents: its words are urgent.ts, which the terminal checks before anything else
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
    intents: [
      {
        pattern:
          /\b(privacy|private|cookies|tracking|telemetry|(my|user|personal) (data|information)|(delete|clear|erase|wipe|forget) (my |the |all |this |your )*(data|history|storage|everything|me)|(do|are|what do|what are) you (store|storing|track|tracking|keep|keeping|save|saving|collect|collecting|log|logging|spy|spying))\b/,
      },
    ],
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
    intents: [{ pattern: /\b(touch(ing)? (some |the |real )?grass|(go|going) outside)\b/ }],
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

