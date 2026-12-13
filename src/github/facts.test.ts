import { describe, expect, it } from "vitest";
import {
  latestPreview,
  latestShipped,
  latestStable,
  merge,
  parseFacts,
  parseReleases,
  parseRepo,
  recentReleases,
  repoOf,
  type Facts,
} from "./facts";

const release = (tag: string, published: string, extra: Record<string, unknown> = {}) => ({
  tag_name: tag,
  name: `Thing ${tag}`,
  html_url: `https://github.com/me/thing/releases/tag/${tag}`,
  published_at: published,
  draft: false,
  prerelease: false,
  body: `Notes for ${tag}`,
  ...extra,
});

describe("parseReleases", () => {
  it("keeps published version tags only, newest first by publication date", () => {
    const list = parseReleases([
      release("v1.0.0", "2026-01-01T00:00:00Z"),
      release("v1.1.0", "2026-03-01T00:00:00Z", { draft: true }),
      release("updater-channels", "2026-04-01T00:00:00Z"),
      release("v0.9.9", "2026-02-01T00:00:00Z"),
      release("v2.0.0", "", {}),
    ]);
    expect(list.map((r) => r.version)).toEqual(["0.9.9", "1.0.0"]);
  });

  it("never calls a preview stable, by GitHub's flag or by the tag", () => {
    const list = parseReleases([
      release("v2.0.0-rc.1", "2026-03-01T00:00:00Z"),
      release("v1.9.0", "2026-02-01T00:00:00Z", { prerelease: true }),
      release("v1.8.0", "2026-01-01T00:00:00Z"),
    ]);
    expect(list.map((r) => r.prerelease)).toEqual([true, true, false]);
    expect(latestStable(list)?.version).toBe("1.8.0");
    expect(latestPreview(list)?.version).toBe("2.0.0-rc.1");
  });

  it("drops a preview older than the newest stable release", () => {
    const list = parseReleases([release("v2.0.0", "2026-03-01T00:00:00Z"), release("v2.0.0-rc.1", "2026-02-01T00:00:00Z")]);
    expect(latestPreview(list)).toBeUndefined();
  });

  it("keeps notes only for the newest stable and preview releases", () => {
    const list = parseReleases([
      release("v1.2.0-beta.1", "2026-04-01T00:00:00Z"),
      release("v1.1.0", "2026-03-01T00:00:00Z"),
      release("v1.0.0", "2026-02-01T00:00:00Z"),
    ]);
    expect(list.map((r) => Boolean(r.notes))).toEqual([true, true, false]);
  });

  it("refuses links that leave github.com and strips control characters from titles", () => {
    const list = parseReleases([
      release("v1.0.0", "2026-01-01T00:00:00Z", { html_url: "javascript:alert(1)" }),
      release("v1.0.1", "2026-01-02T00:00:00Z", { html_url: "https://evil.example/x" }),
      release("v1.0.2", "2026-01-03T00:00:00Z", { name: "Hello\u202eworld\u0007" }),
    ]);
    expect(list).toHaveLength(1);
    expect(list[0].title).toBe("Helloworld");
  });

  it("survives junk", () => {
    expect(parseReleases(null)).toEqual([]);
    expect(parseReleases({ message: "API rate limit exceeded" })).toEqual([]);
    expect(parseReleases([1, "x", null, []])).toEqual([]);
  });
});

describe("parseRepo", () => {
  it("reads the facts it needs and ignores private repositories", () => {
    const repo = {
      full_name: "me/thing",
      html_url: "https://github.com/me/thing",
      license: { spdx_id: "MIT" },
      language: "Rust",
      stargazers_count: 4,
      archived: false,
      pushed_at: "2026-12-01T00:00:00Z",
      private: false,
    };
    expect(parseRepo(repo)).toEqual({
      name: "me/thing",
      url: "https://github.com/me/thing",
      license: "MIT",
      language: "Rust",
      stars: 4,
      archived: false,
      pushedAt: "2026-12-01T00:00:00Z",
    });
    expect(parseRepo({ ...repo, license: { spdx_id: "NOASSERTION" } })?.license).toBeUndefined();
    expect(parseRepo({ ...repo, private: true })).toBeUndefined();
    expect(parseRepo({ ...repo, html_url: "https://gitlab.com/me/thing" })).toBeUndefined();
  });
});

describe("across repositories", () => {
  const facts: Facts = {
    fetchedAt: "2026-12-13T00:00:00Z",
    repos: {
      "me/a": { checkedAt: "2026-12-13T00:00:00Z", releases: parseReleases([release("v1.0.0", "2026-10-01T00:00:00Z")]) },
      "me/b": {
        checkedAt: "2026-12-13T00:00:00Z",
        releases: parseReleases([release("v3.0.0-rc.1", "2026-12-10T00:00:00Z"), release("v2.0.0", "2026-11-01T00:00:00Z")]),
      },
      "me/old": {
        checkedAt: "2026-12-13T00:00:00Z",
        repo: parseRepo({ full_name: "me/old", html_url: "https://github.com/me/old", archived: true }),
        releases: parseReleases([release("v9.0.0", "2026-12-12T00:00:00Z")]),
      },
    },
  };

  it("finds the most recently published stable release, skipping previews and archived repositories", () => {
    const shipped = latestShipped(facts, ["me/a", "me/b", "me/old"]);
    expect(shipped?.repo).toBe("me/b");
    expect(shipped?.release.version).toBe("2.0.0");
  });

  it("moves on when another project publishes later", () => {
    const later = merge(facts, {
      fetchedAt: null,
      repos: { "me/a": { checkedAt: "2026-12-14T00:00:00Z", releases: parseReleases([release("v1.1.0", "2026-12-14T00:00:00Z")]) } },
    });
    expect(latestShipped(later, ["me/a", "me/b"])?.release.version).toBe("1.1.0");
  });

  it("lists previews only when asked to include them", () => {
    expect(recentReleases(facts, ["me/a", "me/b"]).map((s) => s.release.version)).toEqual(["3.0.0-rc.1", "2.0.0", "1.0.0"]);
  });

  it("never lets older facts replace newer ones", () => {
    const older = { fetchedAt: null, repos: { "me/a": { ...facts.repos["me/a"], checkedAt: "2026-01-01T00:00:00Z", releases: [] } } };
    expect(merge(facts, older).repos["me/a"].releases).toHaveLength(1);
  });

  it("round-trips through storage", () => {
    const stored = parseFacts(JSON.parse(JSON.stringify(facts)));
    expect(stored.repos["me/b"].releases.map((r) => r.version)).toEqual(["3.0.0-rc.1", "2.0.0"]);
    expect(stored.repos["me/old"].repo?.archived).toBe(true);
    expect(parseFacts("nonsense")).toEqual({ fetchedAt: null, repos: {} });
  });
});

describe("repoOf", () => {
  it("reads owner/name from a GitHub URL", () => {
    expect(repoOf("https://github.com/acltabontabon/habi")).toBe("acltabontabon/habi");
    expect(repoOf("https://github.com/acltabontabon/habi/")).toBe("acltabontabon/habi");
    expect(repoOf("https://gitlab.com/acltabontabon/habi")).toBeUndefined();
    expect(repoOf(undefined)).toBeUndefined();
  });
});
