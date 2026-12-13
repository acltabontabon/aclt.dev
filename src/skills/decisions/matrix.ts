/**
 * A weighted decision matrix and the questions worth asking of it: who leads,
 * by how much, and which single weight would have to change to flip that.
 * Pure functions; the view only draws them.
 */

export interface Option {
  id: string;
  name: string;
}

export interface Criterion {
  id: string;
  name: string;
  /** 1..5 */
  weight: number;
}

/** Keyed by `${optionId}:${criterionId}`, 0..10. A missing score counts as 0. */
export type Scores = Record<string, number>;

export const WEIGHT = { min: 1, max: 5 } as const;
export const SCORE = { min: 0, max: 10 } as const;
export const LIMITS = { options: 6, criteria: 8, name: 60 } as const;

export const key = (optionId: string, criterionId: string) => `${optionId}:${criterionId}`;

export function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, Math.round(value)));
}

export interface Total {
  option: Option;
  total: number;
  /** Highest possible total with these weights. */
  max: number;
  /** One term per criterion: weight × score. */
  terms: { criterion: Criterion; weight: number; score: number; product: number }[];
}

export function totals(options: readonly Option[], criteria: readonly Criterion[], scores: Scores): Total[] {
  const max = criteria.reduce((sum, c) => sum + c.weight * SCORE.max, 0);
  return options.map((option) => {
    const terms = criteria.map((criterion) => {
      const score = scores[key(option.id, criterion.id)] ?? 0;
      return { criterion, weight: criterion.weight, score, product: criterion.weight * score };
    });
    return { option, total: terms.reduce((sum, t) => sum + t.product, 0), max, terms };
  });
}

/** Highest first; equal totals keep the order they were entered in. */
export function ranked(list: readonly Total[]): Total[] {
  return list
    .map((t, i) => [t, i] as const)
    .sort((a, b) => b[0].total - a[0].total || a[1] - b[1])
    .map(([t]) => t);
}

export interface Outcome {
  ranking: Total[];
  /** Undefined when the top two are tied. */
  winner?: Total;
  runnerUp?: Total;
  /** Points between first and second. */
  margin: number;
  /** The margin as a share of the maximum possible total, 0..1. */
  share: number;
  tied: Total[];
}

export function outcome(options: readonly Option[], criteria: readonly Criterion[], scores: Scores): Outcome {
  const ranking = ranked(totals(options, criteria, scores));
  const [first, second] = ranking;
  if (!first) return { ranking, margin: 0, share: 0, tied: [] };
  const tied = ranking.filter((t) => t.total === first.total);
  const margin = second ? first.total - second.total : first.total;
  return {
    ranking,
    winner: tied.length > 1 ? undefined : first,
    runnerUp: second,
    margin,
    share: first.max > 0 ? margin / first.max : 0,
    tied: tied.length > 1 ? tied : [],
  };
}

/** Leader's id, or null for a tie (or nothing to rank). */
function leader(options: readonly Option[], criteria: readonly Criterion[], scores: Scores): string | null {
  return outcome(options, criteria, scores).winner?.option.id ?? null;
}

export interface Flip {
  criterion: Criterion;
  from: number;
  to: number;
  /** Who leads after the change; null means it becomes a tie. */
  leader: Option | null;
}

/**
 * Every single-weight change (within 1..5) that changes who leads, smallest
 * change first. Empty means the result is robust to any one weight.
 */
export function flips(options: readonly Option[], criteria: readonly Criterion[], scores: Scores): Flip[] {
  const base = leader(options, criteria, scores);
  const found: (Flip & { order: number })[] = [];
  criteria.forEach((criterion, index) => {
    for (let w = WEIGHT.min; w <= WEIGHT.max; w++) {
      if (w === criterion.weight) continue;
      const changed = criteria.map((c) => (c.id === criterion.id ? { ...c, weight: w } : c));
      const now = leader(options, changed, scores);
      if (now !== base) {
        found.push({ criterion, from: criterion.weight, to: w, leader: options.find((o) => o.id === now) ?? null, order: index });
      }
    }
  });
  return found
    .sort((a, b) => Math.abs(a.to - a.from) - Math.abs(b.to - b.from) || a.order - b.order || a.to - b.to)
    .map((f) => ({ criterion: f.criterion, from: f.from, to: f.to, leader: f.leader }));
}

