// @vitest-environment jsdom
import { beforeEach, expect, it } from "vitest";
import { tickOnce } from "./clock";
import { DEFAULT_PREFS, start } from "./engine";
import { loadHistory, loadState, savePrefs, saveState, subscribe } from "./store";

const MIN = 60_000;

beforeEach(() => localStorage.clear());

it("records a finished phase once, even though recording it wakes everything listening", () => {
  const t0 = Date.UTC(2027, 0, 4, 1);
  saveState(start("focus", DEFAULT_PREFS, t0));
  // what the terminal's heartbeat does: settle again on every change to the store
  let wakes = 0;
  const stop = subscribe(() => {
    wakes++;
    tickOnce(t0 + 26 * MIN);
  });
  expect(() => tickOnce(t0 + 26 * MIN)).not.toThrow();
  stop();
  expect(loadState()).toBeNull();
  expect(loadHistory()).toHaveLength(1);
  expect(loadHistory()[0]).toMatchObject({ outcome: "completed", end: t0 + 25 * MIN });
  expect(wakes).toBeLessThan(5);
});

it("walks on into the break with auto-advance, and only records what is new", () => {
  const t0 = Date.UTC(2027, 0, 4, 1);
  savePrefs({ ...DEFAULT_PREFS, auto: true });
  saveState(start("focus", DEFAULT_PREFS, t0, 0, undefined, 77));
  const next = tickOnce(t0 + 27 * MIN);
  expect(next?.phase).toBe("short");
  expect(next?.seed).toBe(77);
  expect(tickOnce(t0 + 28 * MIN)?.id).toBe(next?.id);
  expect(loadHistory()).toHaveLength(1);
});
