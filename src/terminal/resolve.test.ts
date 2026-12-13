import { describe, expect, it } from "vitest";
import { complete } from "./complete";
import { DEFAULT_PREFS } from "./prefs";
import { fromPath } from "./registry";
import { resolve } from "./resolve";

describe("resolve", () => {
  it("answers the plain-language questions the site promises", () => {
    expect(resolve("What have you been building?").name).toBe("projects");
    expect(resolve("Tell me about Draft Canvas.")).toEqual({ name: "projects", args: ["draft-canvas"] });
    expect(resolve("What's the latest version of Habi?")).toEqual({ name: "projects", args: ["habi"] });
    expect(resolve("what did you ship lately?").name).toBe("releases");
    expect(resolve("When is the next long weekend?").name).toBe("longweekends");
    expect(resolve("I need to focus for 25 minutes.")).toEqual({ name: "focus", args: ["25"] });
    expect(resolve("Create a birthday greeting.").name).toBe("greet");
  });

  it("no longer offers the retired notebook", () => {
    expect(resolve("/writing").name).toBe("notfound");
    expect(resolve("/blog").name).toBe("notfound");
    expect(resolve("show me your articles").name).not.toBe("archive");
    expect(resolve("writing").name).toBe("fallback");
  });

  it("keeps the old URLs working", () => {
    expect(fromPath("/blog")).toEqual({ name: "archive", args: [] });
    expect(fromPath("/blog/diverse-team/")).toEqual({ name: "archive", args: ["diverse-team"] });
    expect(fromPath("/garage/habi")).toEqual({ name: "projects", args: ["habi"] });
    expect(fromPath("/releases")).toEqual({ name: "releases", args: [] });
  });

  it("suggests instead of guessing when nothing matches", () => {
    const result = resolve("xylophone quantum");
    expect(result.name).toBe("fallback");
    expect(result.args).toEqual(["xylophone", "quantum"]);
  });

  it("never evaluates what was typed", () => {
    expect(resolve("<script>alert(1)</script>").name).toBe("fallback");
    expect(resolve("/json {\"a\": 1}")).toEqual({ name: "json", args: ['{"a": 1}'] });
  });
});

describe("the command menu", () => {
  it("starts short and curated", () => {
    const items = complete("/", DEFAULT_PREFS).items.map((item) => item.label);
    expect(items.slice(0, 5)).toEqual(["/projects", "/releases", "/now", "/about", "/contact"]);
    expect(items).not.toContain("/writing");
    expect(items).not.toContain("/uuid");
    expect(items.length).toBeLessThanOrEqual(13);
  });

  it("finds everything else by typing, without flags", () => {
    const items = complete("/uu", DEFAULT_PREFS).items;
    expect(items[0].label).toBe("/uuid");
    for (const item of complete("/e", DEFAULT_PREFS).items) expect(item.arg ?? "").not.toContain("--");
  });
});
