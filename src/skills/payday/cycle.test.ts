import { afterEach, describe, expect, it } from "vitest";
import { fromDay, toDay } from "../lib/days";
import { arrival, cleanRule, DAY_MS, dayMarks, HOUR_MS, locate, longWeekends, moonPhase, stageOf, typicalLength, uncertainty, unproclaimed, unusual } from "./cycle";
import { adjustDay, DEFAULT_RULE, upcoming, type Rule } from "./schedule";
import { flash, lightAt } from "./scene";
import { hourPhrase, movedSentence, obstacles, offLabel, pickIndex, REMARKS, remarkFor, shiftLabel, THIS_MORNING } from "./words";

const d = (iso: string) => toDay(iso);
const rule = (patch: Partial<Rule>): Rule => ({ ...DEFAULT_RULE, ...patch });
/** A moment on the visitor's clock, whatever time zone the tests run in. */
const at = (iso: string, hour = 0, minute = 0) => {
  const [y, m, dd] = iso.split("-").map(Number);
  return new Date(y, m - 1, dd, hour, minute).getTime();
};
const days = (list: { day: number }[]) => list.map((p) => fromDay(p.day));

const TZ = process.env.TZ;
afterEach(() => {
  process.env.TZ = TZ;
});

describe("where now sits in the cycle", () => {
  it("between two paydays: the one that arrived and the one that hasn't", () => {
    const c = locate(DEFAULT_RULE, at("2026-12-19", 14));
    expect(fromDay(c.prev.day)).toBe("2026-12-15");
    expect(fromDay(c.next.day)).toBe("2026-12-29");
    expect(c.length).toBe(14);
    expect(c.dayIndex).toBe(5);
    expect(c.stage).toBe("steady");
    expect(days(c.later.slice(0, 3))).toEqual(["2027-01-15", "2027-01-29", "2027-02-15"]);
  });

  it("the last day is the eve; the moment of arrival is payday; the next day starts over", () => {
    const before = locate(DEFAULT_RULE, at("2026-12-15") - 1);
    expect(fromDay(before.next.day)).toBe("2026-12-15");
    expect(before.stage).toBe("eve");
    expect(before.left).toBe(1);

    const on = locate(DEFAULT_RULE, at("2026-12-15"));
    expect(fromDay(on.prev.day)).toBe("2026-12-15");
    expect(fromDay(on.next.day)).toBe("2026-12-29");
    expect(on.stage).toBe("payday");
    expect(on.dayIndex).toBe(1);
    expect(on.progress).toBe(0);

    expect(locate(DEFAULT_RULE, at("2026-12-15", 23, 59)).stage).toBe("payday");
    expect(locate(DEFAULT_RULE, at("2026-12-16")).stage).toBe("fresh");
  });

  it("counts to the hour the money usually lands, and payday waits for it", () => {
    const r = rule({ hour: 10 });
    const morning = locate(r, at("2026-12-15", 9));
    expect(fromDay(morning.next.day)).toBe("2026-12-15");
    expect(morning.left).toBe(HOUR_MS);
    expect(morning.stage).toBe("eve");
    expect(morning.dayIndex).toBe(18); // capped at the cycle's length, never "day 19 of 18"
    expect(locate(r, at("2026-12-15", 10)).stage).toBe("payday");
    expect(arrival(d("2026-12-15"), 10)).toBe(at("2026-12-15", 10));
  });

  it("crosses the year", () => {
    const c = locate(DEFAULT_RULE, at("2026-12-31", 12));
    expect(fromDay(c.prev.day)).toBe("2026-12-29");
    expect(fromDay(c.next.day)).toBe("2027-01-15");
    expect(c.length).toBe(17);
  });

  it("goes by the visitor's own date: the same instant is payday in Manila and its eve in London", () => {
    const instant = Date.UTC(2026, 11, 14, 16, 30); // 00:30 on the 15th in Manila
    process.env.TZ = "Asia/Manila";
    expect(locate(DEFAULT_RULE, instant).stage).toBe("payday");
    process.env.TZ = "Europe/London";
    const london = locate(DEFAULT_RULE, instant);
    expect(london.stage).toBe("eve");
    expect(fromDay(london.next.day)).toBe("2026-12-15");
  });

  it("survives a daylight saving change inside the cycle", () => {
    process.env.TZ = "America/New_York"; // clocks go forward on Sun 14 Mar 2027
    const weekly = rule({ schedule: { kind: "weekly", weekday: 5 } });
    const c = locate(weekly, at("2027-03-15", 12));
    expect(fromDay(c.prev.day)).toBe("2027-03-12");
    expect(fromDay(c.next.day)).toBe("2027-03-19");
    expect(c.nextAt - c.prevAt).toBe(7 * DAY_MS - HOUR_MS);
    expect(c.dayIndex).toBe(4);
    expect(c.progress).toBeGreaterThan(0.4);
    expect(c.progress).toBeLessThan(0.5);
  });

  it("names the stages in order through a cycle", () => {
    expect(stageOf(0.05, 10 * DAY_MS, false)).toBe("fresh");
    expect(stageOf(0.3, 5 * DAY_MS, false)).toBe("steady");
    expect(stageOf(0.55, 5 * DAY_MS, false)).toBe("dusk");
    expect(stageOf(0.8, 2 * DAY_MS, false)).toBe("night");
    expect(stageOf(0.95, DAY_MS, false)).toBe("eve");
    expect(stageOf(0.01, 13 * DAY_MS, true)).toBe("payday");
  });
});

