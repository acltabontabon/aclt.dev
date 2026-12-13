import { describe, expect, it } from "vitest";
import { complete } from "./complete";
import { DEFAULT_PREFS } from "./prefs";
import { COMMANDS, fromPath } from "./registry";
import { resolve } from "./resolve";

describe("resolve", () => {
  it("answers the plain-language questions the site promises", () => {
    expect(resolve("What have you been building?").name).toBe("projects");
    expect(resolve("Tell me about Draft Canvas.")).toEqual({ name: "projects", args: ["draft-canvas"] });
    expect(resolve("What's the latest version of Habi?")).toEqual({ name: "projects", args: ["habi"] });
    expect(resolve("what did you ship lately?").name).toBe("releases");
    expect(resolve("When is the next long weekend?")).toEqual({ name: "escape", args: ["weekends"] });
    expect(resolve("I need to focus for 25 minutes.")).toEqual({ name: "focus", args: ["25"] });
    expect(resolve("Create a birthday greeting.")).toEqual({ name: "greet", args: ["birthday"] });
  });

  it("opens the right skill, in the right mode, for plain requests", () => {
    expect(resolve("Help me plan my vacation.").name).toBe("escape");
    expect(resolve("When is the next holiday?")).toEqual({ name: "escape", args: ["holidays", "next"] });
    expect(resolve("Format this JSON.").name).toBe("json");
    expect(resolve("Convert Manila time to London.")).toEqual({ name: "time", args: ["manila", "london"] });
    expect(resolve("convert 9am manila to london")).toEqual({ name: "time", args: ["9am", "manila", "london"] });
    expect(resolve("find a meeting time for manila and london")).toEqual({ name: "time", args: ["meeting", "manila", "london"] });
    expect(resolve("Decode this JWT.")).toEqual({ name: "codec", args: ["jwt"] });
    expect(resolve("I need a break")).toEqual({ name: "focus", args: ["break"] });
    expect(resolve("flip a coin")).toEqual({ name: "decide", args: ["coin"] });
    expect(resolve("help me decide").name).toBe("decide");
  });

  it("keeps the familiar commands as shortcuts into one skill", () => {
    expect(resolve("/holidays 2027")).toEqual({ name: "holidays", args: ["2027"] });
    expect(resolve("/jwt eyJ.a.b")).toEqual({ name: "jwt", args: ["eyJ.a.b"] });
    expect(resolve("/meeting Manila London")).toEqual({ name: "meeting", args: ["Manila London"] });
    for (const [shortcut, skill] of [
      ["holidays", "escape"], ["longweekends", "escape"], ["leaves", "escape"],
      ["pomodoro", "focus"], ["break", "focus"],
      ["timezone", "time"], ["meeting", "time"], ["epoch", "time"],
      ["base64", "codec"], ["jwt", "codec"], ["hash", "codec"],
      ["dice", "decide"], ["coin", "decide"], ["pick", "decide"],
    ]) {
      expect(COMMANDS[shortcut]?.group, shortcut).toBe("shortcut");
      expect(COMMANDS[shortcut]?.opens, shortcut).toBe(skill);
    }
    // the canonical form of a mode with a page is that page
    expect(COMMANDS.escape.path?.(["holidays"])).toBe("/holidays");
    expect(COMMANDS.codec.path?.(["jwt"])).toBe("/jwt");
    expect(COMMANDS.time.path?.(["timestamp"])).toBe("/epoch");
    expect(COMMANDS.time.path?.(["meeting"])).toBeNull();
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
    for (const page of ["holidays", "longweekends", "timezone", "epoch", "base64", "jwt", "hash", "dice", "http", "deploy"]) {
      expect(fromPath(`/${page}/`)).toEqual({ name: page, args: [] });
    }
    expect(fromPath("/time/")).toEqual({ name: "time", args: [] });
    expect(fromPath("/codec/")).toEqual({ name: "codec", args: [] });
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

  it("offers one command per skill, and a shortcut only once it's typed", () => {
    const skills = complete("/", DEFAULT_PREFS).items.filter((item) => item.group === "skills").map((item) => item.label);
    expect(skills).toEqual(["/skills", "/escape", "/focus", "/json", "/greet"]);
    const typed = complete("/ti", DEFAULT_PREFS).items.map((item) => item.label);
    expect(typed[0]).toBe("/time");
    expect(typed).not.toContain("/timezone");
    const holi = complete("/holi", DEFAULT_PREFS).items;
    expect(holi[0]).toMatchObject({ label: "/holidays", hint: "opens /escape" });
    for (const hidden of ["/http", "/deploy", "/touch-grass", "/wish"]) expect(complete(hidden.slice(0, 3), DEFAULT_PREFS).items.map((i) => i.label)).not.toContain(hidden);
  });

  it("finds everything else by typing, without flags", () => {
    const items = complete("/uu", DEFAULT_PREFS).items;
    expect(items[0].label).toBe("/uuid");
    for (const item of complete("/e", DEFAULT_PREFS).items) expect(item.arg ?? "").not.toContain("--");
  });
});
