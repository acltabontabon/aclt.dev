import { describe, expect, it } from "vitest";
import { BY_CODE, CLASSES, parseHttpArgs, search, STATUSES } from "./http-core";

describe("http", () => {
  it("has the common codes, each with a meaning, a use and a separate joke", () => {
    expect(STATUSES.length).toBeGreaterThanOrEqual(55);
    for (const s of STATUSES) {
      expect(CLASSES[Math.floor(s.code / 100)]).toBeDefined();
      expect(s.meaning && s.use && s.feeling).toBeTruthy();
    }
    expect(new Set(STATUSES.map((s) => s.code)).size).toBe(STATUSES.length);
    expect(BY_CODE.get(404)?.feeling).toBe("Much like my work-life balance.");
    expect(BY_CODE.get(418)?.feeling).toBe("Finally, an honest server.");
  });

  it("parses what was asked", () => {
    expect(parseHttpArgs([])).toEqual({ kind: "all" });
    expect(parseHttpArgs(["418"])).toEqual({ kind: "code", code: 418 });
    expect(parseHttpArgs(["5xx"])).toEqual({ kind: "class", digit: 5 });
    expect(parseHttpArgs(["4XX"])).toEqual({ kind: "class", digit: 4 });
    expect(parseHttpArgs(["teapot"])).toEqual({ kind: "search", text: "teapot" });
    expect(search("teapot").map((s) => s.code)).toEqual([418]);
    expect(search("50").every((s) => String(s.code).startsWith("50") || /50/.test(s.meaning + s.use))).toBe(true);
  });
});
