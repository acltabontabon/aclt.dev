import { describe, expect, it } from "vitest";
import { HOLIDAYS, type Holiday } from "../holidays/data";
import { dayOf, fromDay, isLeapYear, todayIn, toDay, weekday } from "../lib/days";
import { calendar } from "../lib/ics";
import { icsFor, leaveRuns, requestText } from "./export";
import { setup, solve } from "./optimize";
import { rangeFor } from "./range";
import { breakdown, breaksOf, classify, efficiency, MON_TO_FRI, returnDay, windows, type CalendarRules, type Window } from "./plan";

/** The calendar primitives, the holiday data they read, the range and the exports. */

const PH: CalendarRules = { workdays: MON_TO_FRI, holidays: HOLIDAYS };
const d = (iso: string) => toDay(iso);
const iso = (w: Window) => [fromDay(w.start), fromDay(w.end)];

function candidatesFor(rules: CalendarRules, from: string, to: string, maxCost: number) {
  const days = classify(rules, d(from) - 50, d(to) + 50);
  return windows(days, d(from), d(to), { maxCost });
}
const free = (all: Window[]) => all.filter((w) => w.leave.length === 0 && w.full >= 3);

describe("the holiday dataset", () => {
  it("puts every dated holiday on a real date, with the weekdays the proclamations print", () => {
    for (const h of HOLIDAYS) if (h.date) expect(fromDay(toDay(h.date))).toBe(h.date);
    expect(weekday(d("2026-08-31"))).toBe(1); // National Heroes Day: last Monday of August
    expect(weekday(d("2027-08-30"))).toBe(1);
    expect(weekday(d("2027-03-25"))).toBe(4); // Maundy Thursday 2027
    expect(weekday(d("2027-12-25"))).toBe(6); // Christmas 2027 is a Saturday
    expect(weekday(d("2026-02-25"))).toBe(3); // EDSA 2026, a special working day, Wednesday
    expect(weekday(d("2027-02-25"))).toBe(4); // and Thursday in 2027
  });

  it("never gives a pending holiday a date", () => {
    for (const h of HOLIDAYS.filter((x) => x.status === "pending")) expect(h.date).toBeUndefined();
  });

  it("cites a proclamation for every entry", () => {
    for (const h of HOLIDAYS) expect(h.source).toMatch(/^Proclamation No\. \d+, s\. 20\d\d$/);
  });
});

describe("classify", () => {
  it("treats special working days as working days", () => {
    const [day] = classify(PH, d("2027-02-25"), d("2027-02-25"));
    expect(day.off).toBe(false);
    expect(day.holiday?.type).toBe("special-working");
  });

  it("does not invent an extra day off for a holiday on a weekend", () => {
    const days = classify(PH, d("2027-12-24"), d("2027-12-27"));
    expect(days.map((x) => x.off)).toEqual([true, true, true, false]);
    expect(days[1].kind).toBe("rest");
  });

  it("lets the employer's calendar override the proclamation", () => {
    const rules: CalendarRules = { ...PH, overrides: { "2027-04-09": "work", "2027-04-12": "off" } };
    const days = classify(rules, d("2027-04-09"), d("2027-04-12"));
    expect(days.map((x) => x.off)).toEqual([false, true, true, true]);
  });

  it("only counts tentative holidays when asked", () => {
    const tentative: Holiday = { date: "2028-01-03", name: "Test", type: "regular", status: "tentative", source: "test" };
    const rules: CalendarRules = { workdays: MON_TO_FRI, holidays: [tentative] };
    expect(classify(rules, d("2028-01-03"), d("2028-01-03"))[0].off).toBe(false);
    const counted = classify({ ...rules, includeTentative: true }, d("2028-01-03"), d("2028-01-03"))[0];
    expect(counted.off).toBe(true);
    expect(counted.tentative).toBe(true);
  });

  it("follows the workweek it is given", () => {
    const monToSat: CalendarRules = { workdays: [1, 2, 3, 4, 5, 6], holidays: [] };
    const days = classify(monToSat, d("2027-06-05"), d("2027-06-06")); // Sat, Sun
    expect(days.map((x) => x.off)).toEqual([false, true]);
  });
});

