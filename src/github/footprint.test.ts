import { describe, expect, it } from "vitest";
import {
  afterHours,
  EMPTY_FOOTPRINT,
  parseCommitPage,
  parseContributions,
  parseFootprint,
  parseLanguages,
  parseOwnRepos,
  parseSummary,
  place,
  plain,
  summarize,
  trimToYear,
  weekday,
  withReleases,
  yearStart,
  type Footprint,
  type FootRepo,
} from "./footprint";

const ME = "someone";
const minute = (iso: string) => Math.floor(Date.parse(iso) / 60000);

function repo(name: string, extra: Partial<FootRepo> = {}): FootRepo {
  return {
    name: `${ME}/${name}`,
    url: `https://github.com/${ME}/${name}`,
    createdAt: "2025-01-01T00:00:00.000Z",
    archived: false,
    languages: {},
    releases: [],
    commits: [],
    truncated: false,
    ...extra,
  };
}

function record(repos: FootRepo[], extra: Partial<Footprint> = {}): Footprint {
  const readAt = "2026-12-14T12:00:00.000Z";
  return { login: ME, readAt, since: yearStart(readAt), repos, contributions: [], complete: true, ...extra };
}

describe("the year", () => {
  it("starts at midnight Philippine time, 364 days before the day it was read", () => {
    // 14 Dec 2026, 20:00 in Manila
    expect(yearStart("2026-12-14T12:00:00Z")).toBe("2025-12-14T16:00:00.000Z");
    // 15 Dec 2026, 07:00 in Manila: already the next day there
    expect(yearStart("2026-12-14T23:00:00Z")).toBe("2025-12-15T16:00:00.000Z");
  });

  it("places a minute on its day and its minute, in Philippine time", () => {
    const since = yearStart("2026-12-14T12:00:00Z");
    expect(place(minute("2025-12-14T16:00:00Z"), since)).toEqual({ day: 0, minute: 0 });
    // 14 Dec 2026 23:30 in Manila is the last day
    expect(place(minute("2026-12-14T15:30:00Z"), since)).toEqual({ day: 364, minute: 23 * 60 + 30 });
  });

  it("knows the day of the week", () => {
    const since = yearStart("2026-12-14T12:00:00Z");
    // 15 Dec 2025 was a Monday
    expect(weekday(0, since)).toBe(1);
    expect(weekday(5, since)).toBe(6);
  });

  it("calls weeknights and weekends after hours, and nothing else", () => {
    const since = yearStart("2026-12-14T12:00:00Z");
    expect(afterHours(0, 10 * 60, since)).toBe(false);
    expect(afterHours(0, 8 * 60 + 59, since)).toBe(true);
    expect(afterHours(0, 18 * 60, since)).toBe(true);
    expect(afterHours(0, 17 * 60 + 59, since)).toBe(false);
    // Saturday at 11:00
    expect(afterHours(5, 11 * 60, since)).toBe(true);
  });
});

