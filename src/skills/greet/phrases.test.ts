import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { PHRASES } from "./phrases";
import { templatePhrases } from "./templates";

describe("the phrase table", () => {
  it("covers every sentence the templates can write (add new ones at the end)", () => {
    const missing = templatePhrases().filter((phrase) => !PHRASES.includes(phrase));
    expect(missing).toEqual([]);
  });

  it("never changes what was already there: links in the wild point at these positions", () => {
    // the first 528 entries, as first shipped. Append after them; never edit them.
    const frozen = createHash("sha256").update(PHRASES.slice(0, 528).join("\n")).digest("hex").slice(0, 16);
    expect(frozen).toBe("8068571d277777af");
  });
});
