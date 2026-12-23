import { describe, expect, it } from "vitest";
import { COMPARE_DEPTH, compare, diffRows, suggestKey, tooDeep, type Comparison, type Doc } from "./compare-core";
import { parse } from "./tape";
import { compareRemark } from "./words";

const doc = (text: string): Doc => {
  const r = parse(text);
  if (!r.ok) throw new Error(r.error.message);
  return { tape: r.tape, text };
};
const diff = (a: string, b: string, options?: Parameters<typeof compare>[2]): Comparison => compare(doc(a), doc(b), options);
const ops = (c: Comparison) => c.changes.map((x) => `${x.op} ${x.path.join(".")}`);

describe("structural comparison", () => {
  it("ignores formatting and property order", () => {
    const c = diff('{"a":1,"b":[1,2],"c":{"d":"x"}}', '{\n  "c": { "d": "x" },\n  "b": [1, 2],\n  "a": 1\n}');
    expect(c.changes).toEqual([]);
    expect(c.reordered).toBe(1);
    expect(c.root.op).toBe("inner"); // a reordering is noticed, not counted
  });

  it("matches records by their key, and keeps every other array in order", () => {
    const steps = (list: string[]) => JSON.stringify({ runs: [{ id: 1, steps: list }, { id: 2, steps: ["x"] }] });
    // the same record with its steps the other way round has changed
    const c = diff(steps(["build", "test"]), steps(["test", "build"]), { arrays: "key", key: "id" });
    expect(c.root.op).toBe("inner");
    expect(c.changes.length).toBeGreaterThan(0);
    // the records themselves may come in any order
    const swapped = JSON.stringify({ runs: [{ id: 2, steps: ["x"] }, { id: 1, steps: ["build", "test"] }] });
    expect(diff(steps(["build", "test"]), swapped, { arrays: "key", key: "id" }).root.op).toBe("same");
  });

  it("ignores order all the way down when asked to", () => {
    const c = diff('{"groups":[["a","b"],["c","d"]]}', '{"groups":[["d","c"],["b","a"]]}', { arrays: "set" });
    expect(c.root.op).toBe("same");
    expect(diff('{"groups":[["a","b"]]}', '{"groups":[["a","a"]]}', { arrays: "set" }).root.op).toBe("inner");
  });

  it("says so when only the order of properties differs", () => {
    const c = diff('{"a":1,"b":2}', '{"b":2,"a":1}');
    expect(compareRemark(c.root.op === "same", c.counts.rewritten, 0)).toBe("Same contents, different seating.");
  });

  it("is identical for identical documents", () => {
    const c = diff('{"a":[1,{"b":null}]}', '{"a":[1,{"b":null}]}');
    expect(c.root.op).toBe("same");
    expect(c.changes).toEqual([]);
  });

  it("reports added, removed, changed and retyped values with their paths", () => {
    const c = diff('{"keep":1,"gone":true,"price":10,"id":"7","nested":{"x":1}}', '{"keep":1,"price":12,"id":7,"nested":{"x":1,"y":2},"new":null}');
    expect(ops(c).sort()).toEqual(["added nested.y", "added new", "changed price", "removed gone", "retyped id"]);
    expect(c.counts).toMatchObject({ added: 2, removed: 1, changed: 1, retyped: 1, rewritten: 0 });
  });

  it("calls a number written differently but equal in value rewritten, not changed", () => {
    const c = diff('{"a":1.0,"b":1e3,"c":"caf\\u00e9","d":12345678901234567890}', '{"a":1,"b":1000,"c":"café","d":12345678901234567891}');
    expect(ops(c)).toEqual(["rewritten a", "rewritten b", "rewritten c", "changed d"]);
  });

  it("never treats two different big integers as equal, even where JavaScript would", () => {
    // JSON.parse reads both as 9007199254740992
    const c = diff('{"id":9007199254740993}', '{"id":9007199254740992}');
    expect(ops(c)).toEqual(["changed id"]);
  });

  it("aligns arrays, so an insertion doesn't change everything after it", () => {
    const c = diff('[{"n":1},{"n":2},{"n":3}]', '[{"n":0},{"n":1},{"n":2},{"n":3}]');
    expect(ops(c)).toEqual(["added 0"]);
    const moved = c.root.children!.find((k) => k.label === 1)!;
    expect(moved.was).toBe(0);
  });

  it("keeps array order meaningful by default", () => {
    expect(diff("[1,2,3]", "[3,2,1]").changes.length).toBeGreaterThan(0);
    expect(diff("[1,2,3]", "[3,2,1]", { arrays: "set" }).changes).toEqual([]);
    expect(ops(diff("[1,2,2]", "[2,1]", { arrays: "set" }))).toEqual(["removed 2"]);
  });

  it("matches records by an identifying key when asked", () => {
    const a = '{"users":[{"id":1,"name":"Ana"},{"id":2,"name":"Ben"}]}';
    const b = '{"users":[{"id":2,"name":"Benjamin"},{"id":3,"name":"Cy"},{"id":1,"name":"Ana"}]}';
    expect(suggestKey(doc(a), doc(b))).toBe("id");
    expect(ops(diff(a, b, { arrays: "key", key: "id" }))).toEqual(["changed users.0.name", "added users.1"]);
  });

  it("compares duplicate keys occurrence by occurrence, and says so", () => {
    const c = diff('{"a":1,"a":2}', '{"a":1,"a":3}');
    expect(c.duplicates).toBe(1);
    expect(ops(c)).toEqual(["changed a"]);
    expect(ops(diff('{"a":1,"a":2}', '{"a":1}'))).toEqual(["removed a"]);
  });

  it("tells booleans apart and null from everything", () => {
    expect(ops(diff("[true,null]", "[false,0]"))).toEqual(["changed 0", "retyped 1"]);
  });

  it("compares top-level primitives", () => {
    expect(ops(diff('"a"', '"b"'))).toEqual(["changed "]);
    expect(diff("1", "1.0").counts.rewritten).toBe(1);
  });

  it("lays the comparison out as a document to read, folding what didn't change", () => {
    const a = doc('{"a":1,"b":2,"c":3,"d":{"e":[1,2]}}');
    const b = doc('{"a":1,"b":2,"c":4,"d":{"e":[1,2]},"f":{"g":true}}');
    const c = compare(a, b);
    const rows = diffRows(c, a, b, "  ");
    const kinds = rows.map((r) => (r.type === "gap" ? `gap ${r.count}` : r.type === "line" ? `line ${r.side}` : `${r.type} ${r.node.op}`));
    expect(kinds).toEqual(["open inner", "gap 2", "value changed", "value same", "line b", "line b", "line b", "close inner"]);
    const opened = diffRows(c, a, b, "  ", new Set(["/2"]));
    expect(opened.filter((r) => r.type === "value").length).toBe(4);
  });
});

