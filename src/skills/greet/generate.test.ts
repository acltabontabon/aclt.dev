import { describe, expect, it } from "vitest";
import { EN } from "./corpus/en";
import { FIL } from "./corpus/fil";
import { TAGLISH } from "./corpus/taglish";
import type { LanguageCorpus, Line } from "./corpus/types";
import { generate } from "./generate";
import { OCCASIONS, RELATIONS, TONES, type Occasion, type Tone } from "./payload";
import { occasionInfo } from "./templates";

const CORPORA: [string, LanguageCorpus][] = [
  ["en", EN],
  ["fil", FIL],
  ["taglish", TAGLISH],
];
const text = (line: Line) => (typeof line === "string" ? line : line.t);
const input = (occasion: Occasion, tone: Tone, seed: number) => ({ occasion, custom: "passing the bar", to: "Maya", tone, relation: "friend" as const, seed });

describe("the corpora", () => {
  for (const [lang, corpus] of CORPORA) {
    describe(lang, () => {
      it("has something for every occasion and every slot", () => {
        for (const occasion of OCCASIONS) {
          const pool = corpus.occasions[occasion];
          expect(pool, occasion).toBeDefined();
          for (const kind of ["sincere", "playful", "absurd"] as const) expect(pool.headlines[kind].length, `${occasion} ${kind}`).toBeGreaterThan(1);
          for (const slot of ["openings", "observations", "absurd", "wishes"] as const) expect(pool[slot].length, `${occasion} ${slot}`).toBeGreaterThan(4);
        }
        for (const relation of RELATIONS) expect(corpus.relation[relation].length).toBeGreaterThan(1);
      });

      it("keeps to the writing rules", () => {
        for (const occasion of OCCASIONS) {
          const pool = corpus.occasions[occasion];
          for (const line of pool.openings) expect(text(line), `opening for ${occasion}`).toContain("{to}");
          for (const kind of ["sincere", "playful", "absurd"] as const) {
            for (const headline of pool.headlines[kind]) {
              expect(headline.length, headline).toBeLessThanOrEqual(46);
              expect(headline.replace(/\{WHAT\}/g, ""), headline).toBe(headline.replace(/\{WHAT\}/g, "").toUpperCase());
            }
          }
          for (const line of [...pool.openings, ...pool.observations, ...pool.absurd, ...pool.wishes]) {
            expect(text(line).length, text(line)).toBeLessThanOrEqual(180);
            expect(text(line), text(line)).not.toMatch(/[\u{1F300}-\u{1FAFF}]/u);
          }
        }
        for (const line of corpus.ps) expect(line.startsWith("P.S."), line).toBe(true);
      });
    });
  }
});

describe("generate", () => {
  it("gives the same greeting for the same seed", () => {
    expect(generate(EN, input("birthday", "witty", 7))).toEqual(generate(EN, input("birthday", "witty", 7)));
  });

  it("varies a lot across seeds", () => {
    for (const tone of TONES) {
      const bodies = new Set(Array.from({ length: 30 }, (_, seed) => generate(EN, input("birthday", tone, seed + 1)).body));
      expect(bodies.size, tone).toBeGreaterThan(20);
    }
  });

  it("names the recipient and never repeats a sentence", () => {
    for (const [, corpus] of CORPORA) {
      for (const occasion of OCCASIONS) {
        for (const tone of TONES) {
          for (let seed = 1; seed <= 12; seed++) {
            const result = generate(corpus, input(occasion, tone, seed));
            expect(result.body).toContain("Maya");
            expect(new Set(result.used).size).toBe(result.used.length);
            expect(result.headline.length).toBeGreaterThan(0);
            expect(result.body).not.toMatch(/\{to\}|\{what\}|\{WHAT\}/);
          }
        }
      }
    }
  });

  it("keeps partner-only lines for partners", () => {
    for (const [, corpus] of CORPORA) {
      const partnerOnly = new Set<string>();
      for (const occasion of OCCASIONS) {
        const pool = corpus.occasions[occasion];
        for (const line of [...pool.openings, ...pool.observations, ...pool.absurd, ...pool.wishes]) {
          if (typeof line !== "string" && !line.rel.includes("colleague")) partnerOnly.add(line.t);
        }
      }
      for (const occasion of OCCASIONS) {
        for (let seed = 1; seed <= 20; seed++) {
          const result = generate(corpus, { ...input(occasion, "wholesome", seed), relation: "colleague" });
          for (const used of result.used) expect(partnerOnly.has(used), used).toBe(false);
        }
      }
    }
  });

  it("keeps sensitive occasions gentle, whatever the personality", () => {
    for (const occasion of OCCASIONS.filter((o) => occasionInfo(o).sensitive)) {
      const result = generate(EN, input(occasion, "spicy", 3));
      expect(result.softened).toBe(true);
      expect(result.body).not.toMatch(/^P\.S\./m);
    }
  });

  it("passes over recently shown sentences while there are others", () => {
    const first = generate(EN, input("birthday", "witty", 11));
    const second = generate(EN, { ...input("birthday", "witty", 11), avoid: new Set(first.used) });
    const overlap = second.used.filter((used) => first.used.includes(used));
    expect(overlap.length).toBeLessThan(first.used.length / 2);
  });
});

describe("notes, cards and letters", () => {
  for (const [lang, corpus] of CORPORA) {
    it(`keeps every ${lang} letter personal, complete and shareable`, () => {
      for (const occasion of OCCASIONS) {
        for (const tone of TONES) {
          for (const relation of RELATIONS) {
            const options = { ...input(occasion, tone, 31), relation, to: "M".repeat(60), custom: "X".repeat(60) };
            const letter = generate(corpus, { ...options, length: "letter" });
            const note = generate(corpus, { ...options, length: "note" });
            expect(letter.body).toContain(options.to);
            expect(letter.body.length).toBeLessThanOrEqual(900);
            expect(letter.headline.length).toBeLessThanOrEqual(90);
            expect(letter.body.length).toBeGreaterThan(note.body.length);
            expect(corpus.personal[relation].some((line) => letter.body.includes(line))).toBe(true);
            expect(letter.body).not.toMatch(/\{to\}|\{what\}|\{WHAT\}/);
            if (letter.softened) expect(letter.body).not.toMatch(/^P\.S\./m);
          }
        }
      }
    });
  }
});
