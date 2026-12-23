import { arc as dialArc, at as dialAt, skyArc, wedge as dialWedge } from "./dials-core";
import { describe, expect, it } from "vitest";
import { CITIES, findPlace } from "../timezone/cities";
import { sameZone, wallTime, type Wall } from "../timezone/zones";
import { COORDS, nearestCity } from "./coords";
import { decodeLand, isLand } from "./land-mask";
import { arrange, cleanSettings, Clockwork, DEFAULTS, leastBad, nextWindow, nudge, readOpening, readTyped, stateOfWall, stampInstant, verdict, type Settings } from "./moment";
import { elevation, lightOf, solarMinutes, subsolar, sunDay, sunNear } from "./sun";
import { caption, fromNow, offsetFrom, sayNudge, sayVerdict, span, sunLine } from "./words";

const at = (iso: string) => Date.parse(iso);
const place = (name: string) => findPlace(name)!;
const minutesBetween = (a: number, b: number) => Math.abs(a - b) / 60_000;

it("uses Monday's New York offset after a US-only daylight saving change", () => {
  const zones = ["America/New_York", "Europe/London"];
  expect(nextWindow(new Clockwork(DEFAULTS), zones, at("2026-03-06T21:30:00Z"))).toBe(at("2026-03-09T13:00:00Z"));
});

describe("the sun", () => {
  it("is overhead at the tropics on the solstices and at the equator on the equinox", () => {
    expect(subsolar(at("2026-06-21T08:24:00Z")).lat).toBeCloseTo(23.44, 1);
    expect(subsolar(at("2026-12-21T20:50:00Z")).lat).toBeCloseTo(-23.44, 1);
    expect(Math.abs(subsolar(at("2026-03-20T14:46:00Z")).lat)).toBeLessThan(0.05);
  });

  it("runs ahead of and behind the clock with the equation of time", () => {
    // mid-February the sun is about 14 minutes slow: at noon UTC it hasn't reached Greenwich yet
    expect(subsolar(at("2026-02-11T12:00:00Z")).lon).toBeCloseTo(3.55, 0);
    // early November it is about 16 minutes fast
    expect(subsolar(at("2026-11-03T12:00:00Z")).lon).toBeCloseTo(-4.1, 0);
    // and it goes round once a day, westward
    expect(subsolar(at("2026-05-01T00:00:00Z")).lon).toBeGreaterThan(170);
  });

  it("rises and sets when the almanacs say", () => {
    const london = sunDay(at("2026-06-21T12:00:00Z"), 51.51, -0.13);
    expect(minutesBetween(london.rise!, at("2026-06-21T03:43:00Z"))).toBeLessThan(3);
    expect(minutesBetween(london.set!, at("2026-06-21T20:21:00Z"))).toBeLessThan(3);
    const manila = sunDay(at("2026-12-14T04:00:00Z"), 14.6, 120.98);
    expect(minutesBetween(manila.rise!, at("2026-12-13T22:14:00Z"))).toBeLessThan(4);
    expect(minutesBetween(manila.set!, at("2026-12-14T09:28:00Z"))).toBeLessThan(4);
  });

  it("knows polar night and the midnight sun", () => {
    expect(sunDay(at("2026-12-14T11:00:00Z"), 78.22, 15.65).polar).toBe("night");
    expect(sunDay(at("2026-06-21T11:00:00Z"), 69.65, 18.96).polar).toBe("day");
    expect(sunNear(at("2026-12-14T11:00:00Z"), 78.22, 15.65).polar).toBe("night");
  });

  it("finds the sunrise and sunset either side of a moment", () => {
    const ms = at("2026-12-14T00:00:00Z"); // 08:00 in Manila
    const near = sunNear(ms, 14.6, 120.98);
    expect(near.lastRise).toBeLessThan(ms);
    expect(near.nextSet).toBeGreaterThan(ms);
    expect(minutesBetween(near.lastRise!, at("2026-12-13T22:14:00Z"))).toBeLessThan(4);
    expect(near.elevation).toBeGreaterThan(15);
  });

  it("lights by elevation: night, twilight, day", () => {
    expect(lightOf(-30)).toBe(0);
    expect(lightOf(-18)).toBe(0);
    expect(lightOf(30)).toBe(1);
    expect(lightOf(-6)).toBeGreaterThan(0);
    expect(lightOf(-6)).toBeLessThan(lightOf(0));
    expect(lightOf(0)).toBeLessThan(1);
    expect(elevation(at("2026-06-21T12:00:00Z"), 23.44, 0)).toBeGreaterThan(88);
    expect(solarMinutes(at("2026-06-21T12:00:00Z"), 0)).toBeGreaterThan(715);
    expect(solarMinutes(at("2026-06-21T12:00:00Z"), 0)).toBeLessThan(725);
  });
});