describe("reading the API", () => {
  it("keeps my own public repositories, never forks or private ones", () => {
    const base = { owner: { login: ME }, html_url: "https://github.com/x/y", created_at: "2025-01-01T00:00:00Z", pushed_at: "2026-01-01T00:00:00Z" };
    const list = parseOwnRepos(
      [
        { ...base, full_name: `${ME}/a`, description: "  A\u202e thing \n" },
        { ...base, full_name: `${ME}/b`, fork: true },
        { ...base, full_name: `${ME}/c`, private: true },
        { ...base, full_name: `${ME}/d`, visibility: "internal" },
        { ...base, full_name: "other/e", owner: { login: "other" } },
        { ...base, full_name: `${ME}/f`, html_url: "https://evil.example/x" },
      ],
      ME,
    );
    expect(list.map((r) => r.name)).toEqual([`${ME}/a`]);
    expect(list[0].description).toBe("A thing");
  });

  it("refuses a repository list that isn't one, so the previous snapshot is kept", () => {
    expect(() => parseOwnRepos({ message: "rate limited" }, ME)).toThrow();
  });

  it("counts my commits only: no merges, no bots, no one else", () => {
    const commit = (login: string | null, parents: number, date: string) => ({
      author: login ? { login } : null,
      parents: Array.from({ length: parents }, () => ({})),
      commit: { author: { date } },
    });
    const page = parseCommitPage(
      [
        commit(ME, 1, "2026-10-01T15:00:00Z"),
        commit(ME, 2, "2026-10-01T16:00:00Z"),
        commit("dependabot[bot]", 1, "2026-10-01T17:00:00Z"),
        commit(null, 1, "2026-10-01T18:00:00Z"),
        commit(ME.toUpperCase(), 1, "2026-10-02T15:00:00Z"),
      ],
      ME,
    );
    expect(page.count).toBe(5);
    expect(page.minutes).toEqual([minute("2026-10-01T15:00:00Z"), minute("2026-10-02T15:00:00Z")]);
  });

  it("keeps sensible language byte counts only", () => {
    expect(parseLanguages({ TypeScript: 100, "C#": 5, Bad: -1, Odd: 1.5, "<script>": 3 })).toEqual({ TypeScript: 100, "C#": 5 });
  });

  it("keeps pull requests on other people's repositories, merged or still open", () => {
    const item = (repo: string, extra: Record<string, unknown>) => ({
      user: { login: ME },
      repository_url: `https://api.github.com/repos/${repo}`,
      html_url: `https://github.com/${repo}/pull/1`,
      title: "Fix a thing",
      created_at: "2026-05-01T00:00:00Z",
      state: "closed",
      pull_request: { merged_at: null },
      ...extra,
    });
    const list = parseContributions(
      {
        items: [
          item("them/merged", { pull_request: { merged_at: "2026-06-01T00:00:00Z" } }),
          item("them/open", { state: "open" }),
          item("them/rejected", {}),
          item(`${ME}/mine`, { pull_request: { merged_at: "2026-06-01T00:00:00Z" } }),
        ],
      },
      ME,
    );
    expect(list.map((c) => [c.repo, c.state])).toEqual([
      ["them/merged", "merged"],
      ["them/open", "open"],
    ]);
  });
});

describe("the stored record", () => {
  it("survives a round trip", () => {
    const fp = record([repo("a", { commits: [minute("2026-10-01T15:00:00Z")], languages: { Rust: 10 } })]);
    expect(parseFootprint(JSON.parse(JSON.stringify(fp)))).toEqual(fp);
  });

  it("is empty when the file is missing or wrong", () => {
    expect(parseFootprint(null)).toEqual(EMPTY_FOOTPRINT);
    expect(parseFootprint({ login: "a b", since: "x" })).toEqual(EMPTY_FOOTPRINT);
  });

  it("drops what falls before the year", () => {
    const since = "2026-01-01T00:00:00.000Z";
    const r = trimToYear(
      repo("a", {
        commits: [minute("2025-12-31T23:59:00Z"), minute("2026-01-01T00:00:00Z")],
        releases: [
          { tag: "v1", version: "1", url: "https://github.com/x", publishedAt: "2025-12-01T00:00:00.000Z", prerelease: false },
          { tag: "v2", version: "2", url: "https://github.com/x", publishedAt: "2026-02-01T00:00:00.000Z", prerelease: false },
        ],
      }),
      since,
    );
    expect(r.commits).toHaveLength(1);
    expect(r.releases.map((x) => x.tag)).toEqual(["v2"]);
  });
});

describe("releases the other snapshot already knows", () => {
  const release = (tag: string, publishedAt: string) => ({ tag, version: tag.slice(1), url: `https://github.com/${ME}/a/releases/tag/${tag}`, publishedAt, prerelease: false });

  it("never lets one page be a version behind the other", () => {
    const fp = record([repo("A", { releases: [release("v2.0.0", "2026-12-01T00:00:00Z")] }), repo("b")]);
    const known = { [`${ME}/a`]: [release("v2.0.1", "2026-12-10T00:00:00Z"), release("v2.0.0", "2026-12-01T00:00:00Z"), release("v0.1.0", "2024-01-01T00:00:00Z")] };
    const [a, b] = withReleases(fp, known).repos;
    // the new one, once each, and nothing from before the year
    expect(a.releases.map((r) => r.tag)).toEqual(["v2.0.1", "v2.0.0"]);
    expect(b.releases).toEqual([]);
    expect(summarize(withReleases(fp, known)).latestRelease?.version).toBe("2.0.1");
    expect(withReleases(fp, {})).toEqual(fp);
  });
});

