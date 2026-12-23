// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { sameFace, tickOnce, type FocusClock } from "./clock";
import { DEFAULT_PREFS, remaining, start, type Countdown } from "./engine";
import { fleeting, loadHistory, loadState, savePrefs, saveState, subscribe, tabName } from "./store";

const MIN = 60_000;

beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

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

it("leaves the status pill alone when a tick changes nothing it shows", () => {
  const t0 = Date.UTC(2027, 0, 4, 1);
  saveState(start("focus", DEFAULT_PREFS, t0));
  const face = (now: number, countdown: Countdown): { value: FocusClock; left: number } => {
    const state = loadState()!; // a new object on every read, as in the terminal
    const left = remaining(state, now);
    return { value: { state, left, countdown }, left };
  };
  for (const [countdown, ticksApart] of [["seconds", false], ["minutes", true], ["hidden", true]] as const) {
    const a = face(t0 + 3_000, countdown);
    const b = face(t0 + 4_000, countdown); // one second later, same minute
    expect(sameFace(a.value, b.value.state!, b.left, countdown)).toBe(ticksApart);
  }
  // a new minute changes the minutes face; hidden never changes
  const m1 = face(t0 + 3_000, "minutes");
  const m2 = face(t0 + 61_000, "minutes");
  expect(sameFace(m1.value, m2.value.state!, m2.left, "minutes")).toBe(false);
  const h1 = face(t0 + 3_000, "hidden");
  const h2 = face(t0 + 61_000, "hidden");
  expect(sameFace(h1.value, h2.value.state!, h2.left, "hidden")).toBe(true);
  // another setting, or another phase, is always a change
  expect(sameFace(h1.value, h2.value.state!, h2.left, "minutes")).toBe(false);
  expect(sameFace(null, h2.value.state!, h2.left, "hidden")).toBe(false);
  saveState({ ...loadState()!, status: "paused" });
  const paused = face(t0 + 3_000, "hidden");
  expect(sameFace(h1.value, paused.value.state!, paused.left, "hidden")).toBe(false);
});

it("leaves the end of a session to the tab it was begun in, for a moment", () => {
  const t0 = Date.UTC(2027, 0, 4, 1);
  saveState({ ...start("focus", DEFAULT_PREFS, t0), tab: "another tab" });
  // that one can ring for it: this one hasn't been touched, so a browser wouldn't let it make a sound
  expect(tickOnce(t0 + 25 * MIN + 500)?.phase).toBe("focus");
  expect(loadHistory()).toHaveLength(0);
  // it was closed: somebody has to
  expect(tickOnce(t0 + 25 * MIN + 2_000)).toBeNull();
  expect(loadHistory()).toHaveLength(1);
  // begun here, it's this tab's at once
  saveState({ ...start("focus", DEFAULT_PREFS, t0 + 60 * MIN), tab: tabName() });
  expect(tickOnce(t0 + 85 * MIN)).toBeNull();
});

it("keeps time where the browser keeps nothing", () => {
  const t0 = Date.UTC(2027, 0, 4, 1);
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new DOMException("no room", "QuotaExceededError");
  });
  saveState(start("focus", DEFAULT_PREFS, t0));
  expect(loadState()?.phase).toBe("focus");
  expect(fleeting()).toBe(true);
  expect(tickOnce(t0 + 25 * MIN)).toBeNull();
  expect(loadState()).toBeNull();
  expect(loadHistory()).toHaveLength(1);
  // room again: what's saved next is what's read
  vi.restoreAllMocks();
  savePrefs({ ...DEFAULT_PREFS, focus: 50 });
  saveState(null);
});