describe("the map's land and cities", () => {
  it("has every city on it, on land or within a cell of the coast", () => {
    const land = decodeLand();
    for (const city of CITIES) {
      const c = COORDS[city.name];
      expect(c, city.name).toBeDefined();
      let near = false;
      for (const dl of [-0.5, 0, 0.5]) for (const dn of [-0.5, 0, 0.5]) near ||= isLand(land, c[0] + dl, c[1] + dn);
      expect(near, city.name).toBe(true);
    }
  });

  it("keeps the oceans wet", () => {
    const land = decodeLand();
    expect(isLand(land, 0, -140)).toBe(false); // the Pacific
    expect(isLand(land, -30, 80)).toBe(false); // the Indian Ocean
    expect(isLand(land, 30, -40)).toBe(false); // the Atlantic
    expect(isLand(land, 50, 10)).toBe(true); // Germany
    expect(isLand(land, -25, 135)).toBe(true); // Australia
    expect(isLand(land, 16, 121)).toBe(true); // Luzon
  });

  it("finds the nearest city to a point", () => {
    expect(nearestCity(14.5, 121)?.name).toBe("Manila");
    expect(nearestCity(51, 0)?.name).toBe("London");
  });
});

describe("working hours and the verdict", () => {
  const S: Settings = { ...DEFAULTS };
  const w = (hour: number, minute: number, weekday: number) => ({ hour, minute, weekday });

  it("classifies an hour by the hours set", () => {
    expect(stateOfWall(w(10, 0, 1), S)).toBe("work");
    expect(stateOfWall(w(8, 45, 1), S)).toBe("early");
    expect(stateOfWall(w(17, 0, 1), S)).toBe("late");
    expect(stateOfWall(w(23, 0, 1), S)).toBe("night");
    expect(stateOfWall(w(6, 59, 1), S)).toBe("night");
    expect(stateOfWall(w(10, 0, 6), S)).toBe("weekend");
    expect(stateOfWall(w(10, 0, 0), { ...S, weekends: false })).toBe("work");
  });

  it("names who would be outside their hours", () => {
    const clock = new Clockwork(S);
    const zones = ["Asia/Manila", "Europe/London", "America/New_York"];
    const v = verdict(clock, zones, at("2026-12-15T14:00:00Z")); // Manila 22:00, London 14:00, New York 09:00
    expect(v.outside).toEqual([{ index: 0, state: "late", begins: "late" }]);
    const said = sayVerdict(v, ["Manila", "London", "New York"], zones.map((z) => wallTime(z, v.start)), "1-hour", S);
    expect(said.line).toBe("Manila 22:00, after working hours.");
    expect(said.aside).toBeTruthy();
  });

  it("tells a meeting that starts outside someone's hours from one that runs past them", () => {
    const line = (iso: string, settings: Settings = S) => {
      const v = verdict(new Clockwork(settings), ["Asia/Manila"], at(iso));
      return sayVerdict(v, ["Manila"], [wallTime("Asia/Manila", v.start)], "1-hour", settings).line;
    };
    expect(line("2026-12-15T08:30:00Z")).toBe("Manila 16:30, running past 17:00.");
    expect(line("2026-12-15T09:00:00Z")).toBe("Manila 17:00, after working hours.");
    expect(line("2026-12-15T00:30:00Z")).toBe("Manila 08:30, before working hours.");
    expect(line("2026-12-15T14:30:00Z")).toBe("Manila 22:30, running past 23:00.");
    expect(line("2026-12-15T15:00:00Z")).toBe("Manila 23:00, outside waking hours.");
    expect(line("2026-12-18T15:30:00Z", { ...S, sleep: 24 })).toBe("Manila 23:30, running past midnight.");
    expect(line("2026-12-19T02:00:00Z")).toBe("Manila on a Saturday.");
  });

  it("finds the next window, and knows when there is none", () => {
    const clock = new Clockwork(S);
    // Manila 09:00 is 01:00 UTC; Tokyo opens an hour before
    expect(nextWindow(clock, ["Asia/Manila", "Asia/Tokyo"], at("2026-12-14T00:00:00Z"))).toBe(at("2026-12-14T01:00:00Z"));
    // a Saturday start waits for Monday
    expect(nextWindow(clock, ["Asia/Manila", "Asia/Tokyo"], at("2026-12-19T00:00:00Z"))).toBe(at("2026-12-21T01:00:00Z"));
    // Manila closes the moment London opens, in winter
    expect(nextWindow(clock, ["Asia/Manila", "Europe/London"], at("2026-12-14T00:00:00Z"))).toBeUndefined();
    const least = leastBad(clock, ["Asia/Manila", "Europe/London"], at("2026-12-14T00:00:00Z"));
    expect(least.outside.length).toBe(1);
    // from a Friday night, it waits for Monday instead of offering the least bad of a Saturday
    const friday = leastBad(clock, ["Asia/Manila", "Europe/London"], at("2026-12-18T16:00:00Z"));
    expect(friday.outside).toHaveLength(1);
    expect(new Date(friday.start).getUTCDay()).toBe(1);
  });

  it("counts every quarter hour a meeting touches, wherever it starts", () => {
    const clock = new Clockwork(S);
    // 16:10–17:10 in London runs past five
    expect(clock.meeting("Europe/London", at("2026-12-15T16:10:00Z"))).toBe("late");
    expect(clock.meeting("Europe/London", at("2026-12-15T16:00:00Z"))).toBe("work");
    // 08:55 starts before nine
    expect(clock.meeting("Europe/London", at("2026-12-15T08:55:00Z"))).toBe("early");
    // Manila and London with a nine-to-six day share exactly one hour, at 09:00 UTC
    const long = new Clockwork({ ...S, end: 18 });
    expect(nextWindow(long, ["Asia/Manila", "Europe/London"], at("2026-12-15T00:00:00Z"))).toBe(at("2026-12-15T09:00:00Z"));
    expect(nextWindow(long, ["Asia/Manila", "Europe/London"], at("2026-12-15T09:05:00Z"))).toBe(at("2026-12-16T09:00:00Z"));
  });

  it("works on quarter- and half-hour offsets", () => {
    const clock = new Clockwork(S);
    const t = at("2026-12-14T03:15:00Z");
    expect(wallTime("Asia/Kathmandu", t).hour).toBe(9);
    expect(clock.state("Asia/Kathmandu", t)).toBe("work");
    expect(clock.state("Asia/Kolkata", t)).toBe("early");
  });

  it("suggests the nearest start that asks less", () => {
    const clock = new Clockwork(S);
    const zones = ["Asia/Manila", "Asia/Tokyo"];
    const from = verdict(clock, zones, at("2026-12-14T00:30:00Z")); // Manila 08:30
    const to = nudge(clock, zones, from.start)!;
    expect(to.start).toBe(at("2026-12-14T01:00:00Z"));
    expect(sayNudge(from, to, ["Manila", "Tokyo"])).toBe("30 minutes later, everyone is in.");
    expect(nudge(clock, zones, to.start)).toBeUndefined();
  });

  it("reads the old /time settings and repairs odd ones", () => {
    expect(cleanSettings({ places: ["Manila", "Atlantis"], start: 9, end: 18 })).toMatchObject({ places: ["Manila"], start: 9, end: 18, wake: 7, sleep: 23 });
    expect(cleanSettings({ start: 10, end: 9 })).toMatchObject({ start: 10, end: 11 });
    expect(cleanSettings({ start: 6, end: 23.5 })).toMatchObject({ wake: 6, sleep: 23.5 });
    expect(cleanSettings({ duration: 7 })?.duration).toBe(60);
    expect(cleanSettings("nope")).toBeUndefined();
  });
});

