import { DOTS, tray } from "./specimen-core";
import { drift, strokes } from "./marks-core";
import { describe, expect, it } from "vitest";
import { fingerprint, notes, numberNote, numericEqual, utf8Length } from "./notes";
import { detectIndent, print } from "./print";
import { ARRAY, NUMBER, OBJECT, STRING, applyEdits, decode, jsonPath, keyOf, nodeAt, parse, pointer, resolvePointer, segments, type Tape } from "./tape";

const ok = (text: string) => {
  const result = parse(text);
  if (!result.ok) throw new Error(`expected valid, got: ${result.error.message}`);
  return result;
};
const fail = (text: string) => {
  const result = parse(text);
  if (result.ok) throw new Error("expected an error");
  return result.error;
};
const min = (text: string) => print(ok(text).tape, text, "");
const pretty = (text: string, indent = "  ") => print(ok(text).tape, text, indent);

describe("numbers stay exactly as written", () => {
  const cases = [
    "12345678901234567890",
    "-98765432109876543210987654321",
    "9007199254740993",
    "0.1000000000000000055511151231257827",
    "3.141592653589793238462643383279",
    "25.50",
    "1.10",
    "1E-400",
    "1e400",
    "-0",
    "-0.0",
    "6.02214076e+23",
    "1E5",
    "0",
    "1" + "0".repeat(400),
  ];
  for (const raw of cases) {
    it(`keeps ${raw.length > 30 ? raw.slice(0, 27) + "…" : raw} through format and minify`, () => {
      const doc = `{"amount": ${raw}, "list": [${raw}, {"x": ${raw}}]}`;
      expect(min(doc)).toBe(`{"amount":${raw},"list":[${raw},{"x":${raw}}]}`);
      expect(pretty(doc)).toContain(`"amount": ${raw},`);
      expect(pretty(doc)).toContain(`  ${raw},\n`);
      // and as the whole document
      expect(min(raw)).toBe(raw);
    });
  }

  it("never converts a number: the printed token is the source token", () => {
    const text = '[12345678901234567890, 0.30000000000000004, 1.0e+0010]';
    const { tape } = ok(text);
    const tokens = [];
    for (let k = 0; k < tape.count; k++) if (tape.kind[k] === NUMBER) tokens.push(text.slice(tape.start[k], tape.end[k]));
    expect(tokens).toEqual(["12345678901234567890", "0.30000000000000004", "1.0e+0010"]);
  });

  it("knows which numbers JSON.parse would change, and to what", () => {
    expect(numberNote("12345678901234567890")).toMatchObject({ code: "unsafe-integer", js: "12345678901234567000" });
    expect(numberNote("9007199254740993")).toMatchObject({ code: "unsafe-integer", js: "9007199254740992" });
    expect(numberNote("9007199254740991")).toBeNull();
    expect(numberNote("3.141592653589793238")).toMatchObject({ code: "precision", js: "3.141592653589793" });
    expect(numberNote("1e400")).toMatchObject({ code: "overflow" });
    expect(numberNote("1e-400")).toMatchObject({ code: "underflow" });
    expect(numberNote("-0")).toMatchObject({ code: "negative-zero" });
    expect(numberNote("25.50")).toBeNull();
    expect(numberNote("1E5")).toBeNull();
    expect(numberNote("0.1")).toBeNull();
    expect(numberNote("100000000000000000000")).toBeNull(); // exactly representable: 1e21 is the same value
  });

  it("compares numbers by exact value, never through floating point", () => {
    expect(numericEqual("1", "1.0")).toBe(true);
    expect(numericEqual("1000", "1e3")).toBe(true);
    expect(numericEqual("1.5e-2", "0.015")).toBe(true);
    expect(numericEqual("-0", "0")).toBe(true);
    expect(numericEqual("9007199254740993", "9007199254740992")).toBe(false);
    expect(numericEqual("0.1", "0.10000000000000001")).toBe(false);
    expect(numericEqual("1e999999999999999999", "1e999999999999999998")).toBe(false);
  });
});