describe("summarize", () => {
  it("says nothing it never read", () => {
    const s = summarize(EMPTY_FOOTPRINT);
    expect(s.state).toBe("none");
    expect(s.lately).toEqual([]);
  });

  it("tells a partial read apart from a complete one, and zero from missing", () => {
    expect(summarize(record([], { complete: false })).state).toBe("partial");
    const quiet = summarize(record([repo("a")]));
    expect(quiet.state).toBe("ok");
    expect(quiet.commits).toBe(0);
    expect(quiet.publicRepos).toBe(1);
  });

  it("counts commits, the after-hours ones and the hours, in Philippine time", () => {
    const s = summarize(
      record([
        repo("a", {
          // Tue 1 Dec 2026: 10:00 and 23:00 in Manila; Sat 5 Dec 2026: 11:00
          commits: [minute("2026-12-01T02:00:00Z"), minute("2026-12-01T15:00:00Z"), minute("2026-12-05T03:00:00Z")],
          languages: { Java: 300, CSS: 100 },
        }),
        repo("b", { languages: { Rust: 1000 } }),
      ]),
    );
    expect(s.commits).toBe(3);
    expect(s.afterHours).toBe(2);
    expect(s.hours[10]).toBe(1);
    expect(s.hours[23]).toBe(1);
    expect(s.activeRepos).toBe(1);
    // only repositories committed to in the year count towards languages
    expect(s.languages.map((l) => [l.name, l.share])).toEqual([
      ["Java", 0.75],
      ["CSS", 0.25],
    ]);
  });

  it("picks one line per repository: a release, else something new, else a preview, else recent commits", () => {
    const rel = (version: string, at: string, prerelease = false) => ({ tag: `v${version}`, version, url: "https://github.com/x/r", publishedAt: at, prerelease });
    const s = summarize(
      record([
        repo("released", { releases: [rel("2.0.0-rc.1", "2026-12-10T00:00:00.000Z", true), rel("1.0.0", "2026-11-01T00:00:00.000Z")] }),
        repo("new", { createdAt: "2026-11-20T00:00:00.000Z", releases: [rel("0.1.0-alpha.1", "2026-11-21T00:00:00.000Z", true)] }),
        repo("preview", { releases: [rel("0.1.0-alpha.1", "2026-11-25T00:00:00.000Z", true)] }),
        repo("busy", { commits: [minute("2026-12-12T00:00:00Z"), minute("2026-12-13T00:00:00Z")] }),
        repo("old", { commits: [minute("2026-01-12T00:00:00Z")] }),
        repo(ME, { commits: [minute("2026-12-14T00:00:00Z")] }),
      ]),
    );
    expect(s.lately.map((l) => [l.repo.split("/")[1], l.kind])).toEqual([
      ["busy", "updated"],
      ["preview", "previewed"],
      ["new", "created"],
      ["released", "released"],
    ]);
    expect(s.lately[0].commits).toBe(2);
    expect(s.latestRelease?.version).toBe("1.0.0");
    // the profile README repository still counts as commits
    expect(s.latestCommit?.repo).toBe(`${ME}/${ME}`);
  });

  it("adds the latest outside contribution of the year", () => {
    const s = summarize(
      record([], {
        contributions: [
          { repo: "them/x", title: "Fix", url: "https://github.com/them/x/pull/1", at: "2026-06-18T00:00:00.000Z", state: "merged" },
          { repo: "them/y", title: "Old", url: "https://github.com/them/y/pull/1", at: "2025-01-01T00:00:00.000Z", state: "merged" },
        ],
      }),
    );
    expect(s.lately.map((l) => l.repo)).toEqual(["them/x"]);
  });

  it("survives being written and read back, and refuses junk", () => {
    const s = summarize(record([repo("a", { commits: [minute("2026-12-01T15:00:00Z")], languages: { Go: 1 } })]));
    expect(parseSummary(JSON.parse(JSON.stringify(s)))).toEqual(JSON.parse(JSON.stringify(s)));
    expect(parseSummary({ state: "ok", lately: [{ kind: "hacked", repo: "a/b", at: "2026-01-01T00:00:00Z", url: "https://github.com/a" }] }).lately).toEqual([]);
    expect(parseSummary("nope").state).toBe("none");
  });
});

describe("plain", () => {
  it("makes one clean line, cut with an ellipsis", () => {
    expect(plain("a\n\tb\u200b c", 10)).toBe("a b c");
    expect(plain("abcdefghijkl", 6)).toBe("abcde…");
    expect(plain("   ", 6)).toBeUndefined();
  });
});
