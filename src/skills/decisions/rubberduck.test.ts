import { describe, expect, it } from "vitest";
import { duckFrame, notesMarkdown, QUESTIONS, saysNo, type Mood } from "./rubberduck";

describe("rubber duck", () => {
  it("hears a no", () => {
    for (const a of ["no", "No.", "  nope, not yet", "haven't", "Not really", "didn't think to"]) expect(saysNo(a), a).toBe(true);
    for (const a of ["", "yes", "now that you mention it", "notes say otherwise", "nothing in them"]) expect(saysNo(a), a).toBe(false);
  });

  it("draws every frame at the same size, so nothing around it moves", () => {
    const moods: Mood[] = ["idle", "blink", "tilt", "celebrate"];
    for (const mood of moods) {
      for (let tick = 0; tick < 30; tick++) {
        const frame = duckFrame(mood, tick);
        expect(frame).toHaveLength(8);
        for (const line of frame) expect(line).toHaveLength(24);
      }
    }
    expect(duckFrame("blink", 0).join("\n")).toContain("-");
    expect(duckFrame("tilt", 0)[0]).toContain("?");
  });

  it("exports only what was answered", () => {
    const answers = QUESTIONS.map(() => "");
    answers[0] = "A 200.";
    answers[5] = "No.";
    const md = notesMarkdown({ answers, found: "yes", cause: "A stale cache key." });
    expect(md).toContain("## What did you expect to happen?\n\nA 200.");
    expect(md).toContain("## Have you checked the actual logs?\n\nNo.");
    expect(md).not.toContain("What actually happened?");
    expect(md).toContain("Yes: A stale cache key.");
  });
});
