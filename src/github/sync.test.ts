import { describe, expect, it } from "vitest";
import { EMPTY_FACTS, type Facts } from "./facts";
import { FRESH_FOR, isFresh, sync } from "./sync";

const NOW = Date.parse("2026-12-13T12:00:00Z");

const repoJson = (name: string) => ({ full_name: name, html_url: `https://github.com/${name}`, stargazers_count: 1, private: false });
const releasesJson = (name: string) => [
  { tag_name: "v1.0.0", name: "One", html_url: `https://github.com/${name}/releases/tag/v1.0.0`, published_at: "2026-12-01T00:00:00Z", draft: false, prerelease: false, body: "" },
];

function fakeGithub(handler?: (url: string) => Response | undefined) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fetcher = async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    const custom = handler?.(url);
    if (custom) return custom;
    const path = new URL(url).pathname;
    const name = path.replace(/^\/repos\//, "").replace(/\/releases$/, "");
    return new Response(JSON.stringify(path.endsWith("/releases") ? releasesJson(name) : repoJson(name)), { status: 200 });
  };
  return { calls, fetcher };
}

describe("sync", () => {
  it("reads each repository once and sends nothing about the visitor", async () => {
    const { calls, fetcher } = fakeGithub();
    const result = await sync(["me/a", "me/b"], EMPTY_FACTS, { fetcher, now: NOW });
    expect(result.read.sort()).toEqual(["me/a", "me/b"]);
    expect(result.failed).toBe(false);
    expect(calls).toHaveLength(4);
    for (const { url, init } of calls) {
      expect(url.startsWith("https://api.github.com/repos/me/")).toBe(true);
      expect(init.credentials).toBe("omit");
      expect(init.referrerPolicy).toBe("no-referrer");
      expect(Object.keys(init.headers as Record<string, string>)).toEqual(["Accept"]);
    }
    expect(result.facts.repos["me/a"].releases[0].version).toBe("1.0.0");
  });

  it("leaves fresh repositories alone", async () => {
    const { calls, fetcher } = fakeGithub();
    const first = await sync(["me/a"], EMPTY_FACTS, { fetcher, now: NOW });
    expect(isFresh(first.facts, ["me/a"], NOW + 1000)).toBe(true);
    await sync(["me/a"], first.facts, { fetcher, now: NOW + 1000 });
    expect(calls).toHaveLength(2);
    expect(isFresh(first.facts, ["me/a"], NOW + FRESH_FOR + 1)).toBe(false);
  });

  it("reads repository facts once a day and releases every few hours", async () => {
    const { calls, fetcher } = fakeGithub();
    const first = await sync(["me/a"], EMPTY_FACTS, { fetcher, now: NOW });
    await sync(["me/a"], first.facts, { fetcher, now: NOW + FRESH_FOR + 1 });
    expect(calls.map((c) => new URL(c.url).pathname)).toEqual(["/repos/me/a", "/repos/me/a/releases", "/repos/me/a/releases"]);
  });

  it("stops at a rate limit and says until when", async () => {
    const reset = Math.floor(NOW / 1000) + 1800;
    const { calls, fetcher } = fakeGithub(
      () => new Response("{}", { status: 403, headers: { "x-ratelimit-remaining": "0", "x-ratelimit-reset": String(reset) } }),
    );
    const result = await sync(["me/a", "me/b", "me/c", "me/d", "me/e"], EMPTY_FACTS, { fetcher, now: NOW });
    expect(result.blockedUntil).toBe(reset * 1000);
    expect(result.failed).toBe(true);
    expect(calls.length).toBeLessThanOrEqual(6);
  });

  it("keeps what was known when GitHub is unreachable", async () => {
    const known: Facts = (await sync(["me/a"], EMPTY_FACTS, { fetcher: fakeGithub().fetcher, now: NOW })).facts;
    const result = await sync(["me/a"], known, {
      fetcher: async () => {
        throw new TypeError("Failed to fetch");
      },
      now: NOW + FRESH_FOR + 1,
    });
    expect(result.failed).toBe(true);
    expect(result.facts.repos["me/a"].releases).toHaveLength(1);
  });
});
