import { describe, expect, it } from "vitest";
import { toDay } from "../lib/days";
import { findPlace, readPlaces } from "./cities";
import { convertAt, dayDeltaLabel, hourCells, parseQuery, parseTime, startOfDay } from "./convert";
import { bestWindows, findSlots, groupWindows, parseHHMM } from "./meeting";
import { dayMapper, formatOffset, offsetMinutes, resolveWall, transitionWalls, wallTime } from "./zones";

const iso = (ms: number) => new Date(ms).toISOString().replace(".000", "");
const place = (name: string) => {
  const p = findPlace(name);
  if (!p) throw new Error(name);
  return p;
};

describe("zones", () => {
  it("reads offsets, half and quarter hours included", () => {
    const t = Date.parse("2026-12-14T00:00:00Z");
    expect(offsetMinutes("Asia/Manila", t)).toBe(480);
    expect(offsetMinutes("America/New_York", t)).toBe(-300);
    expect(offsetMinutes("Asia/Kolkata", t)).toBe(330);
    expect(offsetMinutes("Asia/Kathmandu", t)).toBe(345);
    expect(offsetMinutes("Pacific/Auckland", t)).toBe(780);
    expect(formatOffset(-300)).toBe("UTC−05:00");
    expect(formatOffset(345)).toBe("UTC+05:45");
  });

  it("resolves a wall time in a spring-forward gap by moving it forward", () => {
    const r = resolveWall("America/New_York", 2026, 3, 8, 2, 30);
    expect(r.kind).toBe("gap");
    expect(iso(r.ms)).toBe("2026-03-08T07:30:00Z"); // 03:30 EDT
    if (r.kind === "gap") expect(transitionWalls(r.transition)).toEqual({ from: "02:00", to: "03:00" });
  });

  it("resolves an ambiguous fall-back time to the earlier instant and reports the later", () => {
    const r = resolveWall("America/New_York", 2026, 11, 1, 1, 30);
    expect(r.kind).toBe("overlap");
    expect(iso(r.ms)).toBe("2026-11-01T05:30:00Z");
    if (r.kind === "overlap") expect(iso(r.later)).toBe("2026-11-01T06:30:00Z");
    expect(resolveWall("America/New_York", 2026, 11, 1, 3, 0).kind).toBe("exact");
  });

  it("finds London's transition at 01:00 UTC", () => {
    const dm = dayMapper("Europe/London", toDay("2026-03-29"));
    expect(iso(dm.transition!.at)).toBe("2026-03-29T01:00:00Z");
    expect(resolveWall("Europe/London", 2026, 3, 29, 1, 30).kind).toBe("gap");
    expect(resolveWall("Europe/London", 2026, 10, 25, 1, 30).kind).toBe("overlap");
  });
});