describe("windows", () => {
  it("finds Holy Week 2027 as a free four-day break", () => {
    expect(free(candidatesFor(PH, "2027-03-01", "2027-03-31", 0)).map(iso)).toContainEqual(["2027-03-25", "2027-03-28"]);
  });

  it("sees a break that crosses the year boundary whole", () => {
    const all = free(candidatesFor(PH, "2026-12-01", "2026-12-31", 0)).map(iso);
    expect(all).toContainEqual(["2026-12-30", "2027-01-03"]);
    expect(all).toContainEqual(["2026-12-24", "2026-12-27"]);
  });

  it("charges leave for a special working day inside a break", () => {
    const all = candidatesFor(PH, "2027-02-20", "2027-02-28", 5);
    const across = all.find((w) => w.start <= d("2027-02-25") && w.end >= d("2027-02-25"))!;
    expect(across.leave).toContain(d("2027-02-25"));
  });

  it("never files leave on a blocked date", () => {
    const rules: CalendarRules = { ...PH, blocked: [d("2026-12-28")] };
    expect(candidatesFor(rules, "2026-12-01", "2026-12-31", 2).every((w) => !w.leave.includes(d("2026-12-28")))).toBe(true);
  });

  it("only returns maximal breaks, each costing exactly its working days", () => {
    const days = classify(PH, d("2027-01-01") - 50, d("2027-12-31") + 50);
    const all = windows(days, d("2027-01-01"), d("2027-12-31"), { maxCost: 5 });
    const info = new Map(days.map((x) => [x.day, x]));
    for (const w of all) {
      if (w.begun === w.start) expect(info.get(w.start - 1)?.off).toBe(false);
      expect(info.get(w.end + 1)?.off).toBe(false);
      let work = 0;
      for (let x = w.start; x <= w.end; x++) if (!info.get(x)!.off) work++;
      expect(w.leave.length).toBe(work);
      expect(w.length).toBe(w.end - w.start + 1);
      for (const l of w.leave) expect(l >= d("2027-01-01") && l <= d("2027-12-31")).toBe(true);
    }
  });

  it("handles leap years", () => {
    expect(isLeapYear(2028)).toBe(true);
    expect(isLeapYear(2100)).toBe(false);
    expect(dayOf(2028, 3, 1) - dayOf(2028, 2, 28)).toBe(2);
    // Tue 29 Feb 2028 off: Sat 26 .. Tue 29 with Monday as leave
    const rules: CalendarRules = { workdays: MON_TO_FRI, holidays: [], overrides: { "2028-02-29": "off" } };
    const one = candidatesFor(rules, "2028-02-20", "2028-03-05", 1).find((w) => w.leave.length === 1 && w.leave[0] === d("2028-02-28"))!;
    expect(iso(one)).toEqual(["2028-02-26", "2028-02-29"]);
  });

  it("never divides by zero", () => {
    expect(efficiency({ length: 4, leave: [] })).toBeNull();
    expect(efficiency({ length: 4, leave: [1] })).toBe(4);
  });
});