describe("reading what was typed", () => {
  it("reads places, times and modes", () => {
    const o = readOpening(["9am Manila London New York"]);
    expect(o.time).toEqual({ hour: 9, minute: 0 });
    expect(o.places.map((p) => p.label)).toEqual(["Manila", "London", "New York"]);
    expect(readOpening(["meeting", "Tokyo"]).mode).toBe("meeting");
    expect(readOpening(["Atlantis"]).unknown).toEqual(["Atlantis"]);
  });

  it("reads timestamps without guessing silently", () => {
    const s = readOpening(["1735689600"]);
    expect(s.mode).toBe("unix");
    expect(stampInstant(s.stamp!)).toBe(at("2025-01-01T00:00:00Z"));
    expect(stampInstant(readOpening(["timestamp", "1735689600000"]).stamp!)).toBe(at("2025-01-01T00:00:00Z"));
    expect(stampInstant(readOpening(["2025-01-01T08:00:00+08:00", "London"]).stamp!)).toBe(at("2025-01-01T00:00:00Z"));
    expect(readOpening(["2025-01-01T08:00:00+08:00", "London"]).places[0].label).toBe("London");
  });

  it("reads a typed time in that place's clock, gaps and overlaps included", () => {
    const shown = at("2026-03-08T12:00:00Z");
    const gap = readTyped("2:30", "America/New_York", shown);
    expect("resolution" in gap && gap.resolution.kind).toBe("gap");
    const overlap = readTyped("2026-11-01 1:30", "America/New_York", shown);
    expect("resolution" in overlap && overlap.resolution.kind).toBe("overlap");
    const tomorrow = readTyped("tomorrow 9am", "Asia/Manila", at("2026-12-14T04:00:00Z"));
    expect("resolution" in tomorrow && tomorrow.resolution.ms).toBe(at("2026-12-15T01:00:00Z"));
    expect("error" in readTyped("Paris", "Asia/Manila", shown)).toBe(true);
    expect("resolution" in readTyped("1735689600", "Asia/Manila", shown)).toBe(true);
  });

  it("reads a time with no zone as the place's own, and an offset as what it says", () => {
    const ms = (text: string, now?: number) => {
      const read = readTyped(text, "Asia/Manila", at("2026-12-14T04:00:00Z"), now);
      return "resolution" in read ? read.resolution.ms : undefined;
    };
    expect(ms("2027-01-04T09:00")).toBe(at("2027-01-04T01:00:00Z"));
    expect(ms("2027-01-04T09:00:00Z")).toBe(at("2027-01-04T09:00:00Z"));
    expect(ms("2027-01-04T09:00+01:00")).toBe(at("2027-01-04T08:00:00Z"));
    const o = readOpening(["2027-01-04T09:00", "Tokyo"]);
    expect(o).toMatchObject({ time: { hour: 9, minute: 0 }, stamp: undefined });
    expect(o.places.map((p) => p.label)).toEqual(["Tokyo"]);
    // the page was dragged to another day: "9am" is that day's, "today" is still today
    const now = at("2026-12-23T04:00:00Z");
    expect(ms("9am", now)).toBe(at("2026-12-14T01:00:00Z"));
    expect(ms("today 9am", now)).toBe(at("2026-12-23T01:00:00Z"));
    expect(ms("tomorrow 9am", now)).toBe(at("2026-12-24T01:00:00Z"));
  });

  it("takes any number for a timestamp when it's told it is one", () => {
    expect(stampInstant(readOpening(["timestamp", "0"]).stamp!)).toBe(0);
    expect(stampInstant(readOpening(["timestamp", "86400", "Manila"]).stamp!)).toBe(86_400_000);
    // without the word, a small number is an hour
    expect(readOpening(["9", "Manila"])).toMatchObject({ stamp: undefined, time: { hour: 9, minute: 0 } });
  });

  it("puts the visitor's place first, or after the place a time was typed for", () => {
    const labels = (s: ReturnType<typeof arrange>) => s.map((x) => `${x.place.label}${x.here ? "*" : ""}`);
    expect(labels(arrange([place("London"), place("Manila")], "Asia/Manila"))).toEqual(["Manila*", "London"]);
    expect(labels(arrange([place("London"), place("Tokyo")], "Asia/Manila"))).toEqual(["Manila*", "London", "Tokyo"]);
    expect(labels(arrange([place("London"), place("Tokyo")], "Asia/Manila", true))).toEqual(["London", "Manila*", "Tokyo"]);
    expect(labels(arrange([place("London"), place("Tokyo")], "Europe/London", true))).toEqual(["London*", "Tokyo"]);
    expect(labels(arrange([place("London")], "America/Indiana/Indianapolis"))).toEqual(["America/Indiana/Indianapolis*", "London"]);
  });
});

