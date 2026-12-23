import { describe, expect, it } from "vitest";
import { PROMPT, PROMPTS } from "./prompts";
import { cycleKind, EMPTY, inlineCode, nextPrompt, pathFor, piecesOf, reduce, sections, summary, suspect, type Action, type Thinking } from "./thinking";
import { arrival, LINES, Speaker } from "./words";

const run = (...actions: Action[]): Thinking => actions.reduce(reduce, EMPTY);

describe("a thinking session", () => {
  it("starts empty and asks nothing until asked", () => {
    expect(EMPTY.entries).toHaveLength(0);
    expect(EMPTY.prompt).toBeNull();
  });

  it("labels the first note as the problem and the rest as noticed", () => {
    const s = run({ type: "write", text: "Prices are stale." }, { type: "write", text: "Only in production." });
    expect(s.entries.map((e) => e.kind)).toEqual(["problem", "note"]);
    expect(s.entries.map((e) => e.id)).toEqual([1, 2]);
  });

  it("ignores blank notes and trims only the ends", () => {
    const s = run({ type: "write", text: "   \n  " }, { type: "write", text: "\n  indented\n    code\n\n" });
    expect(s.entries).toHaveLength(1);
    expect(s.entries[0].text).toBe("  indented\n    code");
  });

  it("files an answer under the question it answered, labelled as that question suggests", () => {
    const s = run({ type: "write", text: "The problem." }, { type: "ask", path: "assume" }, { type: "write", text: "That the CDN is purged." });
    expect(s.entries[1].prompt).toBe("true");
    expect(s.entries[1].kind).toBe("assumption");
    expect(s.prompt).toBeNull();
  });

  it("drifts through kinds of question when nobody chooses, never repeating one", () => {
    let s = EMPTY;
    const seen: string[] = [];
    for (let i = 0; i < PROMPTS.length; i++) {
      s = reduce(s, { type: "ask" });
      if (!s.prompt) break;
      seen.push(s.prompt);
      s = reduce(s, { type: "dismiss" });
    }
    expect(new Set(seen).size).toBe(seen.length);
    // understand first, then doubt, then shrink, then move forward
    expect(PROMPT[seen[0]].path).toBe("understand");
    expect(PROMPT[seen[2]].path).toBe("assume");
    expect(PROMPT[seen[4]].path).toBe("simplify");
    expect(PROMPT[seen[6]].path).toBe("forward");
    // decisions only when asked for, or once every other question has been asked
    const others = PROMPTS.filter((p) => p.path !== "decide").length;
    expect(seen.findIndex((id) => PROMPT[id].path === "decide")).toBe(others);
    expect(seen).toHaveLength(PROMPTS.length);
  });

  it("keeps to a chosen kind of question, then moves on when it runs out", () => {
    let s = reduce(EMPTY, { type: "ask", path: "decide" });
    const decide = PROMPTS.filter((p) => p.path === "decide");
    for (let i = 1; i < decide.length; i++) s = reduce(s, { type: "another" });
    expect(s.asked.map((id) => PROMPT[id].path)).toEqual(decide.map(() => "decide"));
    expect(pathFor(s)).toBe("forward");
  });

  it("runs out of questions honestly", () => {
    let s = EMPTY;
    for (let i = 0; i < PROMPTS.length + 3; i++) s = reduce(s, { type: "another" });
    for (let i = 0; i < PROMPTS.length + 3; i++) s = reduce(s, { type: "ask" });
    expect(new Set(s.asked).size).toBe(PROMPTS.length);
    expect(nextPrompt(s)).toBeNull();
  });

  it("edits in place, and an emptied note is gone", () => {
    let s = run({ type: "write", text: "one" }, { type: "write", text: "two" });
    s = reduce(s, { type: "edit", id: 1, text: "uno" });
    expect(s.entries.map((e) => e.text)).toEqual(["uno", "two"]);
    s = reduce(s, { type: "edit", id: 2, text: "   " });
    expect(s.entries.map((e) => e.id)).toEqual([1]);
  });

  it("cycles a label through every kind", () => {
    const seen = new Set([cycleKind("note")]);
    let k = cycleKind("note");
    for (let i = 0; i < 4; i++) seen.add((k = cycleKind(k)));
    expect([...seen].sort()).toEqual(["assumption", "next", "note", "problem"]);
  });

  it("keeps the last line as a note when the thinking goes on, and never files it under another ending", () => {
    const s = run({ type: "write", text: "the page is stale" }, { type: "end", ending: "solved" }, { type: "conclude", text: "It was the CDN." }, { type: "resume" }, { type: "end", ending: "next" });
    expect(s.conclusion).toBe("");
    expect(s.entries.map((e) => [e.kind, e.text])).toEqual([["problem", "the page is stale"], ["note", "It was the CDN."]]);
    expect(summary(s)).not.toContain("Next experiment");
    // nothing written at the end: nothing added
    expect(run({ type: "write", text: "a" }, { type: "end", ending: "enough" }, { type: "resume" }).entries).toHaveLength(1);
  });

  it("never drops a note, however many there are", () => {
    let s = EMPTY;
    for (let i = 0; i < 120; i++) s = reduce(s, { type: "write", text: `note ${i}` });
    expect(s.entries).toHaveLength(120);
  });

  it("forgets everything but never reuses an id", () => {
    const s = run({ type: "write", text: "a" }, { type: "ask" }, { type: "end", ending: "solved" }, { type: "conclude", text: "x" }, { type: "forget" });
    expect(s.entries).toEqual([]);
    expect(s.asked).toEqual([]);
    expect(s.ending).toBeNull();
    expect(s.conclusion).toBe("");
    expect(reduce(s, { type: "write", text: "b" }).entries[0].id).toBe(2);
  });
});