describe("breaks of a set of dates", () => {
  it("joins adjacent and overlapping leave into one break", () => {
    const days = classify(PH, d("2027-03-01"), d("2027-03-31"));
    const breaks = breaksOf(days, new Set([d("2027-03-22"), d("2027-03-23"), d("2027-03-24")]), d("2027-03-01"), d("2027-03-31"), false);
    // Mon 22 – Wed 24 leave, then Holy Week: one break from Sat 20 to Sun 28
    expect(breaks.map(iso)).toEqual([["2027-03-20", "2027-03-28"]]);
  });

  it("explains a break with parts that add up to its length", () => {
    const st = setup(PH, d("2026-12-15"), d("2027-12-31"), [{ category: "vacation", count: 2, first: d("2026-12-15"), last: d("2027-12-31"), conditional: false, primary: true }], 2);
    const best = solve(st, "witness", 2).breaks[0];
    const parts = breakdown(best, st.days);
    expect(parts).toMatchObject({ leave: 2, rest: 4, holidays: 5, tentative: 0, byCategory: { vacation: 2 } });
    expect(parts.leave + parts.rest + parts.holidays).toBe(best.length);
    expect(parts.names).toEqual(["Christmas Eve", "Christmas Day", "Rizal Day", "Last Day of the Year", "New Year's Day"]);
    // back at work on Monday 4 January, not simply the next weekday after the leave
    expect(fromDay(returnDay(best, st.days, new Set(best.leave), d("2027-12-31"))!.day)).toBe("2027-01-04");
  });

  it("knows the day back could still turn into a holiday past the proclamations", () => {
    const days = classify(PH, d("2027-12-20"), d("2028-01-10"));
    const back = returnDay({ end: d("2028-01-02") }, days, new Set(), d("2027-12-31"))!;
    expect(fromDay(back.day)).toBe("2028-01-03");
    expect(back.known).toBe(false);
  });
});

