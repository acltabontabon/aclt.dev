import { describe, expect, it } from "vitest";
import { finish, hours, minuteOf, places, signature, xAt, type Box, type Mark } from "./signature-core";

const box: Box = { width: 800, height: 100, from: 8 * 60, to: 18 * 60, pad: 40 };
const mark = (id: string, time: string, state: Mark["state"] = "done"): Mark => ({ id, minute: minuteOf(time), state });

describe("the day's signature", () => {
  it("spans the working hours, widened to whatever was written outside them", () => {
    expect(hours([])).toEqual([480, 1080]);
    expect(hours([minuteOf("06:40"), minuteOf("21:05")])).toEqual([360, 1320]);
    expect(hours([minuteOf("23:59")])).toEqual([480, 1440]);
    expect(hours([minuteOf("09:00")], minuteOf("19:30"))).toEqual([480, 1200]);
    expect(xAt(480, box)).toBe(40);
    expect(xAt(1080, box)).toBe(760);
  });

  it("puts each entry at its time, in order, never on top of the one before", () => {
    const xs = places([mark("a", "09:00"), mark("b", "09:01"), mark("c", "09:02"), mark("d", "17:59")], box);
    for (let i = 1; i < xs.length; i++) expect(xs[i]).toBeGreaterThan(xs[i - 1]);
    expect(xs[0]).toBeCloseTo(xAt(540, box));
    const crowded = places(Array.from({ length: 30 }, (_, i) => mark(String(i), "17:59")), box);
    expect(Math.max(...crowded)).toBeLessThanOrEqual(box.width);
    expect(Math.min(...crowded)).toBeGreaterThanOrEqual(0);
  });

  it("signs the same day the same way, and each state its own way", () => {
    const day = [mark("a", "09:14"), mark("b", "11:08", "blocked"), mark("c", "16:45", "next")];
    expect(signature(day, box)).toEqual(signature(day, box));
    const [done, blocked, next] = signature(day, box).flourishes;
    expect(done.accent).toBeUndefined();
    expect(blocked.accent).toMatch(/^M[\d.]+ [\d.]+L/);
    expect(next.tip).toBeDefined();
    const resolved = signature([mark("b", "11:08", "resolved")], box).flourishes[0];
    expect(resolved.accent!.length).toBeGreaterThan(blocked.accent!.length);
    for (const f of signature(day, box).flourishes) expect(f.d).not.toMatch(/NaN|Infinity/);
    expect(signature([], box)).toEqual({ flourishes: [] });
    expect(finish(signature(day, box).end!, box)).toMatch(/^M/);
  });
});

it("shares the available width when many entries land in one minute on a phone", () => {
  const phone = { ...box, width: 288, height: 110, pad: 31 };
  const xs = places(Array.from({ length: 45 }, (_, i) => mark(String(i), "17:59")), phone);
  expect(xs[0]).toBeGreaterThanOrEqual(phone.pad);
  expect(xs.at(-1)).toBeLessThanOrEqual(phone.width - phone.pad);
  expect(xs.every((x, i) => i === 0 || x > xs[i - 1])).toBe(true);
});
