import { describe, expect, it } from "vitest";
import { abandon, clock, DEFAULT_PREFS, next, pause, record, remaining, resume, settle, skip, start, stats, type HistoryEntry } from "./engine";

const MIN = 60_000;
const T0 = Date.UTC(2027, 0, 4, 1, 0, 0); // a Monday, 09:00 in Manila

describe("the timer", () => {
  it("measures time left from the end time, not from ticks", () => {
    const s = start("focus", DEFAULT_PREFS, T0);
    expect(remaining(s, T0)).toBe(25 * MIN);
    // a throttled tab that only looks again after 13 minutes still knows
    expect(remaining(s, T0 + 13 * MIN + 500)).toBe(12 * MIN - 500);
    expect(remaining(s, T0 + 99 * MIN)).toBe(0);
  });

  it("pauses and resumes without losing or gaining time", () => {
    let s = start("focus", DEFAULT_PREFS, T0);
    s = pause(s, T0 + 10 * MIN);
    expect(remaining(s, T0 + 50 * MIN)).toBe(15 * MIN);
    s = resume(s, T0 + 50 * MIN);
    expect(remaining(s, T0 + 55 * MIN)).toBe(10 * MIN);
    expect(s.endsAt).toBe(T0 + 65 * MIN);
  });

  it("ignores pausing a paused timer and resuming a running one", () => {
    const running = start("focus", DEFAULT_PREFS, T0);
    expect(resume(running, T0 + MIN)).toBe(running);
    const paused = pause(running, T0 + MIN);
    expect(pause(paused, T0 + 2 * MIN)).toBe(paused);
  });

  it("records a phase that ended while the page was closed, at the time it ended", () => {
    const s = start("focus", DEFAULT_PREFS, T0);
    const { state, finished } = settle(s, DEFAULT_PREFS, T0 + 3 * 60 * MIN);
    expect(state).toBeNull();
    expect(finished).toHaveLength(1);
    expect(finished[0]).toMatchObject({ outcome: "completed", end: T0 + 25 * MIN, spentMs: 25 * MIN });
  });

  it("walks through several phases slept through with auto-advance", () => {
    const prefs = { ...DEFAULT_PREFS, auto: true };
    const s = start("focus", prefs, T0);
    // 25 focus + 5 break + 25 focus = 55 minutes, then 3 minutes into a break
    const { state, finished } = settle(s, prefs, T0 + 58 * MIN);
    expect(finished.map((f) => f.phase)).toEqual(["focus", "short", "focus"]);
    expect(state?.phase).toBe("short");
    expect(state?.startedAt).toBe(T0 + 55 * MIN);
    expect(remaining(state!, T0 + 58 * MIN)).toBe(2 * MIN);
  });

  it("does nothing to a paused timer, however long ago", () => {
    const s = pause(start("focus", DEFAULT_PREFS, T0), T0 + MIN);
    expect(settle(s, DEFAULT_PREFS, T0 + 1000 * MIN)).toEqual({ state: s, finished: [] });
  });

  it("gives a long break after every fourth focus session", () => {
    expect(next("focus", 1, DEFAULT_PREFS)).toBe("short");
    expect(next("focus", 4, DEFAULT_PREFS)).toBe("long");
    expect(next("long", 4, DEFAULT_PREFS)).toBe("focus");
  });

  it("records skips and abandonments with the time actually spent", () => {
    const s = start("focus", DEFAULT_PREFS, T0);
    expect(abandon(s, T0 + 5 * MIN)).toMatchObject({ outcome: "abandoned", spentMs: 5 * MIN });
    expect(abandon(s, T0 + 3000)).toBeNull();
    const skipped = skip(s, DEFAULT_PREFS, T0 + 20 * MIN);
    expect(skipped.entry).toMatchObject({ outcome: "skipped", spentMs: 20 * MIN });
    expect(skipped.state.phase).toBe("short");
  });

  it("formats the clock", () => {
    expect(clock(25 * MIN)).toBe("25:00");
    expect(clock(59_001)).toBe("1:00");
    expect(clock(61 * MIN)).toBe("1:01:00");
    expect(clock(0)).toBe("0:00");
  });
});

describe("history", () => {
  const done = (id: string, start: number, minutes: number, outcome: HistoryEntry["outcome"] = "completed"): HistoryEntry => ({
    id,
    phase: "focus",
    start,
    end: start + minutes * MIN,
    plannedMs: 25 * MIN,
    spentMs: minutes * MIN,
    outcome,
  });

  it("records each phase once, even when two tabs finish it", () => {
    const a = done("focus-1", T0, 25);
    expect(record(record([], [a], T0), [a], T0)).toHaveLength(1);
  });

  it("forgets entries older than four months", () => {
    const old = done("old", T0 - 200 * 24 * 60 * MIN, 25);
    expect(record([old], [], T0)).toHaveLength(0);
  });

  it("counts focus by local day, with a streak", () => {
    const DAY = 24 * 60 * MIN;
    const localDay = (ms: number) => Math.floor((ms + 8 * 60 * MIN) / DAY); // Manila
    const today = localDay(T0);
    const history = [done("a", T0 - 2 * DAY, 25), done("b", T0 - DAY, 25), done("c", T0, 25), done("d", T0 + 30 * MIN, 10, "abandoned")];
    const result = stats(history, today, localDay);
    expect(result.today.sessions).toBe(1);
    expect(result.today.focusMs).toBe(35 * MIN);
    expect(result.streakDays).toBe(3);
    expect(result.abandoned).toBe(1);
    expect(result.week).toHaveLength(7);
    expect(result.week[6].day).toBe(today);
  });
});
