import { describe, expect, it } from "vitest";
import { compare, excerpt, format, numericEqual, parse, summarize } from "./core";

const ok = (text: string) => {
  const result = parse(text);
  if (!result.ok) throw new Error(`expected valid: ${result.error.message}`);
  return result;
};
const fail = (text: string) => {
  const result = parse(text);
  if (result.ok) throw new Error("expected an error");
  return result.error;
};

describe("parse", () => {
  it("accepts everything JSON.parse accepts in these samples", () => {
    const samples = ['{"a":1,"b":[true,false,null],"c":{"d":"e"}}', "[]", "{}", '"x"', "0", "-0.5e-10", '{"\\u00e9":"caf\\u00e9"}', ' \n\t[1, 2] '];
    for (const s of samples) {
      expect(parse(s).ok).toBe(true);
      expect(() => JSON.parse(s)).not.toThrow();
    }
  });

  it("keeps big integers and number spellings exactly", () => {
    const text = '{"id":12345678901234567890,"price":1.10,"tiny":1E-400}';
    const result = ok(text);
    expect(format(result.value, "")).toBe(text);
    expect(format(result.value, "  ")).toContain("12345678901234567890");
    expect(result.warnings.some((w) => w.path === "$.id")).toBe(true);
  });

  it("keeps string escapes as written", () => {
    const text = '["caf\\u00e9","a\\/b","tab\\t"]';
    expect(format(ok(text).value, "")).toBe(text);
  });

  it("formats with the indent it is given", () => {
    const value = ok('{"a":[1,{"b":null}],"e":{}}').value;
    expect(format(value, "  ")).toBe('{\n  "a": [\n    1,\n    {\n      "b": null\n    }\n  ],\n  "e": {}\n}');
    expect(format(value, "\t").split("\n")[1]).toBe('\t"a": [');
  });

  it("round-trips its own output", () => {
    const text = '{"x":[1,2,{"y":"z"}],"w":"\\n"}';
    const pretty = format(ok(text).value, "    ");
    expect(format(ok(pretty).value, "")).toBe(text);
  });

  it("reports a missing comma at the right place", () => {
    const error = fail('{\n  "a": 1\n  "b": 2\n}');
    expect(error.line).toBe(3);
    expect(error.column).toBe(3);
    expect(error.message).toMatch(/comma or \}/);
    expect(error.hint).toMatch(/missing comma/);
  });

  it("names the common mistakes", () => {
    expect(fail('{"a":1,}').message).toMatch(/Trailing comma/);
    expect(fail("[1,2,]").message).toMatch(/Trailing comma/);
    expect(fail("{'a':1}").message).toMatch(/double quotes/);
    expect(fail("{a:1}").hint).toMatch(/quoted/);
    expect(fail('{"a":1} // hi').message).toMatch(/comments/);
    expect(fail("[01]").message).toMatch(/leading zeros/);
    expect(fail("[NaN]").message).toMatch(/NaN/);
    expect(fail('["a\nb"]').message).toMatch(/line break/);
    expect(fail('["\\x"]').message).toMatch(/escape/);
    expect(fail('{"a": True}').hint).toMatch(/lower case/);
    expect(fail('{"a":1}{"b":2}').message).toMatch(/after the end/);
    expect(fail("").message).toMatch(/nothing/);
    expect(fail('{"a": [1, 2').message).toMatch(/never closed/);
  });

  it("refuses absurd nesting instead of overflowing the stack", () => {
    expect(fail("[".repeat(5000) + "]".repeat(5000)).message).toMatch(/deeper/);
  });

  it("treats markup as inert text", () => {
    const text = '{"x":"<img src=x onerror=alert(1)>"}';
    expect(format(ok(text).value, "")).toBe(text);
  });

  it("warns about duplicate keys but keeps both", () => {
    const result = ok('{"a":1,"a":2}');
    expect(result.warnings[0].message).toMatch(/Duplicate/);
    expect(format(result.value, "")).toBe('{"a":1,"a":2}');
  });

  it("summarizes structure", () => {
    expect(summarize(ok('{"a":[1,{"b":2}]}').value)).toEqual({ nodes: 5, depth: 4, keys: 2, arrays: 1, objects: 2 });
  });

  it("points at the error with a caret", () => {
    const text = '{\n  "a": 1\n  "b": 2\n}';
    const { lines, caret } = excerpt(text, fail(text));
    expect(lines.map((l) => l.number)).toEqual([2, 3]);
    expect(caret).toBe(2);
  });
});

describe("compare", () => {
  it("lists additions, removals and changes by path", () => {
    const a = ok('{"v":"1.2","list":[1,2,3],"gone":true,"n":{"x":1}}').value;
    const b = ok('{"v":"1.3","list":[1,2],"n":{"x":"1"},"new":null}').value;
    const diff = compare(a, b);
    expect(diff).toContainEqual({ op: "changed", path: "$.v", before: '"1.2"', after: '"1.3"' });
    expect(diff).toContainEqual({ op: "removed", path: "$.list[2]", before: "3" });
    expect(diff).toContainEqual({ op: "removed", path: "$.gone", before: "true" });
    expect(diff).toContainEqual({ op: "retyped", path: "$.n.x", before: "1", after: '"1"' });
    expect(diff).toContainEqual({ op: "added", path: "$.new", after: "null" });
  });

  it("knows 1.0 and 1 are the same number written differently", () => {
    expect(numericEqual("1.0", "1")).toBe(true);
    expect(numericEqual("1e2", "100")).toBe(true);
    expect(numericEqual("12345678901234567890", "12345678901234567891")).toBe(false);
    expect(compare(ok("[1.0]").value, ok("[1]").value)[0].op).toBe("rewritten");
  });

  it("finds nothing between identical documents", () => {
    expect(compare(ok('{"a":[1,{"b":2}]}').value, ok('{ "a": [ 1, { "b": 2 } ] }').value)).toEqual([]);
  });
});
