import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { EN } from "./corpus/en";
import { FIL } from "./corpus/fil";
import { TAGLISH } from "./corpus/taglish";
import { corpusPhrases } from "./generate";
import { PHRASES } from "./phrases";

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
});
