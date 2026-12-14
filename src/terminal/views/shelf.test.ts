import { describe, expect, it } from "vitest";
import type { GarageSummary } from "@/content/types";
import type { Release } from "@/github/facts";
import { freshness, shelfOf } from "./shelf";

const entry = (status?: string, date = "2026-01-01") => ({ slug: "x", meta: { title: "X", status, date } }) as unknown as GarageSummary;
const release = (publishedAt: string, prerelease = false) => ({ tag: "v1", version: "1.0.0", title: "", url: "", publishedAt, prerelease }) as Release;

describe("the shelves in /contraband", () => {
  it("puts what you can use today on the ready shelf", () => {
    expect(shelfOf(entry(), release("2026-05-01"))).toBe("ready");
    expect(shelfOf(entry("stable"))).toBe("ready");
    expect(shelfOf(entry("stable"), release("2026-05-01"))).toBe("ready");
  });

  it("is honest about the rough stuff", () => {
    expect(shelfOf(entry())).toBe("rough");
    expect(shelfOf(entry("alpha"), release("2026-05-01"))).toBe("rough");
    expect(shelfOf(entry("wip"))).toBe("rough");
    expect(shelfOf(entry("archived"), release("2026-05-01"))).toBe("rough");
  });

  it("knows what's fresh by its newest release, else its date", () => {
    expect(freshness(entry(), release("2026-05-01"), release("2026-07-01", true))).toBe(Date.parse("2026-07-01"));
    expect(freshness(entry(undefined, "2025-03-04"))).toBe(Date.parse("2025-03-04"));
  });
});
