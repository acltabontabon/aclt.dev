import { describe, expect, it } from "vitest";
import { draw, permutation, randomInt, ready, sample, sizeRange, teams, type Fill } from "./draw";

/** A source that returns the given values in order. */
function scripted(values: number[]): Fill & { used: number } {
  const fill = ((buffer: Uint32Array) => {
    if (fill.used >= values.length) throw new Error("script ran out");
    buffer[0] = values[fill.used++];
  }) as Fill & { used: number };
  fill.used = 0;
  return fill;
}

/** Pearson's chi-square statistic against a uniform expectation. */
function chi(counts: number[]): number {
  const total = counts.reduce((a, b) => a + b, 0);
  const expected = total / counts.length;
  return counts.reduce((sum, c) => sum + (c - expected) ** 2 / expected, 0);
}

describe("randomInt", () => {
  it("stays in range with the real source", () => {
    for (const n of [1, 2, 3, 7, 20, 100]) {
      for (let i = 0; i < 300; i++) {
        const v = randomInt(n);
        expect(Number.isInteger(v) && v >= 0 && v < n).toBe(true);
      }
    }
  });

  it("rejects values in the biased tail instead of folding them", () => {
    // 2^32 % 3 === 1, so 2^32 - 1 is the one value that would favour 0
    const fill = scripted([2 ** 32 - 1, 2 ** 32 - 1, 5]);
    expect(randomInt(3, fill)).toBe(2);
    expect(fill.used).toBe(3);
  });

  it("never draws for n = 1, and gives up on a broken source", () => {
    expect(randomInt(1, scripted([]))).toBe(0);
    expect(() => randomInt(3, (b) => void (b[0] = 2 ** 32 - 1))).toThrow();
    expect(() => randomInt(0)).toThrow(RangeError);
    expect(() => randomInt(2.5)).toThrow(RangeError);
  });

  it("gives every candidate the same chance (chi-square, 6 candidates)", () => {
    const counts = Array(6).fill(0);
    for (let i = 0; i < 60000; i++) counts[randomInt(6)]++;
    // 5 degrees of freedom: 20.5 is p ≈ 0.001
    expect(chi(counts)).toBeLessThan(20.5);
  });
});

describe("permutation", () => {
  it("is a permutation", () => {
    for (const n of [0, 1, 2, 5, 40]) expect(permutation(n).sort((a, b) => a - b)).toEqual(Array.from({ length: n }, (_, i) => i));
  });

  it("makes all 6 orders of 3 equally likely", () => {
    const counts = new Map<string, number>();
    for (let i = 0; i < 36000; i++) {
      const key = permutation(3).join("");
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    expect(counts.size).toBe(6);
    expect(chi([...counts.values()])).toBeLessThan(20.5);
  });

  it("puts every candidate first equally often", () => {
    const counts = Array(5).fill(0);
    for (let i = 0; i < 30000; i++) counts[permutation(5)[0]]++;
    // 4 degrees of freedom: 18.5 is p ≈ 0.001
    expect(chi(counts)).toBeLessThan(18.5);
  });
});

describe("sample", () => {
  it("draws without replacement", () => {
    for (let i = 0; i < 200; i++) {
      const picked = sample(7, 4);
      expect(picked).toHaveLength(4);
      expect(new Set(picked).size).toBe(4);
      expect(picked.every((p) => p >= 0 && p < 7)).toBe(true);
    }
    expect(sample(3, 10)).toHaveLength(3);
    expect(sample(3, 0)).toEqual([]);
  });

  it("gives everyone the same chance of a seat", () => {
    const counts = Array(6).fill(0);
    for (let i = 0; i < 30000; i++) for (const p of sample(6, 2)) counts[p]++;
    expect(chi(counts)).toBeLessThan(20.5);
  });
});

describe("teams", () => {
  it("deals everyone once, sizes within one of each other", () => {
    for (const [n, k] of [
      [7, 2],
      [7, 3],
      [10, 4],
      [3, 3],
      [5, 9],
    ]) {
      const t = teams(n, k);
      expect(t).toHaveLength(Math.min(n, k));
      expect(t.flat().sort((a, b) => a - b)).toEqual(Array.from({ length: n }, (_, i) => i));
      const sizes = t.map((team) => team.length);
      expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThanOrEqual(1);
    }
  });

  it("is as likely to put any two people together as any other two", () => {
    // 4 people, 2 teams: each of the 3 pairings with person 0 is equally likely
    const counts = [0, 0, 0];
    for (let i = 0; i < 30000; i++) {
      const team = teams(4, 2).find((t) => t.includes(0))!;
      counts[team.find((p) => p !== 0)! - 1]++;
    }
    expect(chi(counts)).toBeLessThan(13.8);
  });
});

describe("draw", () => {
  it("picks one from two or more, and answers yes or no with fewer", () => {
    expect(draw({ mode: "one", count: 3, size: 1 }, scripted([4])).kind).toBe("one");
    expect(draw({ mode: "one", count: 3, size: 1 }, scripted([4]))).toEqual({ kind: "one", index: 1 });
    expect(draw({ mode: "one", count: 1, size: 1 }, scripted([0]))).toEqual({ kind: "exec", yes: true });
    expect(draw({ mode: "one", count: 0, size: 1 }, scripted([1]))).toEqual({ kind: "exec", yes: false });
  });

  it("follows the mode", () => {
    expect(draw({ mode: "council", count: 5, size: 3 })).toMatchObject({ kind: "council" });
    expect((draw({ mode: "council", count: 5, size: 3 }) as { indices: number[] }).indices).toHaveLength(3);
    expect((draw({ mode: "order", count: 5, size: 1 }) as { order: number[] }).order).toHaveLength(5);
    expect((draw({ mode: "teams", count: 5, size: 2 }) as { teams: number[][] }).teams).toHaveLength(2);
  });
});

describe("ready", () => {
  it("knows what each mode needs", () => {
    expect(ready({ mode: "one", count: 0, size: 1 }, "").ok).toBe(false);
    expect(ready({ mode: "one", count: 0, size: 1 }, "Should I?").ok).toBe(true);
    expect(ready({ mode: "one", count: 1, size: 1 }, "").ok).toBe(true);
    expect(ready({ mode: "one", count: 0, size: 1 }, "Who's buying coffee?").ok).toBe(false);
    expect(ready({ mode: "order", count: 1, size: 1 }, "").ok).toBe(false);
    expect(ready({ mode: "council", count: 3, size: 2 }, "").ok).toBe(true);
    expect(ready({ mode: "council", count: 3, size: 3 }, "").ok).toBe(false);
    expect(ready({ mode: "teams", count: 4, size: 2 }, "").ok).toBe(true);
    expect(ready({ mode: "teams", count: 1, size: 2 }, "").ok).toBe(false);
  });

  it("offers sizes that make sense", () => {
    expect(sizeRange("council", 6)).toEqual([2, 5]);
    expect(sizeRange("teams", 20)).toEqual([2, 8]);
    expect(sizeRange("teams", 3)).toEqual([2, 3]);
  });
});
