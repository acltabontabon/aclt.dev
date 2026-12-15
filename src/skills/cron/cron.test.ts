import { describe as group, expect, it } from "vitest";
import { describe } from "./describe";
import { page, ticks } from "./dials";
import { civil, hourGrid, nextRuns, type Run } from "./next";
import { detectDialect, parseCron, unquote, type Cron, type Dialect } from "./parse";

function cron(text: string, dialect: Dialect): Cron {
  const r = parseCron(text, dialect);
  if (!r.ok) throw new Error(`${text}: ${r.error.message}`);
  return r.cron;
}

const iso = (ms: number) => new Date(ms).toISOString().replace(".000", "");
const at = (text: string) => Date.parse(text);
const times = (runs: Run[]) => runs.map((r) => iso(r.ms));

function runs(text: string, dialect: Dialect, zone: string, from: string, count: number) {
  return nextRuns(cron(text, dialect), zone, at(from), count);
}

group("parsing", () => {
  it("strips quotes and detects the dialect by field count, saying why", () => {
    expect(unquote(' "0 9 * * MON-FRI" ')).toBe("0 9 * * MON-FRI");
    expect(unquote("'@daily'")).toBe("@daily");
    expect(detectDialect("0 9 * * *").dialect).toBe("unix");
    expect(detectDialect("0 0 9 * * *").dialect).toBe("spring");
    expect(detectDialect("@daily").dialect).toBe("unix");
    expect(detectDialect("0 0 9 * * * 2027").dialect).toBeUndefined();
  });

  it("expands lists, ranges, steps and names", () => {
    const c = cron("*/15 9-17 1,15 JAN-MAR MON-FRI", "unix");
    expect(c.fields.minute.values).toEqual([0, 15, 30, 45]);
    expect(c.fields.hour.values).toEqual([9, 10, 11, 12, 13, 14, 15, 16, 17]);
    expect(c.fields.dom.values).toEqual([1, 15]);
    expect(c.fields.month.values).toEqual([1, 2, 3]);
    expect(c.fields.dow.values).toEqual([1, 2, 3, 4, 5]);
    expect(cron("0 0 * * 7", "unix").fields.dow.values).toEqual([0]);
    expect(cron("0 0 * * 0-7", "unix").fields.dow.all).toBe(true);
    expect(cron("0 10-20/5 * * *", "unix").fields.hour.values).toEqual([10, 15, 20]);
  });

  it("reports the field, the token and what was wrong", () => {
    const bad = (text: string, dialect: Dialect) => {
      const r = parseCron(text, dialect);
      if (r.ok) throw new Error(`${text} should not parse`);
      return r.error;
    };
    let e = bad("0 25 * * *", "unix");
    expect(e.field).toBe("hour");
    expect(e.index).toBe(1);
    expect(e.message).toMatch(/25 is out of range for hour \(0–23\)/);
    e = bad("*/0 * * * *", "unix");
    expect(e.field).toBe("minute");
    expect(e.message).toMatch(/step of 0/);
    e = bad("0 0 * * FRI-MON", "unix");
    expect(e.field).toBe("dow");
    expect(e.message).toMatch(/backwards/);
    expect(bad("0 0 32 * *", "unix").field).toBe("dom");
    expect(bad("0 0 * 13 *", "unix").field).toBe("month");
    expect(bad("0 0 * * 8", "unix").message).toMatch(/0 and 7 are Sunday/);
    expect(bad("0 0 * FOO *", "unix").message).toMatch(/isn't a month name/);
    expect(bad("0 0 1,,2 * *", "unix").message).toMatch(/empty item/);
    expect(bad("", "unix").message).toMatch(/empty/);
    expect(bad("@sometimes", "unix").message).toMatch(/isn't a macro/);
    expect(bad("0 0 0 9 * * 2027", "spring").message).toMatch(/Quartz/);
  });

  it("never reads one dialect as the other", () => {
    let r = parseCron("0 0 9 * * *", "unix");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.suggest).toBe("spring");
    r = parseCron("0 9 * * *", "spring");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.suggest).toBe("unix");
    // Spring-only syntax in Unix
    for (const text of ["0 0 L * *", "0 0 15W * *", "0 0 * * MON#2", "0 0 * * 5L", "0 0 ? * MON", "5/15 * * * *"]) {
      const res = parseCron(text, "unix");
      expect(res.ok, text).toBe(false);
      if (!res.ok) expect(res.error.suggest, text).toBe("spring");
    }
    // ? only in the day fields, and alone
    expect(parseCron("? 0 9 * * *", "spring").ok).toBe(false);
    expect(parseCron("0 0 9 ?,1 * *", "spring").ok).toBe(false);
    expect(parseCron("0 0 9 ? * MON", "spring").ok).toBe(true);
    // @reboot exists only in Unix and has no schedule
    const reboot = parseCron("@reboot", "unix");
    expect(reboot.ok === false && reboot.reboot).toBe(true);
  });

  it("follows Spring's own reading of steps and weekday names", () => {
    expect(cron("0 5/15 * * * *", "spring").fields.minute.values).toEqual([5, 20, 35, 50]);
    expect(cron("0 0/15 * * * *", "spring").fields.minute.values).toEqual([0, 15, 30, 45]);
    // SUN is 7 in Spring, so SAT-SUN is a range; in Unix it runs backwards
    expect(cron("0 0 0 * * SAT-SUN", "spring").fields.dow.values).toEqual([0, 6]);
    expect(parseCron("0 0 * * SAT-SUN", "unix").ok).toBe(false);
    expect(parseCron("0 0 * * 7-2", "unix").ok).toBe(false);
    expect(cron("0 0 * * 0-2", "unix").fields.dow.values).toEqual([0, 1, 2]);
    expect(parseCron("*/2147483648 * * * * *", "spring").ok).toBe(false);
    expect(parseCron("*/" + "9".repeat(400) + " * * * *", "unix").ok).toBe(false);
    expect(cron("0 0 0 * * SUN-MON", "spring").fields.dow.values).toEqual([0, 1]);
    // */2 in day-of-week starts at Monday in Spring and at Sunday in Unix
    expect(cron("0 0 0 * * */2", "spring").fields.dow.values).toEqual([0, 1, 3, 5]);
    expect(cron("0 0 * * */2", "unix").fields.dow.values).toEqual([0, 2, 4, 6]);
    expect(parseCron("0 0 0 L-0 * ?", "spring").ok).toBe(false);
    expect(parseCron("0 0 0 W * ?", "spring").ok).toBe(false);
    expect(parseCron("0 0 0 ? * #2", "spring").ok).toBe(false);
    expect(parseCron("0 0 0 ? * MON#", "spring").ok).toBe(false);
    expect(parseCron("0 0 0 ? * MON#0", "spring").ok).toBe(false);
  });
});

