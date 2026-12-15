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
 * matches are one-letter slips forgiven ("acountant").
 */

export interface Found {
  occupation: Occupation;
  /** The alias it was found by, when not its own name. */
  via?: string;
  /** Found through a name the data doesn't distinguish (seniority, a specialisation). */
  approximate: boolean;
  score: number;
}

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\.net\b/g, "dotnet")
    .replace(/[^a-z0-9+#]+/g, " ")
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

function expand(query: string): string {
  return query
    .split(" ")
    .map((w) => SHORT[w] ?? w)
    .join(" ");
}

function scoreOf(query: string, words: string[], text: string): number {
  const t = norm(text);
  if (t === query) return 100;
  if (t.startsWith(query)) return 80;
  const parts = t.split(" ");
  if (!words.every((w) => parts.some((p) => p.startsWith(w)))) return 0;
  return t.includes(query) ? 60 : 40;
}

/** At most one letter added, dropped, changed or swapped (two for long words). */
function near(a: string, b: string): boolean {
  if (a === b) return true;
  const allow = a.length >= 8 ? 2 : a.length >= 4 ? 1 : 0;
  if (!allow || Math.abs(a.length - b.length) > allow) return false;
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  return d[a.length][b.length] <= allow;
}

function fuzzy(words: string[], text: string): number {
  const parts = norm(text).split(" ");
  return words.every((w) => parts.some((p) => p.startsWith(w) || near(w, p) || (p.length > w.length && near(w, p.slice(0, w.length))))) ? 20 : 0;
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

const sorted = (list: Found[]) => list.sort((a, b) => b.score - a.score || a.occupation.name.localeCompare(b.occupation.name));

export function search(list: readonly Occupation[], text: string): Found[] {
  const typed = norm(text);
  if (!typed) return list.map((occupation) => ({ occupation, approximate: false, score: 0 }));
  const query = expand(typed);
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
  if (byId.size) return sorted([...byId.values()]);
  return sorted(find(list, query, true).map((f) => ({ ...f, via: f.via ?? undefined })));
}
