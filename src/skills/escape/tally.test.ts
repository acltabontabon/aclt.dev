import { describe, expect, it } from "vitest";
import { HOLIDAYS } from "../holidays/data";
import { fromDay, toDay } from "../lib/days";
import { formalDate, icsFor, requestText } from "./export";
import { backLabel, discoveries, distance, headline, ledger, longSpan, samePlan, shift, shiftText } from "./tally";
import { curve, setup, solve, STRATEGIES } from "./optimize";
import { MON_TO_FRI, returnDay, type Window } from "./plan";
import { government, incident, managementMonth, partTimer, sabbatical } from "./intel";
import { rating, satire } from "./flavor";
import { review, reviewText } from "./review";

const d = (iso: string) => toDay(iso);
const FROM = d("2026-12-15");
const TO = d("2027-12-14");
const st = setup({ workdays: MON_TO_FRI, holidays: HOLIDAYS }, FROM, TO, [{ category: "vacation", count: 15, first: FROM, last: TO, conditional: false, primary: true }], 15);
const win = (start: string, end: string, leave: string[] = []): Window => ({
  start: d(start),
  end: d(end),
  begun: d(start),
  length: d(end) - d(start) + 1,
  full: d(end) - d(start) + 1,
  leave: leave.map(d),
  holidays: [],
  tentative: false,
});

describe("the ledger", () => {
  it("reconciles the screenshot: 15 credits, 69 days, 21 breaks, 3.1 days a credit", () => {
    const plan = solve(st, "annual", 15);
    const l = ledger(plan, st.days);
    expect(l.total).toBe(69);
    expect(plan.breaks).toHaveLength(21);
    expect(l.paid).toMatchObject({ days: 46, breaks: 15, leave: 15 });
    expect(l.free).toMatchObject({ days: 23, breaks: 6, leave: 0 });
    // every day is one thing, counted once
    for (const p of [l.paid, l.free]) expect(p.leave + p.rest + p.holidays + p.company).toBe(p.days);
    expect(l.ratio!.toFixed(1)).toBe("3.1");
    // the working days given up are exactly the credits: weekends and holidays are never "new" days off
    expect(l.paid.leave).toBe(plan.credits);
  });

  it("never divides by zero with nothing spent", () => {
    const plan = solve(st, "government", 0);
    const l = ledger(plan, st.days);
    expect(l.ratio).toBeNull();
    expect(l.paid.days).toBe(0);
    expect(l.total).toBe(plan.days);
  });

  it("reconciles for every strategy and every budget", () => {
    for (const s of STRATEGIES.filter((x) => !x.weather)) {
      for (const k of [0, 1, 5, 15]) {
        const plan = solve(st, s.id, k);
        const l = ledger(plan, st.days);
        expect(l.total).toBe(plan.days);
        expect(l.paid.leave).toBe(plan.credits);
        expect(l.paid.days).toBe(plan.paid.days);
      }
    }
  });

  it("buys at least as much with one more credit, and never more working days than credits", () => {
    for (const id of ["annual", "witness", "return"] as const) {
      const points = curve(st, id);
      for (let k = 1; k < points.length; k++) {
        if (id !== "return") expect(points[k].days).toBeGreaterThanOrEqual(points[k - 1].days);
        expect(points[k].spent).toBeLessThanOrEqual(k);
      }
    }
  });
});

