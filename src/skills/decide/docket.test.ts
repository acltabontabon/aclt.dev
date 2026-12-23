import { describe, expect, it } from "vitest";
import { admit, clean, LIMITS, openQuestion, readArgs, readDice, spelledOut, splitNames, yesOrNo } from "./docket";

describe("splitNames", () => {
  it("reads commas, semicolons, tabs and pasted lines", () => {
    expect(splitNames("ramen, adobo;sinigang")).toEqual(["ramen", "adobo", "sinigang"]);
    expect(splitNames("Ana\nBen\r\nCarla\tDee")).toEqual(["Ana", "Ben", "Carla", "Dee"]);
    expect(splitNames(" , ,\n\n")).toEqual([]);
  });

  it("only splits on 'or' and 'vs' on the command line", () => {
    expect(splitNames("fish or chips")).toEqual(["fish or chips"]);
    expect(splitNames("tea or coffee", true)).toEqual(["tea", "coffee"]);
    expect(splitNames("Postgres vs. a spreadsheet", true)).toEqual(["Postgres", "a spreadsheet"]);
  });

  it("drops bullets and numbering from pasted lists", () => {
    expect(splitNames("1. Ana\n2) Ben\n- Carla\n• Dee\n[ ] Eve")).toEqual(["Ana", "Ben", "Carla", "Dee", "Eve"]);
  });
});

describe("clean", () => {
  it("tidies spacing, a trailing question mark and length", () => {
    expect(clean("  the   usual  place ")).toBe("the usual place");
    expect(clean("ramen?")).toBe("ramen");
    expect(clean("Yahoo!")).toBe("Yahoo!");
    expect(clean("x".repeat(200))).toHaveLength(LIMITS.length);
  });
});

describe("admit", () => {
  it("keeps each name once, ignoring case", () => {
    const r = admit(["Ramen"], ["ramen", "Adobo", "ADOBO", "Sinigang"]);
    expect(r.names).toEqual(["Ramen", "Adobo", "Sinigang"]);
    expect(r.duplicates).toEqual(["ramen", "ADOBO"]);
  });

  it("stops at the limit and says how many didn't fit", () => {
    const many = Array.from({ length: LIMITS.names + 5 }, (_, i) => `n${i}`);
    const r = admit([], many);
    expect(r.names).toHaveLength(LIMITS.names);
    expect(r.overflow).toBe(5);
  });
});

describe("questions", () => {
  it("says which ones a yes or a no answers", () => {
    for (const q of ["Should I buy it?", "should I go or not", "Lunch?", "will it rain", "is it time, yes or no?"]) expect(yesOrNo(q), q).toBe(true);
    for (const q of ["tea or coffee?", "who's buying?", "lunch", "should we get pizza or sushi?"]) expect(yesOrNo(q), q).toBe(false);
    expect(openQuestion("tea or coffee?")).toBe(true);
    expect(openQuestion("should I go or not?")).toBe(false);
  });

  it("keeps a single option after a colon, and waits for another", () => {
    expect(spelledOut("lunch: ramen")).toEqual({ question: "lunch", names: ["ramen"] });
    expect(readArgs(["lunch: ramen"]).run).toBe(false);
  });
});

describe("readDice", () => {
  it("reads sides", () => {
    expect(readDice("")).toEqual({ sides: 6, many: false });
    expect(readDice("20")).toEqual({ sides: 20, many: false });
    expect(readDice("d12")).toEqual({ sides: 12, many: false });
    expect(readDice("0d6")).toBeUndefined();
    expect(readArgs(["dice", "nonsense"]).run).toBe(false);
    expect(readDice("2d6")).toEqual({ sides: 6, many: true });
    expect(readDice("d%")).toEqual({ sides: 100, many: false });
    expect(readDice("d1")).toBeUndefined();
    expect(readDice("d1000")).toBeUndefined();
    expect(readDice("banana")).toBeUndefined();
  });
});