describe("strings, keys and structure stay exactly as written", () => {
  it("keeps escapes and unicode untouched", () => {
    const text = '["caf\\u00e9","a\\/b","tab\\t","😀","\\ud83d\\ude00","\\"quoted\\"","line\\nbreak","é"]';
    expect(min(text)).toBe(text);
    const { tape } = ok(text);
    const strings = [];
    for (let k = 1; k < tape.count; k++) strings.push(decode(text, tape.start[k], tape.end[k]));
    expect(strings).toEqual(["café", "a/b", "tab\t", "😀", "😀", '"quoted"', "line\nbreak", "é"]);
  });

  it("keeps property order and duplicate keys", () => {
    const text = '{"z":1,"a":2,"z":3}';
    expect(min(text)).toBe(text);
    const n = notes(ok(text).tape, text);
    expect(n).toHaveLength(1);
    expect(n[0].code).toBe("duplicate-key");
    expect(n[0].message).toMatch(/“z” appears twice/);
  });

  it("handles empty containers and top-level primitives", () => {
    for (const text of ["{}", "[]", '"just a string"', "true", "false", "null", "42", '{"a":{},"b":[],"c":[{}]}']) {
      expect(min(text)).toBe(text);
    }
    expect(pretty('{"a":{},"b":[]}')).toBe('{\n  "a": {},\n  "b": []\n}');
  });

  it("formats with the indent it is given and round-trips its own output", () => {
    const text = '{"x":[1,2,{"y":"z"}],"w":"\\n"}';
    expect(pretty(text)).toBe('{\n  "x": [\n    1,\n    2,\n    {\n      "y": "z"\n    }\n  ],\n  "w": "\\n"\n}');
    expect(pretty(text, "\t").split("\n")[1]).toBe('\t"x": [');
    expect(min(pretty(text, "    "))).toBe(text);
    expect(detectIndent(pretty(text, "    "))).toBe("4");
    expect(detectIndent(pretty(text, "\t"))).toBe("tab");
    expect(detectIndent(text)).toBeNull();
  });

  it("prints a subtree on its own", () => {
    const text = '{"a":{"b":[1,{"c":true}]}}';
    const { tape } = ok(text);
    const b = resolvePointer(tape, text, "/a/b");
    expect(print(tape, text, "  ", b)).toBe('[\n  1,\n  {\n    "c": true\n  }\n]');
  });

  it("agrees with JSON.parse about what is valid", () => {
    const valid = ['{"a":1,"b":[true,false,null],"c":{"d":"e"}}', " \n\t[1, 2] ", '"\\u0000"', "-0.5e-10", "[[[[]]]]", '{"":""}', "1E+2"];
    const invalid = ["[1,]", "{'a':1}", "01", "1.", ".5", "+1", "[1 2]", '"\t"', "nul", "[", "{}}", '{"a" 1}', "NaN", '"\\x"', "", "  "];
    for (const s of valid) {
      expect(parse(s).ok).toBe(true);
      expect(() => JSON.parse(s)).not.toThrow();
    }
    for (const s of invalid) {
      expect(parse(s).ok).toBe(false);
      expect(() => JSON.parse(s)).toThrow();
    }
  });

  it("follows nesting far deeper than a recursive parser could", () => {
    const depth = 50_000;
    const text = "[".repeat(depth) + "1" + "]".repeat(depth);
    const { tape } = ok(text);
    expect(tape.maxDepth).toBe(depth);
    expect(min(text)).toBe(text);
  });

  it("reads a large document", () => {
    const items = Array.from({ length: 20_000 }, (_, k) => `{"id":${k},"name":"item ${k}","price":${k}.50,"tags":["a","b"],"ok":${k % 2 === 0}}`);
    const text = `{"items":[${items.join(",")}]}`;
    const started = performance.now();
    const result = ok(text);
    expect(performance.now() - started).toBeLessThan(1500);
    expect(result.tape.count).toBe(2 + 20_000 * 8);
    expect(min(text)).toBe(text);
  });
});

