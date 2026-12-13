import { describe, expect, it } from "vitest";
import { fromDay, toDay } from "../lib/days";
import { adjustDay, clampedDay, DEFAULT_RULE, describeRule, nominalDays, previous, split, upcoming, type Rule } from "./schedule";

const d = (iso: string) => toDay(iso);
const days = (list: { day: number }[]) => list.map((p) => fromDay(p.day));
const rule = (patch: Partial<Rule>): Rule => ({ ...DEFAULT_RULE, ...patch });

describe("nominal paydays", () => {
  it("semi-monthly: the 15th and the last day, whatever the month's length", () => {
    expect(nominalDays(DEFAULT_RULE.schedule, d("2027-01-01"), d("2027-03-31")).map(fromDay)).toEqual([
      "2027-01-15",
      "2027-01-31",
      "2027-02-15",
      "2027-02-28",
      "2027-03-15",
      "2027-03-31",
    ]);
    expect(nominalDays(DEFAULT_RULE.schedule, d("2028-02-01"), d("2028-02-29")).map(fromDay)).toEqual(["2028-02-15", "2028-02-29"]);
  });

  it("clamps a day past the month's end to its last day", () => {
    expect(fromDay(clampedDay(2027, 2, 30))).toBe("2027-02-28");
    expect(fromDay(clampedDay(2028, 2, 30))).toBe("2028-02-29");
    expect(fromDay(clampedDay(2027, 4, 31))).toBe("2027-04-30");
    expect(nominalDays({ kind: "monthly", day: 31 }, d("2027-01-01"), d("2027-04-30")).map(fromDay)).toEqual(["2027-01-31", "2027-02-28", "2027-03-31", "2027-04-30"]);
  });

  it("biweekly counts from the anchor in both directions; weekly picks the weekday", () => {
    expect(nominalDays({ kind: "biweekly", anchor: d("2027-01-08") }, d("2026-12-20"), d("2027-01-31")).map(fromDay)).toEqual(["2026-12-25", "2027-01-08", "2027-01-22"]);
    expect(nominalDays({ kind: "weekly", weekday: 5 }, d("2026-12-14"), d("2026-12-31")).map(fromDay)).toEqual(["2026-12-18", "2026-12-25"]);
  });
});

describe("adjustment", () => {
  it("moves to the business day before, skipping weekends and holidays", () => {
    // 31 Dec 2026 (Last Day of the Year) → 30 Dec (Rizal Day) → Tue 29 Dec
    const p = adjustDay(d("2026-12-31"), DEFAULT_RULE);
    expect(fromDay(p.day)).toBe("2026-12-29");
    expect(p.reason).toBe("Last Day of the Year");
    // Sun 28 Feb 2027 → Fri 26 Feb
    expect(fromDay(adjustDay(d("2027-02-28"), DEFAULT_RULE).day)).toBe("2027-02-26");
  });

  it("moves to the business day after, across a month end", () => {
    const p = adjustDay(d("2027-01-31"), rule({ adjust: "next" }));
    expect(fromDay(p.day)).toBe("2027-02-01");
    expect(p.reason).toBe("Sunday");
  });

  it("leaves it alone when told to, or when holidays aren't counted", () => {
    expect(fromDay(adjustDay(d("2026-12-31"), rule({ adjust: "none" })).day)).toBe("2026-12-31");
    expect(fromDay(adjustDay(d("2026-12-31"), rule({ holidays: false })).day)).toBe("2026-12-31");
  });

  it("treats special working days as working days", () => {
    // 25 Feb 2027 is a special working day: paid that Thursday
    const p = adjustDay(d("2027-02-25"), DEFAULT_RULE);
    expect(fromDay(p.day)).toBe("2027-02-25");
    expect(p.reason).toBeUndefined();
  });

  it("respects a custom weekend", () => {
    // Sunday-only rest day: Saturday 15 May 2027 stays
    expect(fromDay(adjustDay(d("2027-05-15"), rule({ restDays: [0] })).day)).toBe("2027-05-15");
    expect(fromDay(adjustDay(d("2027-05-15"), DEFAULT_RULE).day)).toBe("2027-05-14");
  });
});

describe("upcoming paydays", () => {
  it("lists adjusted paydays in order from a day", () => {
    expect(days(upcoming(DEFAULT_RULE, d("2026-12-14"), 5))).toEqual(["2026-12-15", "2026-12-29", "2027-01-15", "2027-01-29", "2027-02-15"]);
  });

  it("includes a payday that was pulled forward into the range", () => {
    // 1 May 2027 is Labor Day (a Saturday) → Fri 30 April
    const r = rule({ schedule: { kind: "semi-monthly", first: 1, second: 15 } });
    expect(days(upcoming(r, d("2027-04-30"), 2))).toEqual(["2027-04-30", "2027-05-14"]);
  });

  it("includes a payday pushed past the start by a 'next' rule", () => {
    const r = rule({ adjust: "next" });
    expect(days(upcoming(r, d("2027-02-01"), 1))).toEqual(["2027-02-01"]);
    expect(upcoming(r, d("2027-02-01"), 1)[0].nominal).toBe(d("2027-01-31"));
  });

  it("never lists the same day twice", () => {
    // biweekly from 18 Dec: 1 Jan 2027 is New Year's Day → 31 Dec, 30 Dec holidays → Tue 29 Dec
    const r = rule({ schedule: { kind: "biweekly", anchor: d("2026-12-18") } });
    expect(days(upcoming(r, d("2026-12-14"), 3))).toEqual(["2026-12-18", "2026-12-29", "2027-01-15"]);
  });

  it("weekly: Christmas and Christmas Eve push a Friday payday to Wednesday", () => {
    const r = rule({ schedule: { kind: "weekly", weekday: 5 } });
    // and New Year's Day, Last Day of the Year and Rizal Day push the next one to Tue 29 Dec
    expect(days(upcoming(r, d("2026-12-19"), 2))).toEqual(["2026-12-23", "2026-12-29"]);
  });

  it("finds the previous payday for the cycle", () => {
    // 30 Nov 2026 is Bonifacio Day (Monday) → Fri 27 Nov
    expect(fromDay(previous(DEFAULT_RULE, d("2026-12-14"))!.day)).toBe("2026-11-27");
    expect(fromDay(previous(DEFAULT_RULE, d("2026-12-16"))!.day)).toBe("2026-12-15");
  });
});

describe("words and numbers", () => {
  it("describes the rule plainly", () => {
    expect(describeRule(DEFAULT_RULE)).toBe(
      "Paid the 15th and the last day of every month. If that is a Saturday, Sunday or Philippine holiday, paid on the business day before.",
    );
    expect(describeRule(rule({ schedule: { kind: "monthly", day: 30 }, adjust: "none" }))).toBe(
      "Paid the 30th of every month (or the last day, in months too short for it). Paid on that day even when it is a rest day or a holiday.",
    );
  });

  it("splits a duration", () => {
    expect(split(((2 * 24 + 3) * 60 + 4) * 60_000 + 5000)).toEqual({ days: 2, hours: 3, minutes: 4, seconds: 5 });
    expect(split(-5)).toEqual({ days: 0, hours: 0, minutes: 0, seconds: 0 });
  });
});
