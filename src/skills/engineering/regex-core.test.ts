import { describe, expect, it } from "vitest";
import { collect, compile, explain, flagProblem, groupNames, parseLiteral, toLiteral } from "./regex-core";

describe("regex: reading the literal", () => {
  it("splits /pattern/flags and keeps the rest as test text", () => {
    expect(parseLiteral("/(\\d{4})-(\\d{2})/g")).toEqual({ pattern: "(\\d{4})-(\\d{2})", flags: "g", rest: "" });
    expect(parseLiteral("/a\\/b/gi a/b and A/B")).toEqual({ pattern: "a\\/b", flags: "gi", rest: "a/b and A/B" });
    expect(parseLiteral("/[/]+/ x//y")).toEqual({ pattern: "[/]+", flags: "", rest: "x//y" });
    expect(parseLiteral("\\d+")).toEqual({ pattern: "\\d+", flags: "", rest: "" });
    expect(parseLiteral("/unclosed")).toEqual({ pattern: "unclosed", flags: "", rest: "" });
  });

  it("explains bad flags and bad patterns", () => {
    expect(flagProblem("gq")).toMatch(/"q" isn't/);
    expect(flagProblem("gg")).toMatch(/twice/);
    expect(flagProblem("uv")).toMatch(/together/);
    expect(flagProblem("gimsuyd")).toBeNull();
    expect(compile("x".repeat(8193), "").ok).toBe(false);
    const bad = compile("(", "");
    expect(bad.ok).toBe(false);
    expect(!bad.ok && bad.error).toMatch(/Unterminated group/);
  });
});

describe("regex: matching", () => {
  it("returns the first match without g, every match with g", () => {
    expect(collect("\\d+", "", "a1 b22 c333").matches.map((m) => m.text)).toEqual(["1"]);
    expect(collect("\\d+", "g", "a1 b22 c333").matches.map((m) => [m.text, m.index])).toEqual([
      ["1", 1],
      ["22", 4],
      ["333", 8],
    ]);
  });

  it("captures numbered and named groups, and indices with d", () => {
    const r = collect("(?<year>\\d{4})-(\\d{2})(x)?", "gd", "2027-01 2028-12");
    expect(r.groupNames).toEqual(["year", undefined, undefined]);
    expect(r.matches[0].groups).toEqual(["2027", "01", undefined]);
    expect(r.matches[0].named).toEqual({ year: "2027" });
    expect(r.matches[1].indices?.[0]).toEqual([8, 12]);
    expect(r.matches[1].indices?.[2]).toBeUndefined();
  });

  it("survives empty matches without looping forever, by code point with u", () => {
    expect(collect("", "g", "abc").matches).toHaveLength(4);
    expect(collect("x*", "g", "axb").matches.map((m) => m.text)).toEqual(["", "x", "", ""]);
    expect(collect("", "gu", "🍜🍜").matches.map((m) => m.index)).toEqual([0, 2, 4]);
  });

  it("stops at the limit and says there's more", () => {
    const r = collect("a", "g", "a".repeat(20), 5);
    expect(r.matches).toHaveLength(5);
    expect(r.truncated).toBe(true);
    expect(collect("a", "g", "aaaaa", 5).truncated).toBe(false);
  });

  it("bounds the total capture data even for overlapping lookaheads", () => {
    const result = collect("(?=(.*))", "g", "a".repeat(10_000));
    expect(result.truncated).toBe(true);
    expect(result.matches.length).toBeGreaterThan(0);
    expect(result.matches.reduce((total, m) => total + m.groups[0]!.length, 0)).toBeLessThanOrEqual(1_000_000);
    expect(collect("()".repeat(100), "g", "a".repeat(300)).truncated).toBe(true);
  });

  it("finds group names past escapes and classes", () => {
    expect(groupNames("\\((a)[(](?:b)(?<n>c)(?=d)(?<!e)")).toEqual([undefined, "n"]);
  });
});

describe("regex: explanation", () => {
  const tokens = (p: string, f = "") => explain(p, f).map((t) => t.token);

  it("splits common syntax into tokens", () => {
    expect(tokens("^(\\d{4})-(?<m>\\d{2})$")).toEqual(["^", "(", "\\d", "{4}", ")", "-", "(?<m>", "\\d", "{2}", ")", "$"]);
    expect(tokens("[a-z0-9_]+@ex\\.com")).toEqual(["[a-z0-9_]", "+", "@ex", "\\.", "com"]);
    expect(tokens("colou?r")).toEqual(["colo", "u", "?", "r"]);
    expect(tokens("a|b")).toEqual(["a", "|", "b"]);
  });

  it("says what they mean", () => {
    const meaning = (p: string, f = "") => explain(p, f).map((t) => t.meaning);
    expect(meaning("\\d+?")).toEqual(["a digit 0–9", "…repeated one or more times, as few as possible (lazy)"]);
    expect(meaning("[^a-c\\s]")).toEqual(["any character except: a–c, whitespace: space, tab, newline…"]);
    expect(meaning(".", "s")[0]).toMatch(/newlines included/);
    expect(meaning("^", "m")[0]).toBe("start of a line");
    expect(meaning("(a)(b)")).toContain("start of capture group 2");
    expect(meaning("\\k<x>")[0]).toMatch(/group "x"/);
    expect(meaning("x{2,}")[1]).toMatch(/2 or more/);
    expect(meaning("(?!x)")[0]).toMatch(/not followed/);
  });

  it("ends empty classes and counts named captures alongside numbered ones", () => {
    expect(tokens("[^]+[]")).toEqual(["[^]", "+", "[]"]);
    expect(explain("(?<id>ab)(?:cd)(?=e)(e)").map((t) => t.meaning)).toContain("start of capture group 2");
  });

  it("nests group contents one level deeper", () => {
    expect(explain("(a)").map((t) => t.depth)).toEqual([0, 1, 0]);
  });

  it("writes the literal with every slash outside a class escaped", () => {
    expect(toLiteral("a//b", "g")).toBe("/a\\/\\/b/g");
    expect(toLiteral("^/", "")).toBe("/^\\//");
    expect(toLiteral("a\\/b", "")).toBe("/a\\/b/");
    expect(toLiteral("a\\\\/b", "")).toBe("/a\\\\\\/b/");
    expect(toLiteral("[/]+", "")).toBe("/[/]+/");
    expect(toLiteral("", "")).toBe("/(?:)/");
    // and it reads back as the same pattern
    for (const p of ["a//b", "a\\\\/b", "[/]+/x", "\\d/\\d"]) expect(parseLiteral(toLiteral(p, "g"))).toMatchObject({ pattern: expect.any(String), flags: "g" });
    expect(new RegExp(parseLiteral(toLiteral("a//b", "")).pattern).test("a//b")).toBe(true);
  });

  it("calls \\b in a class a backspace, not a boundary", () => {
    expect(explain("[\\b]").map((t) => t.meaning)).toEqual(["one of: backspace"]);
    expect(explain("\\b").map((t) => t.meaning)).toEqual(["a word boundary"]);
  });
});
