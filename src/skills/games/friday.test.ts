import { describe, expect, it } from "vitest";
import { apply, clock, destination, FIRST, SCENES, START, targets, traces, type Meters } from "./friday";

interface Path {
  scenes: string[];
  ending: string;
  meters: Meters;
}

/** Every playthrough: each choice in each scene, following the meters. */
function playthroughs(): Path[] {
  const out: Path[] = [];
  const walk = (id: string, meters: Meters, trail: string[]) => {
    const scene = SCENES[id];
    expect(scene, `scene "${id}" exists`).toBeDefined();
    if (trail.length > 20) throw new Error(`path does not end: ${trail.join(" → ")}`);
    if (scene.choices.length === 0) {
      out.push({ scenes: trail, ending: id, meters });
      return;
    }
    for (const choice of scene.choices) {
      const next = apply(meters, choice.effects);
      walk(destination(choice, next), next, [...trail, id]);
    }
  };
  walk(FIRST, START, []);
  return out;
}

describe("Friday Deployment Simulator", () => {
  const paths = playthroughs();

  it("points only at scenes that exist", () => {
    for (const scene of Object.values(SCENES)) {
      for (const choice of scene.choices) {
        for (const to of targets(choice)) expect(SCENES[to], `${scene.id} → ${to}`).toBeDefined();
      }
    }
  });

  it("ends every path, in 4 to 8 decisions", () => {
    expect(paths.length).toBeGreaterThan(10);
    for (const path of paths) {
      expect(SCENES[path.ending].ending, path.scenes.join(" → ")).toBeDefined();
      expect(path.scenes.length).toBeGreaterThanOrEqual(4);
      expect(path.scenes.length).toBeLessThanOrEqual(8);
    }
  });

  it("reaches every scene and every ending in some playthrough", () => {
    const seen = new Set(paths.flatMap((p) => [...p.scenes, p.ending]));
    for (const id of Object.keys(SCENES)) expect(seen.has(id), `"${id}" is reachable`).toBe(true);
  });

  it("gives each scene two to four choices, and endings none", () => {
    for (const scene of Object.values(SCENES)) {
      if (scene.ending) expect(scene.choices).toHaveLength(0);
      else {
        expect(scene.choices.length).toBeGreaterThanOrEqual(2);
        expect(scene.choices.length).toBeLessThanOrEqual(4);
      }
    }
  });

  it("rewards care: the careful path ends well, the reckless one does not", () => {
    const careful = paths.filter((p) => SCENES[p.ending].ending!.tone === "good");
    const reckless = paths.filter((p) => SCENES[p.ending].ending!.tone === "bad");
    expect(careful.length).toBeGreaterThan(0);
    expect(reckless.length).toBeGreaterThan(0);
    // always taking the first (most careful) choice ends well
    let id = FIRST;
    let meters = START;
    while (SCENES[id].choices.length > 0) {
      const choice = SCENES[id].choices[0];
      meters = apply(meters, choice.effects);
      id = destination(choice, meters);
    }
    expect(SCENES[id].ending!.tone).toBe("good");
  });

  it("keeps the survival ending word for word", () => {
    const e = SCENES.survived.ending!;
    expect(e.banner).toBe("DEPLOYMENT COMPLETE");
    expect(e.rows).toEqual([
      ["Production stability", "Questionable"],
      ["Engineering morale", "Recovering"],
      ["Stakeholder confidence", "Unreasonably high"],
    ]);
    expect(e.lines).toEqual(["You have survived Friday.", "Please do not make this a habit."]);
  });

  it("tells the time", () => {
    expect(clock(120)).toBe("4:00 PM");
    expect(clock(85)).toBe("4:35 PM");
    expect(clock(0)).toBe("6:00 PM");
    expect(clock(-370)).toBe("12:10 AM");
  });
});

describe("the post-incident graph", () => {
  it("traces every meter from the start across each decision, on the floor past the weekend", () => {
    const after = { ...START, stability: 10, time: -30 };
    const t = traces([START, after]);
    expect(t.map((x) => x.meter)).toEqual(["stability", "morale", "confidence", "time"]);
    expect(t[0].points).toEqual([
      { x: 0, y: 0.5 },
      { x: 1, y: 1 },
    ]);
    expect(t[3].points[1].y).toBe(0);
  });
});