describe("the words", () => {
  const wall = (iso: string, zone: string): Wall => wallTime(zone, at(iso));

  it("says what the sun is doing when it's about to matter", () => {
    const ms = at("2026-12-13T22:00:00Z"); // 06:00 in Manila
    const sun = sunNear(ms, 14.6, 120.98);
    expect(caption({ key: "Manila", wall: wall("2026-12-13T22:00:00Z", "Asia/Manila"), delta: 0, first: true, sun, ms })).toMatch(/^Sunrise in \d+ minutes\.$/);
  });

  it("notices when a place is on another date", () => {
    const ms = at("2026-12-14T23:30:00Z"); // 07:30 Tuesday in Manila; 23:30 Monday in London
    const text = caption({ key: "London", wall: wall("2026-12-14T23:30:00Z", "Europe/London"), delta: -1, first: false, ms });
    expect(["Tomorrow is becoming a problem.", "Tuesday arrives here last.", "Still Monday, for now."]).toContain(text);
  });

  it("keeps a line while the hour lasts", () => {
    const a = caption({ key: "Tokyo", wall: wall("2026-12-15T01:10:00Z", "Asia/Tokyo"), delta: 0, first: true, ms: 0 });
    const b = caption({ key: "Tokyo", wall: wall("2026-12-15T01:50:00Z", "Asia/Tokyo"), delta: 0, first: true, ms: 0 });
    expect(a).toBe(b);
  });

  it("never has two places say the same thing", () => {
    const ms = at("2026-12-15T01:30:00Z"); // mid-morning across East Asia
    const taken = new Set<string>();
    for (const [key, zone] of [["Manila", "Asia/Manila"], ["Tokyo", "Asia/Tokyo"], ["Taipei", "Asia/Taipei"], ["Seoul", "Asia/Seoul"]]) {
      const line = caption({ key, wall: wallTime(zone, ms), delta: 0, first: false, ms, taken });
      expect(taken.has(line)).toBe(false);
      taken.add(line);
    }
  });

  it("formats offsets, spans and distances from now", () => {
    expect(offsetFrom(420)).toBe("+7 h");
    expect(offsetFrom(-810)).toBe("−13 h 30");
    expect(offsetFrom(0)).toBe("same time");
    expect(span(30 * 60_000)).toBe("30 minutes");
    expect(span(60 * 60_000)).toBe("an hour");
    expect(span(90 * 60_000)).toBe("1 h 30 min");
    expect(fromNow(0, 20_000)).toBe("now");
    expect(fromNow(3 * 86_400_000, 0)).toBe("in 3 days");
    expect(fromNow(36.5 * 3_600_000, 0)).toBe("in 1 day 13 h");
    expect(fromNow(10 * 86_400_000, 0)).toBe("in 10 days");
    expect(fromNow(47.8 * 3_600_000, 0)).toBe("in 2 days");
    expect(fromNow(0, 2 * 3_600_000)).toBe("2 hours ago");
    expect(sunLine(sunNear(at("2026-12-14T11:00:00Z"), 78.22, 15.65), (ms) => wallTime("Europe/Oslo", ms))).toBe("no sunrise today");
  });

  it("says a single minute in the singular", () => {
    expect(span(60_000)).toBe("a minute");
    expect(fromNow(61_000, 0)).toBe("in a minute");
  });

  it("doesn't mistake Object.prototype names for a mode word", () => {
    expect(readOpening(["constructor"])).toMatchObject({ mode: undefined, unknown: ["constructor"] });
  });

  it("knows the visitor's zone under its old name", () => {
    // browsers say Asia/Calcutta where the city list says Asia/Kolkata
    expect(sameZone("Asia/Calcutta", "Asia/Kolkata")).toBe(true);
    expect(sameZone("Asia/Manila", "Asia/Kolkata")).toBe(false);
    expect(sameZone("Not/AZone", "Asia/Kolkata")).toBe(false);
    const spots = arrange([place("Manila"), place("Mumbai")], "Asia/Calcutta");
    expect(spots.map((s) => s.place.label)).toEqual(["Mumbai", "Manila"]);
    expect(spots[0].here).toBe(true);
  });
});

