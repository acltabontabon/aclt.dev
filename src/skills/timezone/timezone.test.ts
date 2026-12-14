import { describe, expect, it } from "vitest";
import { toDay } from "../lib/days";
import { findPlace, placeForZone, readPlaces } from "./cities";
import { parseQuery, parseTime } from "./convert";
import { dayMapper, formatOffset, offsetMinutes, resolveWall, transitionWalls, wallDay, wallTime } from "./zones";

const iso = (ms: number) => new Date(ms).toISOString().replace(".000", "");
const zone = (name: string) => {
  const p = findPlace(name);
  if (!p) throw new Error(name);
  return p.zone;
};

/** A wall time in one place, read on the walls of others: what /meanwhile does with a typed time. */
function convert(from: string, date: string, hour: number, minute: number, to: string[]) {
  const [y, m, d] = date.split("-").map(Number);
  const resolution = resolveWall(zone(from), y, m, d, hour, minute);
  const source = wallDay(wallTime(zone(from), resolution.ms));
  return {
    instant: resolution.ms,
    resolution,
    rows: to.map((name) => {
      const wall = wallTime(zone(name), resolution.ms);
      return { wall, dayDelta: wallDay(wall) - source };
    }),
  };
}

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
    expect(parseTime("9 a.m.")).toEqual({ hour: 9, minute: 0 });
    expect(parseTime("1.2")).toBeUndefined();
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
  it("lands on another calendar day across the date line", () => {
    const c = convert("Manila", "2026-12-14", 9, 0, ["Manila", "New York", "Auckland"]);
    expect(iso(c.instant)).toBe("2026-12-14T01:00:00Z");
    const [manila, ny, akl] = c.rows;
    expect([manila.wall.hour, manila.dayDelta]).toEqual([9, 0]);
    expect([ny.wall.hour, ny.wall.day, ny.dayDelta]).toEqual([20, 13, -1]);
    expect([akl.wall.hour, akl.dayDelta]).toEqual([14, 0]);
    const late = convert("London", "2026-12-14", 23, 0, ["Manila"]);
    expect([late.rows[0].wall.hour, late.rows[0].dayDelta]).toEqual([7, 1]);
    // Kiritimati and Honolulu share a clock face, a day apart
    const t = Date.parse("2026-12-14T20:00:00Z");
    expect(wallTime("Pacific/Kiritimati", t).hour).toBe(wallTime("Pacific/Honolulu", t).hour);
    expect(wallDay(wallTime("Pacific/Kiritimati", t)) - wallDay(wallTime("Pacific/Honolulu", t))).toBe(1);
  });

  it("uses the offsets in force on the chosen date", () => {
    // New York has moved to EDT on 9 March 2026; London stays on GMT until 29 March
    expect(convert("New York", "2026-03-07", 9, 0, ["London"]).rows[0].wall.hour).toBe(14);
    expect(convert("New York", "2026-03-09", 9, 0, ["London"]).rows[0].wall.hour).toBe(13);
    // Sydney is on daylight time in December, not in June
    expect(convert("Manila", "2026-12-14", 9, 0, ["Sydney"]).rows[0].wall.hour).toBe(12);
    expect(convert("Manila", "2026-06-15", 9, 0, ["Sydney"]).rows[0].wall.hour).toBe(11);
    // and the past keeps its own rules: Manila had no daylight saving in 2000, Moscow was UTC+3 then +4 in 2012
    expect(convert("Manila", "2000-07-01", 9, 0, ["UTC"]).rows[0].wall.hour).toBe(1);
    expect(convert("UTC", "2012-07-01", 12, 0, ["Moscow"]).rows[0].wall.hour).toBe(16);
    expect(convert("UTC", "2016-07-01", 12, 0, ["Moscow"]).rows[0].wall.hour).toBe(15);
  });

  it("reports a time that doesn't exist, and fixed offsets never shift", () => {
    const c = convert("New York", "2026-03-08", 2, 30, ["New York"]);
    expect(c.resolution.kind).toBe("gap");
    expect(c.rows[0].wall.hour).toBe(3);
    const fixed = convert("UTC+8", "2026-03-08", 2, 30, ["UTC", "UTC-5"]);
    expect(fixed.resolution.kind).toBe("exact");
    expect(fixed.rows.map((r) => [r.wall.hour, r.dayDelta])).toEqual([[18, -1], [13, -1]]);
  });

  it("keeps the wall clock right far from today", () => {
    expect(wallTime("UTC", 0).year).toBe(1970);
    expect(wallTime("Asia/Tokyo", Date.parse("2099-12-31T15:00:00Z"))).toMatchObject({ year: 2100, month: 1, day: 1, hour: 0 });
  });

  it("finds a city for a zone's old name", () => {
    expect(placeForZone("Asia/Calcutta").zone).toBe("Asia/Kolkata");
    expect(placeForZone("Asia/Saigon").label).toBe("Ho Chi Minh City");
  });
});
