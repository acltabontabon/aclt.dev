import { describe, expect, it } from "vitest";
import { diceLabel, parseDice, parseList, randomInt, rollDie, shuffle, type Fill } from "./random";

/** A source that returns the given values in order. */
function scripted(values: number[]): Fill & { used: number } {
  const fill = ((buffer: Uint32Array) => {
    if (fill.used >= values.length) throw new Error("script ran out");
    buffer[0] = values[fill.used++];
  }) as Fill & { used: number };
  fill.used = 0;
  return fill;
}

describe("randomInt", () => {
  it("stays in range with the real source", () => {
    for (const n of [1, 2, 3, 6, 7, 20, 100, 1000]) {
      for (let i = 0; i < 500; i++) {
        const v = randomInt(n);
        expect(Number.isInteger(v)).toBe(true);
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThan(n);
      }
    }
  });

  it("rejects values in the biased tail instead of folding them", () => {
    // 2^32 % 3 === 1, so the single value 2^32 - 1 is the biased tail for n = 3
    const fill = scripted([2 ** 32 - 1, 2 ** 32 - 1, 5]);
    expect(randomInt(3, fill)).toBe(2);
    expect(fill.used).toBe(3);
  });

  it("accepts the largest value below the limit", () => {
    const fill = scripted([2 ** 32 - 2]);
    expect(randomInt(3, fill)).toBe((2 ** 32 - 2) % 3);
    expect(fill.used).toBe(1);
  });

  it("never draws for n = 1, and draws once for powers of two", () => {
    expect(randomInt(1, scripted([]))).toBe(0);
    const fill = scripted([2 ** 32 - 1]);
    expect(randomInt(8, fill)).toBe(7);
    expect(fill.used).toBe(1);
  });

  it("gives up on a broken source rather than looping forever", () => {
    expect(() => randomInt(3, () => undefined)).not.toThrow(); // zeros are fine
    const stuck: Fill = (buffer) => {
      buffer[0] = 2 ** 32 - 1;
    };
    expect(() => randomInt(3, stuck)).toThrow();
  });

  it("refuses nonsense ranges", () => {
    expect(() => randomInt(0)).toThrow(RangeError);
    expect(() => randomInt(2.5)).toThrow(RangeError);
    expect(() => randomInt(-3)).toThrow(RangeError);
  });

  it("is roughly uniform on a d6 (chi-square, 5 degrees of freedom)", () => {
    const rolls = 60000;
    const counts = [0, 0, 0, 0, 0, 0];
    for (let i = 0; i < rolls; i++) counts[rollDie(6) - 1]++;
    const expected = rolls / 6;
    const chi = counts.reduce((sum, c) => sum + (c - expected) ** 2 / expected, 0);
    // p < 0.0001 at 25.7; a fair source fails this about once in ten thousand runs
    expect(chi).toBeLessThan(25.7);
  });
});

describe("shuffle", () => {
  it("returns a permutation and leaves the input alone", () => {
    const input = ["a", "b", "c", "d", "e"];
    const out = shuffle(input);
    expect(out).toHaveLength(5);
    expect([...out].sort()).toEqual(input);
    expect(input).toEqual(["a", "b", "c", "d", "e"]);
  });

  it("reaches every order of three", () => {
    const seen = new Set<string>();
    for (let i = 0; i < 600 && seen.size < 6; i++) seen.add(shuffle([1, 2, 3]).join(""));
    expect(seen.size).toBe(6);
  });
});

describe("parseDice", () => {
  it("reads the usual notation", () => {
    expect(parseDice("2d6")).toEqual({ count: 2, sides: 6, modifier: 0 });
    expect(parseDice("d20")).toEqual({ count: 1, sides: 20, modifier: 0 });
    expect(parseDice("3d8+2")).toEqual({ count: 3, sides: 8, modifier: 2 });
    expect(parseDice("1d12 - 1")).toEqual({ count: 1, sides: 12, modifier: -1 });
    expect(parseDice("D%")).toEqual({ count: 1, sides: 100, modifier: 0 });
    expect(parseDice("20")).toEqual({ count: 1, sides: 20, modifier: 0 });
  });

  it("refuses what it can't roll", () => {
    for (const text of ["", "dice", "0d6", "13d6", "2d1", "2d1001", "2d6+5000", "1", "2d6x"]) {
      expect(parseDice(text)).toBeUndefined();
    }
  });

  it("labels dice the way it reads them", () => {
    expect(diceLabel({ count: 2, sides: 6, modifier: 0 })).toBe("2d6");
    expect(diceLabel({ count: 1, sides: 20, modifier: 3 })).toBe("1d20+3");
    expect(diceLabel({ count: 1, sides: 20, modifier: -2 })).toBe("1d20-2");
  });
});

describe("parseList", () => {
  it("splits on commas, lines and 'or'", () => {
    expect(parseList("adobo, sinigang, ramen")).toEqual(["adobo", "sinigang", "ramen"]);
    expect(parseList("tea or coffee")).toEqual(["tea", "coffee"]);
    expect(parseList("one\ntwo\n\nthree")).toEqual(["one", "two", "three"]);
    expect(parseList("Postgres vs DynamoDB")).toEqual(["Postgres", "DynamoDB"]);
  });

  it("drops blanks and duplicates, keeps words that contain 'or'", () => {
    expect(parseList(" , ramen,, Ramen , pork")).toEqual(["ramen", "pork"]);
    expect(parseList("orange, tortilla")).toEqual(["orange", "tortilla"]);
  });

  it("caps the list and the length of each entry", () => {
    const many = Array.from({ length: 50 }, (_, i) => `item ${i}`).join(", ");
    expect(parseList(many)).toHaveLength(30);
    expect(parseList("x".repeat(200))[0]).toHaveLength(80);
  });
});
