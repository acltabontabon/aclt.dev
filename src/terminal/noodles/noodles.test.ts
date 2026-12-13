import { describe, expect, it } from "vitest";
import { ALL, createRemarks } from "./remarks";
import { add, createBowl, grab, moveHold, MOUTH, refill, remaining, step, type Event } from "./sim";
import { variety, VARIETIES } from "./varieties";

/** A small, repeatable source of randomness. */
function seeded(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

describe("the remarks", () => {
  it("are short, and each is said only once in the collection", () => {
    for (const line of ALL) {
      expect(line.trim(), line).toBe(line);
      expect(line.length, line).toBeLessThanOrEqual(90);
    }
    expect(new Set(ALL).size).toBe(ALL.length);
  });

  it("don't repeat until everything for that moment has had its turn", () => {
    // a randomness that always chooses to speak
    const remarks = createRemarks([], () => 0);
    const said = Array.from({ length: 13 }, () => remarks.about("refill"));
    expect(new Set(said).size).toBe(13);
    // and then they come round again
    expect(remarks.about("refill")).toBeTruthy();
  });

  it("usually say nothing", () => {
    const remarks = createRemarks([], seeded(4));
    const said = Array.from({ length: 200 }, () => remarks.about("eat")).filter(Boolean);
    expect(said.length).toBeGreaterThan(40);
    expect(said.length).toBeLessThan(130);
  });
});

describe("the bowl", () => {
  const run = (bowl: ReturnType<typeof createBowl>, v = variety("aldente"), seconds = 1) => {
    const events: Event[] = [];
    for (let i = 0; i < seconds * 60; i++) events.push(...step(bowl, v, 1 / 60));
    return events;
  };

  it("keeps every noodle in the bowl, whatever the variety", () => {
    for (const v of VARIETIES) {
      const bowl = createBowl(v, seeded(7));
      expect(bowl.strands).toHaveLength(v.strands);
      run(bowl, v, 20);
      for (const s of bowl.strands) {
        for (let i = 0; i < s.n; i++) {
          expect(Number.isFinite(s.x[i] + s.z[i] + s.y[i])).toBe(true);
          expect(Math.hypot(s.x[i], s.z[i])).toBeLessThan(1.06);
          expect(s.y[i]).toBeGreaterThanOrEqual(0);
          if (!v.lift) expect(s.y[i]).toBeLessThan(0.01);
        }
      }
    }
  });

  it("eats a noodle lifted high enough, and lets the bowl be emptied and refilled", () => {
    const v = variety("aldente");
    const bowl = createBowl(v, seeded(3));
    const s = bowl.strands[0];
    // chopsticks right on the first noodle's middle
    const i = 15;
    const events = grab(bowl, (x, z, y) => Math.hypot(x - s.x[i], z - s.z[i], y - s.y[i]), 0.05);
    expect(events).toEqual([{ type: "tap" }]);
    expect(bowl.hold?.id).toBe(s.id);
    let eaten: Event[] = [];
    for (let k = 0; k < 120 && !eaten.length; k++) {
      moveHold(bowl, s.x[i], s.z[i], (k / 120) * (MOUTH + 0.3));
      eaten = step(bowl, v, 1 / 60).filter((e) => e.type === "eaten");
    }
    expect(eaten).toEqual([{ type: "eaten", what: "noodle" }]);
    run(bowl, v, 2);
    expect(remaining(bowl)).toBe(v.strands - 1);
    expect(refill(bowl, v)).toBe(1);
    run(bowl, v, 3);
    expect(bowl.strands).toHaveLength(v.strands);
  });

  it("lets something dropped in land with a plop and float", () => {
    const v = variety("aldente");
    const bowl = createBowl(v, seeded(9));
    add(bowl, "egg");
    const events = run(bowl, v, 2);
    expect(events.some((e) => e.type === "plop" && e.kind === "egg")).toBe(true);
    expect(bowl.pieces.every((p) => p.y === 0)).toBe(true);
  });
});
