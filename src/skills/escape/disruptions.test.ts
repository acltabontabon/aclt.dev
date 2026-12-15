import { afterEach, describe, expect, it, vi } from "vitest";
import { toDay, weekday } from "../lib/days";
import LOCAL from "../holidays/local.json";
import { DESTINATIONS } from "./weather/climate";
import { current, DISRUPTIONS, disruptionsFor, linksFor, type DisruptionEvent } from "./disruptions";
import { parseNotices, plainTitle, railNotices } from "./rail";

const d = (iso: string) => toDay(iso);
const event = (e: Partial<DisruptionEvent>): DisruptionEvent => ({
  id: "e",
  title: "Road closure",
  kind: "road",
  workplaces: ["makati"],
  destinations: ["baguio"],
  start: "2027-03-10",
  end: "2027-03-10",
  status: "confirmed",
  verified: "2026-12-15",
  source: "MMDA",
  url: "https://mmda.gov.ph/x",
  ...e,
});
const workday = (day: number) => weekday(day) !== 0 && weekday(day) !== 6;
const radar = (events: DisruptionEvent[], where: { workplace?: string; destination?: string }, breaks: { start: number; end: number }[] = [], today = d("2027-03-01")) =>
  disruptionsFor(events, where, breaks, workday, d("2027-03-01"), d("2027-12-31"), today);

describe("the disruption radar", () => {
  it("forgets an event once it's over, or cancelled", () => {
    expect(current(event({}), d("2027-03-11"))).toBe(false);
    expect(current(event({}), d("2027-03-10"))).toBe(true);
    expect(current(event({ status: "cancelled" }), d("2027-03-01"))).toBe(false);
    expect(radar([event({ status: "cancelled" })], { workplace: "makati" })).toEqual([]);
    expect(radar([event({})], { workplace: "makati" }, [], d("2027-03-20"))).toEqual([]);
  });

  it("is about the commute only on working days, never a day off", () => {
    // Wed 10 – Sun 14 March: three working days
    const [hit] = radar([event({ end: "2027-03-14" })], { workplace: "makati" });
    expect(hit.context).toBe("commute");
    expect(hit.text).toMatch(/on 3 working days/);
    expect(hit.text).toMatch(/Not a day off/);
    // a working day inside a break isn't a commute
    expect(radar([event({})], { workplace: "makati" }, [{ start: d("2027-03-09"), end: d("2027-03-11") }])).toEqual([]);
    // a Sunday race doesn't touch a Monday-to-Friday commute
    expect(radar([event({ start: "2027-03-14", end: "2027-03-14", kind: "event" })], { workplace: "makati" })).toEqual([]);
  });

  it("is about the trip only during a break, at the destination", () => {
    const breaks = [{ start: d("2027-03-08"), end: d("2027-03-12") }];
    expect(radar([event({})], { destination: "baguio" }, breaks)[0].context).toBe("trip");
    expect(radar([event({})], { destination: "baguio" })).toEqual([]);
    expect(radar([event({})], { destination: "coron" }, breaks)).toEqual([]);
    // the destination isn't the workplace: someone working in Makati travelling to Baguio hears about both, separately
    expect(radar([event({})], { workplace: "makati", destination: "baguio" }, [{ start: d("2027-03-10"), end: d("2027-03-10") }]).map((x) => x.context)).toEqual(["trip"]);
  });

  it("says an expected event is expected, and a part-day one by its hours", () => {
    const [hit] = radar([event({ status: "expected", startTime: "21:00" })], { workplace: "makati" });
    expect(hit.text).toMatch(/isn't announced yet/);
    expect(hit.text).toMatch(/21:00/);
  });

  it("has nothing to say without data", () => {
    expect(radar([], { workplace: "makati", destination: "baguio" })).toEqual([]);
  });

  it("keeps its bundled data traceable and in range", () => {
    const places = new Set((LOCAL as { places: { id: string }[] }).places.map((p) => p.id));
    const destinations = new Set(DESTINATIONS.map((x) => x.id));
    const ids = new Set<string>();
    for (const e of DISRUPTIONS.events) {
      expect(ids.has(e.id), e.id).toBe(false);
      ids.add(e.id);
      expect(e.url).toMatch(/^https:\/\//);
      expect(d(e.start)).toBeLessThanOrEqual(d(e.end));
      for (const w of e.workplaces) expect(places.has(w), `${e.id}: ${w}`).toBe(true);
      for (const x of e.destinations) expect(destinations.has(x), `${e.id}: ${x}`).toBe(true);
      if (e.published) expect(d(e.published)).toBeLessThanOrEqual(d(e.verified));
    }
    for (const l of DISRUPTIONS.links) expect(l.url).toMatch(/^https:\/\//);
    expect(linksFor(DISRUPTIONS.links, ["cebu-city"], false).map((l) => l.name)).toContain("Cebu City");
    expect(linksFor(DISRUPTIONS.links, [], true).map((l) => l.name)).toContain("MMDA");
  });
});

describe("rail notices", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("reads titles as plain text and keeps only the operator's own links", () => {
    expect(plainTitle("LRT-1 &#8211; Holy Week <b>schedule</b> &amp; more")).toBe("LRT-1 – Holy Week schedule & more");
    const posts = [
      { date: "2026-12-10T09:00:00", link: "https://lrmc.ph/2026/12/10/a/", title: { rendered: "Advisory" } },
      { date: "2026-12-09T09:00:00", link: "https://evil.example/x", title: { rendered: "Elsewhere" } },
      { date: "nope", link: "https://lrmc.ph/b/", title: { rendered: "Bad date" } },
    ];
    expect(parseNotices(posts, "LRT-1", "https://lrmc.ph")).toEqual([{ line: "LRT-1", title: "Advisory", date: "2026-12-10", url: "https://lrmc.ph/2026/12/10/a/" }]);
    expect(() => parseNotices({ code: "rest_forbidden" }, "LRT-1", "https://lrmc.ph")).toThrow();
  });

  it("says which operator didn't answer (offline, refused, or no CORS)", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url.startsWith("https://lrmc.ph")) throw new TypeError("Failed to fetch");
        return new Response(JSON.stringify([{ date: "2026-12-12T00:00:00", link: "https://www.lrta.gov.ph/advisory/", title: { rendered: "Advisory" } }]));
      }),
    );
    const r = await railNotices(1e15);
    expect(r.failed).toEqual(["LRT-1"]);
    expect(r.notices.map((n) => n.line)).toEqual(["LRT-2"]);
  });
});