group("describing", () => {
  it("says it in English", () => {
    expect(describe(cron("0 9 * * MON-FRI", "unix")).summary).toBe("At 09:00, on weekdays (Monday through Friday).");
    expect(describe(cron("*/15 * * * *", "unix")).summary).toBe("Every 15 minutes.");
    expect(describe(cron("0 0 1 * *", "unix")).summary).toBe("At 00:00, on day 1 of the month.");
    expect(describe(cron("0 0 0 L * ?", "spring")).summary).toBe("At 00:00, on the last day of the month.");
    expect(describe(cron("@daily", "unix")).summary).toMatch(/^Once a day, at midnight/);
    expect(describe(cron("0 0 13 * 5", "unix")).summary).toBe("At 00:00, on day 13 of the month, or on Friday.");
    expect(describe(cron("0 0 0 13 * FRI", "spring")).summary).toBe("At 00:00, on day 13 of the month, if it is also Friday.");
    expect(describe(cron("0 0 9 ? * MON#1", "spring")).summary).toBe("At 09:00, on the 1st Monday of the month.");
  });
});

group("day-of-month and day-of-week", () => {
  it("Unix: both restricted means either matches", () => {
    // from Thu 1 Jan 2026: Fridays and the 13th
    const r = runs("0 0 13 * 5", "unix", "UTC", "2026-01-01T00:00:00Z", 4);
    expect(times(r.runs)).toEqual(["2026-01-02T00:00:00Z", "2026-01-09T00:00:00Z", "2026-01-13T00:00:00Z", "2026-01-16T00:00:00Z"]);
  });

  it("Unix: a day field starting with * makes it AND, even */2", () => {
    // odd days of the month that are also Mondays
    const r = runs("0 0 */2 * 1", "unix", "UTC", "2026-01-01T00:00:00Z", 3);
    expect(times(r.runs)).toEqual(["2026-01-05T00:00:00Z", "2026-01-19T00:00:00Z", "2026-02-09T00:00:00Z"]);
  });

  it("Spring: both must match (Friday the 13th)", () => {
    const r = runs("0 0 0 13 * FRI", "spring", "UTC", "2026-01-01T00:00:00Z", 3);
    expect(times(r.runs)).toEqual(["2026-02-13T00:00:00Z", "2026-03-13T00:00:00Z", "2026-11-13T00:00:00Z"]);
  });

  it("Spring: L, L-n, LW, nW, nL and n#k", () => {
    expect(times(runs("0 0 0 L * ?", "spring", "UTC", "2027-01-15T00:00:00Z", 3).runs)).toEqual(["2027-01-31T00:00:00Z", "2027-02-28T00:00:00Z", "2027-03-31T00:00:00Z"]);
    expect(times(runs("0 0 0 L-2 * ?", "spring", "UTC", "2028-02-01T00:00:00Z", 1).runs)).toEqual(["2028-02-27T00:00:00Z"]);
    // last weekday: Jan 2027 ends on a Sunday → Fri 29th
    expect(times(runs("0 0 0 LW * ?", "spring", "UTC", "2027-01-01T00:00:00Z", 1).runs)).toEqual(["2027-01-29T00:00:00Z"]);
    // 15 Aug 2026 is a Saturday → Friday 14th; 1 May 2027 is a Saturday → Monday 3rd
    expect(times(runs("0 0 0 15W * ?", "spring", "UTC", "2026-08-01T00:00:00Z", 1).runs)).toEqual(["2026-08-14T00:00:00Z"]);
    expect(times(runs("0 0 0 1W * ?", "spring", "UTC", "2027-04-15T00:00:00Z", 1).runs)).toEqual(["2027-05-03T00:00:00Z"]);
    // 31 Jan 2027 is a Sunday: the nearest weekday stays in January
    expect(times(runs("0 0 0 31W * ?", "spring", "UTC", "2027-01-01T00:00:00Z", 1).runs)).toEqual(["2027-01-29T00:00:00Z"]);
    expect(times(runs("0 0 0 ? * 5L", "spring", "UTC", "2026-12-01T00:00:00Z", 2).runs)).toEqual(["2026-12-25T00:00:00Z", "2027-01-29T00:00:00Z"]);
    expect(times(runs("0 0 9 ? * MON#2", "spring", "UTC", "2026-12-01T00:00:00Z", 2).runs)).toEqual(["2026-12-14T09:00:00Z", "2027-01-11T09:00:00Z"]);
  });
});