describe("discoveries", () => {
  it("leads with the next leave to file, then the next break, never one already behind", () => {
    const plan = solve(st, "annual", 15);
    const found = discoveries(plan.breaks, FROM);
    expect(found[0].id).toBe("move");
    expect(found[0].w.start).toBe(plan.breaks.find((b) => b.leave.length > 0)!.start);
    expect(found.find((f) => f.id === "next")?.w.start ?? found[0].w.start).toBe(plan.breaks[0].start);
    expect(fromDay(found[0].w.start) >= "2026-12-15").toBe(true);
    // each break once, under the first question it answers
    expect(new Set(found.map((f) => f.w.start)).size).toBe(found.length);
  });

  it("skips breaks that already ended", () => {
    const breaks = [win("2027-01-01", "2027-01-03"), win("2027-02-05", "2027-02-08", ["2027-02-08"])];
    expect(discoveries(breaks, d("2027-01-10"))[0].w.start).toBe(d("2027-02-05"));
    expect(discoveries(breaks, d("2027-03-01"))).toEqual([]);
  });

  it("names the best return and the one-credit miracle only when they are other breaks", () => {
    const breaks = [win("2027-01-01", "2027-01-03"), win("2027-01-28", "2027-02-07", ["2027-02-01", "2027-02-02", "2027-02-03", "2027-02-04", "2027-02-05"]), win("2027-03-25", "2027-03-29", ["2027-03-29"])];
    const ids = discoveries(breaks, d("2026-12-20")).map((f) => [f.id, fromDay(f.w.start)]);
    expect(ids).toEqual([
      ["move", "2027-01-28"],
      ["next", "2027-01-01"],
      ["best", "2027-03-25"],
    ]);
  });
});

describe("headlines", () => {
  it("says what to file and what it buys", () => {
    expect(headline(win("2027-11-27", "2027-11-30", ["2027-11-29"]))).toEqual(["File Monday.", "Disappear for four days."]);
    expect(headline(win("2027-03-25", "2027-03-28"))).toEqual(["Nothing to file.", "Disappear for four days."]);
    expect(headline(win("2027-06-05", "2027-06-13", ["2027-06-07", "2027-06-08", "2027-06-09", "2027-06-10", "2027-06-11"]))[0]).toBe("File Monday to Friday.");
    expect(headline(win("2027-12-23", "2027-12-27", ["2027-12-23", "2027-12-27"]))[0]).toBe("File Thursday and Monday.");
    const long = win("2026-12-19", "2027-01-17", ["2026-12-21", "2026-12-22", "2026-12-23", "2026-12-28", "2026-12-29", "2027-01-04", "2027-01-05"]);
    expect(headline(long)).toEqual(["File seven days.", "Disappear for 30 days."]);
  });

  it("spells dates out the long way, across months and years", () => {
    expect(longSpan(d("2027-11-27"), d("2027-11-30"))).toBe("Saturday 27 – Tuesday 30 November 2027");
    expect(longSpan(d("2026-12-19"), d("2027-01-03"))).toBe("Saturday 19 December 2026 – Sunday 3 January 2027");
    expect(backLabel(d("2027-12-01"), d("2027-11-30"))).toBe("Wednesday, 1 December");
    expect(backLabel(d("2027-01-04"), d("2026-12-31"))).toBe("Monday, 4 January 2027");
  });

  it("says how far away a break is", () => {
    const w = win("2027-01-01", "2027-01-03");
    expect(distance(d("2027-01-01"), w)).toBe("starts today");
    expect(distance(d("2026-12-31"), w)).toBe("starts tomorrow");
    expect(distance(d("2026-12-25"), w)).toBe("in 7 days");
    expect(distance(d("2026-11-25"), w)).toBe("in 5 weeks");
    expect(distance(d("2026-01-01"), w)).toBe("in 12 months");
    expect(distance(d("2027-01-02"), { ...w, start: d("2027-01-02"), begun: d("2027-01-01") })).toBe("under way");
  });
});

describe("comparing strategies", () => {
  it("notices identical plans instead of pretending they differ", () => {
    const a = solve(st, "annual", 15);
    const b = solve(st, "intermittent", 15);
    expect(samePlan(a, b)).toBe(true);
    expect(shiftText(shift(a, b), "The Annual Vanishing")).toMatch(/^Same dates as The Annual Vanishing/);
  });

  it("says the trade in real numbers", () => {
    const annual = solve(st, "annual", 15);
    const witness = solve(st, "witness", 15);
    const sh = shift(annual, witness);
    expect(sh).toMatchObject({ longest: 25, breaks: -20, days: -39, same: false });
    expect(shiftText(sh, "The Annual Vanishing")).toBe("Against The Annual Vanishing: you gain a break 25 days longer, but give up 20 separate breaks and 39 days away.");
  });
});

