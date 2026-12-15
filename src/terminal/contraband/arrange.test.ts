import { describe, expect, it } from "vitest";
import type { Contraband } from "@/content/contraband";
import type { Facts, Release } from "@/github/facts";
import { arrange, condition, freshness, releaseLine, shelfOf, standing, type Piece } from "./arrange";

const entry = (slug: string, status?: string, { date = "2026-01-01", featured = false } = {}) =>
  ({
    slug,
    meta: { title: slug, status, date, featured, github: `https://github.com/me/${slug}` },
    shots: [],
  }) as unknown as Contraband;
const release = (publishedAt: string, prerelease = false, version = "1.0.0") =>
  ({ tag: `v${version}`, version, title: version, url: "", publishedAt, prerelease }) as Release;
const facts = (repos: Record<string, Release[]>, archived: string[] = []): Facts => ({
  fetchedAt: "2026-12-01T00:00:00Z",
  repos: Object.fromEntries(
    Object.entries(repos).map(([name, releases]) => [
      `me/${name}`,
      {
        releases,
        checkedAt: "2026-12-01T00:00:00Z",
        repo: { name: `me/${name}`, url: "", stars: 0, archived: archived.includes(name) },
      },
    ]),
  ),
});

describe("the shelves in /contraband", () => {
  it("puts what you can use today on the ready shelf", () => {
    expect(shelfOf(entry("x"), release("2026-05-01"))).toBe("ready");
    expect(shelfOf(entry("x", "stable"))).toBe("ready");
    expect(shelfOf(entry("x", "stable"), release("2026-05-01"))).toBe("ready");
  });

  it("is honest about the rough stuff", () => {
    expect(shelfOf(entry("x"))).toBe("rough");
    expect(shelfOf(entry("x", "alpha"), release("2026-05-01"))).toBe("rough");
    expect(shelfOf(entry("x", "wip"))).toBe("rough");
    expect(shelfOf(entry("x", "paused"), release("2026-05-01"))).toBe("rough");
  });

  it("archives only what says so, never what is merely quiet", () => {
    expect(shelfOf(entry("x", "archived"), release("2026-05-01"))).toBe("archived");
    expect(shelfOf(entry("x", "stable"), release("2019-05-01"), true)).toBe("archived");
    expect(shelfOf(entry("x", "stable"), release("2019-05-01"))).toBe("ready");
  });

  it("knows what's fresh by its newest release, else its date", () => {
    expect(freshness(entry("x"), release("2026-05-01"), release("2026-07-01", true))).toBe(
      Date.parse("2026-07-01"),
    );
    expect(freshness(entry("x", undefined, { date: "2025-03-04" }))).toBe(Date.parse("2025-03-04"));
  });
});

describe("arranging the collection", () => {
  const entries = [
    entry("old", "stable", { date: "2023-01-01" }),
    entry("pick", "stable", { featured: true }),
    entry("alpha", "alpha"),
    entry("new", "stable"),
    entry("gone", "stable", { featured: true }),
  ];
  const known = facts(
    {
      old: [release("2023-06-01")],
      pick: [release("2026-02-01")],
      alpha: [release("2026-11-01", true, "0.1.0-alpha.1")],
      new: [release("2026-10-01")],
      gone: [release("2026-12-01")],
    },
    ["gone"],
  );

  it("opens on the curated pick, whatever its date, and never on an archived one", () => {
    expect(arrange(entries, known).initial?.entry.slug).toBe("pick");
    expect(
      arrange(
        entries.filter((e) => e.slug !== "pick"),
        known,
      ).initial?.entry.slug,
    ).toBe("new");
  });

  it("orders each shelf freshest first and leaves empty shelves out", () => {
    const { shelves, all } = arrange(entries, known);
    expect(shelves.map((s) => [s.id, s.pieces.map((p) => p.entry.slug)])).toEqual([
      ["ready", ["new", "pick", "old"]],
      ["rough", ["alpha"]],
      ["archived", ["gone"]],
    ]);
    expect(all.map((p) => p.entry.slug)).toEqual(["new", "pick", "old", "alpha", "gone"]);
    expect(
      arrange([entry("only", "stable")], facts({ only: [release("2026-01-01")] })).shelves.map((s) => s.id),
    ).toEqual(["ready"]);
  });

  it("says what condition a piece is in from its docs and releases, never from the version alone", () => {
    const { all } = arrange([...entries, entry("rc"), entry("wip", "wip")], {
      ...known,
      repos: {
        ...known.repos,
        ...facts({
          rc: [release("2026-10-04", true, "1.0.0-rc.3")],
          wip: [release("2026-05-29", false, "0.5.0")],
        }).repos,
      },
    });
    const said = (slug: string) => condition(all.find((p) => p.entry.slug === slug)!);
    expect(said("new")).toBe("Released");
    expect(said("alpha")).toBe("Alpha");
    expect(said("rc")).toBe("Preview");
    expect(said("wip")).toBe("In development");
    expect(said("gone")).toBe("Archived");
  });

  it("shows a rough piece with its preview, and a ready one with its stable release", () => {
    const { all } = arrange(entries, known);
    expect(all.find((p) => p.entry.slug === "alpha")?.shown?.version).toBe("0.1.0-alpha.1");
    expect(all.find((p) => p.entry.slug === "new")?.shown?.prerelease).toBe(false);
  });

  it("stands on its own when GitHub has never answered", () => {
    const { shelves } = arrange(entries, { fetchedAt: null, repos: {} });
    // by the date on file, then as listed; only GitHub said "gone" was archived
    expect(shelves.find((s) => s.id === "ready")?.pieces.map((p) => p.entry.slug)).toEqual([
      "pick",
      "new",
      "gone",
      "old",
    ]);
  });

  it("says a released piece's version in its row, and how far along the rest are", () => {
    const { all } = arrange(entries, known);
    const row = (slug: string) => standing(all.find((p) => p.entry.slug === slug)!);
    expect(row("new")).toBe("1.0.0");
    expect(row("alpha")).toBe("alpha");
    expect(row("gone")).toBe("archived");
  });
});

describe("the release line", () => {
  it("places each latest release between the oldest and the newest, leaving out the unreleased", () => {
    const piece = (slug: string, publishedAt?: string) => ({ entry: { slug }, shown: publishedAt ? { publishedAt } : undefined }) as unknown as Piece;
    const line = releaseLine([piece("a", "2026-01-01T00:00:00Z"), piece("b", "2026-12-01T00:00:00Z"), piece("c")]);
    expect(line.map((m) => [m.slug, m.at])).toEqual([
      ["a", 0],
      ["b", 1],
    ]);
  });
});