describe("readArgs", () => {
  it("is empty with nothing", () => {
    expect(readArgs([])).toEqual({ mode: "one", size: undefined, question: "", names: [], run: false });
  });

  it("runs with a list", () => {
    expect(readArgs(["ramen, adobo, sinigang"])).toMatchObject({ names: ["ramen", "adobo", "sinigang"], run: true, question: "" });
    expect(readArgs(["tea", "or", "coffee"])).toMatchObject({ names: ["tea", "coffee"], run: true });
  });

  it("reads a question before a colon", () => {
    expect(readArgs(["lunch: ramen or adobo"])).toMatchObject({ question: "lunch", names: ["ramen", "adobo"], run: true });
  });

  it("answers a question without a list with yes or no", () => {
    expect(readArgs(["should I buy the keyboard?"])).toMatchObject({ question: "should I buy the keyboard?", names: [], run: true });
    expect(readArgs(["yes", "is it time for lunch"])).toMatchObject({ question: "is it time for lunch", run: true });
  });

  it("doesn't answer an open question with yes or no", () => {
    expect(readArgs(["what should we eat?"])).toMatchObject({ question: "what should we eat?", run: false });
  });

  it("decides between the options a question spells out, not yes or no", () => {
    expect(readArgs(["tea or coffee?"])).toMatchObject({ names: ["tea", "coffee"], run: true });
    expect(readArgs(["kape o tsaa?"])).toMatchObject({ names: ["kape", "tsaa"], run: true });
    expect(readArgs(["who's on call, Ana or Ben?"])).toMatchObject({ question: "who's on call", names: ["Ana", "Ben"], run: true });
    expect(readArgs(["should I stay or should I go"])).toMatchObject({ names: ["should I stay", "should I go"], run: true });
  });

  it("asks for the options when it isn't clear where they begin", () => {
    // "should we get pizza" must never win
    expect(readArgs(["should we get pizza or sushi?"])).toMatchObject({ question: "should we get pizza or sushi?", names: [], run: false });
    expect(readArgs(["what should we eat ramen or adobo"])).toMatchObject({ names: [], run: false });
  });

  it("knows a time from a list", () => {
    expect(readArgs(["should we leave at 5:30?"])).toMatchObject({ question: "should we leave at 5:30?", names: [], run: true });
    expect(readArgs(["leave at: 5:30, 6:00 or 6:30"])).toMatchObject({ question: "leave at", names: ["5:30", "6:00", "6:30"] });
    expect(readArgs(["5:30 or 6:00"])).toMatchObject({ names: ["5:30", "6:00"], run: true });
  });

  it("doesn't take people for verbs", () => {
    expect(readArgs(["Will, May, Don"])).toMatchObject({ names: ["Will", "May", "Don"], run: true });
    expect(readArgs(["Will or May"])).toMatchObject({ names: ["Will", "May"], run: true });
  });

  it("treats a lone phrase as the question, and waits", () => {
    expect(readArgs(["lunch"])).toMatchObject({ question: "lunch", names: [], run: false });
  });

  it("reads modes and their sizes", () => {
    expect(readArgs(["teams 3 Ana, Ben, Carla, Dee"])).toMatchObject({ mode: "teams", size: 3, names: ["Ana", "Ben", "Carla", "Dee"] });
    expect(readArgs(["council of 2: Ana, Ben, Carla"])).toMatchObject({ mode: "council", size: 2, names: ["Ana", "Ben", "Carla"] });
    expect(readArgs(["order", "Ana, Ben"])).toMatchObject({ mode: "order", names: ["Ana", "Ben"] });
    expect(readArgs(["pick", "adobo, sinigang, ramen"])).toMatchObject({ mode: "one", names: ["adobo", "sinigang", "ramen"], run: true });
  });

  it("keeps the old shortcuts", () => {
    expect(readArgs(["coin"])).toMatchObject({ names: ["Heads", "Tails"], run: true });
    const d = readArgs(["dice", "2d6"]);
    expect(d.names).toEqual(["1", "2", "3", "4", "5", "6"]);
    expect(d.note).toMatch(/one die/);
    expect(readArgs(["dice"]).names).toHaveLength(6);
    expect(readArgs(["dice", "d20"]).names).toHaveLength(20);
    expect(readArgs(["dice", "nonsense"]).note).toMatch(/d6/);
  });

  it("doesn't mistake names on Object.prototype for a mode word", () => {
    // "constructor" is all lower case, so it used to find Object's own constructor
    const s = readArgs(["constructor", "vs", "prototype"]);
    expect(s).toMatchObject({ mode: "one", names: ["constructor", "prototype"], run: true });
    expect(readArgs(["__proto__, toString"])).toMatchObject({ mode: "one", names: ["__proto__", "toString"] });
  });
});
