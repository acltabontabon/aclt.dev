import { describe, expect, it } from "vitest";
import { frame, HEIGHT, plain, WIDTH } from "./outdoors";

describe("outdoors", () => {
  it("draws every frame at the same size", () => {
    for (let tick = 0; tick < 400; tick += 7) {
      for (const rain of [false, true]) {
        const lines = plain(frame(tick, rain));
        expect(lines).toHaveLength(HEIGHT);
        for (const line of lines) expect(line).toHaveLength(WIDTH);
      }
    }
  });

  it("is deterministic, so the prerendered frame matches the first client frame", () => {
    expect(plain(frame(0, false))).toEqual(plain(frame(0, false)));
  });

  it("moves, and the rain only falls on sky", () => {
    expect(plain(frame(0, false))).not.toEqual(plain(frame(3, false)));
    const dry = plain(frame(11, false));
    const wet = plain(frame(11, true));
    for (let y = 0; y < HEIGHT; y++) {
      for (let x = 0; x < WIDTH; x++) if (dry[y][x] !== wet[y][x]) expect(dry[y][x]).toBe(" ");
    }
    expect(wet.join("")).not.toEqual(dry.join(""));
  });

  it("sends a bird across now and then", () => {
    const seen = Array.from({ length: 96 }, (_, t) => frame(t, false).some((row) => row.some((run) => run.tone === "bird")));
    expect(seen.some(Boolean)).toBe(true);
    expect(seen.every(Boolean)).toBe(false);
  });
});
