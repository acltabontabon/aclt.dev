// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { Meadow } from "./meadow";

/** A canvas context that accepts everything and draws nothing. */
function fakeContext(): CanvasRenderingContext2D {
  const target = function () {} as unknown as Record<string, unknown>;
  const ctx: unknown = new Proxy(target, {
    get: (_, key) => {
      if (key === "createImageData") return (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h });
      if (key === "canvas") return { width: 0, height: 0 };
      return () => ctx;
    },
    set: () => true,
  });
  return ctx as CanvasRenderingContext2D;
}

let frames = new Map<number, FrameRequestCallback>();
let nextId = 1;
let clock = 0;
const sizes = { w: 800, h: 600 };

beforeEach(() => {
  frames = new Map();
  nextId = 1;
  clock = 0;
  // every look at the clock costs 20 ms: a machine too slow for the meadow
  vi.spyOn(performance, "now").mockImplementation(() => (clock += 20));
  vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => {
    const id = nextId++;
    frames.set(id, cb);
    return id;
  });
  vi.stubGlobal("cancelAnimationFrame", (id: number) => frames.delete(id));
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })) as never;
  HTMLCanvasElement.prototype.getContext = (() => fakeContext()) as never;
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function pump(count: number) {
  for (let i = 0; i < count; i++) {
    const pending = [...frames.entries()];
    frames.clear();
    for (const [, cb] of pending) cb(clock);
  }
}

function build() {
  const root = document.createElement("div");
  Object.defineProperty(root, "clientWidth", { get: () => sizes.w });
  Object.defineProperty(root, "clientHeight", { get: () => sizes.h });
  const canvases = [0, 1, 2].map(() => document.createElement("canvas"));
  return new Meadow(root, canvases, {});
}

it("keeps one drawing loop when a slow machine makes it draw smaller", () => {
  const meadow = build();
  pump(120);
  expect(frames.size).toBe(1);
  meadow.destroy();
  expect(frames.size).toBe(0);
});
