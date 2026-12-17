import { describe, expect, it } from "vitest";
import { arrangement, fitName, glances, labelRoom, layout, phaseAt, shorten, slotAngle, timeline, total, turn, verdictText } from "./scene";
import { appealLine, pickFrom, procedure, scenarioOf, SCENARIO, verdictWords } from "./words";

describe("layout", () => {
  it("keeps the aperture inside the orbit on any plate", () => {
    for (const [w, h] of [
      [1100, 460],
      [700, 420],
      [340, 400],
      [280, 300],
    ]) {
      const L = layout(w, h);
      expect(L.R).toBeLessThan(Math.min(L.rx, L.ry));
      expect(L.cx + L.rx).toBeLessThanOrEqual(w);
      expect(L.cy + L.ry).toBeLessThanOrEqual(h);
    }
  });
});

describe("arrangement", () => {
  it("sits everyone in docket order before a draw", () => {
    expect(arrangement(3, null)).toEqual({ pos: [0, 1, 2], total: 3 });
  });

  it("reorders an order", () => {
    expect(arrangement(3, { kind: "order", order: [2, 0, 1] }).pos).toEqual([1, 2, 0]);
  });

  it("seats teams together, a little apart", () => {
    const a = arrangement(4, { kind: "teams", teams: [[3, 0], [1, 2]] });
    expect(a.pos[3]).toBe(0);
    expect(a.pos[0]).toBe(1);
    expect(a.pos[1]).toBeGreaterThan(2);
    expect(a.total).toBeGreaterThan(4);
  });

  it("ignores a draw that doesn't match the docket", () => {
    expect(arrangement(2, { kind: "order", order: [2, 0, 1] }).pos).toEqual([0, 1]);
  });
});

describe("angles", () => {
  it("puts two seats left and right, and spreads more evenly", () => {
    expect(Math.cos(slotAngle(0, 2))).toBeCloseTo(-1);
    expect(Math.cos(slotAngle(1, 2))).toBeCloseTo(1);
    const a = [0, 1, 2, 3].map((i) => slotAngle(i, 4));
    for (let i = 1; i < 4; i++) expect(a[i] - a[i - 1]).toBeCloseTo(Math.PI / 2);
  });

  it("turns the short way round", () => {
    expect(turn(0.1, Math.PI * 2 - 0.1)).toBeCloseTo(-0.2);
    expect(turn(Math.PI * 2 - 0.1, 0.1)).toBeCloseTo(0.2);
  });
});

describe("labels", () => {
  it("gets shorter as the orbit gets crowded, and disappears when it's packed", () => {
    const L = layout(1000, 440);
    expect(labelRoom(L, Math.PI, 3)).toBeGreaterThan(labelRoom(L, -Math.PI / 2, 20));
    expect(labelRoom(L, Math.PI, 60)).toBe(0);
    expect(shorten("Sinigang na baboy", 8)).toBe("Sinigan…");
    expect(shorten("Ramen", 8)).toBe("Ramen");
  });
});

describe("timeline", () => {
  it("walks through the phases in order and finishes", () => {
    const tl = timeline(0);
    expect(phaseAt(0, tl).phase).toBe("intake");
    expect(phaseAt(tl.intake + 0.01, tl).phase).toBe("deliberate");
    expect(phaseAt(total(tl) + 0.01, tl)).toEqual({ phase: "done", p: 1 });
  });

  it("is quicker on appeal, never slower", () => {
    expect(total(timeline(1))).toBeLessThan(total(timeline(0)));
    expect(total(timeline(6))).toBeLessThanOrEqual(total(timeline(3)));
    expect(total(timeline(0))).toBeLessThan(4);
  });

  it("glances around without repeating a seat twice in a row", () => {
    const g = glances(42, 5, 12);
    expect(g).toHaveLength(12);
    for (let i = 1; i < g.length; i++) expect(g[i]).not.toBe(g[i - 1]);
    expect(glances(42, 5, 12)).toEqual(g);
  });
});

describe("the verdict's name", () => {
  it("is set in capitals with a full stop", () => {
    expect(verdictText("ramen")).toBe("RAMEN.");
    expect(verdictText("Yes!")).toBe("YES!");
  });

  it("is as large as the plate allows, and breaks long names", () => {
    const short = fitName("RAMEN.", 800, 300);
    const long = fitName("THE NEW KOREAN PLACE ON FIFTH.", 800, 300);
    expect(short.lines).toEqual(["RAMEN."]);
    expect(short.size).toBeGreaterThan(long.size);
    expect(long.lines.length).toBeGreaterThan(1);
    expect(long.plain).toBe(false);
    expect(fitName("SUPERCALIFRAGILISTICEXPIALIDOCIOUSLY.", 200, 100).plain).toBe(true);
  });
});

describe("words", () => {
  it("recognises kinds of questions", () => {
    expect(scenarioOf("What are we eating?").id).toBe("eat");
    expect(scenarioOf("who leads retro").id).toBe("lead");
    expect(scenarioOf("who's buying coffee").id).toBe("coffee");
    expect(scenarioOf("Pick a colour").id).toBe("other");
  });

  it("says the same thing for the same run", () => {
    const a = verdictWords({ kind: "one", index: 0 }, "one", SCENARIO.eat, 9);
    expect(verdictWords({ kind: "one", index: 0 }, "one", SCENARIO.eat, 9)).toEqual(a);
    expect(a.kicker).toBe("Accountability transferred");
    expect(verdictWords({ kind: "exec", yes: false }, "one", SCENARIO.other, 3, "Ramen").line).toMatch(/Ramen/);
    expect(verdictWords({ kind: "order", order: [0] }, "order", SCENARIO.other, 3).kicker).toBe("Corporate reorganisation");
  });

  it("notices some appeals and lets the rest pass", () => {
    expect(appealLine(1, SCENARIO.eat, "Ramen")).toBe("Appeal submitted.");
    expect(appealLine(2, SCENARIO.eat, "Ramen")).toBeNull();
    expect(appealLine(5, SCENARIO.eat, "Ramen")).toBe("Perhaps you should just order the Ramen.");
  });

  it("always picks something, whatever the seed", () => {
    for (let seed = 0; seed < 5000; seed++) expect(pickFrom(["a", "b", "c"], seed * 7919 + 2 ** 31, seed % 5)).toBeDefined();
  });

  it("never repeats a procedure line in one run", () => {
    for (let seed = 0; seed < 50; seed++) expect(new Set(procedure(seed)).size).toBe(3);
  });
});