/** The arithmetic, written out: "5×7 + 3×4 = 47". */
export function working(total: Total): string {
  if (total.terms.length === 0) return "0";
  return `${total.terms.map((t) => `${t.weight}×${t.score}`).join(" + ")} = ${total.total}`;
}

/** "Postgres vs DynamoDB vs a spreadsheet" → three names. Commas and "or" work too. */
export function parseOptions(text: string | undefined): string[] {
  if (!text) return [];
  const trimmed = text.trim();
  if (!trimmed) return [];
  let parts = trimmed.split(/\s+(?:vs\.?|versus)\s+/i);
  if (parts.length < 2) parts = trimmed.split(/\s*[,;]\s*|\s+or\s+/i);
  return parts
    .map((p) => p.trim().replace(/\s+/g, " ").slice(0, LIMITS.name))
    .filter(Boolean)
    .slice(0, LIMITS.options);
}

/** Table-safe text for the Markdown export. */
export function cell(text: string): string {
  return text.replace(/\s+/g, " ").replace(/\|/g, "\\|").trim() || "—";
}

export interface DecisionRecord {
  title: string;
  date: string;
  context: string;
  consequences: string;
  options: readonly Option[];
  criteria: readonly Criterion[];
  scores: Scores;
}

/** A small Architecture Decision Record in Markdown. */
export function adr(r: DecisionRecord): string {
  const result = outcome(r.options, r.criteria, r.scores);
  const sensitivity = flips(r.options, r.criteria, r.scores);
  const name = (o: Option) => o.name.trim() || "Unnamed option";
  const lines: string[] = [];
  lines.push(`# ADR: ${r.title.trim().replace(/\s+/g, " ") || "Untitled decision"}`, "");
  lines.push(`- Date: ${r.date}`, "- Status: Proposed", "");
  lines.push("## Context", "", r.context.trim() || "_Not written yet._", "");
  lines.push("## Options considered", "", ...r.options.map((o) => `- ${name(o)}`), "");
  lines.push("## Evaluation", "");
  lines.push(`Scores are 0–10; weights are 1–5. Each total is the sum of weight × score.`, "");
  lines.push(`| Criterion | Weight | ${r.options.map((o) => cell(name(o))).join(" | ")} |`);
  lines.push(`| --- | ---: | ${r.options.map(() => "---:").join(" | ")} |`);
  for (const c of r.criteria) {
    lines.push(`| ${cell(c.name)} | ${c.weight} | ${r.options.map((o) => r.scores[key(o.id, c.id)] ?? 0).join(" | ")} |`);
  }
  const all = totals(r.options, r.criteria, r.scores);
  lines.push(`| **Weighted total** | | ${all.map((t) => `**${t.total}** / ${t.max}`).join(" | ")} |`, "");
  lines.push("## Decision", "");
  if (result.winner) {
    const lead = result.runnerUp
      ? `, ahead of ${name(result.runnerUp.option)} by ${result.margin} points (${Math.round(result.share * 100)}% of the maximum)`
      : "";
    lines.push(`${name(result.winner.option)} scored highest: ${result.winner.total} of ${result.winner.max}${lead}.`);
  } else if (result.tied.length > 1) {
    lines.push(`No winner: ${result.tied.map((t) => name(t.option)).join(", ")} are tied at ${result.tied[0].total}. The decision needs a criterion the matrix doesn't have yet.`);
  } else {
    lines.push("Nothing to decide between yet.");
  }
  lines.push("");
  if (sensitivity.length === 0) {
    lines.push("Sensitivity: no single weight change (1–5) changes the result.");
  } else {
    const f = sensitivity[0];
    lines.push(
      `Sensitivity: changing the weight of "${f.criterion.name.trim() || "unnamed criterion"}" from ${f.from} to ${f.to} ${f.leader ? `makes ${name(f.leader)} the leader` : "makes it a tie"}.`,
    );
  }
  lines.push("", "## Consequences", "", r.consequences.trim() || "_Not written yet._", "");
  lines.push("---", "", "_A weighted score records a judgment. It does not replace one._", "");
  return lines.join("\n");
}
