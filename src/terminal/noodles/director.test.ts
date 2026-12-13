import { describe, expect, it } from "vitest";
import { checkScript, createPlaylist, enter, retell, say, type Script } from "./director";
import { EVENINGS } from "./stories/evenings";
import { STORIES } from "./stories";

/**
 * The director's scripts: every scene is coherent (people arrive before
 * they speak, nobody arrives twice, no more people than stools), every
 * older story retells cleanly whichever branch it takes, and the playlist
 * respects who is already sitting there.
 */

/** A small, repeatable source of randomness. */
function seeded(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

describe("the scenes", () => {
  it("are all coherent", () => {
    expect(EVENINGS.flatMap(checkScript)).toEqual([]);
  });

  it("have unique ids", () => {
    const ids = EVENINGS.map((script) => script.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("retell every older story, along several branches, without a visitor in them", () => {
    for (let seed = 1; seed <= 6; seed++) {
      const random = seeded(seed);
      for (const story of STORIES) {
        const script = retell(story, random);
        expect(checkScript(script), story.id).toEqual([]);
        expect(script.cast).toHaveLength(1);
        // nobody waits for an answer: no step is addressed to the visitor
        expect(script.steps.some((step) => step.do === "say" && (step.who as string) === "you")).toBe(false);
      }
    }
  });
});

describe("the playlist", () => {
  const solo = (id: string, who: Script["cast"][number], extra: Partial<Script> = {}): Script => ({ id, cast: [who], steps: [enter(who), say(who, id)], ...extra });

  it("never brings in someone who is already there, or more people than stools", () => {
    const pair: Script = { id: "pair", cast: ["bea", "carlo"], steps: [enter("bea"), enter("carlo")] };
    const list = createPlaylist([solo("a", "office"), pair], [], {}, seeded(3));
    expect(list.next("rain", 1, new Set(["office"]))).toBeUndefined();
    expect(list.next("rain", 2, new Set(["office"]))?.id).toBe("pair");
  });

  it("shows new scenes before ones seen on earlier visits", () => {
    const list = createPlaylist([solo("old", "office"), solo("new", "student")], ["old"], {}, seeded(5));
    expect(list.next("rain", 3, new Set())?.id).toBe("new");
  });

  it("tells a regular's story in order, one chapter a visit", () => {
    const all = [solo("one", "junior", { chapter: 1, arc: "junior" }), solo("two", "junior", { chapter: 2, arc: "junior" })];
    const first = createPlaylist(all, [], {}, seeded(1));
    expect(first.next("rain", 3, new Set())?.id).toBe("one");
    expect(first.next("rain", 3, new Set())).toBeUndefined();
    const later = createPlaylist(all, first.seen(), first.met(), seeded(1));
    expect(later.next("rain", 3, new Set())?.id).toBe("two");
  });

  it("finds a script with someone speaking before arriving", () => {
    const broken: Script = { id: "broken", cast: ["office"], steps: [say("office", "Hello?"), enter("office")] };
    expect(checkScript(broken).join("\n")).toContain("before arriving");
  });
});