describe("the schedule at its edges", () => {
  it("February: the 30th is the 28th, or the 29th in a leap year; month-end follows", () => {
    expect(days(upcoming(rule({ schedule: { kind: "monthly", day: 30 }, adjust: "none" }), d("2027-02-01"), 1))).toEqual(["2027-02-28"]);
    expect(days(upcoming(rule({ schedule: { kind: "monthly", day: 30 }, adjust: "none" }), d("2028-02-01"), 1))).toEqual(["2028-02-29"]);
    // Tue 29 Feb 2028 is a business day: paid on it
    expect(days(upcoming(DEFAULT_RULE, d("2028-02-01"), 2))).toEqual(["2028-02-15", "2028-02-29"]);
  });

  it("steps over a run of non-working days: Holy Week 2027", () => {
    const r = rule({ schedule: { kind: "monthly", day: 26 } });
    // Good Friday 26 Mar → Maundy Thursday 25 → Wed 24
    const early = adjustDay(d("2027-03-26"), r);
    expect(fromDay(early.day)).toBe("2027-03-24");
    expect(early.skipped?.map((s) => s.reason)).toEqual(["Good Friday", "Maundy Thursday"]);
    // after: Black Saturday, Sunday → Mon 29
    const late = adjustDay(d("2027-03-26"), rule({ schedule: { kind: "monthly", day: 26 }, adjust: "next" }));
    expect(fromDay(late.day)).toBe("2027-03-29");
    expect(late.skipped?.map((s) => s.reason)).toEqual(["Good Friday", "Black Saturday", "Sunday"]);
  });

  it("a holiday on a weekend is still one day off, not two", () => {
    // Labor Day 2027 is a Saturday: a payday on the 1st goes to Fri 30 Apr
    const p = adjustDay(d("2027-05-01"), rule({ schedule: { kind: "monthly", day: 1 } }));
    expect(fromDay(p.day)).toBe("2027-04-30");
    expect(p.reason).toBe("Labor Day");
  });

  it("every other week from an anchor years away", () => {
    const r = rule({ schedule: { kind: "biweekly", anchor: d("2020-01-03") } });
    const c = locate(r, at("2027-01-06", 9));
    expect(c.prev.day).toBeLessThanOrEqual(d("2027-01-06"));
    expect(c.next.day).toBeGreaterThan(d("2027-01-06"));
    expect((c.next.nominal - d("2020-01-03")) % 14).toBe(0);
    expect(c.next.nominal - c.prev.nominal).toBe(14);
  });

  it("a rest-day-only rule ignores holidays, and a holiday-only rule works weekends", () => {
    expect(fromDay(adjustDay(d("2026-12-25"), rule({ holidays: false, schedule: { kind: "monthly", day: 25 } })).day)).toBe("2026-12-25");
    expect(fromDay(adjustDay(d("2027-02-28"), rule({ restDays: [] })).day)).toBe("2027-02-28");
  });
});

