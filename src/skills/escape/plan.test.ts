import { describe, expect, it } from "vitest";
import { HOLIDAYS, type Holiday } from "../holidays/data";
import { dayOf, fromDay, isLeapYear, toDay, weekday } from "../lib/days";
import { calendar } from "../lib/ics";
import {
  allocate,
  classify,
  compatible,
  efficiency,
  efficient,
  longest,
  MON_TO_FRI,
  natural,
  operation,
  plan,
  windows,
  type CalendarRules,
  type Window,
} from "./plan";

const PH: CalendarRules = { workdays: MON_TO_FRI, holidays: HOLIDAYS };
const d = (iso: string) => toDay(iso);
const iso = (w: Window) => [fromDay(w.start), fromDay(w.end)];

function candidatesFor(rules: CalendarRules, from: string, to: string, maxCost: number) {
  const days = classify(rules, d(from) - 50, d(to) + 50);
  return windows(days, d(from), d(to), { maxCost });
}

describe("the holiday dataset", () => {
  it("puts every dated holiday on a real date, with the weekdays the proclamations print", () => {
    for (const h of HOLIDAYS) if (h.date) expect(fromDay(toDay(h.date))).toBe(h.date);
    expect(weekday(d("2026-08-31"))).toBe(1); // National Heroes Day: last Monday of August
    expect(weekday(d("2027-08-30"))).toBe(1);
    expect(weekday(d("2027-03-25"))).toBe(4); // Maundy Thursday 2027
    expect(weekday(d("2027-12-25"))).toBe(6); // Christmas 2027 is a Saturday
  });

  it("never gives a pending holiday a date", () => {
    for (const h of HOLIDAYS.filter((x) => x.status === "pending")) expect(h.date).toBeUndefined();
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
    const free = natural(candidatesFor(PH, "2027-03-01", "2027-03-31", 0));
    expect(free.map(iso)).toContainEqual(["2027-03-25", "2027-03-28"]);
  });

  it("sees a break that crosses the year boundary whole", () => {
    const free = natural(candidatesFor(PH, "2026-12-01", "2026-12-31", 0));
    expect(free.map(iso)).toContainEqual(["2026-12-30", "2027-01-03"]);
    expect(free.map(iso)).toContainEqual(["2026-12-24", "2026-12-27"]);
  });

  it("bridges Christmas and New Year 2026 with two leave days", () => {
    const best = longest(candidatesFor(PH, "2026-12-01", "2026-12-31", 2), 2)!;
    expect(iso(best)).toEqual(["2026-12-24", "2027-01-03"]);
    expect(best.length).toBe(11);
    expect(best.leave.map(fromDay)).toEqual(["2026-12-28", "2026-12-29"]);
  });

  it("charges leave for a special working day inside a break", () => {
    const all = candidatesFor(PH, "2027-02-20", "2027-02-28", 5);
    const across = all.find((w) => w.start <= d("2027-02-25") && w.end >= d("2027-02-25"))!;
    expect(across.leave).toContain(d("2027-02-25"));
  });

  it("never files leave on a blocked date", () => {
    const rules: CalendarRules = { ...PH, blocked: [d("2026-12-28")] };
    const all = candidatesFor(rules, "2026-12-01", "2026-12-31", 2);
    expect(all.every((w) => !w.leave.includes(d("2026-12-28")))).toBe(true);
    expect(longest(all, 2)!.length).toBeLessThan(11);
  });

  it("only returns maximal breaks, each costing exactly its working days", () => {
    const days = classify(PH, d("2027-01-01") - 50, d("2027-12-31") + 50);
    const all = windows(days, d("2027-01-01"), d("2027-12-31"), { maxCost: 5 });
    const info = new Map(days.map((x) => [x.day, x]));
    for (const w of all) {
      expect(info.get(w.start - 1)?.off).toBe(false);
      expect(info.get(w.end + 1)?.off).toBe(false);
      let work = 0;
      for (let x = w.start; x <= w.end; x++) if (!info.get(x)!.off) work++;
      expect(w.leave.length).toBe(work);
      expect(w.length).toBe(w.end - w.start + 1);
    }
  });

  it("handles leap years", () => {
    expect(isLeapYear(2028)).toBe(true);
    expect(isLeapYear(2100)).toBe(false);
    expect(dayOf(2028, 3, 1) - dayOf(2028, 2, 28)).toBe(2);
    // Tue 29 Feb 2028 off: Sat 26 .. Tue 29 with Monday as leave
    const rules: CalendarRules = { workdays: MON_TO_FRI, holidays: [], overrides: { "2028-02-29": "off" } };
    const best = longest(candidatesFor(rules, "2028-02-20", "2028-03-05", 1), 1)!;
    expect(iso(best)).toEqual(["2028-02-26", "2028-02-29"]);
    expect(best.leave.map(fromDay)).toEqual(["2028-02-28"]);
  });
});