describe("tentative holidays", () => {
  const tentative: Holiday = { date: "2028-01-03", name: "Maybe Day", type: "special-non-working", status: "tentative", source: "test" };
  const rules: CalendarRules = { workdays: MON_TO_FRI, holidays: [tentative], includeTentative: true };

  it("marks every break that leans on one, and names it in the breakdown", () => {
    const days = classify(rules, d("2027-12-27") - 50, d("2028-01-10") + 50);
    const leaning = windows(days, d("2027-12-27"), d("2028-01-10"), { maxCost: 0 }).find((w) => w.start <= d("2028-01-03") && w.end >= d("2028-01-03"))!;
    expect(leaning.tentative).toBe(true);
    expect(breakdown(leaning, days).tentative).toBe(1);
    expect(requestText([leaning], [], () => undefined)).toMatch(/isn't proclaimed yet/);
  });
});

describe("exports", () => {
  const st = setup(PH, d("2026-12-15"), d("2027-12-31"), [{ category: "vacation", count: 5, first: d("2026-12-15"), last: d("2027-12-31"), conditional: false, primary: true }], 5);
  const plan = solve(st, "annual", 5);
  const birthday = { day: d("2027-06-11"), category: "birthday" as const };
  const compact = (day: number) => fromDay(day).replace(/-/g, "");
  const dates = (text: string, field: string) => [...text.matchAll(new RegExp(`${field};VALUE=DATE:(\\d{8})`, "g"))].map((m) => m[1]);

  it("writes leave-only events for the leave days only, never weekends or holidays", () => {
    const leave = [...plan.leave, birthday];
    const text = icsFor("leave", plan.breaks, leave, "kind", Date.UTC(2026, 11, 15));
    const runs = leaveRuns(leave);
    expect(dates(text, "DTSTART")).toEqual(runs.map((r) => compact(r.start)));
    expect(dates(text, "DTEND")).toEqual(runs.map((r) => compact(r.end + 1)));
    expect(text).toContain("SUMMARY:Vacation Leave");
    expect(text).toContain("SUMMARY:Birthday Leave");
    for (const r of runs) for (let day = r.start; day <= r.end; day++) expect(st.days.find((x) => x.day === day)!.off).toBe(false);
  });

  it("writes whole-break events spanning exactly each break, titled plainly", () => {
    const text = icsFor("breaks", plan.breaks, plan.leave, "ooo", Date.UTC(2026, 11, 15));
    expect(dates(text, "DTSTART")).toEqual(plan.breaks.map((w) => compact(w.start)));
    expect(dates(text, "DTEND")).toEqual(plan.breaks.map((w) => compact(w.end + 1)));
    expect(text).toContain("SUMMARY:Out of Office");
    expect(text).not.toMatch(/Disappear|Witness|Respawn|Heist|weather|sick/i);
  });

  it("gives the same event the same identifier, so importing twice doesn't duplicate it", () => {
    const a = icsFor("leave", plan.breaks, plan.leave, "kind", 0).match(/UID:.*/g);
    const b = icsFor("leave", plan.breaks, plan.leave, "kind", 1e12).match(/UID:.*/g);
    expect(a).toEqual(b);
  });

  it("copies the same leave dates the plan files, and nothing satirical", () => {
    const text = requestText(plan.breaks, [...plan.leave, birthday].sort((a, b) => a.day - b.day), () => undefined);
    const paid = plan.breaks.filter((b) => b.leave.length > 0);
    expect(text.split("\n\n")).toHaveLength(paid.length);
    expect(text).toMatch(/^Vacation leave request\n(Monday|Tuesday|Wednesday|Thursday|Friday), /);
    expect(text).not.toMatch(/Disappear|Witness|Respawn|Heist|weather|sick/i);
  });

  it("escapes, folds and ends lines the way calendars expect", () => {
    const text = calendar("A; b, c", [{ start: d("2027-01-04"), end: d("2027-01-05"), summary: "x".repeat(120), description: "line\nbreak, with; specials" }], 0);
    expect(text).toContain("X-WR-CALNAME:A\\; b\\, c");
    expect(text).toContain("line\\nbreak\\, with\\; specials");
    expect(text.split("\r\n").every((line) => new TextEncoder().encode(line).length <= 75)).toBe(true);
    expect(text.endsWith("\r\n")).toBe(true);
  });
});

describe("the range", () => {
  it("stops the next 12 months where the proclamations stop", () => {
    const r = rangeFor([], {}, d("2027-06-01"));
    expect(fromDay(r.from)).toBe("2027-06-01");
    expect(fromDay(r.to)).toBe("2027-12-31");
    expect(r.notes.join(" ")).toMatch(/ends in 2027/);
  });

  it("starts today, never in the past, and flags the unproclaimed years", () => {
    const r = rangeFor(["2027"], {}, d("2027-03-10"));
    expect(fromDay(r.from)).toBe("2027-03-10");
    expect(r.year).toBe(2027);
    const later = rangeFor(["2030"], {}, d("2027-03-10"));
    expect(later.unproclaimed).toBe(true);
    expect(later.caveats.join(" ")).toMatch(/regular days off/);
    expect(rangeFor(["2026"], {}, d("2027-03-10")).caveats.join(" ")).toMatch(/in the past/);
  });

  it("explains invalid and truncated ranges and reports the dates actually planned", () => {
    const today = d("2026-12-15");
    expect(rangeFor([], { from: "2027-02-29" }, today).caveats.join(" ")).toContain("ignored");
    expect(rangeFor([], { from: "2027-03-10", to: "2027-03-01" }, today).caveats.join(" ")).toContain("ignored");
    const clipped = rangeFor([], { from: "2026-11-01", to: "2026-12-30" }, today);
    expect(clipped.label).toContain("15");
    const old = rangeFor(["2020"], {}, today);
    expect(old.caveats.join(" ")).toContain("no national holiday data");
    expect(old.caveats.join(" ")).not.toContain("yet");
  });

  it("mentions the holidays still waiting for their own proclamation", () => {
    expect(rangeFor(["2027"], {}, d("2026-12-14")).notes.join(" ")).toMatch(/Eid'l Fitr and Eid'l Adha 2027/);
  });
});

describe("today in Manila", () => {
  it("is Manila's date whatever the visitor's own clock says", () => {
    // 16:30 UTC on 15 December is already 16 December in Manila (UTC+8)
    expect(fromDay(todayIn("Asia/Manila", new Date(Date.UTC(2026, 11, 15, 16, 30))))).toBe("2026-12-16");
    expect(fromDay(todayIn("Asia/Manila", new Date(Date.UTC(2026, 11, 15, 15, 59))))).toBe("2026-12-15");
    // and New York's that same instant is still the 15th
    expect(fromDay(todayIn("America/New_York", new Date(Date.UTC(2026, 11, 15, 16, 30))))).toBe("2026-12-15");
  });
});
