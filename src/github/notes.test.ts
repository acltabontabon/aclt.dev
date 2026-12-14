import { describe, expect, it } from "vitest";
import { excerpt, parseInline, parseNotes, safeHref } from "./notes";

describe("parseNotes", () => {
  it("reads headings, paragraphs, lists and alerts", () => {
    const blocks = parseNotes(
      ["**Bold start.** Plain text.", "", "## What's new", "", "- one", "- two", "", "> [!NOTE]", "> **Upgrading.** Careful."].join("\n"),
    );
    expect(blocks.map((b) => b.t)).toEqual(["p", "heading", "list", "quote"]);
    expect(blocks[3]).toMatchObject({ t: "quote", label: "note" });
  });

  it("drops images and HTML but keeps their text and safe links", () => {
    const blocks = parseNotes(
      [
        '<img src="https://raw.githubusercontent.com/x/banner.png" alt="A banner">',
        "",
        '<p align="center"><a href="https://example.com/"><b>Open it</b></a> &nbsp;·&nbsp; <a href="#get-it">Download</a></p>',
        "",
        "![Screenshot](https://raw.githubusercontent.com/x/shot.jpg)",
        '<picture><source srcset="x.png"><img src="y.png"></picture>',
        "# Find it.<br>Decide.",
      ].join("\n"),
    );
    const json = JSON.stringify(blocks);
    expect(json).not.toContain("raw.githubusercontent");
    expect(json).not.toContain("<");
    expect(blocks[0]).toMatchObject({ t: "p" });
    expect(blocks[0].t === "p" && blocks[0].c[0]).toMatchObject({ t: "link", href: "https://example.com/" });
    expect(json).toContain("Download");
    expect(blocks[1]).toMatchObject({ t: "heading", c: [{ t: "text", v: "Find it. Decide." }] });
  });

  it("never keeps a script, an event handler or a dangerous link", () => {
    const blocks = parseNotes(
      [
        "<script>alert(1)</script>",
        '<a href="javascript:alert(1)">click</a> and [this](javascript:alert(2)) and [data](data:text/html,hi)',
        '<div onclick="alert(3)">text</div>',
      ].join("\n"),
    );
    const json = JSON.stringify(blocks);
    expect(json).not.toMatch(/alert|javascript|data:|onclick/);
    expect(json).toContain("click");
    expect(json).toContain("text");
  });

  it("keeps code as text", () => {
    const blocks = parseNotes(["```sh", "rm -rf <nothing>", "```"].join("\n"));
    expect(blocks).toEqual([{ t: "code", v: "rm -rf <nothing>" }]);
  });
});

describe("parseInline", () => {
  it("handles emphasis, code, links and bare URLs", () => {
    expect(parseInline("a **b** *c* `d` [e](https://x.dev) https://github.com/me/thing.")).toEqual([
      { t: "text", v: "a " },
      { t: "strong", c: [{ t: "text", v: "b" }] },
      { t: "text", v: " " },
      { t: "em", c: [{ t: "text", v: "c" }] },
      { t: "text", v: " " },
      { t: "code", v: "d" },
      { t: "text", v: " " },
      { t: "link", href: "https://x.dev/", c: [{ t: "text", v: "e" }] },
      { t: "text", v: " " },
      { t: "link", href: "https://github.com/me/thing", c: [{ t: "text", v: "github.com/me/thing" }] },
      { t: "text", v: "." },
    ]);
  });

  it("accepts https only", () => {
    expect(safeHref("http://x.dev")).toBeUndefined();
    expect(safeHref("  https://x.dev/a ")).toBe("https://x.dev/a");
    expect(safeHref("/relative")).toBeUndefined();
  });
});

describe("excerpt", () => {
  it("cuts after enough lines and never ends on a heading", () => {
    const blocks = parseNotes(["Intro line.", "", "## Section", "", "- a", "- b", "- c", "", "## Later", "", "More."].join("\n"));
    const short = excerpt(blocks, 3);
    expect(short.more).toBe(true);
    expect(short.blocks.at(-1)?.t).not.toBe("heading");
    expect(excerpt(blocks, 100).more).toBe(false);
  });
});

describe("parseInline", () => {
  const plain = (text: string) => parseInline(text).map((part) => (part.t === "text" ? part.v : `<${part.t}>`)).join("");

  it("leaves underscores inside words alone", () => {
    expect(parseInline("set max_retry_count and my_var_name")).toEqual([{ t: "text", v: "set max_retry_count and my_var_name" }]);
    expect(plain("a _b_ c")).toBe("a <em> c");
    expect(plain("a __b__ c")).toBe("a <strong> c");
  });

  it("does not turn a glob into emphasis", () => {
    expect(parseInline("matches *.js and *.ts files")).toEqual([{ t: "text", v: "matches *.js and *.ts files" }]);
    expect(plain("*one* and **two**")).toBe("<em> and <strong>");
  });

  it("keeps a link's own parentheses, and drops a link that isn't https whole", () => {
    expect(parseInline("[Foo](https://en.wikipedia.org/wiki/Foo_(bar))")).toEqual([
      { t: "link", href: "https://en.wikipedia.org/wiki/Foo_(bar)", c: [{ t: "text", v: "Foo" }] },
    ]);
    expect(parseInline("[x](javascript:alert(1)) done")).toEqual([{ t: "text", v: "x done" }]);
  });
});
