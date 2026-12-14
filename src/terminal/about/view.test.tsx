// @vitest-environment jsdom
import { act, createElement } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import { summarize, yearStart, type Footprint } from "@/github/footprint";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })) as never;

const readAt = "2026-12-14T12:00:00.000Z";
const minute = (iso: string) => Math.floor(Date.parse(iso) / 60000);
const record: Footprint = {
  login: "acltabontabon",
  readAt,
  since: yearStart(readAt),
  complete: true,
  contributions: [{ repo: "them/tool", title: "Fix a key", url: "https://github.com/them/tool/pull/1", at: "2026-06-18T00:00:00.000Z", state: "merged" }],
  repos: [
    {
      name: "acltabontabon/draft-canvas",
      url: "https://github.com/acltabontabon/draft-canvas",
      createdAt: "2026-08-30T00:00:00.000Z",
      archived: false,
      languages: { TypeScript: 900, Rust: 80, Python: 10, Shell: 10 },
      truncated: false,
      commits: [minute("2026-12-12T14:00:00Z"), minute("2026-12-13T02:00:00Z")],
      releases: [{ tag: "v2.0.0", version: "2.0.0", url: "https://github.com/acltabontabon/draft-canvas/releases/tag/v2.0.0", publishedAt: "2026-12-12T23:00:00.000Z", prerelease: false }],
    },
    {
      name: "acltabontabon/a-very-long-repository-name-that-goes-on-and-on-and-on",
      url: "https://github.com/acltabontabon/a-very-long-repository-name-that-goes-on-and-on-and-on",
      createdAt: "2026-11-01T00:00:00.000Z",
      archived: true,
      languages: {},
      truncated: false,
      commits: [],
      releases: [],
    },
  ],
};
const full = summarize(record);

async function render(summary: unknown) {
  vi.resetModules();
  vi.doMock("../../../generated/footprint-summary.json", () => ({ default: summary }));
  // a fresh module graph: the page and the contexts it reads must be the same instances
  const { AboutView } = await import("./About");
  const { BlockContext, TerminalContext } = await import("../context");
  const api = { run: () => {}, hrefFor: (to: string) => `/${to.replace(/^\//, "").replace(/ /g, "/")}/`, prefs: { effort: "al-dente" }, setPrefs: () => {}, mood: "neutral" };
  const ctx = { block: { id: "b", input: "", name: "about", args: [], model: "m", effort: "e", seed: 7, fresh: false }, depth: 0, model: {}, effort: { id: "x" }, first: true };
  const tree = () => createElement(TerminalContext.Provider, { value: api as never }, createElement(BlockContext.Provider, { value: ctx as never }, createElement(AboutView)));
  const html = renderToString(tree());
  const errors: string[] = [];
  const spy = vi.spyOn(console, "error").mockImplementation((...args) => void errors.push(String(args[0])));
  const host = document.createElement("div");
  host.innerHTML = html;
  document.body.append(host);
  const root = await act(async () => hydrateRoot(host, tree(), { onRecoverableError: (e) => void errors.push(String(e)) }));
  const text = host.textContent ?? "";
  await act(async () => root.unmount());
  host.remove();
  spy.mockRestore();
  return { html, text, errors };
}

afterEach(() => vi.doUnmock("../../../generated/footprint-summary.json"));

it("prerenders the record and hydrates without mismatches", async () => {
  const { html, text, errors } = await render(JSON.parse(JSON.stringify(full)));
  expect(errors).toEqual([]);
  expect(html).toContain("Alvin");
  expect(text).toContain("Lately");
  expect(text).toContain("Draft Canvas");
  expect(text).toContain("them/tool");
  expect(text).toContain("since archived");
  expect(text).toContain("On the public record");
  // the prerender knows no clock: dates, not ages
  expect(html).toContain("13 Dec");
});

it("says when part of the record couldn't be read", async () => {
  const { text, errors } = await render({ ...JSON.parse(JSON.stringify(full)), state: "partial" });
  expect(errors).toEqual([]);
  expect(text).toContain("not all of it could be read");
});

it("says the record is missing rather than showing zeros", async () => {
  const { text, errors } = await render({ state: "none" });
  expect(errors).toEqual([]);
  expect(text).toContain("couldn't be read");
  expect(text).not.toContain("On the public record");
  expect(text).not.toContain("0 commits");
  // the person is still there
  expect(text).toContain("Backend engineer");
  expect(text).toContain("Java · Spring Boot");
});

it("shows a quiet year as a quiet year", async () => {
  const quiet = summarize({ ...record, contributions: [], repos: [{ ...record.repos[1], archived: false, createdAt: "2024-01-01T00:00:00.000Z" }] });
  const { text, errors } = await render(JSON.parse(JSON.stringify(quiet)));
  expect(errors).toEqual([]);
  expect(text).toContain("Nothing public in the last few months.");
  expect(text).toContain("No public code this year to measure.");
  expect(text).not.toContain("On the public record");
});
