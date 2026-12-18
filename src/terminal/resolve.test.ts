import { describe, expect, it } from "vitest";
import { complete } from "./complete";
import { DEFAULT_PREFS } from "./prefs";
import { COMMANDS, fromPath } from "./registry";
import { resolve } from "./resolve";

describe("resolve", () => {
  it("answers the plain-language questions the site promises", () => {
    expect(resolve("What have you been building?").name).toBe("freeshit");
    expect(resolve("got any free software?").name).toBe("freeshit");
    expect(resolve("Tell me about Draft Canvas.")).toEqual({ name: "freeshit", args: ["draft-canvas"] });
    expect(resolve("What's the latest version of Habi?")).toEqual({ name: "freeshit", args: ["habi"] });
    expect(resolve("show me the tools").name).toBe("coping");
    expect(resolve("i need coping mechanisms").name).toBe("coping");
    expect(resolve("what did you ship lately?").name).toBe("freeshit");
    expect(resolve("When is the next long weekend?")).toEqual({ name: "escape", args: ["weekends"] });
    expect(resolve("I need to focus for 25 minutes.")).toEqual({ name: "focus", args: ["25"] });
    expect(resolve("Create a birthday greeting.")).toEqual({ name: "greet", args: ["birthday"] });
  });

  it("answers technology questions with the profile or the relevant project", () => {
    for (const question of ["what technologies do you use?", "what’s your tech stack?", "do you use Java?", "Kubernetes"]) {
      expect(resolve(question)).toEqual({ name: "about", args: [] });
    }
    expect(resolve("what is Draft Canvas built with?")).toEqual({ name: "how", args: ["draft-canvas"] });
    expect(resolve("what is Habi’s tech stack?")).toEqual({ name: "how", args: ["habi"] });
    expect(resolve("what’s its stack?", { entity: "habi" })).toEqual({ name: "how", args: ["habi"] });
  });

  it("keeps shell habits for shell habits, and leaves questions alone", () => {
    // `open`, `cat` and `less` are ordinary words: only a target that exists is a shell habit
    expect(resolve("open source software").name).toBe("freeshit");
    expect(resolve("open source projects").name).toBe("freeshit");
    expect(resolve("cat videos").name).toBe("fallback");
    expect(resolve("open habi")).toEqual({ name: "freeshit", args: ["habi"] });
    expect(resolve("cat about.txt").name).toBe("about");
    // `cd` is only ever a shell habit
    expect(resolve("cd nope").name).toBe("notfound");
    expect(resolve("man").name).toBe("help");
  });

  it("answers the questions its own pages suggest", () => {
    expect(resolve("what do you think about software architecture?")).toEqual({ name: "topic", args: ["architecture"] });
    expect(resolve("why noodles?")).toEqual({ name: "topic", args: ["noodles"] });
    expect(resolve("why do you build so many things?")).toEqual({ name: "topic", args: ["builds"] });
    expect(resolve("what is aclt.dev?")).toEqual({ name: "topic", args: ["site"] });
    // and says so when the site has nothing on it
    expect(resolve("where have you worked?").name).toBe("fallback");
  });

  it("sends anyone looking for emergency numbers to /sos, and nobody else", () => {
    expect(resolve("emergency hotline").name).toBe("sos");
    expect(resolve("what's the number for an ambulance?")).toEqual({ name: "sos", args: ["medical"] });
    expect(resolve("may sunog!")).toEqual({ name: "sos", args: ["fire"] });
    expect(resolve("baha sa amin").name).toBe("sos");
    expect(resolve("/sos")).toEqual({ name: "sos", args: [] });
    expect(fromPath("/sos")).toEqual({ name: "sos", args: [] });
    expect(resolve("help").name).toBe("help");
    expect(resolve("/help").name).toBe("help");
  });

  it("opens the right tool, in the right mode, for plain requests", () => {
    expect(resolve("Help me plan my vacation.").name).toBe("escape");
    expect(resolve("When is the next holiday?")).toEqual({ name: "escape", args: ["holidays", "next"] });
    expect(resolve("Format this JSON.").name).toBe("json");
    expect(resolve("Convert Manila time to London.")).toEqual({ name: "meanwhile", args: ["manila", "london"] });
    expect(resolve("convert 9am manila to london")).toEqual({ name: "meanwhile", args: ["9am", "manila", "london"] });
    expect(resolve("find a meeting time for manila and london")).toEqual({ name: "meanwhile", args: ["meeting", "manila", "london"] });
    expect(resolve("I need a break")).toEqual({ name: "focus", args: ["break"] });
    // money questions: what the salary survives is /capitalism, when it arrives is still /payday
    expect(resolve("how much is my take home pay?")).toEqual({ name: "capitalism", args: [] });
    expect(resolve("13th month computation").name).toBe("capitalism");
    expect(resolve("will I get a tax refund?").name).toBe("capitalism");
    expect(resolve("what did inflation do to my salary").name).toBe("capitalism");
    expect(resolve("/capitalism")).toEqual({ name: "capitalism", args: [] });
    // what a job pays elsewhere is /underpaid; what survives tax is still /capitalism
    expect(resolve("am I underpaid?").name).toBe("underpaid");
    expect(resolve("how much does a nurse make").name).toBe("underpaid");
    expect(resolve("how much does a nurse make").args).toEqual(["nurse"]);
    expect(resolve("/underpaid accountant singapore")).toEqual({ name: "underpaid", args: ["accountant singapore"] });
    expect(resolve("when is payday?").name).toBe("payday");
    expect(resolve("/salary").name).toBe("payday");
    expect(resolve("flip a coin")).toEqual({ name: "decide", args: ["coin"] });
    expect(resolve("help me decide").name).toBe("decide");
  });

  it("connects ordinary questions to the tool that answers them", () => {
    expect(resolve("hello").name).toBe("greeting");
    expect(resolve("What can you do?").name).toBe("help");
    expect(resolve("When is the next long weekend?")).toEqual({ name: "escape", args: ["weekends"] });
    expect(resolve("Help me decide where to eat.").name).toBe("decide");
    expect(resolve("Am I being underpaid?").name).toBe("underpaid");
    expect(resolve("is my pay fair?").name).toBe("underpaid");
    expect(resolve("How much of my salary survives taxes?").name).toBe("capitalism");
    expect(resolve("Format this JSON.").name).toBe("json");
    expect(resolve("Make a birthday greeting.")).toEqual({ name: "greet", args: ["birthday"] });
    expect(resolve("What have you built?").name).toBe("freeshit");
    expect(resolve("what time is it in tokyo").name).toBe("meanwhile");
    expect(resolve("tell me a joke").name).toBe("joke");
  });

  it("asks when a question could mean more than one thing, and never guesses", () => {
    for (const question of ["salary", "my salary", "money", "what about my pay?"]) expect(resolve(question), question).toEqual({ name: "clarify", args: ["money"] });
    expect(resolve("i'm bored")).toEqual({ name: "clarify", args: ["bored"] });
    expect(resolve("where do i start?")).toEqual({ name: "clarify", args: ["start"] });
    // a bad day gets a sincere answer, and anything about crisis goes straight to /sos
    expect(resolve("I'm stressed")).toEqual({ name: "clarify", args: ["rough"] });
    expect(resolve("suicide hotline").name).toBe("sos");
    // the explicit command still means what it always has
    expect(resolve("/salary").name).toBe("payday");
  });

  it("is honest about what it can't answer", () => {
    expect(resolve("what's the weather in paris").name).toBe("fallback");
    expect(resolve("write me a poem about kubernetes").name).not.toBe("greet");
  });

  it("treats preferences as preferences, whatever they're called", () => {
    expect(resolve("/model architect")).toEqual({ name: "model", args: ["architect"] });
    expect(resolve("/model nonsense")).toEqual({ name: "model", args: ["?nonsense"] });
    expect(resolve("/effort slow-cooked")).toEqual({ name: "effort", args: ["slow"] });
    expect(resolve("/effort")).toEqual({ name: "effort", args: [] });
  });

  it("keeps the familiar commands as shortcuts into one tool", () => {
    expect(resolve("/holidays 2027")).toEqual({ name: "holidays", args: ["2027"] });
    expect(resolve("/meeting Manila London")).toEqual({ name: "meeting", args: ["Manila London"] });
    for (const [shortcut, skill] of [
      ["holidays", "escape"], ["longweekends", "escape"], ["leaves", "escape"],
      ["pomodoro", "focus"], ["break", "focus"],
      ["time", "meanwhile"], ["timezone", "meanwhile"], ["meeting", "meanwhile"], ["epoch", "meanwhile"],
      ["dice", "decide"], ["coin", "decide"], ["pick", "decide"],
    ]) {
      expect(COMMANDS[shortcut]?.group, shortcut).toBe("shortcut");
      expect(COMMANDS[shortcut]?.opens, shortcut).toBe(skill);
    }
    // the canonical form of a mode with a page is that page
    expect(COMMANDS.escape.path?.(["holidays"])).toBe("/holidays");
    expect(COMMANDS.meanwhile.path?.(["timestamp"])).toBe("/epoch");
    expect(COMMANDS.meanwhile.path?.(["meeting"])).toBeNull();
    expect(COMMANDS.meanwhile.path?.([])).toBe("/meanwhile");
    // the old /time keeps its page, and anything after it is a block of its own
    expect(COMMANDS.time.path?.([])).toBe("/time");
    expect(COMMANDS.time.path?.(["1735689600"])).toBeNull();
  });

  it("no longer offers the retired notebook", () => {
    expect(resolve("/writing").name).toBe("notfound");
    expect(resolve("/blog").name).toBe("notfound");
    expect(resolve("/archive").name).toBe("notfound");
    expect(resolve("/experience").name).toBe("notfound");
    expect(resolve("writing").name).toBe("fallback");
  });

  it("has one name for each thing, and no leftovers", () => {
    for (const old of ["stack", "tech", "projects", "skills", "garage", "contraband", "tools", "diff", "uuid", "guid", "archive", "tags", "experience"]) {
      expect(COMMANDS[old], old).toBeUndefined();
      expect(resolve(`/${old}`).name, old).toBe("notfound");
    }
    expect(fromPath("/stack/")).toMatchObject({ name: "notfound" });
    expect(fromPath("/garage/")).toMatchObject({ name: "notfound" });
    expect(fromPath("/blog/")).toMatchObject({ name: "notfound" });
    expect(fromPath("/blog/diverse-team/")).toMatchObject({ name: "notfound" });
    expect(fromPath("/tags/java/")).toMatchObject({ name: "notfound" });
    expect(fromPath("/experience/")).toMatchObject({ name: "notfound" });
    expect(fromPath("/garage/habi")).toMatchObject({ name: "notfound" });
    expect(fromPath("/skills/")).toMatchObject({ name: "notfound" });
    expect(fromPath("/contraband/habi/")).toMatchObject({ name: "notfound" });
    expect(fromPath("/freeshit/")).toEqual({ name: "freeshit", args: [] });
    expect(fromPath("/freeshit/habi/")).toEqual({ name: "freeshit", args: ["habi"] });
    expect(fromPath("/freeshit/nope")).toMatchObject({ name: "notfound" });
    expect(fromPath("/coping/")).toEqual({ name: "coping", args: [] });
    expect(fromPath("/tools/")).toMatchObject({ name: "notfound" });
    expect(COMMANDS.freeshit.aliases ?? []).toEqual([]);
    expect(COMMANDS.coping.aliases ?? []).toEqual([]);
  });

  it("keeps the old URLs working", () => {
    for (const page of ["holidays", "longweekends", "timezone", "epoch", "dice", "http", "deploy"]) {
      expect(fromPath(`/${page}/`)).toEqual({ name: page, args: [] });
    }
    expect(fromPath("/time/")).toEqual({ name: "time", args: [] });
    expect(fromPath("/meanwhile/")).toEqual({ name: "meanwhile", args: [] });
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
  it("browses everything listed, and never what's hidden", () => {
    const items = complete("/", DEFAULT_PREFS).items.map((item) => item.label);
    expect(items.slice(0, 3)).toEqual(["/coping", "/escape", "/focus"]);
    expect(items).not.toContain("/noodles");
    expect(items).not.toContain("/writing");
    expect(items).toContain("/json");
    // gone on purpose: not listed, not found by typing, just "command not found"
    expect(items).not.toContain("/regex");
  });

  it("offers one command per tool, and a shortcut only once it's typed", () => {
    expect(complete("/no", DEFAULT_PREFS).items.map((i) => i.label)).not.toContain("/noodles");
    expect(complete("/noo", DEFAULT_PREFS).items.map((i) => i.label)).toContain("/noodles");
    const typed = complete("/me", DEFAULT_PREFS).items.map((item) => item.label);
    expect(typed[0]).toBe("/meanwhile");
    expect(typed).not.toContain("/meeting");
    expect(complete("/tim", DEFAULT_PREFS).items.find((item) => item.label === "/time")).toMatchObject({ hint: "opens /meanwhile" });
    const holi = complete("/holi", DEFAULT_PREFS).items;
    expect(holi[0]).toMatchObject({ label: "/holidays", hint: "opens /escape" });
    for (const hidden of ["/http", "/deploy", "/touch-grass", "/wish"]) expect(complete(hidden.slice(0, 3), DEFAULT_PREFS).items.map((i) => i.label)).not.toContain(hidden);
    for (const hidden of ["/holidays", "/meeting", "/pomodoro"]) expect(complete("/", DEFAULT_PREFS).items.map((i) => i.label)).not.toContain(hidden);
  });

  it("finds everything else by typing, without flags", () => {
    const items = complete("/dec", DEFAULT_PREFS).items;
    expect(items[0].label).toBe("/decide");
    for (const item of complete("/e", DEFAULT_PREFS).items) expect(item.arg ?? "").not.toContain("--");
  });
});
