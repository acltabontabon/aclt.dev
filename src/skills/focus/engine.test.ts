import { current, round } from "./stones-core";
import { describe, expect, it } from "vitest";
import { abandon, clock, days, DEFAULT_PREFS, ending, face, lastSeed, next, pause, progress, record, remaining, resume, runOf, settle, shortClock, skip, start, type HistoryEntry } from "./engine";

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

  it("wakes up in the rest that followed, with auto-advance", () => {
    const prefs = { ...DEFAULT_PREFS, auto: true };
    const { state, finished } = settle(start("focus", prefs, T0), prefs, T0 + 28 * MIN);
    expect(finished.map((f) => f.phase)).toEqual(["focus"]);
    expect(state?.phase).toBe("short");
    expect(state?.startedAt).toBe(T0 + 25 * MIN);
    expect(remaining(state!, T0 + 28 * MIN)).toBe(2 * MIN);
  });

  it("never counts a session nobody was there to begin", () => {
    const prefs = { ...DEFAULT_PREFS, auto: true };
    // a lid closed during the first session, and opened the next morning
    const overnight = settle(start("focus", prefs, T0), prefs, T0 + 14 * 60 * MIN);
    expect(overnight.finished.map((f) => f.phase)).toEqual(["focus", "short"]);
    expect(overnight.state).toBeNull();
    // a background tab that noticed the end of the rest within a minute is still there
    const rest = start("short", prefs, T0);
    expect(settle(rest, prefs, T0 + 6 * MIN).state).toMatchObject({ phase: "focus", startedAt: T0 + 5 * MIN });
    expect(settle(rest, prefs, T0 + 12 * MIN).state).toBeNull();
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
    expect(clock(-1200)).toBe("0:00");
    expect(shortClock(-2 * MIN, "minutes")).toBe("0m");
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

  it("counts focus by local day, the day a session started on", () => {
    const DAY = 24 * 60 * MIN;
    const localDay = (ms: number) => Math.floor((ms + 8 * 60 * MIN) / DAY); // Manila
    const today = localDay(T0);
    // 23:50 Manila the night before: it belongs to yesterday, though it ended today
    const lateNight = Date.UTC(2027, 0, 3, 15, 50);
    const history = [done("a", T0 - 2 * DAY, 25), done("late", lateNight, 25), done("c", T0, 25), done("d", T0 + 30 * MIN, 10, "abandoned")];
    const week = days(history, today, localDay);
    expect(week).toHaveLength(7);
    expect(week[6]).toMatchObject({ day: today, sessions: 1, focusMs: 35 * MIN });
    expect(week[6].marks.map((m) => m.completed)).toEqual([true, false]);
    expect(week[5]).toMatchObject({ sessions: 1, focusMs: 25 * MIN });
    expect(week[4].sessions).toBe(1);
    expect(week[0].marks).toEqual([]);
  });

  it("ignores breaks in the record of attention", () => {
    const rest: HistoryEntry = { ...done("r", T0, 5), phase: "short" };
    const week = days([rest], 0, () => 0, 1);
    expect(week[0].focusMs).toBe(0);
  });

  it("knows a session that just ended, until something else begins or half an hour passes", () => {
    const a = done("a", T0, 25);
    expect(ending([a], null, T0 + 26 * MIN)?.id).toBe("a");
    expect(ending([a], null, T0 + 56 * MIN)).toBeNull();
    expect(ending([a], start("focus", DEFAULT_PREFS, T0 + 30 * MIN), T0 + 31 * MIN)).toBeNull();
    expect(ending([done("b", T0, 5, "abandoned")], null, T0 + 6 * MIN)).toBeNull();
  });

  it("counts the run towards a long break when each phase is begun by hand", () => {
    const rest = (id: string, s: number, phase: "short" | "long" = "short"): HistoryEntry => ({ ...done(id, s, 5), phase });
    const h = [done("1", T0, 25), rest("r1", T0 + 25 * MIN), done("2", T0 + 31 * MIN, 25), rest("r2", T0 + 56 * MIN), done("3", T0 + 62 * MIN, 25)];
    expect(runOf(h, T0 + 90 * MIN)).toBe(3);
    // a long break starts a new run
    expect(runOf([...h, rest("L", T0 + 87 * MIN, "long"), done("4", T0 + 105 * MIN, 25)], T0 + 131 * MIN)).toBe(1);
    // and so does an afternoon away
    expect(runOf(h, T0 + 4 * 60 * MIN)).toBe(0);
    expect(next("focus", runOf([...h, done("4", T0 + 88 * MIN, 25)], T0 + 114 * MIN), DEFAULT_PREFS)).toBe("long");
  });
});

