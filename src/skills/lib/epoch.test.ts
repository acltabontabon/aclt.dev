import { describe, expect, it } from "vitest";
import { formatWall, isoWithOffset, offsetLabel, parseInput, relative, secondsOf, wallIn, wallUtc } from "./epoch";

const NEW_YEAR_2026 = Date.UTC(2026, 0, 1); // 1767225600 s

describe("epoch: numbers", () => {
  it("10 digits are seconds, 13 are milliseconds, without asking", () => {
    expect(parseInput("1767225600")).toMatchObject({ kind: "number", certain: true, readings: [{ unit: "s", ms: NEW_YEAR_2026 }] });
    expect(parseInput("1767225600000")).toMatchObject({ kind: "number", certain: true, readings: [{ unit: "ms", ms: NEW_YEAR_2026 }] });
  });

  it("an explicit suffix wins over the digit count", () => {
    expect(parseInput("1767225600 ms")).toMatchObject({ certain: true, readings: [{ unit: "ms", ms: 1767225600 }] });
    expect(parseInput("17672256000000s")).toMatchObject({ kind: "error" }); // past year 275760
    expect(parseInput("86400s")).toMatchObject({ certain: true, readings: [{ unit: "s", ms: 86_400_000 }] });
    expect(parseInput("5 seconds")).toMatchObject({ readings: [{ unit: "s", ms: 5000 }] });
  });

  it("anything else gives every plausible reading, clearly not certain", () => {
    const p = parseInput("86400");
    expect(p).toMatchObject({ kind: "number", certain: false });
    if (p.kind !== "number") throw new Error();
    expect(p.readings.map((r) => r.unit)).toEqual(["s", "ms"]);
    expect(p.why).toMatch(/Add s or ms/);
  });

  it("long numbers also offer micro- and nanoseconds, dropping readings no date can hold", () => {
    const p = parseInput("1767225600000000");
    if (p.kind !== "number") throw new Error();
    expect(p.readings.map((r) => r.unit)).toEqual(["ms", "us", "ns"]);
    expect(p.readings[1].ms).toBe(NEW_YEAR_2026);
    const ns = parseInput("1767225600000000000");
    if (ns.kind !== "number") throw new Error();
    expect(ns.readings.map((r) => r.unit)).toEqual(["us", "ns"]);
    expect(ns.readings[1].ms).toBe(NEW_YEAR_2026);
    expect(parseInput("99999999999999999999")).toMatchObject({ kind: "number", certain: true, readings: [{ unit: "ns" }] });
  });

  it("handles negatives, fractions and digit separators", () => {
    expect(parseInput("-86400s")).toMatchObject({ readings: [{ ms: -86_400_000 }] });
    expect(parseInput("1767225600.5")).toMatchObject({ readings: [{ unit: "s", ms: NEW_YEAR_2026 + 500 }] });
    expect(parseInput("1_767_225_600")).toMatchObject({ readings: [{ unit: "s", ms: NEW_YEAR_2026 }] });
    expect(parseInput("1,767,225,600")).toMatchObject({ readings: [{ unit: "s", ms: NEW_YEAR_2026 }] });
    expect(parseInput("17672 25600")).toMatchObject({ kind: "error" });
  });

  it("empty is empty", () => {
    expect(parseInput("   ")).toEqual({ kind: "empty" });
  });
});

