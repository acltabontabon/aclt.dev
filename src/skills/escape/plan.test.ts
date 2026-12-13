import { describe, expect, it } from "vitest";
import { HOLIDAYS, type Holiday } from "../holidays/data";
import { dayOf, fromDay, isLeapYear, toDay, weekday } from "../lib/days";
import { calendar } from "../lib/ics";
import { datesText, icsFor } from "./export";
import { rangeFor } from "./range";
import {
  allocate,
  breakdown,
  choose,
  classify,
  curve,
  explore,
  opportunity,
  prepare,
  STRATEGIES,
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

describe("one preparation for every budget", () => {
  const from = d("2026-12-14");
  const to = d("2027-12-31");
  const prepared = prepare(PH, from, to, 15);

  it("chooses exactly what a plan prepared for that budget alone chooses", () => {
    for (const { id } of STRATEGIES) {
      for (const budget of [0, 1, 2, 3, 5, 8, 15]) {
        const alone = plan({ rules: PH, from, to, budget, strategy: id });
        const shared = choose(prepared, budget, id);
        expect(shared.chosen.map(iso), `${id} ${budget}`).toEqual(alone.chosen.map(iso));
        expect(shared.totalDays).toBe(alone.totalDays);
        expect(shared.leaveUsed).toBe(alone.leaveUsed);
      }
    }
  });

  it("never spends more than the budget, never double-books a day, and adds up", () => {
    for (const { id } of STRATEGIES) {
      for (let budget = 0; budget <= 15; budget++) {
        const c = choose(prepared, budget, id);
        expect(c.leaveUsed).toBeLessThanOrEqual(id === "zero" ? 0 : budget);
        const all = c.chosen.flatMap((w) => Array.from({ length: w.length }, (_, i) => w.start + i));
        expect(new Set(all).size).toBe(all.length);
        expect(c.totalDays).toBe(all.length);
      }
    }
  });

  it("refuses a budget it wasn't prepared for instead of quietly missing breaks", () => {
    expect(() => choose(prepared, 16, "ghost")).toThrow(RangeError);
  });

  it("draws a credit ruler that never goes down for the longest break or the whole year", () => {
    for (const id of ["ghost", "annual"] as const) {
      const points = curve(prepared, id);
      expect(points).toHaveLength(16);
      for (let b = 1; b < points.length; b++) expect(points[b].days).toBeGreaterThanOrEqual(points[b - 1].days);
      for (let b = 0; b < points.length; b++) expect(points[b].spent).toBeLessThanOrEqual(b);
    }
    const free = curve(prepared, "zero");
    expect(new Set(free.map((p) => p.days)).size).toBe(1);
    expect(free.every((p) => p.spent === 0)).toBe(true);
  });

  it("finds the Christmas bridge from a single click on a working day inside it", () => {
    const w = explore(prepared.candidates, d("2026-12-28"), 2)!;
    expect(iso(w)).toEqual(["2026-12-24", "2027-01-03"]);
    expect(w.leave).toContain(d("2026-12-28"));
  });

  it("prefers a free break around a day that is already off", () => {
    const w = explore(prepared.candidates, d("2027-03-26"), 5)!; // Good Friday 2027
    expect(w.leave).toHaveLength(0);
    expect(iso(w)).toEqual(["2027-03-25", "2027-03-28"]);
  });

  it("explores nothing on a date leave can't be filed on, or beyond the budget", () => {
    const rules: CalendarRules = { ...PH, blocked: [d("2027-06-16")] };
    const blocked = prepare(rules, from, to, 5);
    expect(explore(blocked.candidates, d("2027-06-16"), 5)).toBeUndefined();
    expect(explore(prepared.candidates, d("2027-06-16"), 0)).toBeUndefined();
  });

  it("scores working days next to holidays above ordinary ones", () => {
    const value = opportunity(prepared.candidates, 5);
    // Mon 28 Dec 2026 bridges Christmas and New Year; Wed 16 Jun 2027 bridges nothing
    expect(value.get(d("2026-12-28"))!).toBeGreaterThan(value.get(d("2027-06-16"))!);
    expect(value.has(d("2027-03-27"))).toBe(false); // Black Saturday is already off
  });

  it("explains a break with parts that add up to its length", () => {
    const best = choose(prepared, 2, "ghost").pick!;
    const parts = breakdown(best, prepared.days);
    expect(parts).toMatchObject({ leave: 2, rest: 4, holidays: 5, tentative: 0 });
    expect(parts.leave + parts.rest + parts.holidays).toBe(best.length);
    expect(parts.names).toEqual(["Christmas Eve", "Christmas Day", "Rizal Day", "Last Day of the Year", "New Year's Day"]);
  });

  it("respects a six-day workweek and the employer's own calendar", () => {
    const rules: CalendarRules = { workdays: [1, 2, 3, 4, 5, 6], holidays: HOLIDAYS, overrides: { "2027-03-27": "work", "2027-12-27": "off" } };
    const six = prepare(rules, d("2027-01-01"), d("2027-12-31"), 5);
    for (const w of six.candidates) {
      for (const day of w.leave) expect(six.days.find((x) => x.day === day)!.off).toBe(false);
    }
    const sat = six.days.find((x) => x.day === d("2027-03-27"))!;
    expect(sat.off).toBe(false);
    expect(six.days.find((x) => x.day === d("2027-12-27"))!.kind).toBe("company-off");
  });
});

describe("tentative holidays", () => {
  const tentative: Holiday = { date: "2028-01-03", name: "Maybe Day", type: "special-non-working", status: "tentative", source: "test" };
  const rules: CalendarRules = { workdays: MON_TO_FRI, holidays: [tentative], includeTentative: true };

  it("marks every break that leans on one, and names it in the breakdown", () => {
    const prepared = prepare(rules, d("2027-12-27"), d("2028-01-10"), 0);
    const leaning = prepared.natural.find((w) => w.start <= d("2028-01-03") && w.end >= d("2028-01-03"))!;
    expect(leaning.tentative).toBe(true);
    expect(breakdown(leaning, prepared.days).tentative).toBe(1);
    expect(datesText([leaning])).toMatch(/isn't proclaimed yet/);
  });
});

describe("exports", () => {
  const prepared = prepare(PH, d("2026-12-14"), d("2027-12-31"), 5);
  const chosen = choose(prepared, 5, "annual");

  it("writes one event per recommended break, spanning exactly its days", () => {
    const text = icsFor(chosen.chosen, chosen.longest, Date.UTC(2026, 11, 14));
    const starts = [...text.matchAll(/DTSTART;VALUE=DATE:(\d{8})/g)].map((m) => m[1]);
    const ends = [...text.matchAll(/DTEND;VALUE=DATE:(\d{8})/g)].map((m) => m[1]);
    const compact = (day: number) => fromDay(day).replace(/-/g, "");
    expect(starts).toEqual(chosen.chosen.map((w) => compact(w.start)));
    expect(ends).toEqual(chosen.chosen.map((w) => compact(w.end + 1)));
  });

  it("copies the same leave dates the plan files", () => {
    const text = datesText(chosen.chosen);
    expect(text.split("\n")).toHaveLength(chosen.chosen.length);
    for (const w of chosen.chosen) expect(text).toContain(`(${w.leave.length} credit`);
  });
});

describe("the range", () => {
  it("stops the next 12 months where the proclamations stop", () => {
    const r = rangeFor([], {}, d("2027-06-01"));
    expect(fromDay(r.from)).toBe("2027-06-01");
    expect(fromDay(r.to)).toBe("2027-12-31");
    expect(r.notes.join(" ")).toMatch(/2028 aren't proclaimed/);
  });

  it("starts today, never in the past, and flags the unproclaimed years", () => {
    const r = rangeFor(["2027"], {}, d("2027-03-10"));
    expect(fromDay(r.from)).toBe("2027-03-10");
    expect(r.year).toBe(2027);
    const later = rangeFor(["2030"], {}, d("2027-03-10"));
    expect(later.unproclaimed).toBe(true);
    expect(later.caveats.join(" ")).toMatch(/weekends only/);
    expect(rangeFor(["2026"], {}, d("2027-03-10")).caveats.join(" ")).toMatch(/in the past/);
  });

  it("mentions the holidays still waiting for their own proclamation", () => {
    expect(rangeFor(["2027"], {}, d("2026-12-14")).notes.join(" ")).toMatch(/Eid'l Fitr and Eid'l Adha 2027/);
  });
});
