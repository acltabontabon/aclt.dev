import { describe, expect, it } from "vitest";
import { LINES } from "./lines";
import { MENU } from "./menu";
import type { Line } from "./types";
import { beats, createVoice, mark, MEMORY } from "./voice";

/** Every pool in the corpus, flattened, with a name to complain about. */
function pools(): [string, readonly Line[]][] {
  const out: [string, readonly Line[]][] = [];
  const walk = (name: string, value: unknown) => {
    if (Array.isArray(value)) out.push([name, value as Line[]]);
    else if (value && typeof value === "object") for (const [key, inner] of Object.entries(value)) walk(`${name}.${key}`, inner);
  };
  for (const [key, value] of Object.entries(LINES)) walk(key, value);
  return out;
}

const seeded = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
};

describe("the noodle shop's lines", () => {
  const all = pools();

  it("has something to say everywhere", () => {
    for (const [name, pool] of all) expect(pool.length, name).toBeGreaterThanOrEqual(3);
    for (const dish of MENU) expect(LINES.serve[dish.id].length, dish.id).toBeGreaterThanOrEqual(3);
    expect(Object.values(LINES.musings).flat().length).toBeGreaterThanOrEqual(150);
  });

  it("keeps every line short enough for a subtitle", () => {
    for (const [name, pool] of all) {
      for (const line of pool) {
        const parts = beats(line);
        expect(parts.length, name).toBeLessThanOrEqual(3);
        for (const [speaker, words] of parts) {
          expect(words.length, `${name}: ${words}`).toBeLessThanOrEqual(120);
          expect(words.trim(), name).toBe(words);
          if (speaker === "cat") expect(words, "the cat does not use words").not.toMatch(/[a-z]{5,}/i);
        }
      }
    }
  });

  it("never says the same thing twice", () => {
    const seen = new Map<string, string>();
    for (const [name, pool] of all) {
      for (const line of pool) {
        const key = mark(line);
        expect(seen.get(key), `${name} repeats ${seen.get(key)}: ${JSON.stringify(line)}`).toBeUndefined();
        seen.set(key, name);
      }
    }
  });

  it("only leaves plain remarks as notes and partings", () => {
    for (const line of [...LINES.notes, ...LINES.leave]) expect(typeof line).toBe("string");
  });
});

describe("the chef's memory", () => {
  it("goes through a whole pool before repeating anything", () => {
    const voice = createVoice([], seeded(4));
    const pool = LINES.cat;
    const first = pool.map(() => mark(voice.say(pool)));
    expect(new Set(first).size).toBe(pool.length);
    const second = pool.map(() => mark(voice.say(pool)));
    expect(new Set(second).size).toBe(pool.length);
  });

  it("saves lines heard on an earlier visit for last", () => {
    const pool = LINES.bell;
    const heard = pool.slice(0, pool.length - 2).map(mark);
    const voice = createVoice(heard, seeded(9));
    const fresh = [mark(voice.say(pool)), mark(voice.say(pool))];
    expect(fresh.every((name) => !heard.includes(name))).toBe(true);
    expect(heard).toContain(mark(voice.say(pool)));
  });

  it("does not muse from the same drawer twice running", () => {
    const voice = createVoice([], seeded(21));
    const drawer = (line: Line) => Object.entries(LINES.musings).find(([, pool]) => pool.includes(line))?.[0];
    let last = "";
    for (let i = 0; i < 60; i++) {
      const now = drawer(voice.muse()) ?? "";
      expect(now).not.toBe(last);
      last = now;
    }
  });

  it("remembers a bounded number of lines, newest last", () => {
    const voice = createVoice([], seeded(2));
    for (let i = 0; i < 400; i++) voice.muse();
    const heard = voice.heard();
    expect(heard.length).toBeLessThanOrEqual(MEMORY);
    expect(new Set(heard).size).toBe(heard.length);
  });
});