describe("the meeting's clocks", () => {
  it("puts midnight at the top and noon at the bottom, clockwise", () => {
    expect(dialAt(0, 30, 26)).toEqual({ x: 30, y: 4 });
    expect(dialAt(6, 30, 26)).toEqual({ x: 56, y: 30 });
    expect(dialAt(12, 30, 26).y).toBe(56);
  });

  it("wraps arcs past midnight and closes a full day", () => {
    expect(dialArc(23, 7, 30, 26)).toContain("A26 26 0 0 1");
    expect(dialArc(7, 23, 30, 26)).toContain("A26 26 0 1 1");
    expect(dialArc(0, 24, 30, 26)).toBe("M30 4A26 26 0 1 1 29.99 4");
    expect(dialWedge(18.5, 1, 30, 23)).toMatch(/^M30 30L/);
  });
});

describe("each place's sky", () => {
  it("puts the sun at the top of the arc at midday and under the horizon at night", () => {
    const noon = skyArc(6, 18, 12, 48, 4.5, 11);
    expect(noon.up).toBe(true);
    expect(noon.sun).toEqual({ x: 24, y: 6.5 });
    const night = skyArc(6, 18, 22, 48, 4.5, 11);
    expect(night.up).toBe(false);
    expect(night.sun.y).toBeGreaterThan(11);
    expect(noon.d).toBe("M12 11Q24 2 36 11");
  });
});
