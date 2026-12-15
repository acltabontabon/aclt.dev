import { describe, expect, it } from "vitest";
import { fromDay, toDay } from "../lib/days";
import { DEFAULT_RULE, type Rule } from "../payday/schedule";
import { liquidity, payBasis, paydaysIn } from "./payday";

const d = (iso: string) => toDay(iso);
const days = (rule: Rule, from: string, to: string) => paydaysIn(rule, d(from), d(to)).map((p) => fromDay(p.day));

describe("paydays in /escape", () => {
  it("only uses /payday's rule when there is one", () => {
    expect(payBasis("auto", null)).toBeNull();
    expect(payBasis("auto", DEFAULT_RULE)?.source).toBe("payday");
    expect(payBasis("off", DEFAULT_RULE)).toBeNull();
    expect(payBasis("15-last", null)?.source).toBe("preset");
  });

  it("pays at the end of February, leap years included", () => {
    const rule = payBasis("15-last", null)!.rule;
    expect(days(rule, "2027-02-01", "2027-03-01")).toEqual(["2027-02-15", "2027-02-28"]);
    expect(days(rule, "2028-02-01", "2028-03-01")).toEqual(["2028-02-15", "2028-02-29"]);
  });

  it("never moves a preset's payday: what an employer does on a weekend isn't known", () => {
    const rule = payBasis("15-last", null)!.rule;
    // 15 May 2027 is a Saturday
    expect(days(rule, "2027-05-01", "2027-05-31")).toEqual(["2027-05-15", "2027-05-31"]);
    expect(paydaysIn(rule, d("2027-05-01"), d("2027-05-31"))[0].reason).toBeUndefined();
  });

  it("moves a /payday rule's payday across the year's end", () => {
    // 1 January 2028 is a Saturday; the 31st and 30th are holidays; paid Wednesday 29 December
    const rule: Rule = { ...DEFAULT_RULE, schedule: { kind: "monthly", day: 1 }, adjust: "previous" };
    const list = paydaysIn(rule, d("2027-12-20"), d("2028-01-10"));
    expect(list.map((p) => fromDay(p.day))).toEqual(["2027-12-29"]);
    expect(fromDay(list[0].nominal)).toBe("2028-01-01");
  });

  it("finds the payday a break begins soon after", () => {
    const paid = paydaysIn(payBasis("15-last", null)!.rule, d("2027-01-01"), d("2027-02-28"));
    expect(liquidity(d("2027-01-17"), paid)).toMatchObject({ gap: 2 });
    expect(liquidity(d("2027-01-15"), paid)).toMatchObject({ gap: 0 });
    expect(liquidity(d("2027-01-20"), paid)).toBeNull();
  });
});
