import { describe, expect, it } from "vitest";
import { callouts, hairlines, labelColumn, spans, unitFor } from "./hairlines";
import { defaultPeriod, series, since } from "./inflation";
import { relatable } from "./insights";
import { share } from "./money";
import { DEFAULT_WEEK, payslip } from "./pay";
import { partsOf } from "./parts";
import { rulesOn } from "./rules";
import { cleanInputs, EMPTY_INPUTS } from "./state";
import { clock, shifts, stretch, wall } from "./workday";
import { balance, funnel, jar, TILT } from "./vessel-core";
import { bite, seats } from "./margin-core";

const R = rulesOn("2026-12-14");

describe("the cross-section", () => {
  const parts = partsOf(payslip(45_000, R));

  it("gives each part the stretch its share earns, in payslip order", () => {
    const list = spans(parts, 1000);
    expect(list.map((s) => s.id)).toEqual(["tax", "sss", "philhealth", "pagibig", "kept"]);
    expect(list[0].x0).toBe(0);
    expect(list[list.length - 1].x1).toBeCloseTo(1000, 6);
    expect(list.find((s) => s.id === "kept")!.share).toBeCloseTo(38_331.6 / 45_000, 6);
    for (let i = 1; i < list.length; i++) expect(list[i].x0).toBeCloseTo(list[i - 1].x1, 9);
  });

  it("leaves out parts of nothing, and draws nothing of nothing", () => {
    expect(spans(partsOf(payslip(20_000, R)), 500).some((s) => s.id === "tax")).toBe(false);
    expect(spans([], 500)).toEqual([]);
    expect(spans([{ id: "a", value: 0 }], 500)).toEqual([]);
  });

  it("picks a round peso per line that keeps lines apart", () => {
    expect(unitFor(45_000, 1100, 4.5)).toBe(200);
    expect(unitFor(45_000, 1000, 4.5)).toBe(500);
    expect(unitFor(45_000, 340, 3.5)).toBe(500);
    expect(unitFor(1_000_000, 1000)).toBe(5_000);
    for (const total of [1, 999, 45_000, 123_456_789]) {
      const unit = unitFor(total, 800, 4);
      expect(total / unit).toBeLessThanOrEqual(200);
      expect([1, 2, 5]).toContain(unit / 10 ** Math.floor(Math.log10(unit) + 1e-9));
    }
  });

  it("never lets a small part vanish, and keeps every line inside its own part", () => {
    const list = spans(partsOf(payslip(500_000, R)), 1000);
    const lines = hairlines(list, unitFor(500_000, 1000));
    for (const s of list) {
      const mine = lines.filter((l) => l.id === s.id);
      expect(mine.length).toBeGreaterThanOrEqual(1);
      for (const l of mine) {
        expect(l.x).toBeGreaterThan(s.x0);
        expect(l.x).toBeLessThan(s.x1);
      }
    }
  });

  it("stacks callouts so no leader crosses a label above it", () => {
    const list = spans(parts, 1000);
    const ids = ["tax", "sss", "philhealth", "pagibig"];
    const out = callouts(list, ids);
    expect(out.map((o) => o.id)).toEqual(["pagibig", "philhealth", "sss", "tax"]);
    // each row's leader is left of every row above it, where those labels begin
    for (let i = 1; i < out.length; i++) expect(out[i].anchor).toBeLessThan(out[i - 1].anchor);
    const col = labelColumn(list, ids, 1000, 300);
    expect(col).toBeGreaterThan(out[0].anchor);
    expect(labelColumn(list, ids, 360, 300)).toBe(60);
  });
});

describe("the working day", () => {
  it("splits a day by the payslip, deductions first", () => {
    const day = shifts(partsOf(payslip(45_000, R)), 8);
    expect(day[0]).toMatchObject({ id: "tax", from: 540 });
    expect(day[day.length - 1]).toMatchObject({ id: "kept", to: 540 + 480 });
    const minutesTaxed = day[0].to - day[0].from;
    expect(minutesTaxed).toBeCloseTo((3_593.4 / 45_000) * 480, 6);
    expect(clock(day.find((s) => s.id === "kept")!.from)).toBe("10:11");
  });

  it("writes times and stretches the way people say them", () => {
    expect(clock(540)).toBe("9:00");
    expect(clock(1020)).toBe("17:00");
    expect(clock(1440 + 15)).toBe("0:15");
    expect(stretch(38.4)).toBe("38 min");
    expect(stretch(409)).toBe("6 h 49 min");
    expect(stretch(120)).toBe("2 h");
    expect(stretch(0.2)).toBe("under a minute");
    expect(shifts([], 8)).toEqual([]);
  });

  it("says working time in relatable words", () => {
    expect(relatable(0.5, 8)).toBe("30 working minutes");
    expect(relatable(2, 8)).toBe("2 working hours");
    expect(relatable(1, 8)).toBe("1 working hour");
    expect(relatable(4, 8)).toBe("about a working afternoon");
    expect(relatable(8, 8)).toBe("about a working day");
    expect(relatable(24, 8)).toBe("about 3 working days");
    expect(relatable(40, 8)).toBe("about a working week");
    expect(relatable(47, 8)).toBe("about a working week");
    expect(relatable(60, 8)).toBe("about 1.5 working weeks");
    // on a six-day week, five days aren't one
    expect(relatable(40, 8, 6)).toBe("about 5 working days");
    expect(relatable(48, 8, 6)).toBe("about a working week");
    expect(relatable(295, 8)).toBe("about 7.4 working weeks");
  });
});