describe("paths", () => {
  const text = '{"users":[{"name":"Ana","a/b":1,"o~k":2,"odd key":3}]}';
  const { tape } = ok(text);
  const find = (ptr: string) => resolvePointer(tape, text, ptr);

  it("writes JSON Pointers and JSONPath that select the value", () => {
    const n = find("/users/0/name");
    expect(decode(text, tape.start[n], tape.end[n])).toBe("Ana");
    expect(pointer(segments(tape, text, n))).toBe("/users/0/name");
    expect(jsonPath(segments(tape, text, n))).toBe("$.users[0].name");
    const slash = find("/users/0/a~1b");
    expect(keyOf(tape, text, slash)).toBe("a/b");
    expect(pointer(segments(tape, text, slash))).toBe("/users/0/a~1b");
    expect(jsonPath(segments(tape, text, find("/users/0/o~0k")))).toBe("$.users[0]['o~k']");
    expect(jsonPath(segments(tape, text, find("/users/0/odd key")))).toBe("$.users[0]['odd key']");
    expect(find("")).toBe(0);
    expect(find("/nope")).toBe(-1);
  });

  it("writes only names RFC 9535 allows after a dot; $ needs brackets", () => {
    expect(jsonPath(["$ref"])).toBe("$['$ref']");
    expect(jsonPath(["a", "$defs", "b_1"])).toBe("$.a['$defs'].b_1");
    expect(jsonPath(["_id", "x2"])).toBe("$._id.x2");
  });

  it("finds the value under a cursor", () => {
    const at = text.indexOf("Ana");
    const n = nodeAt(tape, at);
    expect(tape.kind[n]).toBe(STRING);
    expect(nodeAt(tape, text.indexOf('"name"'))).toBe(n); // on its key
    expect(tape.kind[nodeAt(tape, text.indexOf("[") + 1)]).toBe(OBJECT);
    expect(tape.kind[nodeAt(tape, text.indexOf("["))]).toBe(ARRAY);
  });
});

describe("the fingerprint", () => {
  it("counts what is there", () => {
    const text = '{\n  "a": [1, "x", true, null, {"b": false}],\n  "é": "ü"\n}';
    const r = ok(text);
    const f = fingerprint(r.tape, text, r.bom);
    expect(f).toMatchObject({ objects: 2, arrays: 1, properties: 3, strings: 2, numbers: 1, booleans: 2, nulls: 1, depth: 4, lines: 4, longest: 5, widest: 2 });
    expect(f.bytes).toBe(new TextEncoder().encode(text).length);
  });

  it("knows the minified size without minifying", () => {
    for (const text of ['{ "a" : [ 1 , "😀 é" ] , "b" : { } }', "\ufeff[1, 2]", '  "x"  ', '{"k":{"l":[[],[{}]]}}']) {
      const r = ok(text);
      expect(fingerprint(r.tape, text, r.bom).minified).toBe(utf8Length(print(r.tape, text, "")));
    }
  });
});

const fixOf = (text: string) => {
  const e = fail(text);
  return { e, fixed: e.fix ? applyEdits(text, e.fix.edits) : null };
};

