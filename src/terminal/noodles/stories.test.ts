import { describe, expect, it } from "vitest";
import { check, checkAll, createBook, final } from "./talk";
import type { Scenario } from "./types";

/**
 * The conversation corpus, checked file by file (a broken file fails only
 * its own test): every reference resolves, every node can be reached, no
 * conversation goes round in circles, ways out never lead to another
 * question, scenes carry on without the visitor, the cat says no words.
 */

const files = import.meta.glob<Record<string, unknown>>("./stories/*.ts");

const storiesIn = (mod: Record<string, unknown>) => Object.values(mod).filter(Array.isArray).flat() as Scenario[];

describe("the conversation corpus", () => {
  for (const [path, load] of Object.entries(files)) {
    if (path.endsWith("index.ts") || path.endsWith("pools.ts")) continue;
    it(`${path} is coherent`, async () => {
      const stories = storiesIn(await load());
      expect(stories.length).toBeGreaterThan(0);
      expect(stories.flatMap(check)).toEqual([]);
    });
  }

  it("has no clashing ids, and enough to go round", async () => {
    const { STORIES } = await import("./stories");
    expect(checkAll(STORIES)).toEqual([]);
    const count = (kind: Scenario["kind"]) => STORIES.filter((story) => story.kind === kind).length;
    expect(count("chat")).toBeGreaterThanOrEqual(1);
    expect(count("scene")).toBeGreaterThanOrEqual(1);
    expect(count("dilemma")).toBeGreaterThanOrEqual(1);
  });

  it("every story can end", async () => {
    const { STORIES } = await import("./stories");
    for (const story of STORIES) expect(Object.values(story.nodes).some(final), story.id).toBe(true);
  });
});

describe("the book of stories", () => {
  const story = (id: string, extra: Partial<Scenario> = {}): Scenario => ({ id, kind: "chat", theme: "life", start: "a", nodes: { a: { say: [["chef", id]] } }, ...extra });

  it("tells every story before repeating one", () => {
    const all = ["a", "b", "c", "d"].map((id) => story(id));
    const book = createBook(all);
    const told = [book.next("chat", "rain"), book.next("chat", "rain"), book.next("chat", "rain"), book.next("chat", "rain")].map((s) => s?.id);
    expect(new Set(told).size).toBe(4);
    expect(book.next("chat", "rain")).toBeDefined();
  });

  it("puts stories from earlier visits last", () => {
    const all = ["a", "b", "c"].map((id) => story(id));
    const book = createBook(all, ["a", "b"]);
    expect(book.next("chat", "rain")?.id).toBe("c");
  });

  it("keeps to the weather", () => {
    const book = createBook([story("dawn-only", { sky: ["dawn"] })]);
    expect(book.next("chat", "rain")).toBeUndefined();
    expect(book.next("chat", "dawn")?.id).toBe("dawn-only");
  });

  it("tells a regular's story in order, one chapter a visit", () => {
    const scene = (id: string, chapter?: number): Scenario => ({ ...story(id), kind: "scene", guest: "junior", chapter });
    const all = [scene("one", 1), scene("two", 2), scene("plain")];
    const first = createBook(all, [], {}, () => 0);
    expect(first.scene("junior", "rain")?.id).toBe("one");
    expect(first.scene("junior", "rain")?.id).toBe("plain");
    expect(first.met()).toEqual({ junior: 1 });
    const next = createBook(all, first.seen(), first.met(), () => 0);
    expect(next.scene("junior", "rain")?.id).toBe("two");
  });

  it("finds broken stories", () => {
    const broken: Scenario = {
      id: "broken",
      kind: "chat",
      theme: "life",
      start: "a",
      nodes: {
        a: { say: [["chef", "Well?"]], ask: [{ say: "Leave me be.", to: "b", tone: "decline" }, { say: "Hm.", to: "nowhere" }] },
        b: { say: [["chef", "And why is that?"]], ask: [{ say: "x", to: "a" }, { say: "y", to: "c" }] },
        c: { say: [["cat", "I have opinions."]] },
        lost: { say: [["chef", "Nobody hears this."]] },
      },
    };
    const problems = check(broken).join("\n");
    expect(problems).toContain("nowhere");
    expect(problems).toContain("way out");
    expect(problems).toContain("circle");
    expect(problems).toContain("the cat said words");
    expect(problems).toContain("never be reached");
  });
});
