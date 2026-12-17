import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { EN } from "./corpus/en";
import { FIL } from "./corpus/fil";
import { TAGLISH } from "./corpus/taglish";
import { corpusPhrases } from "./generate";
import { PHRASES, SHARD_SIZE } from "./phrases";

describe("the phrase table", () => {
  it("covers every sentence the corpus can write (add new ones at the end)", () => {
    const missing = [EN, FIL, TAGLISH].flatMap(corpusPhrases).filter((phrase) => !PHRASES.includes(phrase));
    expect(missing).toEqual([]);
  });

  it("never changes what was already there: links in the wild point at these positions", () => {
    // All phrases before the longer cards and letters. Append after them; never edit them.
    const frozen = createHash("sha256").update(PHRASES.slice(0, 3047).join("\n")).digest("hex").slice(0, 16);
    expect(frozen).toBe("905367895b5f22f5");
  });

  it("is kept in full shards, numbered in order, only the last one still filling", () => {
    const shards = import.meta.glob<readonly string[]>("./phrases/[0-9][0-9][0-9].ts", { eager: true, import: "SHARD" });
    const names = Object.keys(shards).sort();
    expect(names).toEqual(names.map((_, i) => `./phrases/${String(i).padStart(3, "0")}.ts`));
    names.forEach((name, i) => expect(shards[name].length, name).toBe(i === names.length - 1 ? PHRASES.length - i * SHARD_SIZE : SHARD_SIZE));
    // the loader in payload.ts finds a sentence's shard by arithmetic, so the pieces must line up exactly
    expect(names.flatMap((name) => shards[name])).toEqual(PHRASES);
  });
});