describe("epoch: dates", () => {
  it("reads ISO 8601 with explicit offsets", () => {
    expect(parseInput("2027-01-01T09:00+08:00")).toMatchObject({ kind: "date", ms: Date.UTC(2027, 0, 1, 1), zone: "explicit" });
    expect(parseInput("2027-01-01T00:00:00Z")).toMatchObject({ ms: Date.UTC(2027, 0, 1), zone: "explicit" });
    expect(parseInput("2027-01-01 00:00:00.250-0530")).toMatchObject({ ms: Date.UTC(2027, 0, 1, 5, 30, 0, 250) });
    expect(parseInput("2027-01-01T00:00:00 UTC")).toMatchObject({ ms: Date.UTC(2027, 0, 1) });
  });

  it("reads a date without an offset as UTC unless told otherwise", () => {
    expect(parseInput("2026-01-01")).toMatchObject({ kind: "date", ms: NEW_YEAR_2026, zone: "utc", dateOnly: true });
    const local = parseInput("2026-01-01T00:00", "local");
    expect(local).toMatchObject({ zone: "local", ms: new Date(2026, 0, 1).getTime() });
  });

  it("refuses dates that don't exist", () => {
    expect(parseInput("2026-02-29")).toMatchObject({ kind: "error" });
    expect(parseInput("2028-02-29")).toMatchObject({ kind: "date" });
    expect(parseInput("2026-13-01")).toMatchObject({ kind: "error" });
    expect(parseInput("2026-01-01T25:00")).toMatchObject({ kind: "error" });
    expect(parseInput("2026-01-01T23:59:60Z")).toMatchObject({ kind: "error" });
    expect(parseInput("2026-01-01T09:00+25:00")).toMatchObject({ kind: "error" });
  });

  it("leaves other formats to the browser", () => {
    expect(parseInput("next tuesday")).toEqual({ kind: "other", raw: "next tuesday" });
  });
});

describe("epoch: formatting", () => {
  it("formats UTC without Intl", () => {
    const w = wallUtc(Date.UTC(2027, 0, 1, 9, 5, 7));
    expect(formatWall(w)).toBe("Fri 01 Jan 2027 09:05:07");
    expect(isoWithOffset(w)).toBe("2027-01-01T09:05:07Z");
  });

  it("finds wall time and offset in an IANA zone", () => {
    const manila = wallIn(Date.UTC(2027, 0, 1, 1), "Asia/Manila")!;
    expect(manila).toMatchObject({ year: 2027, month: 1, day: 1, hour: 9, offsetMin: 480 });
    expect(isoWithOffset(manila)).toBe("2027-01-01T09:00:00+08:00");
    const ny = wallIn(Date.UTC(2027, 6, 1, 12), "America/New_York")!;
    expect(ny.offsetMin).toBe(-240); // daylight saving
    expect(wallIn(0, "Not/AZone")).toBeNull();
    expect(offsetLabel(330)).toBe("UTC+05:30");
    expect(offsetLabel(-210)).toBe("UTC-03:30");
  });

  it("says how far away an instant is", () => {
    const now = Date.UTC(2027, 0, 1);
    expect(relative(now, now)).toBe("right now");
    expect(relative(now + 3 * 86_400_000, now)).toBe("in 3 days");
    expect(relative(now - 2 * 3_600_000, now)).toBe("2 hours ago");
    expect(relative(now + 45_000, now)).toBe("in 45 seconds");
    expect(relative(now - 360 * 86_400_000, now)).toBe("1 year ago");
    expect(relative(now + 14 * 86_400_000, now)).toBe("in 2 weeks");
  });

  it("prints seconds with a fraction only when needed", () => {
    expect(secondsOf(1500)).toBe("1.5");
    expect(secondsOf(2000)).toBe("2");
  });

  it("reads a whole millisecond in nanoseconds as that millisecond", () => {
    // ns × (1/1e6) gave …697.9998, which a Date truncates to the millisecond before
    for (const ms of [1750028617698, 1732217569633, 1784890536725]) {
      const p = parseInput(`${ms}000000ns`);
      if (p.kind !== "number") throw new Error("not a number");
      expect(Math.trunc(p.readings[0].ms)).toBe(ms);
    }
    const us = parseInput("1750028617698000us");
    if (us.kind !== "number") throw new Error("not a number");
    expect(us.readings[0].ms).toBe(1750028617698);
  });

  it("keeps real fractions of a millisecond", () => {
    const p = parseInput("1750028617698500000ns");
    if (p.kind !== "number") throw new Error("not a number");
    expect(p.readings[0].ms).toBeCloseTo(1750028617698.5, 1);
  });

  it("knows year 0 was a leap year", () => {
    expect(parseInput("0000-02-29")).toMatchObject({ kind: "date" });
    expect(parseInput("0001-02-29")).toMatchObject({ kind: "error" });
    expect(parseInput("1900-02-29")).toMatchObject({ kind: "error" });
    expect(parseInput("2000-02-29")).toMatchObject({ kind: "date" });
  });
});
