import { describe, expect, it } from "vitest";
import { charDiff, collapse, diffText, LIMITS, myers, sideBySide, splitLines, type Edit } from "./diff-core";

function lcs(a: string[], b: string[]): number {
  const dp = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) dp[i][j] = a[i - 1] === b[j - 1] ? dp[i - 1][j - 1] + 1 : Math.max(dp[i - 1][j], dp[i][j - 1]);
  return dp[a.length][b.length];
}

/** Applies an edit script and checks it is consistent with both inputs. */
function check(a: string[], b: string[], edits: Edit[]) {
  const rebuiltA: string[] = [];
  const rebuiltB: string[] = [];
  for (const e of edits) {
    if (e.type === "equal") {
      expect(a[e.a]).toBe(b[e.b]);
      rebuiltA.push(a[e.a]);
      rebuiltB.push(b[e.b]);
    } else if (e.type === "delete") rebuiltA.push(a[e.a]);
    else rebuiltB.push(b[e.b]);
  }
  expect(rebuiltA).toEqual(a);
  expect(rebuiltB).toEqual(b);
}

let seed = 42;
const random = () => {
  seed = (seed * 1103515245 + 12345) & 0x7fffffff;
  return seed / 0x7fffffff;
};
const word = (alphabet: string, max: number) => Array.from({ length: Math.floor(random() * max) }, () => alphabet[Math.floor(random() * alphabet.length)]);

describe("myers", () => {
  it("handles empty and identical inputs", () => {
    expect(myers([], [])).toEqual([]);
    expect(myers(["a"], [])).toEqual([{ type: "delete", a: 0, b: 0 }]);
    expect(myers([], ["a"])).toEqual([{ type: "insert", a: 0, b: 0 }]);
    expect(myers(["a", "b"], ["a", "b"])!.every((e) => e.type === "equal")).toBe(true);
  });

  it("finds the classic ABCABBA → CBABAC script of length 5", () => {
    const a = [..."ABCABBA"];
    const b = [..."CBABAC"];
    const edits = myers(a, b)!;
    check(a, b, edits);
    expect(edits.filter((e) => e.type !== "equal")).toHaveLength(5);
  });

  it("is consistent and minimal on random inputs", () => {
    for (let t = 0; t < 300; t++) {
      const a = word("abc", 14);
      const b = word("abc", 14);
      const edits = myers(a, b)!;
      check(a, b, edits);
      expect(edits.filter((e) => e.type !== "equal").length).toBe(a.length + b.length - 2 * lcs(a, b));
    }
  });

  it("gives up past the edit limit instead of grinding", () => {
    expect(myers([..."aaaa"], [..."bbbb"], 3)).toBeNull();
    expect(myers([..."aaaa"], [..."bbbb"], 8)).not.toBeNull();
  });
});

describe("diffText", () => {
  it("counts added and removed lines and pairs changes for character highlighting", () => {
    const r = diffText("one\ntwo\nthree\n", "one\ntoo\nthree\nfour\n");
    if (!r.ok) throw new Error();
    expect(r.added).toBe(2);
    expect(r.removed).toBe(1);
    expect(r.unchanged).toBe(2);
    const del = r.rows.find((row) => row.type === "delete")!;
    const ins = r.rows.find((row) => row.type === "insert")!;
    expect(del).toMatchObject({ aLine: 2, text: "two" });
    expect(ins).toMatchObject({ bLine: 2, text: "too" });
    expect(del.segments).toEqual([
      { text: "t", changed: false },
      { text: "w", changed: true },
      { text: "o", changed: false },
    ]);
    expect(ins.segments?.filter((s) => s.changed).map((s) => s.text).join("")).toBe("o");
  });

  it("knows identical text, line endings and options", () => {
    const same = diffText("a\nb", "a\nb");
    expect(same.ok && same.identical).toBe(true);
    const crlf = diffText("a\r\nb", "a\nb");
    expect(crlf.ok && crlf.added + crlf.removed).toBe(0);
    const eol = diffText("a\nb\n", "a\nb");
    expect(eol.ok && eol.eolDiffers).toBe(true);
    const ws = diffText("a  b\nC", "a b \nc", { ignoreWhitespace: true, ignoreCase: true });
    expect(ws.ok && ws.added + ws.removed).toBe(0);
  });

  it("refuses inputs past the limits with a reason", () => {
    const many = Array.from({ length: LIMITS.lines + 1 }, (_, i) => String(i)).join("\n");
    expect(diffText(many, "")).toMatchObject({ ok: false, reason: "too-big" });
    const a = Array.from({ length: LIMITS.edits + 10 }, (_, i) => `a${i}`).join("\n");
    const b = Array.from({ length: LIMITS.edits + 10 }, (_, i) => `b${i}`).join("\n");
    expect(diffText(a, b)).toMatchObject({ ok: false, reason: "too-different" });
  });

  it("splits lines the way editors do", () => {
    expect(splitLines("")).toEqual({ lines: [], finalNewline: false });
    expect(splitLines("a\n")).toEqual({ lines: ["a"], finalNewline: true });
    expect(splitLines("\n")).toEqual({ lines: [""], finalNewline: true });
  });
});

describe("helpers", () => {
  it("skips character highlighting when a line was rewritten", () => {
    expect(charDiff("completely different", "nothing alike here!")).toBeNull();
  });

  it("zips changes side by side", () => {
    const r = diffText("a\nb\nc", "a\nB\nX\nc");
    if (!r.ok) throw new Error();
    const pairs = sideBySide(r.rows);
    expect(pairs.map((p) => [p.left?.text, p.right?.text])).toEqual([
      ["a", "a"],
      ["b", "B"],
      [undefined, "X"],
      ["c", "c"],
    ]);
  });

  it("folds long unchanged runs but keeps context", () => {
    const items = [..."eeeeeeeeeeXeeeeeeeeee"];
    const pieces = collapse(items, (c) => c === "e", 2);
    expect(pieces.map((p) => (p.kind === "gap" ? `gap${p.count}` : p.items.join("")))).toEqual(["gap8", "eeXee", "gap8"]);
    expect(collapse([..."eXe"], (c) => c === "e", 3)).toHaveLength(1);
  });
});
