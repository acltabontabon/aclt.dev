import type { Occupation } from "./occupations";

/**
 * Finding an occupation by what people call it. Every word typed must start
 * a word of the name or of one alias; the name beats an alias, a whole
 * phrase beats scattered words. A match through a narrower name ("senior
 * software engineer", "devops engineer") is returned with that name, so the
 * page can say it was found under a broader occupation rather than pretend.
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
    .replace(/[^a-z0-9+#]+/g, " ")
    .trim();

function scoreOf(query: string, words: string[], text: string): number {
  const t = norm(text);
  if (t === query) return 100;
  if (t.startsWith(query)) return 80;
  const parts = t.split(" ");
  if (!words.every((w) => parts.some((p) => p.startsWith(w)))) return 0;
  return t.includes(query) ? 60 : 40;
}

export function search(list: readonly Occupation[], text: string): Found[] {
  const query = norm(text);
  if (!query) return list.map((occupation) => ({ occupation, approximate: false, score: 0 }));
  const words = query.split(" ");
  const out: Found[] = [];
  for (const occupation of list) {
    const names: [string, string | undefined, boolean, number][] = [
      [occupation.name, undefined, false, 5],
      ...occupation.aliases.map((a): [string, string, boolean, number] => [a, a, false, 0]),
      ...(occupation.approximate ?? []).map((a): [string, string, boolean, number] => [a, a, true, -1]),
    ];
    const best = names
      .map(([name, via, approximate, bonus]) => ({ s: scoreOf(query, words, name), via, approximate, bonus }))
      .filter((x) => x.s > 0)
      .sort((a, b) => b.s + b.bonus - (a.s + a.bonus))[0];
    if (best) out.push({ occupation, via: best.via, approximate: best.approximate, score: best.s + best.bonus });
  }
  return out.sort((a, b) => b.score - a.score || a.occupation.name.localeCompare(b.occupation.name));
}