group("next runs", () => {
  it("crosses month and year ends", () => {
    expect(times(runs("0 0 1 * *", "unix", "UTC", "2026-12-15T10:00:00Z", 2).runs)).toEqual(["2027-01-01T00:00:00Z", "2027-02-01T00:00:00Z"]);
    expect(times(runs("59 23 31 12 *", "unix", "UTC", "2026-12-31T23:59:00Z", 1).runs)).toEqual(["2027-12-31T23:59:00Z"]);
    expect(times(runs("0 0 31 * *", "unix", "UTC", "2027-01-31T00:00:00Z", 2).runs)).toEqual(["2027-03-31T00:00:00Z", "2027-05-31T00:00:00Z"]);
  });

  it("is strictly after the starting instant", () => {
    expect(times(runs("0 9 * * *", "unix", "UTC", "2026-12-14T09:00:00Z", 1).runs)).toEqual(["2026-12-15T09:00:00Z"]);
    expect(times(runs("*/10 * * * * *", "spring", "UTC", "2026-12-14T09:00:05Z", 3).runs)).toEqual(["2026-12-14T09:00:10Z", "2026-12-14T09:00:20Z", "2026-12-14T09:00:30Z"]);
  });

  it("handles 29 February", () => {
    expect(times(runs("0 0 29 2 *", "unix", "UTC", "2026-03-01T00:00:00Z", 2).runs)).toEqual(["2028-02-29T00:00:00Z", "2032-02-29T00:00:00Z"]);
    expect(times(runs("0 0 0 L 2 ?", "spring", "UTC", "2027-01-01T00:00:00Z", 2).runs)).toEqual(["2027-02-28T00:00:00Z", "2028-02-29T00:00:00Z"]);
    // 2100 is not a leap year
    expect(times(runs("0 0 29 2 *", "unix", "UTC", "2096-03-01T00:00:00Z", 1).runs)).toEqual(["2104-02-29T00:00:00Z"]);
    // a Monday 29 February, Spring style
    expect(times(runs("0 0 0 29 2 MON", "spring", "UTC", "2026-01-01T00:00:00Z", 1).runs)).toEqual(["2044-02-29T00:00:00Z"]);
  });

  it("knows an impossible date never runs", () => {
    expect(runs("0 0 30 2 *", "unix", "UTC", "2026-01-01T00:00:00Z", 3).never).toBe(true);
  });

  it("runs in the chosen zone", () => {
    expect(times(runs("0 9 * * *", "unix", "Asia/Manila", "2026-12-14T00:00:00Z", 2).runs)).toEqual(["2026-12-14T01:00:00Z", "2026-12-15T01:00:00Z"]);
  });

  it("agrees with the civil calendar", () => {
    expect(civil(0)).toEqual({ y: 1970, m: 1, d: 1 });
    expect(civil(Math.round(Date.UTC(2028, 1, 29) / 86_400_000))).toEqual({ y: 2028, m: 2, d: 29 });
    expect(civil(Math.round(Date.UTC(1969, 11, 31) / 86_400_000))).toEqual({ y: 1969, m: 12, d: 31 });
  });
});