describe("what moved, and why", () => {
  it("names everything a payday stepped over", () => {
    const p = adjustDay(d("2026-12-31"), DEFAULT_RULE);
    expect(shiftLabel(p)).toBe("2 days early");
    expect(obstacles(p)).toBe("Last Day of the Year and Rizal Day");
    expect(movedSentence(p)).toBe("Moved from Thu 31 Dec, 2 days early, around Last Day of the Year and Rizal Day.");
    expect(obstacles(adjustDay(d("2027-01-31"), DEFAULT_RULE))).toBe("the weekend");
    expect(obstacles(adjustDay(d("2027-02-28"), rule({ restDays: [0] })))).toBe("a Sunday");
    expect(movedSentence(adjustDay(d("2027-01-15"), DEFAULT_RULE))).toBeNull();
  });

  it("knows a usual stretch from an odd one", () => {
    expect(typicalLength([14, 17, 14, 17, 11, 14])).toBe(14);
    expect(unusual(11, 14)).toBe("short");
    expect(unusual(17, 14)).toBe("long");
    expect(unusual(16, 14)).toBeUndefined();
  });

  it("finds the long weekends between paydays", () => {
    const breaks = longWeekends(DEFAULT_RULE, d("2026-12-15"), d("2027-01-15"));
    expect(breaks.map((w) => `${fromDay(w.start)}..${fromDay(w.end)}`)).toEqual(["2026-12-24..2026-12-27", "2026-12-30..2027-01-03"]);
    expect(longWeekends(rule({ holidays: false }), d("2026-12-15"), d("2027-01-15"))).toEqual([]);
  });

  it("marks the days of a cycle", () => {
    const marks = dayMarks(DEFAULT_RULE, d("2026-12-24"), d("2026-12-28"));
    expect(marks.map((m) => m.mark)).toEqual(["holiday", "holiday", "rest", "rest", "work"]);
    expect(marks[1].name).toBe("Christmas Day");
  });

  it("says what the holiday data can't vouch for", () => {
    const doubt = uncertainty(DEFAULT_RULE, d("2026-12-14"), d("2027-03-15"));
    expect(doubt.pending).toEqual([{ year: 2027, names: ["Eid'l Fitr", "Eid'l Adha"] }]);
    expect(doubt.beyond).toBeNull();
    expect(uncertainty(DEFAULT_RULE, d("2027-12-01"), d("2028-01-31")).beyond).toBe(2027);
    expect(uncertainty(rule({ adjust: "none" }), d("2027-12-01"), d("2028-01-31"))).toEqual({ beyond: null, pending: [] });
    expect(unproclaimed(DEFAULT_RULE, d("2028-01-14"))).toBe(true);
    expect(unproclaimed(DEFAULT_RULE, d("2027-12-29"))).toBe(false);
  });
});

describe("the stored rule", () => {
  it("keeps a good rule and repairs a bad one", () => {
    expect(cleanRule(DEFAULT_RULE)).toEqual(DEFAULT_RULE);
    expect(cleanRule({ ...DEFAULT_RULE, schedule: { kind: "semi-monthly", first: 20, second: 10 } })!.schedule).toEqual(DEFAULT_RULE.schedule);
    expect(cleanRule({ ...DEFAULT_RULE, restDays: [0, 1, 2, 3, 4, 5, 6] })!.restDays).toEqual(DEFAULT_RULE.restDays);
    expect(cleanRule({ ...DEFAULT_RULE, hour: 24, adjust: "sideways" })).toMatchObject({ hour: 0, adjust: "previous" });
    expect(cleanRule("nope")).toBeUndefined();
  });

  it("only ever holds the rule", () => {
    const cleaned = cleanRule({ ...DEFAULT_RULE, salary: 50000, employer: "ACME" });
    expect(Object.keys(cleaned!).sort()).toEqual(["adjust", "holidays", "hour", "restDays", "schedule"]);
  });
});