describe("the wall of working days", () => {
  it("fills part of a year", () => {
    expect(wall(36.9, DEFAULT_WEEK)).toEqual({ days: 261, rows: 5, years: 0, filled: 36.9, further: null, beyond: false });
    expect(wall(10, { days: 6, hours: 8 }).days).toBe(313);
  });

  it("counts whole years and shows the rest", () => {
    expect(wall(600, DEFAULT_WEEK)).toMatchObject({ years: 2, filled: 78 });
    // exactly two years: one counted, one shown full
    expect(wall(522, DEFAULT_WEEK)).toMatchObject({ years: 1, filled: 261 });
  });

  it("draws saving as a longer stretch, and says when it runs past the wall", () => {
    expect(wall(36.9, DEFAULT_WEEK, 106)).toMatchObject({ further: 106, beyond: false });
    expect(wall(36.9, DEFAULT_WEEK, 400)).toMatchObject({ further: 261, beyond: true });
    expect(wall(36.9, DEFAULT_WEEK, 20).further).toBeNull();
  });
});

describe("looking back by month", () => {
  it("agrees with the index, month for month", () => {
    const months = series();
    expect(months[0].period < months[months.length - 1].period).toBe(true);
    const then = defaultPeriod();
    const look = since(45_000, then)!;
    expect(look.power).toBeCloseTo(1 / (1 + look.rise), 9);
    expect(look.equivalent).toBeCloseTo(45_000 * look.power, 6);
    expect(since(45_000, "1900-01")).toBeNull();
  });
});

describe("formats and stored inputs", () => {
  it("writes shares to one decimal, always", () => {
    expect(share(0.08)).toBe("8.0%");
    expect(share(0.0044)).toBe("0.4%");
    expect(share(1)).toBe("100.0%");
  });

  it("keeps the new inputs, and nothing it doesn't know", () => {
    const back = cleanInputs({ ...EMPTY_INPUTS, recurring: true, dayStart: 7 * 60 + 10, extra: "no" })!;
    expect(back.recurring).toBe(true);
    expect(back.dayStart).toBe(7 * 60);
    expect("extra" in back).toBe(false);
    expect(cleanInputs({ recurring: "yes", dayStart: 9999 })).toMatchObject({ recurring: false, dayStart: 540 });
  });
});

describe("the year's vessels", () => {
  it("tips the balance toward whoever is owed, never past its stop", () => {
    expect(balance(40_000, 46_120).tilt).toBeLessThan(0);
    expect(balance(50_000, 46_120).tilt).toBeGreaterThan(0);
    expect(balance(46_120, 46_120).tilt).toBe(0);
    expect(Math.abs(balance(1, 1_000_000).tilt)).toBe(TILT);
    expect(balance(20_000, 40_000)).toMatchObject({ left: 0.5, right: 1 });
  });

  it("fills the tax-free jar in order and spills only what doesn't fit", () => {
    const { layers, overflow } = jar(
      [
        { id: "13th", value: 45_000 },
        { id: "other", value: 60_000 },
      ],
      90_000,
    );
    expect(layers.map((l) => [l.id, l.from, l.to])).toEqual([
      ["13th", 0, 0.5],
      ["other", 0.5, 1],
    ]);
    expect(overflow).toBeCloseTo(15_000 / 90_000, 9);
    expect(jar([{ id: "13th", value: 30_000 }], 90_000).overflow).toBe(0);
    expect(jar([{ id: "13th", value: 30_000 }], 0)).toEqual({ layers: [], overflow: 1 });
  });
});

describe("the raise's funnel", () => {
  it("narrows from paper to hand to market, sized by the biggest", () => {
    const s = funnel(2_000, 1_560, -1_206);
    expect(s.map((x) => x.id)).toEqual(["paper", "hand", "market"]);
    expect(s[0].width).toBe(1);
    expect(s[1].width).toBeCloseTo(0.78, 9);
    expect(s[2].width).toBeCloseTo(0.603, 9);
    expect(funnel(2_000, 1_560, null)).toHaveLength(2);
  });
});

describe("the small pictures", () => {
  it("bites a coin by its share, clockwise from the top", () => {
    expect(bite(0, 10, 10, 5)).toBe("");
    expect(bite(0.25, 10, 10, 5)).toBe("M10 10L10 5A5 5 0 0 1 15 10Z");
    expect(bite(0.75, 10, 10, 5)).toContain("A5 5 0 1 1");
  });

  it("seats everyone round the table, the first at its head", () => {
    const s = seats(4, 90, 34, 70, 26);
    expect(s[0]).toEqual({ x: 20, y: 34 });
    expect(s[2]).toEqual({ x: 160, y: 34 });
    expect(s).toHaveLength(4);
  });
});