describe("laying text out", () => {
  it("sets fenced and indented code apart from prose", () => {
    const pieces = piecesOf("It fails here:\n```ts\nawait flush()\nawait commit()\n```\nThen nothing.\n\n    at a (x.js:1)\n    at b (y.js:2)\nEnd.");
    expect(pieces).toEqual([
      { type: "text", text: "It fails here:" },
      { type: "code", lang: "ts", text: "await flush()\nawait commit()" },
      { type: "text", text: "Then nothing." },
      { type: "code", text: "at a (x.js:1)\nat b (y.js:2)" },
      { type: "text", text: "End." },
    ]);
  });

  it("leaves a single indented line as prose, and an unclosed fence as code to the end", () => {
    expect(piecesOf("  just one\nline")).toEqual([{ type: "text", text: "  just one\nline" }]);
    expect(piecesOf("```\nopen")).toEqual([{ type: "code", text: "open" }]);
  });

  it("splits inline code", () => {
    expect(inlineCode("call `flush()` first")).toEqual([
      { code: false, text: "call " },
      { code: true, text: "flush()" },
      { code: false, text: " first" },
    ]);
  });
});

describe("words the duck notices", () => {
  it("quotes a certain-sounding phrase exactly as written", () => {
    expect(suspect("It Obviously isn't the cache")).toBe("Obviously");
    expect(suspect("this should just work, nothing changed")).toBe("should just work");
    expect(suspect("The cache was flushed at 10:02.")).toBeNull();
  });

  it("does not read code", () => {
    expect(suspect("```\nif (always) never()\n```")).toBeNull();
    expect(suspect("the `always` flag")).toBeNull();
  });
});

describe("the notes, handed over", () => {
  const session = run(
    { type: "write", text: "Stale prices for five minutes." },
    { type: "write", text: "Only in production." },
    { type: "ask", path: "assume" },
    { type: "write", text: "The CDN is purged.\n  (never checked)" },
    { type: "end", ending: "next" },
    { type: "conclude", text: "Purge one URL and watch the Age header." },
  );

  it("groups only what was written, in the order written", () => {
    expect(sections(session).map((s) => s.heading)).toEqual(["The problem", "Observations", "Assumptions to verify", "Next experiment"]);
    expect(sections(session)[3].items[0]).toBe("Purge one URL and watch the Age header.");
  });

  it("is Markdown, with multi-line notes kept inside their bullet", () => {
    const md = summary(session);
    expect(md).toContain("# Rubber duck notes\n\n## The problem\n\nStale prices for five minutes.\n");
    expect(md).toContain("## Observations\n\n- Only in production.\n");
    expect(md).toContain("- The CDN is purged.\n    (never checked)\n");
    expect(md.endsWith("\n")).toBe(true);
    expect(md).not.toMatch(/\n{3,}/);
  });

  it("says how it ended without inventing anything", () => {
    expect(summary(run({ type: "write", text: "x" }, { type: "end", ending: "solved" }))).toContain("## Conclusion\n\nFigured it out.");
    expect(summary(run({ type: "write", text: "x" }, { type: "end", ending: "enough" }))).toContain("## Where I left it\n\nStopped here for now.");
    expect(summary(run({ type: "write", text: "x" }, { type: "end", ending: "next" }))).not.toContain("Next experiment");
  });
});

describe("the duck's voice", () => {
  it("doesn't repeat itself while it has something else to say", () => {
    const speaker = new Speaker(7);
    const said = LINES.poke.map(() => speaker.say("poke"));
    expect(new Set(said).size).toBe(LINES.poke.length);
  });

  it("is the same for the same seed", () => {
    const a = new Speaker(3);
    const b = new Speaker(3);
    expect([a.say("capture"), a.say("capture")]).toEqual([b.say("capture"), b.say("capture")]);
    expect(arrival(5)).toBe(arrival(5));
  });

  it("quotes the visitor's word, capitalised when it opens the line", () => {
    const speaker = new Speaker(1);
    const lines = LINES.suspect.map(() => speaker.say("suspect", { word: "obviously" }));
    for (const line of lines) expect(line.toLowerCase()).toContain("“obviously”");
    for (const line of lines) if (line.startsWith("“")) expect(line.startsWith("“Obviously”")).toBe(true);
  });

  it("answers the first note and then only now and then, never twice in a row", () => {
    const speaker = new Speaker(11);
    expect(speaker.speaks(0, -2)).toBe(true);
    let last = 0;
    let count = 0;
    for (let i = 1; i < 40; i++) {
      if (speaker.speaks(i, last)) {
        expect(last).not.toBe(i - 1);
        last = i;
        count++;
      }
    }
    expect(count).toBeGreaterThan(2);
    expect(count).toBeLessThan(20);
  });
});