describe("pairing inside a run of changes", () => {
  it("pairs a record with its new version rather than with whatever took its place", () => {
    const a = '[{"sku":"PCN","qty":3,"price":25.5},{"sku":"RMN","qty":1,"price":349}]';
    const b = '[{"sku":"EGG","qty":2,"price":18},{"sku":"PCN","qty":4,"price":25.5},{"sku":"RMN","qty":1,"price":349}]';
    expect(ops(diff(a, b))).toEqual(["added 0", "changed 1.qty"]);
  });

  it("still pairs plain values position by position", () => {
    expect(ops(diff("[1,2,3]", "[1,5,3]"))).toEqual(["changed 1"]);
  });
});

describe("very deep documents", () => {
  const nest = (levels: number, leaf: string) => '{"a":'.repeat(levels) + leaf + "}".repeat(levels);

  it("are declined rather than walked with the call stack", () => {
    // the parser follows them; the recursive comparison would overflow the stack in a render
    expect(tooDeep(doc(nest(COMPARE_DEPTH + 1, "1")), doc("1"))).toBe(true);
    expect(tooDeep(doc("1"), doc(nest(COMPARE_DEPTH + 1, "1")))).toBe(true);
    expect(tooDeep(doc(nest(30_000, "1")), doc(nest(30_000, "2")))).toBe(true);
  });

  it("leave ordinary nesting alone, and compare fine just under the limit", () => {
    const a = doc(nest(COMPARE_DEPTH - 2, "1"));
    const b = doc(nest(COMPARE_DEPTH - 2, "2"));
    expect(tooDeep(a, b)).toBe(false);
    const c = compare(a, b);
    expect(c.counts.changed).toBe(1);
    expect(diffRows(c, a, b, "  ").length).toBeGreaterThan(0);
  });
});
