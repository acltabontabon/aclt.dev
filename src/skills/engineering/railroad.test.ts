import { describe, expect, it } from "vitest";
import { bounds, countOf, layout, tree, type Node } from "./railroad-core";
import { explain } from "./regex-core";

const shape = (n: Node): unknown =>
  n.kind === "atom" ? n.token : n.kind === "repeat" ? { [countOf(n.min, n.max)]: shape(n.node) } : { [n.label]: n.alts.map((a) => a.map(shape)) };

describe("the railroad", () => {
  it("rebuilds groups, alternatives and repeats from the flat tokens", () => {
    expect(tree(explain("ab|c+")).map((a) => a.map(shape))).toEqual([["ab"], [{ "1+": "c" }]]);
    expect(tree(explain("(?<y>\\d{4})-(x|yz)?")).map((a) => a.map(shape))).toEqual([[{ y: [[{ "×4": "\\d" }]] }, "-", { "0–1": { "group 2": [["x"], ["yz"]] } }]]);
    expect(tree(explain("[a-z]*")).flat()[0]).toMatchObject({ kind: "repeat", min: 0, max: null });
  });

  it("reads every quantifier's bounds", () => {
    expect(bounds("*")).toEqual({ min: 0, max: null });
    expect(bounds("+?")).toEqual({ min: 1, max: null });
    expect(bounds("?")).toEqual({ min: 0, max: 1 });
    expect(bounds("{3}")).toEqual({ min: 3, max: 3 });
    expect(bounds("{2,}")).toEqual({ min: 2, max: null });
    expect(bounds("{2,5}?")).toEqual({ min: 2, max: 5 });
    expect(countOf(2, 5)).toBe("2–5");
  });

  it("lays every token out once, inside the picture, with a loop for each repeat", () => {
    const tokens = explain("^(a|bc)+\\d{2,3}x?$");
    const d = layout(tree(tokens));
    const drawn = [...d.boxes.map((b) => b.index), ...d.frames.map((f) => f.index)].sort((a, b) => a - b);
    const kept = tokens.flatMap((t, i) => (t.token === ")" || t.token === "|" || /^[*+?{]/.test(t.token) ? [] : [i]));
    expect(drawn).toEqual(kept);
    for (const b of d.boxes) {
      expect(b.x).toBeGreaterThanOrEqual(0);
      expect(b.x + b.w).toBeLessThanOrEqual(d.width);
      expect(b.y).toBeGreaterThanOrEqual(0);
      expect(b.y + b.h).toBeLessThanOrEqual(d.height);
    }
    expect(d.loops).toHaveLength(2);
    expect(d.counts.map((c) => c.text)).toEqual(["1+", "2–3", "optional"]);
  });

  it("survives a pattern cut off inside a group", () => {
    const tokens = explain("(a(b").slice(0, 3);
    expect(() => layout(tree(tokens))).not.toThrow();
  });
});
