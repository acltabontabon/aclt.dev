import { describe, expect, it } from "vitest";
import { adr, cell, flips, key, outcome, parseOptions, totals, working, type Criterion, type Option, type Scores } from "./matrix";

const A: Option = { id: "a", name: "Postgres" };
const B: Option = { id: "b", name: "DynamoDB" };
const C: Option = { id: "c", name: "A spreadsheet" };

const fit: Criterion = { id: "fit", name: "Fit", weight: 5 };
const cost: Criterion = { id: "cost", name: "Cost", weight: 2 };

function scores(table: Record<string, Record<string, number>>): Scores {
  const out: Scores = {};
  for (const [o, row] of Object.entries(table)) for (const [c, v] of Object.entries(row)) out[key(o, c)] = v;
  return out;
}

describe("totals and outcome", () => {
  it("adds weight × score and knows the maximum", () => {
    const s = scores({ a: { fit: 8, cost: 3 }, b: { fit: 5, cost: 9 } });
    const [a, b] = totals([A, B], [fit, cost], s);
    expect(a.total).toBe(5 * 8 + 2 * 3);
    expect(b.total).toBe(5 * 5 + 2 * 9);
    expect(a.max).toBe(70);
    expect(working(a)).toBe("5×8 + 2×3 = 46");
  });

  it("finds the winner and the margin", () => {
    const s = scores({ a: { fit: 8, cost: 3 }, b: { fit: 5, cost: 9 } });
    const r = outcome([A, B], [fit, cost], s);
    expect(r.winner?.option.id).toBe("a");
    expect(r.runnerUp?.option.id).toBe("b");
    expect(r.margin).toBe(3);
    expect(r.share).toBeCloseTo(3 / 70);
  });

  it("calls a tie a tie", () => {
    const s = scores({ a: { fit: 5, cost: 5 }, b: { fit: 5, cost: 5 } });
    const r = outcome([A, B], [fit, cost], s);
    expect(r.winner).toBeUndefined();
    expect(r.tied.map((t) => t.option.id)).toEqual(["a", "b"]);
    expect(r.margin).toBe(0);
  });

  it("treats missing scores as zero", () => {
    const r = outcome([A, B], [fit], scores({ a: { fit: 1 } }));
    expect(r.winner?.option.id).toBe("a");
  });
});

describe("flips", () => {
  it("finds the smallest weight change that changes the leader", () => {
    // a wins on fit, b wins on cost; a leads 46 to 43
    const s = scores({ a: { fit: 8, cost: 3 }, b: { fit: 5, cost: 9 } });
    const found = flips([A, B], [fit, cost], s);
    expect(found.length).toBeGreaterThan(0);
    const first = found[0];
    // cost 2 → 3: a = 49, b = 52, so b leads. fit 5 → 4: a = 38, b = 38, a tie. Both are one step.
    expect(Math.abs(first.to - first.from)).toBe(1);
    expect(found.some((f) => f.criterion.id === "cost" && f.to === 3 && f.leader?.id === "b")).toBe(true);
    expect(found.some((f) => f.criterion.id === "fit" && f.to === 4 && f.leader === null)).toBe(true);
  });

  it("is empty when one option wins on everything", () => {
    const s = scores({ a: { fit: 9, cost: 9 }, b: { fit: 2, cost: 1 }, c: { fit: 0, cost: 0 } });
    expect(flips([A, B, C], [fit, cost], s)).toEqual([]);
  });

  it("reports breaking a tie as a flip", () => {
    const s = scores({ a: { fit: 6, cost: 4 }, b: { fit: 4, cost: 9 } });
    // fit 5, cost 2: a = 38, b = 38 → tie
    const found = flips([A, B], [fit, cost], s);
    expect(outcome([A, B], [fit, cost], s).winner).toBeUndefined();
    expect(found[0].leader).not.toBeNull();
  });
});

describe("parseOptions", () => {
  it("reads 'a vs b vs c'", () => {
    expect(parseOptions("Postgres vs DynamoDB vs a spreadsheet")).toEqual(["Postgres", "DynamoDB", "a spreadsheet"]);
    expect(parseOptions("React versus Vue")).toEqual(["React", "Vue"]);
    expect(parseOptions("monolith vs. microservices")).toEqual(["monolith", "microservices"]);
  });

  it("falls back to commas and 'or'", () => {
    expect(parseOptions("Kafka, SQS, a cron job")).toEqual(["Kafka", "SQS", "a cron job"]);
    expect(parseOptions("rewrite or refactor")).toEqual(["rewrite", "refactor"]);
  });

  it("ignores emptiness and caps the count", () => {
    expect(parseOptions(undefined)).toEqual([]);
    expect(parseOptions("   ")).toEqual([]);
    expect(parseOptions("a vs b vs c vs d vs e vs f vs g vs h")).toHaveLength(6);
  });
});

describe("adr", () => {
  it("writes a record with the table, decision and sensitivity", () => {
    const s = scores({ a: { fit: 8, cost: 3 }, b: { fit: 5, cost: 9 } });
    const text = adr({ title: "Pick a | database", date: "2026-12-13", context: "", consequences: "We migrate.", options: [A, B], criteria: [fit, cost], scores: s });
    expect(text).toContain("# ADR: Pick a | database");
    expect(text).toContain("| Criterion | Weight | Postgres | DynamoDB |");
    expect(text).toContain("| Fit | 5 | 8 | 5 |");
    expect(text).toContain("**46** / 70");
    expect(text).toContain("Postgres scored highest: 46 of 70, ahead of DynamoDB by 3 points");
    expect(text).toContain("Sensitivity:");
    expect(text).toContain("We migrate.");
    expect(text).toContain("does not replace one");
  });

  it("escapes pipes inside table cells", () => {
    expect(cell("a | b\nc")).toBe("a \\| b c");
    expect(cell("  ")).toBe("—");
  });
});