describe("the landscape's seed", () => {
  it("is kept by the break that follows a session, and new for the next session", () => {
    const prefs = { ...DEFAULT_PREFS, auto: true };
    const s = start("focus", prefs, T0, 0, undefined, 1234);
    const { state, finished } = settle(s, prefs, T0 + 26 * MIN);
    expect(finished[0].seed).toBe(1234);
    expect(state?.seed).toBe(1234);
    const after = settle(state, prefs, T0 + 31 * MIN).state!;
    expect(after.phase).toBe("focus");
    expect(after.seed).not.toBe(1234);
    expect(skip(s, prefs, T0 + MIN).state.seed).toBe(1234);
    expect(lastSeed(finished)).toBe(1234);
  });
});

describe("the face", () => {
  it("shows minutes large and seconds beside them", () => {
    expect(face(25 * MIN, "seconds")).toEqual({ big: "25", small: "00" });
    expect(face(24 * MIN + 59_001, "seconds")).toEqual({ big: "25", small: "00" });
    expect(face(24 * MIN + 58_500, "seconds")).toEqual({ big: "24", small: "59" });
    expect(face(61 * MIN, "seconds")).toEqual({ big: "1:01", small: "00" });
  });

  it("rounds up by the minute, and can show nothing at all", () => {
    expect(face(24 * MIN + 1, "minutes")).toEqual({ big: "25", small: "" });
    expect(face(30_000, "minutes")).toEqual({ big: "1", small: "" });
    expect(face(90 * MIN, "minutes")).toEqual({ big: "1:30", small: "" });
    expect(face(5 * MIN, "hidden")).toEqual({ big: "", small: "" });
    expect(shortClock(24 * MIN + 1, "minutes")).toBe("25m");
    expect(shortClock(5 * MIN, "hidden")).toBe("");
  });

  it("measures progress from the end time, paused or not", () => {
    const s = start("focus", DEFAULT_PREFS, T0);
    expect(progress(s, T0 + 5 * MIN)).toBeCloseTo(0.2);
    expect(progress(pause(s, T0 + 10 * MIN), T0 + 99 * MIN)).toBeCloseTo(0.4);
    expect(progress(s, T0 + 99 * MIN)).toBe(1);
  });
});

describe("one round as stepping stones", () => {
  it("lays the round out by minutes and ends in the long rest", () => {
    const pieces = round({ focus: 25, short: 5, long: 15, longEvery: 4 });
    expect(pieces.map((p) => p.kind).join(" ")).toBe("focus short focus short focus short focus long");
    expect(pieces[0]).toEqual({ kind: "focus", n: 0, from: 0, to: 25 / 130 });
    expect(pieces[pieces.length - 1].to).toBe(1);
  });

  it("knows which piece the timer is on", () => {
    expect(current("focus", 0, 4)).toEqual({ kind: "focus", n: 0 });
    expect(current("focus", 5, 4)).toEqual({ kind: "focus", n: 1 });
    expect(current("short", 1, 4)).toEqual({ kind: "short", n: 0 });
    expect(current("long", 4, 4)).toEqual({ kind: "long", n: 3 });
  });
});