describe("the leave request", () => {
  const plan = solve(st, "annual", 15);
  const back = (w: Window) => returnDay(w, st.days, new Set(plan.leave.map((l) => l.day)), d("2027-12-31"))?.day;

  it("is a plain request with the expected return", () => {
    const w = plan.breaks.find((b) => fromDay(b.start) === "2027-11-27")!;
    expect(requestText([w], plan.leave, back)).toBe("Vacation leave request\nMonday, 29 November 2027\nExpected return: Wednesday, 1 December 2027");
  });

  it("leaves free breaks out of a whole-plan request, and never jokes", () => {
    const text = requestText(plan.breaks, plan.leave, back);
    expect(text.split("\n\n")).toHaveLength(15);
    expect(text).not.toMatch(/Heist|Witness|Vanish|Unavailable|☺/);
    expect(formalDate(d("2027-02-28"))).toBe("Sunday, 28 February 2027");
  });

  it("writes all-day events with exclusive ends and stable ids", () => {
    const w = plan.breaks.find((b) => fromDay(b.start) === "2027-11-27")!;
    const a = icsFor("leave", [w], plan.leave.filter((l) => l.day >= w.start && l.day <= w.end), "kind", 0);
    const b = icsFor("leave", [w], plan.leave.filter((l) => l.day >= w.start && l.day <= w.end), "kind", 99_000);
    expect(a).toContain("DTSTART;VALUE=DATE:20271129\r\nDTEND;VALUE=DATE:20271130");
    expect(a).toContain("STATUS:TENTATIVE");
    expect(a.match(/UID:[^\r]+/)![0]).toBe(b.match(/UID:[^\r]+/)![0]);
    const whole = icsFor("breaks", [w], [], "kind", 0);
    expect(whole).toContain("DTSTART;VALUE=DATE:20271127\r\nDTEND;VALUE=DATE:20271201");
  });
});

describe("what else HR wouldn't say", () => {
  const plan = solve(st, "annual", 15);

  it("counts what the calendar gives for free, without calling weekends new days off", () => {
    const g = government(solve(st, "government", 15), plan)!;
    expect(g).toMatchObject({ days: 23, breaks: 6, total: 69, given: 54 });
  });

  it("tells weeks shortened by holidays apart from weeks shortened by leave", () => {
    expect(partTimer(plan)).toMatchObject({ base: 8, total: 21 });
  });

  it("finds the month with the most leave, and the whole month with the fewest working days left", () => {
    // a spread plan has no month worth remembering; one long disappearance does
    expect(managementMonth(plan)).toBeNull();
    expect(managementMonth(solve(st, "witness", 15))).toMatchObject({ year: 2027, month: 1, leave: 10 });
    const inc = incident(st, plan)!;
    // whole months only: December 2026 and December 2027 are partial in this range
    expect([inc.year, inc.month]).not.toEqual([2026, 12]);
    expect([inc.year, inc.month]).not.toEqual([2027, 12]);
    expect(inc.workdays).toBeLessThan(inc.usual);
  });

  it("offers the almost sabbatical only when it is much longer than the plan's longest break", () => {
    const s = sabbatical(solve(st, "witness", 15), plan)!;
    expect(s.w.length).toBe(30);
    expect(s.longest).toBe(5);
    expect(sabbatical(solve(st, "witness", 15), solve(st, "witness", 15))).toBeNull();
  });

  it("rates the absence by strategy, and copies the review without dates", () => {
    const facts = review(st, plan, "model", 15, 0);
    expect(rating({ ...facts, strategy: "intermittent" })).toBe("Professionally Intermittent");
    expect(rating(review(st, solve(st, "witness", 15), "model", 15, 0))).toBe("Operationally Missing");
    expect(rating(review(st, solve(st, "government", 0), "model", 0, 0))).toBe("Meets Minimum Presence");
    const text = reviewText(facts, [["Days away", "69 in 21 breaks"]], satire(facts), "x");
    expect(text).toMatch(/^ANNUAL PERFORMANCE REVIEW \(satire\)/);
    expect(text).not.toMatch(/20\d\d|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Oct|Nov|Dec/);
  });
});