describe("diagnostics", () => {
  it("finds a missing comma and offers to insert it", () => {
    const { e, fixed } = fixOf('{\n  "a": 1\n  "b": 2\n}');
    expect(e.code).toBe("missing-comma");
    expect(e.message).toMatch(/comma is missing/);
    expect(fixed).toBe('{\n  "a": 1,\n  "b": 2\n}');
    expect(e.fix!.guess).toBe(false);
    expect(fixOf("[1 2]").fixed).toBe("[1, 2]");
    expect(fixOf('["a" "b"]').fixed).toBe('["a", "b"]');
  });

  it("names trailing commas, before } and ]", () => {
    expect(fixOf('{"a":1,}')).toMatchObject({ e: { code: "trailing-comma" }, fixed: '{"a":1}' });
    expect(fixOf("[1,2,\n]")).toMatchObject({ e: { code: "trailing-comma" }, fixed: "[1,2\n]" });
  });

  it("points at an unclosed bracket where it was opened", () => {
    const text = '{\n  "a": [1, 2\n';
    const { e, fixed } = fixOf(text);
    expect(e.code).toBe("unclosed");
    expect(e.at).toBe(text.indexOf("["));
    expect(e.message).toMatch(/array opened on line 2 is never closed/);
    expect(e.fix!.guess).toBe(true);
    expect(fixed).toBe(text + "]}");
    expect(parse(fixed!).ok).toBe(true);
  });

  it("closes a document cut off after a comma or a colon", () => {
    expect(parse(fixOf('{"a":[1,2,').fixed!).ok).toBe(true);
    expect(fixOf('{"a":[1,2,').fixed).toBe('{"a":[1,2]}');
    expect(fixOf('{"a":').fixed).toBe('{"a":null}');
  });

  it("names unterminated strings and raw line breaks in them", () => {
    expect(fixOf('{"a": "unfinished').e.code).toBe("unterminated-string");
    expect(fixOf('{"a": "unfinished').fixed).toBe('{"a": "unfinished"}');
    const missing = fixOf('{\n  "name": "Pancit,\n  "x": 1\n}');
    expect(missing.e.code).toBe("string-line-break");
    expect(missing.e.message).toMatch(/isn't closed before the line ends/);
    expect(missing.fixed).toBe('{\n  "name": "Pancit",\n  "x": 1\n}');
    const multiline = fixOf('["one\ntwo"]');
    expect(multiline.e.message).toMatch(/raw line break/);
    expect(multiline.fixed).toBe('["one\\ntwo"]');
  });

  it("names invalid escapes", () => {
    const { e, fixed } = fixOf('{"path": "C:\\Users\\me"}');
    expect(e.code).toBe("bad-escape");
    expect(e.message).toMatch(/\\U isn't a valid escape/);
    expect(fixed).toBe('{"path": "C:\\\\Users\\me"}');
    expect(fixOf('["it\\\'s"]').fixed).toBe('["it\'s"]');
    expect(fixOf('["\\u12"]').e.code).toBe("bad-unicode-escape");
    expect(fixOf('["a\tb"]').fixed).toBe('["a\\tb"]');
  });

  it("names invalid numbers precisely", () => {
    expect(fixOf("[007]")).toMatchObject({ e: { code: "number-leading-zero" }, fixed: '["007"]' });
    expect(fixOf("[1.]")).toMatchObject({ e: { code: "number-point" }, fixed: "[1]" });
    expect(fixOf("[.5]")).toMatchObject({ e: { code: "number-leading-point" }, fixed: "[0.5]" });
    expect(fixOf("[-.5]")).toMatchObject({ e: { code: "number-leading-point" }, fixed: "[-0.5]" });
    expect(fixOf("[+1]")).toMatchObject({ e: { code: "number-plus" }, fixed: "[1]" });
    expect(fixOf("[1e]")).toMatchObject({ e: { code: "number-exponent" } });
    expect(fixOf("[0x1F]")).toMatchObject({ e: { code: "number-hex" }, fixed: "[31]" });
    expect(fixOf("[0xFFFFFFFFFFFFFFFFFF]").fixed).toBe("[4722366482869645213695]");
    expect(fixOf("[1_000_000]")).toMatchObject({ e: { code: "number-separator" }, fixed: "[1000000]" });
    expect(fixOf("[1.2.3]")).toMatchObject({ e: { code: "number-tail" }, fixed: '["1.2.3"]' });
    expect(fixOf("[-]").e.code).toBe("number-sign");
    // a diagnostic never points past the end of what was typed
    for (const cut of ["-", "[-", '{"a": -', "[1,\n-"]) {
      const r = parse(cut);
      if (r.ok) throw new Error("expected invalid");
      expect(r.error.to).toBeLessThanOrEqual(cut.length);
      expect(r.error.at).toBeLessThanOrEqual(r.error.to);
    }
    expect(fixOf("[NaN]")).toMatchObject({ e: { code: "not-a-json-value" }, fixed: "[null]" });
    expect(fixOf("[-Infinity]").fixed).toBe("[null]");
  });

  it("recognises other languages' habits", () => {
    expect(fixOf("{'a': 'it\\'s'}")).toMatchObject({ e: { code: "single-quotes" }, fixed: "{\"a\": 'it\\'s'}" });
    expect(fixOf("{a: 1}")).toMatchObject({ e: { code: "unquoted-key" }, fixed: '{"a": 1}' });
    expect(fixOf('{"a": True}')).toMatchObject({ e: { code: "literal-spelling" }, fixed: '{"a": true}' });
    expect(fixOf('{"a": None}').fixed).toBe('{"a": null}');
    expect(fixOf('{"a": undefined}').e.fix!.guess).toBe(true);
    expect(fixOf('{"a": 1 // one\n}')).toMatchObject({ e: { code: "comment" }, fixed: '{"a": 1 \n}' });
    expect(fixOf('{/* c */"a": 1}').fixed).toBe('{"a": 1}');
    expect(fixOf('{"a" = 1}').fixed).toBe('{"a" : 1}');
    expect(fixOf('{"a" 1}').fixed).toBe('{"a": 1}');
    expect(fixOf("{“a”: 1}")).toMatchObject({ e: { code: "curly-quotes" }, fixed: '{"a": 1}' });
    // an apostrophe inside isn't the end of it
    expect(fixOf("{“note”: “Don’t panic”}").e.fix).toMatchObject({ guess: false });
    expect(fixOf('{"note": “Don’t panic”}')).toMatchObject({ e: { code: "curly-quotes" }, fixed: '{"note": "Don’t panic"}' });
    expect(fixOf('{"note": “said "hi" today”, "b": 1}').fixed).toBe('{"note": "said \\"hi\\" today", "b": 1}');
    expect(fixOf("['it's fine', 'ok']")).toMatchObject({ e: { code: "single-quotes", fix: { guess: true } }, fixed: "[\"it's fine\", 'ok']" });
    expect(fixOf('{"a":\u00a01}')).toMatchObject({ e: { code: "strange-space" }, fixed: '{"a": 1}' });
    expect(fixOf('[1; 2]').fixed).toBe("[1, 2]");
    expect(fixOf('{"a": hello}')).toMatchObject({ e: { code: "bare-word" }, fixed: '{"a": "hello"}' });
    // a word every JavaScript object happens to have
    expect(fixOf('{"a": constructor}')).toMatchObject({ e: { code: "bare-word" }, fixed: '{"a": "constructor"}' });
  });

  it("notices a closing bracket of the wrong kind", () => {
    const { e, fixed } = fixOf('{"a": [1, 2}');
    expect(e.code).toBe("mismatched");
    expect(fixed).toBe('{"a": [1, 2]');
  });

  it("recognises JSON Lines and several documents in a row", () => {
    const lines = '{"a":1}\n{"a":2}\n{"a":3}\n';
    const { e, fixed } = fixOf(lines);
    expect(e.code).toBe("several-documents");
    expect(e.message).toMatch(/JSON Lines: 3 documents/);
    expect(JSON.parse(fixed!)).toEqual([{ a: 1 }, { a: 2 }, { a: 3 }]);
    expect(fixOf("{}}").e.code).toBe("extra-closer");
    expect(fixOf('{"a":1} trailing').e.code).toBe("trailing");
  });

  it("keeps a partial tape up to the problem", () => {
    const r = parse('{"a": [1, 2], "b": {"c": tru');
    expect(r.ok).toBe(false);
    expect(r.tape.partial).toBe(true);
    expect(r.tape.count).toBeGreaterThanOrEqual(5);
  });

  it("never loops on input that ends inside an escape", () => {
    expect(parse('["\\').ok).toBe(false);
  });

  it("explains the empty case", () => {
    expect(fail("").code).toBe("empty");
  });
});

export const tapeOf = (text: string): Tape => ok(text).tape;

describe("the specimen tray", () => {
  it("gives every value a dot until there are too many, then groups them, never losing a kind", () => {
    expect(tray({ string: 3, number: 0, boolean: 1, null: 2 })).toMatchObject({ per: 1, compartments: [{ dots: 3 }, { dots: 0 }, { dots: 1 }, { dots: 2 }] });
    const big = tray({ string: 10_000, number: 2, boolean: 0, null: 0 });
    expect(big.per).toBe(Math.ceil(10_002 / DOTS));
    expect(big.compartments[1].dots).toBe(1);
  });
});

describe("small marks", () => {
  it("counts in gates of five, up to a cap", () => {
    expect(strokes(7)).toEqual({ groups: [5, 2], more: 0 });
    expect(strokes(30)).toEqual({ groups: [5, 5, 5, 5, 5], more: 5 });
    expect(strokes(0)).toEqual({ groups: [], more: 0 });
  });

  it("finds where a number's two spellings part ways", () => {
    expect(drift("12345678901234567890", "12345678901234567000")).toEqual({ width: 20, from: 17 });
    expect(drift("0.1", "0.1")).toEqual({ width: 3, from: null });
  });
});
