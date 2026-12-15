import { describe, expect, it } from "vitest";
import { yearStart, type Footprint } from "@/github/footprint";
import { angleOf, clockOf, commitsOn, dateOf, dialFor, minuteGap, monthStarts, nearest, pointsOf, polar, ringOf, unpolar } from "./fingerprint-core";
import { ago, agoInWords, fullDate, languagesToSay, nameOf, percent } from "./record";
import { timeline } from "./timeline-core";

const since = yearStart("2026-12-14T12:00:00Z");
const minute = (iso: string) => Math.floor(Date.parse(iso) / 60000);

describe("the dial", () => {
  const dial = dialFor(400);

  it("puts midnight at the top and noon at the bottom, clockwise", () => {
    expect(angleOf(0)).toBeCloseTo(-Math.PI / 2);
    const six = polar(dial, 100, 6 * 60);
    expect(six.x).toBeGreaterThan(dial.cx);
    expect(six.y).toBeCloseTo(dial.cy);
    const noon = polar(dial, 100, 12 * 60);
    expect(noon.y).toBeGreaterThan(dial.cy);
  });

  it("grows outward: a year ago inside, the last day at the edge", () => {
    expect(ringOf(dial, 0)).toBeGreaterThan(dial.inner);
    expect(ringOf(dial, 364)).toBeLessThan(dial.outer);
    expect(ringOf(dial, 200)).toBeGreaterThan(ringOf(dial, 100));
  });

  it("finds its way back from a point to a day and a minute", () => {
    for (const [day, m] of [
      [0, 0],
      [120, 9 * 60 + 30],
      [364, 23 * 60 + 59],
      [250, 18 * 60],
    ]) {
      const p = polar(dial, day, m);
      const back = unpolar(dial, p.x, p.y)!;
      expect(back.day).toBe(day);
      expect(minuteGap(back.minute, m)).toBeLessThanOrEqual(1);
    }
    expect(unpolar(dial, dial.cx, dial.cy)).toBeUndefined();
  });

  it("lays every commit and release of the year on it, oldest first", () => {
    const fp: Footprint = {
      login: "me",
      readAt: "2026-12-14T12:00:00.000Z",
      since,
      complete: true,
      contributions: [],
      repos: [
        {
          name: "me/a",
          url: "https://github.com/me/a",
          createdAt: "2025-01-01T00:00:00.000Z",
          archived: false,
          languages: {},
          truncated: false,
          commits: [minute("2026-12-01T15:00:00Z"), minute("2026-01-01T02:00:00Z"), minute("2025-01-01T00:00:00Z")],
          releases: [{ tag: "v1", version: "1", url: "https://github.com/me/a", publishedAt: "2026-12-01T16:00:00.000Z", prerelease: false }],
        },
      ],
    };
    const points = pointsOf(fp);
    expect(points.day.length).toBe(2);
    expect(points.day[0]).toBeLessThan(points.day[1]);
    expect(points.minute[1]).toBe(23 * 60);
    expect(points.releases).toHaveLength(1);
    expect(commitsOn(points, points.day[1])).toBe(1);
    const p = polar(dial, points.day[1], points.minute[1]);
    expect(nearest(points, dial, p.x + 2, p.y, 10)).toBe(1);
    expect(nearest(points, dial, dial.cx, dial.cy, 10)).toBe(-1);
  });

  it("names its months and its moments in Philippine time", () => {
    const months = monthStarts(since);
    expect(months).toHaveLength(12);
    expect(months[0].label).toBe("Jan");
    expect(dateOf(0, since)).toBe("Mon 15 Dec");
    expect(clockOf(9 * 60 + 5)).toBe("09:05");
  });
});

describe("how the record is said", () => {
  const now = Date.parse("2026-12-14T12:00:00Z");

  it("says ages briefly, and never in the future", () => {
    expect(ago("2026-12-14T11:30:00Z", now)).toBe("<1h");
    expect(ago("2026-12-14T09:00:00Z", now)).toBe("3h");
    expect(ago("2026-12-11T12:00:00Z", now)).toBe("3d");
    expect(ago("2026-11-09T12:00:00Z", now)).toBe("5w");
    expect(ago("2026-06-14T12:00:00Z", now)).toBe("6mo");
    expect(ago("2024-12-01T12:00:00Z", now)).toBe("2y");
    expect(ago("2026-12-15T12:00:00Z", now)).toBe("<1h");
    expect(agoInWords("2026-12-13T12:00:00Z", now)).toBe("1 day ago");
    expect(agoInWords("2026-12-14T11:59:00Z", now)).toBe("less than an hour ago");
  });

  it("says dates in Philippine time", () => {
    // 23:30 UTC on the 14th is already the 15th in Manila
    expect(fullDate("2026-12-14T23:30:00Z")).toBe("15 Dec 2026");
  });

  it("names a repository the way the site does", () => {
    const find = (repo: string) => (repo === "me/draft-canvas" ? { slug: "draft-canvas", title: "Draft Canvas" } : undefined);
    expect(nameOf("me/draft-canvas", "me", "me/me.github.io", find)).toEqual({ name: "Draft Canvas", slug: "draft-canvas", theirs: false });
    expect(nameOf("me/me.github.io", "me", "me/me.github.io", find).name).toBe("aclt.dev");
    expect(nameOf("me/sev-1", "me", "me/me.github.io", find)).toEqual({ name: "sev-1", theirs: false });
    expect(nameOf("them/tool", "me", "me/me.github.io", find)).toEqual({ name: "them/tool", theirs: true });
  });

  it("names the languages worth a row, and pools the rest", () => {
    const l = (name: string, share: number) => ({ name, share, bytes: share * 100, repos: 1 });
    const said = languagesToSay([l("TypeScript", 0.6), l("Rust", 0.2), l("Java", 0.15), l("Python", 0.03), l("Shell", 0.01), l("Astro", 0.01)], 3);
    expect(said.shown.map((x) => x.name)).toEqual(["TypeScript", "Rust", "Java"]);
    expect(said.other?.names).toEqual(["Python", "Shell", "Astro"]);
    expect(said.other?.share).toBeCloseTo(0.05);
    expect(percent(0.004)).toBe("<1%");
    expect(percent(0)).toBe("0%");
  });
});

describe("Lately on a line of days", () => {
  it("places each row at its own date within the 120 days, with the months for scale", () => {
    const t = timeline(
      [
        { kind: "released", repo: "a/b", at: "2026-12-15T00:00:00Z", url: "" },
        { kind: "updated", repo: "c/d", at: "2026-10-16T00:00:00Z", url: "" },
        { kind: "created", repo: "e/f", at: "2020-01-01T00:00:00Z", url: "" },
      ],
      "2026-12-15T00:00:00Z",
    )!;
    expect(t.marks[0].at).toBe(1);
    expect(t.marks[1].at).toBeCloseTo(0.5, 9);
    expect(t.marks).toHaveLength(2);
    expect(t.earlier).toBe(1);
    expect(t.months.map((m) => m.label)).toEqual(["Sep", "Oct", "Nov", "Dec"]);
    expect(timeline([], "not a date")).toBeNull();
  });
});