describe("the sky", () => {
  it("sunrise on payday, day in the first half, night in the second, dawn in the last day", () => {
    const payday = lightAt(0, 14 * DAY_MS, "payday");
    expect(payday.sun).toBeCloseTo(0);
    expect(payday.warm).toBeGreaterThan(0.9);
    expect(payday.dawn).toBe(0);
    const noon = lightAt(0.25, 10 * DAY_MS, "steady");
    expect(noon.day).toBe(1);
    expect(noon.night).toBe(0);
    const midnight = lightAt(0.75, 3 * DAY_MS, "night");
    expect(midnight.moon).toBeCloseTo(1);
    expect(midnight.night).toBe(1);
    const eve = lightAt(0.98, 2 * HOUR_MS, "eve");
    expect(eve.dawn).toBeGreaterThan(0.8);
    expect(eve.night).toBeLessThan(0.4);
  });

  it("the next lighthouse quickens as payday nears", () => {
    expect(lightAt(0.1, 12 * DAY_MS, "fresh").beacon).toBeGreaterThan(lightAt(0.9, 2 * DAY_MS, "night").beacon);
    expect(lightAt(0.99, HOUR_MS, "eve").beacon).toBeLessThan(2);
    expect(flash(0, 4)).toBe(1);
    expect(flash(2, 4)).toBe(0);
  });

  it("draws the real moon", () => {
    // full moon 24 Dec 2026, 01:28 UTC; new moon 9 Dec 2026, 00:52 UTC
    expect(Math.abs(moonPhase(Date.UTC(2026, 11, 24, 1, 28)) - 0.5)).toBeLessThan(0.02);
    const fresh = moonPhase(Date.UTC(2026, 11, 9, 0, 52));
    expect(Math.min(fresh, 1 - fresh)).toBeLessThan(0.02);
  });
});

describe("words", () => {
  it("says the rule's days off plainly", () => {
    expect(offLabel(DEFAULT_RULE)).toBe("weekend or holiday");
    expect(offLabel(rule({ restDays: [0] }))).toBe("Sunday or holiday");
    expect(offLabel(rule({ restDays: [0, 6], holidays: false }))).toBe("weekend");
    expect(offLabel(rule({ restDays: [], holidays: true }))).toBe("holiday");
    expect(offLabel(rule({ restDays: [6, 0, 3] }))).toBe("Wed/Sat/Sun or holiday");
  });

  it("picks a remark that stays put for the stage and changes with the cycle", () => {
    const c = locate(DEFAULT_RULE, at("2026-12-20", 9));
    const again = locate(DEFAULT_RULE, at("2026-12-20", 18));
    expect(remarkFor(c, 14)).toBe(remarkFor(again, 14));
    expect(REMARKS[c.stage]).toContain(remarkFor(c, 14));
    for (let i = 0; i < 50; i++) expect(pickIndex(5, i, 3)).toBeLessThan(5);
  });

  it("notices a payday the calendar pulled early", () => {
    const c = locate(DEFAULT_RULE, at("2026-12-27", 9));
    expect(c.stage).toBe("night");
    expect(remarkFor(c, 14)).toBe("Paid early, courtesy of Last Day of the Year.");
  });

  it("doesn't promise another sleep on the morning of payday itself", () => {
    // paid at ten, and it's eight
    for (const day of ["2026-10-15", "2027-01-15", "2027-03-15", "2027-04-15", "2027-06-15"]) {
      const c = locate(rule({ hour: 10 }), at(day, 8));
      expect(c.stage).toBe("eve");
      expect(fromDay(c.next.day)).toBe(day);
      expect(THIS_MORNING).toContain(remarkFor(c, 14));
      expect(REMARKS.eve).toContain(remarkFor(locate(rule({ hour: 10 }), at(day, 8) - DAY_MS + 3 * HOUR_MS), 14));
    }
  });

  it("says which end of payday it counts to", () => {
    expect(hourPhrase(0)).toBe("the start of payday");
    expect(hourPhrase(9)).toBe("09:00 on payday");
  });
});