describe("reading places and times", () => {
  it("reads multi-word cities, aliases, IANA names and UTC offsets", () => {
    const { places, unknown } = readPlaces(["New", "York", "Ho", "Chi", "Minh", "City", "Kuala", "Lumpur", "Los", "Angeles", "nyc", "Europe/Paris", "utc+8", "UTC", "São", "Paulo"]);
    expect(places.map((p) => p.zone)).toEqual([
      "America/New_York",
      "Asia/Ho_Chi_Minh",
      "Asia/Kuala_Lumpur",
      "America/Los_Angeles",
      "America/New_York",
      "Europe/Paris",
      "Etc/GMT-8",
      "UTC",
      "America/Sao_Paulo",
    ]);
    expect(unknown).toEqual([]);
    expect(readPlaces(["Atlantis", "Manila"]).unknown).toEqual(["Atlantis"]);
    expect(findPlace("asia/manila")?.zone).toMatch(/Asia\/Manila/);
  });

  it("parses times", () => {
    expect(parseTime("9am")).toEqual({ hour: 9, minute: 0 });
    expect(parseTime("9:30pm")).toEqual({ hour: 21, minute: 30 });
    expect(parseTime("12am")).toEqual({ hour: 0, minute: 0 });
    expect(parseTime("12pm")).toEqual({ hour: 12, minute: 0 });
    expect(parseTime("21:00")).toEqual({ hour: 21, minute: 0 });
    expect(parseTime("noon")).toEqual({ hour: 12, minute: 0 });
    expect(parseTime("13pm")).toHaveProperty("error");
    expect(parseTime("9:75")).toHaveProperty("error");
    expect(parseTime("Manila")).toBeUndefined();
  });

  it("splits a query into time, date and places", () => {
    const q = parseQuery(["9", "am", "tomorrow", "Manila", "to", "New", "York"]);
    expect(q.time).toEqual({ hour: 9, minute: 0 });
    expect(q.date).toEqual({ relative: 1 });
    expect(q.places.map((p) => p.label)).toEqual(["Manila", "New York"]);
    const r = parseQuery(["2027-02-30", "Manila"]);
    expect(r.problems[0]).toMatch(/isn't a real date/);
    expect(parseQuery(["Manila London"]).places).toHaveLength(2);
  });
});

describe("converting", () => {
  it("flags a conversion that lands on another calendar day", () => {
    const day = toDay("2026-12-14");
    const c = convertAt(place("Manila"), day, { hour: 9, minute: 0 }, [place("Manila"), place("New York"), place("Auckland")]);
    expect(iso(c.instant)).toBe("2026-12-14T01:00:00Z");
    const [manila, ny, akl] = c.rows;
    expect([manila.wall.hour, manila.dayDelta]).toEqual([9, 0]);
    expect([ny.wall.hour, ny.wall.day, ny.dayDelta]).toEqual([20, 13, -1]);
    expect([akl.wall.hour, akl.dayDelta]).toEqual([14, 0]);
    expect(dayDeltaLabel(ny.dayDelta)).toBe("previous day");

    const late = convertAt(place("London"), day, { hour: 23, minute: 0 }, [place("Manila")]);
    expect([late.rows[0].wall.hour, late.rows[0].dayDelta]).toEqual([7, 1]);
  });

  it("uses the offsets in force on the chosen date", () => {
    // New York has moved to EDT on 9 March 2026; London stays on GMT until 29 March
    const before = convertAt(place("New York"), toDay("2026-03-07"), { hour: 9, minute: 0 }, [place("London")]);
    const after = convertAt(place("New York"), toDay("2026-03-09"), { hour: 9, minute: 0 }, [place("London")]);
    expect(before.rows[0].wall.hour).toBe(14);
    expect(after.rows[0].wall.hour).toBe(13);
    // Sydney is on daylight time in December, not in June
    expect(convertAt(place("Manila"), toDay("2026-12-14"), { hour: 9, minute: 0 }, [place("Sydney")]).rows[0].wall.hour).toBe(12);
    expect(convertAt(place("Manila"), toDay("2026-06-15"), { hour: 9, minute: 0 }, [place("Sydney")]).rows[0].wall.hour).toBe(11);
  });

  it("reports a time that doesn't exist", () => {
    const c = convertAt(place("New York"), toDay("2026-03-08"), { hour: 2, minute: 30 }, [place("New York")]);
    expect(c.resolution.kind).toBe("gap");
    expect(c.rows[0].wall.hour).toBe(3);
  });

  it("shades a day by working hours and night", () => {
    const start = startOfDay("Asia/Manila", toDay("2026-12-15"));
    const cells = hourCells("Asia/Manila", start, { start: 540, end: 1080 });
    expect(cells.map((c) => c.kind[0]).join("")).toBe("nnnnnnnaawwwwwwwwwaaaann");
    const sat = hourCells("Asia/Manila", startOfDay("Asia/Manila", toDay("2026-12-19")), { start: 540, end: 1080 });
    expect(sat[10].kind).toBe("weekend");
  });
});

describe("meeting", () => {
  const hours = { start: 9 * 60, end: 18 * 60 };
  const base = { span: 24 * 60, step: 30, hours, weekends: true };

  it("finds the one hour Manila and London share", () => {
    const from = Date.parse("2026-12-15T00:00:00Z");
    const zones = ["Asia/Manila", "Europe/London"];
    const [best] = bestWindows({ ...base, zones, from, duration: 60 });
    expect(best.outside).toEqual([]);
    expect(iso(best.start)).toBe("2026-12-15T09:00:00Z");
    expect(iso(best.lastStart)).toBe("2026-12-15T09:00:00Z");
    const [half] = bestWindows({ ...base, zones, from, duration: 30 });
    expect([iso(half.start), iso(half.lastStart), iso(half.end)]).toEqual(["2026-12-15T09:00:00Z", "2026-12-15T09:30:00Z", "2026-12-15T10:00:00Z"]);
  });

  it("ranks by how few people are outside, then by how far", () => {
    const from = Date.parse("2026-12-15T00:00:00Z");
    const zones = ["Asia/Manila", "America/New_York"];
    const ranked = bestWindows({ ...base, zones, from, duration: 60 }, 10);
    expect(ranked[0].outside).toHaveLength(1);
    expect(ranked[0].cost).toBe(60);
    for (let i = 1; i < ranked.length; i++) {
      expect(ranked[i].outside.length).toBeGreaterThanOrEqual(ranked[i - 1].outside.length);
    }
  });

  it("counts weekends as outside when asked", () => {
    const from = Date.parse("2026-12-19T00:00:00Z"); // Saturday
    const slots = findSlots({ ...base, zones: ["Europe/London"], from, duration: 60 });
    expect(slots.every((s) => s.outside.length === 1)).toBe(true);
    expect(findSlots({ ...base, zones: ["Europe/London"], from, duration: 60, weekends: false }).some((s) => s.outside.length === 0)).toBe(true);
  });

  it("groups consecutive slots", () => {
    const slots = [
      { start: 0, end: 1, outside: [], cost: 0 },
      { start: 1, end: 2, outside: [], cost: 0 },
      { start: 2, end: 3, outside: [1], cost: 30 },
    ];
    expect(groupWindows(slots).map((w) => w.slots)).toEqual([2, 1]);
  });

  it("parses working hours", () => {
    expect(parseHHMM("09:00")).toBe(540);
    expect(parseHHMM("24:00")).toBe(1440);
    expect(parseHHMM("25")).toBeUndefined();
    expect(wallTime("UTC", 0).year).toBe(1970);
  });
});