describe("efficiency", () => {
  it("never divides by zero", () => {
    const free = natural(candidatesFor(PH, "2027-03-01", "2027-03-31", 0))[0];
    expect(efficiency(free)).toBeNull();
    expect(operation(free)).toBe("Zero-Cost Escape");
  });
});

describe("selection", () => {
  const all = candidatesFor(PH, "2027-01-01", "2027-12-31", 5);

  it("keeps efficient picks apart and within budget", () => {
    const picks = efficient(all, 5);
    expect(picks.reduce((s, w) => s + w.leave.length, 0)).toBeLessThanOrEqual(5);
    for (let i = 0; i < picks.length; i++) for (let j = i + 1; j < picks.length; j++) expect(compatible(picks[i], picks[j])).toBe(true);
  });

  it("allocates a year without overlaps or double-counted credits", () => {
    for (const budget of [1, 3, 5, 10, 15]) {
      const result = allocate(candidatesFor(PH, "2027-01-01", "2027-12-31", budget), budget);
      expect(result.leaveUsed).toBeLessThanOrEqual(budget);
      expect(result.leaveUsed).toBe(result.windows.reduce((s, w) => s + w.leave.length, 0));
      expect(result.totalDays).toBe(result.windows.reduce((s, w) => s + w.length, 0));
      const leaveDays = result.windows.flatMap((w) => w.leave);
      expect(new Set(leaveDays).size).toBe(leaveDays.length);
      for (let i = 1; i < result.windows.length; i++) expect(compatible(result.windows[i - 1], result.windows[i])).toBe(true);
    }
  });

  it("matches an exhaustive search on a small calendar", () => {
    const small = candidatesFor(PH, "2027-03-15", "2027-04-20", 3).filter((w) => w.leave.length > 0);
    for (const budget of [1, 2, 3, 4]) {
      let bestDays = 0;
      const search = (index: number, picked: Window[], spent: number, total: number) => {
        bestDays = Math.max(bestDays, total);
        for (let i = index; i < small.length; i++) {
          const w = small[i];
          if (spent + w.leave.length > budget) continue;
          if (picked.some((p) => !compatible(p, w))) continue;
          search(i + 1, [...picked, w], spent + w.leave.length, total + w.length);
        }
      };
      search(0, [], 0, 0);
      expect(allocate(small, budget).totalDays).toBe(bestDays);
    }
  });

  it("respects a minimum gap between breaks", () => {
    const result = allocate(all, 5, 21);
    for (let i = 1; i < result.windows.length; i++) expect(compatible(result.windows[i - 1], result.windows[i], 21)).toBe(true);
  });

  it("gives the same plan every time", () => {
    const input = { rules: PH, from: d("2027-01-01"), to: d("2027-12-31"), budget: 5, strategy: "annual" as const };
    expect(plan(input).chosen.map(iso)).toEqual(plan(input).chosen.map(iso));
  });

  it("returns nothing to pick with no budget except free breaks", () => {
    const result = plan({ rules: PH, from: d("2027-01-01"), to: d("2027-12-31"), budget: 0, strategy: "ghost" });
    expect(result.pick).toBeUndefined();
    expect(result.natural.length).toBeGreaterThan(0);
  });
});

describe("calendar export", () => {
  it("writes all-day events with an exclusive end date and CRLF lines", () => {
    const text = calendar("Leave", [{ start: d("2026-12-24"), end: d("2027-01-03"), summary: "Away, allegedly; back soon" }], Date.UTC(2026, 11, 13));
    expect(text).toContain("DTSTART;VALUE=DATE:20261224\r\n");
    expect(text).toContain("DTEND;VALUE=DATE:20270104\r\n");
    expect(text).toContain("SUMMARY:Away\\, allegedly\\; back soon");
    expect(text.split("\r\n").every((line) => new TextEncoder().encode(line).length <= 75)).toBe(true);
  });
});
