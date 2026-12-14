import { describe, expect, it } from "vitest";
import { plan } from "./repair";
import { buildRows, defaultOpen, landing } from "./rows";
import { hit, pick, strata, weights } from "./strata-core";
import { parse, resolvePointer } from "./tape";

const tapeOf = (text: string) => {
  const r = parse(text);
  if (!r.ok) throw new Error(r.error.message);
  return r.tape;
};

describe("the strata", () => {
  it("weighs each value by its minified size", () => {
    const text = '{ "ab": [1, 22], "c": "xyz" }';
    const tape = tapeOf(text);
    const w = weights(tape);
    expect(w[0]).toBe('{"ab":[1,22],"c":"xyz"}'.length);
    expect(w[resolvePointer(tape, text, "/ab")]).toBe("[1,22]".length);
  });

  it("lays values out in document order, proportional to their size, keys first", () => {
    const text = '{"ab":[1,22],"c":"xyz"}';
    const tape = tapeOf(text);
    const s = strata(tape);
    const total = text.length;
    const ab = resolvePointer(tape, text, "/ab");
    expect(s.kx[ab] * total).toBeCloseTo(1);
    expect(s.x0[ab] * total).toBeCloseTo(6);
    expect(s.x1[ab] * total).toBeCloseTo(12);
    const c = resolvePointer(tape, text, "/c");
    expect(s.x1[c] * total).toBeCloseTo(total - 1);
    expect(Array.from(s.byDepth[1])).toEqual([ab, c]);
  });

  it("finds the value under a point", () => {
    const text = '{"ab":[1,22],"c":"xyz"}';
    const tape = tapeOf(text);
    const s = strata(tape);
    const total = text.length;
    expect(hit(s, 1, 8 / total)).toBe(resolvePointer(tape, text, "/ab"));
    expect(hit(s, 2, 10.5 / total)).toBe(resolvePointer(tape, text, "/ab/1"));
    expect(pick(s, tape.maxDepth + 1, 3, 2, 10.5 / total)).toBe(resolvePointer(tape, text, "/ab/1"));
    // below a shallow leaf, the leaf
    expect(pick(s, tape.maxDepth + 1, 3, 2, 20 / total)).toBe(resolvePointer(tape, text, "/c"));
  });

  it("draws a partial document narrower than the band", () => {
    const r = parse('{"a": [1, 2, {"b": tru');
    const s = strata(r.tape, 0.5);
    expect(s.x1[0]).toBe(0.5);
  });
});

describe("the structure lens rows", () => {
  const text = '{"a":[1,2],"b":{"c":null},"d":[]}';
  const tape = tapeOf(text);

  it("reads open containers as an opening line, children and a closing line", () => {
    const rows = buildRows(tape, () => true);
    expect(rows.length).toBe(1 + 1 + 2 + 1 + 1 + 1 + 1 + 1 + 1);
    expect(Array.from(rows.close.slice(0, rows.length))).toEqual([0, 0, 0, 0, 1, 0, 0, 1, 0, 1]);
  });

  it("folds a container into one row", () => {
    const a = resolvePointer(tape, text, "/a");
    const rows = buildRows(tape, (n) => n !== a);
    expect(rows.length).toBe(7);
    expect(rows.rowOf[a + 1]).toBe(-1);
    expect(rows.rowOf[resolvePointer(tape, text, "/b/c")]).toBe(3);
  });

  it("steps over closing lines, however many close together, in the direction of travel", () => {
    const nested = '{"a":{"b":{"c":1}},"d":2}';
    const t = tapeOf(nested);
    const rows = buildRows(t, () => true);
    const c = rows.rowOf[resolvePointer(t, nested, "/a/b/c")];
    const d = rows.rowOf[resolvePointer(t, nested, "/d")];
    // "c" is followed by two closing lines: } for b, } for a
    expect(rows.close[c + 1]).toBe(1);
    expect(rows.close[c + 2]).toBe(1);
    expect(landing(rows, c + 1, c)).toBe(d);
    // and back up again, over the same two
    expect(landing(rows, d - 1, d)).toBe(c);
    // a page key that lands in the middle of a run of closers goes on to the next value
    expect(landing(rows, c + 2, c)).toBe(d);
    // at the very end there is nothing further: stay on the last value
    const last = rows.rowOf[resolvePointer(t, nested, "/d")];
    expect(landing(rows, last + 1, last)).toBe(last);
    expect(landing(rows, rows.length + 10, last)).toBe(last);
    expect(landing(rows, -5, last)).toBe(0);
  });

  it("opens everything in an ordinary document, two levels of a big one", () => {
    expect(defaultOpen(tape, resolvePointer(tape, text, "/b"))).toBe(true);
    const big = tapeOf(`[${Array.from({ length: 3000 }, (_, k) => `{"k":{"v":${k}}}`).join(",")}]`);
    expect(defaultOpen(big, 0)).toBe(true);
    expect(defaultOpen(big, 1)).toBe(true);
    expect(defaultOpen(big, 2)).toBe(false);
  });
});

describe("the treatment plan", () => {
  it("finds every problem it can repair, in the original text", () => {
    const text = "{\n  name: 'Pancit',\n  \"tags\": [\"instant\",],\n  \"price\": 25.50\n  \"ok\": True\n}";
    const p = plan(text);
    expect(p.steps.map((s) => s.code)).toEqual(["unquoted-key", "single-quotes", "trailing-comma", "missing-comma", "literal-spelling"]);
    expect(p.steps.map((s) => s.line)).toEqual([2, 2, 3, 4, 5]);
    expect(p.steps.every((s) => !s.guess)).toBe(true);
    expect(JSON.parse(p.text!)).toEqual({ name: "Pancit", tags: ["instant"], price: 25.5, ok: true });
    expect(p.text).toContain("25.50");
    expect(p.steps[2].before).toBe('"tags": ["instant",],');
    expect(p.steps[2].after).toBe('"tags": ["instant"],');
  });

  it("marks guesses as guesses", () => {
    const p = plan('{"a": [1, 2');
    expect(p.steps).toHaveLength(1);
    expect(p.steps[0].guess).toBe(true);
    expect(p.text).toBe('{"a": [1, 2]}');
  });

  it("stops where there is nothing safe to suggest, and says where", () => {
    const p = plan('{"a": 1,, "b": @}');
    expect(p.text).toBeNull();
    expect(p.stuck).not.toBeNull();
    expect(p.stuck!.line).toBe(1);
  });

  it("is empty for a valid document", () => {
    expect(plan('{"a":1}')).toMatchObject({ steps: [], text: '{"a":1}', stuck: null });
  });
});