group("daylight saving", () => {
  // New York 2026: 02:00 → 03:00 on Sun 8 March, 02:00 → 01:00 on Sun 1 November
  it("Spring skips a time that doesn't exist", () => {
    const r = runs("0 30 2 * * *", "spring", "America/New_York", "2026-03-07T12:00:00Z", 2);
    expect(times(r.runs)).toEqual(["2026-03-09T06:30:00Z", "2026-03-10T06:30:00Z"]);
    expect(r.events).toHaveLength(1);
    expect(r.events[0].kind).toBe("gap");
  });

  it("Spring matches its own test cases", () => {
    // CronExpressionTests.daylightSaving
    expect(times(runs("0 10 2 * * *", "spring", "Europe/Amsterdam", "2013-03-31T01:09:00+01:00", 1).runs)).toEqual(["2013-04-01T00:10:00Z"]);
    expect(times(runs("0 0 9 * * *", "spring", "Europe/Amsterdam", "2021-03-27T09:00:00+01:00", 1).runs)).toEqual(["2021-03-28T07:00:00Z"]);
    expect(times(runs("0 0 9 * * *", "spring", "Europe/Amsterdam", "2021-10-30T09:00:00+02:00", 1).runs)).toEqual(["2021-10-31T08:00:00Z"]);
    expect(times(runs("0 5 0 * * *", "spring", "Europe/Amsterdam", "2021-03-28T01:00:00+01:00", 1).runs)).toEqual(["2021-03-28T22:05:00Z"]);
    expect(times(runs("0 5 0 * * *", "spring", "Europe/Amsterdam", "2019-10-27T01:05:00+02:00", 1).runs)).toEqual(["2019-10-27T23:05:00Z"]);
  });

  it("Spring runs a repeated time twice, once per offset", () => {
    const r = runs("0 30 1 * * *", "spring", "America/New_York", "2026-10-31T12:00:00Z", 3);
    expect(times(r.runs)).toEqual(["2026-11-01T05:30:00Z", "2026-11-01T06:30:00Z", "2026-11-02T06:30:00Z"]);
    expect(r.runs[0].note).toBe("first-of-two");
    expect(r.runs[1].note).toBe("second-of-two");
    expect(r.events[0].kind).toBe("overlap");
  });

  it("Vixie runs a skipped fixed-time job right after the jump", () => {
    const r = runs("30 2 * * *", "unix", "America/New_York", "2026-03-07T12:00:00Z", 2);
    expect(times(r.runs)).toEqual(["2026-03-08T07:00:00Z", "2026-03-09T06:30:00Z"]);
    expect(r.runs[0].note).toBe("catch-up");
  });

  it("Vixie runs a repeated fixed-time job once", () => {
    const r = runs("30 1 * * *", "unix", "America/New_York", "2026-10-31T12:00:00Z", 2);
    expect(times(r.runs)).toEqual(["2026-11-01T05:30:00Z", "2026-11-02T06:30:00Z"]);
    expect(r.runs[0].note).toBe("once-of-two");
  });

  it("Vixie wildcard jobs follow the clock", () => {
    // skipped hour: nothing between 01:30 EST and 03:00 EDT
    let r = runs("*/30 * * * *", "unix", "America/New_York", "2026-03-08T06:15:00Z", 2);
    expect(times(r.runs)).toEqual(["2026-03-08T06:30:00Z", "2026-03-08T07:00:00Z"]);
    // repeated hour: 01:30 happens twice
    r = runs("30 * * * *", "unix", "America/New_York", "2026-11-01T05:00:00Z", 3);
    expect(times(r.runs)).toEqual(["2026-11-01T05:30:00Z", "2026-11-01T06:30:00Z", "2026-11-01T07:30:00Z"]);
  });

  it("handles London's 01:00 changes", () => {
    // 29 March 2026: 01:00 GMT → 02:00 BST; 25 October 2026: 02:00 BST → 01:00 GMT
    expect(times(runs("0 30 1 * * *", "spring", "Europe/London", "2026-03-28T12:00:00Z", 1).runs)).toEqual(["2026-03-30T00:30:00Z"]);
    expect(times(runs("30 1 * * *", "unix", "Europe/London", "2026-03-28T12:00:00Z", 1).runs)).toEqual(["2026-03-29T01:00:00Z"]);
    expect(times(runs("0 30 1 * * *", "spring", "Europe/London", "2026-10-24T12:00:00Z", 2).runs)).toEqual(["2026-10-25T00:30:00Z", "2026-10-25T01:30:00Z"]);
  });

  it("marks the missing hour in the timeline", () => {
    const day = Math.round(Date.UTC(2026, 2, 8) / 86_400_000);
    const [row] = hourGrid(cron("0 * * * *", "unix"), "America/New_York", day, 1);
    expect(row.cells[2]).toBe(-1);
    expect(row.cells[1]).toBe(1);
    expect(row.cells[3]).toBe(1);
  });
});

group("the instruments", () => {
  it("puts the first tick at the top and goes clockwise", () => {
    const t = ticks(60, 40, 36, 5);
    expect(t[0]).toMatchObject({ value: 0, major: true, x2: 40, y2: 4 });
    expect(t[15].x2).toBeCloseTo(76, 5);
    expect(t[15].y2).toBeCloseTo(40, 5);
    expect(t.filter((k) => k.major)).toHaveLength(12);
  });

  it("lays the month's days out seven to a row", () => {
    const days = page();
    expect(days).toHaveLength(31);
    expect(days[7]).toEqual({ day: 8, x: 0, y: 1 });
    expect(days[30]).toEqual({ day: 31, x: 2, y: 4 });
  });
});
