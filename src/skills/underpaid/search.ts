import type { Occupation } from "./occupations";

/**
 * Finding an occupation by what people call it. Every word typed must start
 * a word of the name or of one alias; the name beats an alias, a whole
 * phrase beats scattered words. Common abbreviations are spelled out first
 * ("sr dev" is "senior developer"). A narrower name ("senior software
 * engineer", "devops engineer") finds the broader occupation and is returned
 * with that name, so the page can say so rather than pretend; so does a
 * seniority word in front of any occupation ("senior accountant"), and a
 * technology in front of "developer" ("java developer"). Only when nothing
 * matches are one-letter slips forgiven ("acountant"), and those are guesses:
 * `settle` offers them as a question, because a writer is not a waiter.
 */

export interface Found {
  occupation: Occupation;
  /** The alias it was found by, when not its own name. */
  via?: string;
  /** Found through a name the data doesn't distinguish (seniority, a specialisation). */
  approximate: boolean;
  /** Found only by forgiving a slip: something to ask about, never to assume. */
  guess?: boolean;
  score: number;
}

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\.net\b/g, "dotnet")
    .replace(/[^a-z0-9+#]+/g, " ")
    .replace(/\b(front|back) end\b/g, "$1end")
    .replace(/\bfullstack\b/g, "full stack")
    .trim();

/** Short forms people type, spelled out. */
const SHORT: Record<string, string> = {
  sr: "senior",
  snr: "senior",
  jr: "junior",
  jnr: "junior",
  eng: "engineer",
  engr: "engineer",
  dev: "developer",
  devs: "developer",
  mgr: "manager",
  mngr: "manager",
  asst: "assistant",
  sw: "software",
  swe: "software engineer",
  sde: "software engineer",
};

/** Words that say how senior, not what the job is. */
const SENIORITY = new Set(["senior", "junior", "lead", "principal", "staff", "mid", "midlevel", "intermediate", "entry", "level", "associate", "trainee", "intern", "graduate", "head", "chief", "i", "ii", "iii", "iv"]);

/** Technologies people put before "developer" or "engineer". */
const TECH = new Set([
  "java", "python", "javascript", "js", "typescript", "ts", "node", "nodejs", "react", "angular", "vue", "dotnet", "c#", "c++", "php", "ruby", "rails", "go", "golang",
  "rust", "kotlin", "swift", "ios", "android", "flutter", "salesforce", "sap", "abap", "cobol", "mainframe", "embedded", "game", "unity", "scala", "laravel", "django",
  "spring", "net", "aws", "azure",
]);

/** One of them: "nurses" is asking about a nurse. */
function singular(word: string): string {
  if (word.length < 4 || /(ss|us|is)$/.test(word)) return word;
  if (/ies$/.test(word)) return `${word.slice(0, -3)}y`;
  if (/(sh|ch|x|ss)es$/.test(word)) return word.slice(0, -2);
  return word.replace(/s$/, "");
}

function expand(query: string): string {
  return query
    .split(" ")
    .map((w) => SHORT[w] ?? w)
    .join(" ");
}

function scoreOf(query: string, words: string[], text: string): number {
  const t = norm(text);
  if (t === query) return 100;
  const parts = t.split(" ");
  // half a word is a weaker match than a whole one: "engineer" is a civil engineer before it's an engineering manager
  const half = words.every((w) => parts.includes(w)) ? 0 : 30;
  if (t.startsWith(query)) return 80 - half;
  if (!words.every((w) => parts.some((p) => p.startsWith(w)))) return 0;
  return (t.includes(query) ? 60 : 40) - half;
}

/** How many letters were added, dropped, changed or swapped: at most one (two for long words), else Infinity. */
function slips(a: string, b: string): number {
  if (a === b) return 0;
  const allow = a.length >= 8 ? 2 : a.length >= 4 ? 1 : 0;
  if (!allow || Math.abs(a.length - b.length) > allow) return Infinity;
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  const n = d[a.length][b.length];
  return n <= allow ? n : Infinity;
}

function fuzzy(words: string[], text: string): number {
  const parts = norm(text).split(" ");
  // the start of a longer word forgives a slip only once there's enough of it to go by: "actor" isn't half an attorney
  const worst = Math.max(...words.map((w) => Math.min(...parts.map((p) => (p.startsWith(w) ? 0 : Math.min(slips(w, p), w.length >= 6 && p.length > w.length ? slips(w, p.slice(0, w.length)) : Infinity))))));
  return worst === Infinity ? 0 : 30 - 10 * worst;
}

function find(list: readonly Occupation[], query: string, loose: boolean): Found[] {
  const words = query.split(" ");
  const out: Found[] = [];
  for (const occupation of list) {
    const names: [string, string | undefined, boolean, number][] = [
      [occupation.name, undefined, false, 5],
      ...occupation.aliases.map((a): [string, string, boolean, number] => [a, a, false, 0]),
      ...(occupation.approximate ?? []).map((a): [string, string, boolean, number] => [a, a, true, -1]),
    ];
    const best = names
      .map(([name, via, approximate, bonus]) => ({ s: loose ? fuzzy(words, name) : scoreOf(query, words, name), via, approximate, bonus }))
      .filter((x) => x.s > 0)
      .sort((a, b) => b.s + b.bonus - (a.s + a.bonus))[0];
    if (best) out.push({ occupation, via: best.via, approximate: best.approximate, score: best.s + best.bonus });
  }
  return out;
}

/** Best first; equally good ones in the catalogue's own order. */
const sorted = (list: Found[], order: readonly Occupation[]) => list.sort((a, b) => b.score - a.score || order.indexOf(a.occupation) - order.indexOf(b.occupation));

export function search(list: readonly Occupation[], text: string): Found[] {
  const typed = norm(text);
  if (!typed) return list.map((occupation) => ({ occupation, approximate: false, score: 0 }));
  const found = matches(list, expand(typed), text);
  if (found.length) return found;
  const one = expand(typed.split(" ").map(singular).join(" "));
  const single = one === expand(typed) ? [] : matches(list, one, text);
  if (single.length) return single;
  return sorted(find(list, expand(typed), true).map((f) => ({ ...f, guess: true })), list);
}

/** Everything whose words really start with what was typed, best first. */
function matches(list: readonly Occupation[], query: string, text: string): Found[] {
  const direct = find(list, query, false);
  const words = query.split(" ");
  // "senior accountant": the occupation without the seniority, said as approximate
  const core = words.filter((w) => !SENIORITY.has(w));
  // "java developer": a developer, by what they write it in
  const tech = core.filter((w) => !TECH.has(w));
  const variants: string[] = [];
  if (core.length && core.length < words.length) variants.push(core.join(" "));
  if (tech.length && tech.length < core.length && /^(developer|engineer|programmer|software)/.test(tech[0])) variants.push(tech.join(" "));
  const byId = new Map(direct.map((f) => [f.occupation.id, f]));
  for (const v of variants) {
    const seniority = core.length < words.length;
    for (const f of find(list, v, false)) {
      const old = byId.get(f.occupation.id);
      const found: Found = {
        ...f,
        via: text.trim().toLowerCase(),
        approximate: seniority || f.approximate,
        score: f.score - 8,
      };
      if (!old || old.score < found.score) byId.set(f.occupation.id, found);
    }
  }
  return sorted([...byId.values()], list);
}

/** A name in full, give or take the seniority around it. */
const CLEAR = 90;
/** Matches this close to the best one are as likely to be what was meant. */
const AS_GOOD = 12;
/** The most to ask about at once. */
const CHOICES = 8;

/**
 * The one occupation some words clearly mean, or the few they could: "nurse"
 * is a nurse, "engineer" is a question, and so is any guess at a slip.
 */
export function settle(list: readonly Occupation[], text: string): { found: Found | null; could: Found[] } {
  const all = search(list, text);
  const top = all[0];
  if (!top) return { found: null, could: [] };
  const close = all.filter((f) => top.score - f.score < (top.guess ? 8 : AS_GOOD));
  if (!top.guess && (top.score >= CLEAR || close.length === 1)) return { found: top, could: [] };
  return { found: null, could: close.slice(0, CHOICES) };
}
