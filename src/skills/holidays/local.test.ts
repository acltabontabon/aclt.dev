import { describe, expect, it } from "vitest";
import { fromDay, toDay } from "../lib/days";
import { placeOf } from "../sos/places/places";
import { HOLIDAYS } from "./data";
import raw from "./local.json";
import { datesOf, localFor, searchWorkplaces, validateLocal, workplaceFrom, type LocalData, type LocalEntry } from "./local";
import { classify, type CalendarRules } from "../escape/plan";
import { setup, solve } from "../escape/optimize";

const DATA = raw as unknown as LocalData;
const d = (iso: string) => toDay(iso);
const dates = (data: LocalData, place: string, from: string, to: string, off: string[] = []) => localFor(data, place, d(from), d(to), new Set(off)).days.map((x) => fromDay(x.day));

const entry = (e: Partial<LocalEntry> & Pick<LocalEntry, "id" | "rule">): LocalEntry => ({
  name: e.id,
  places: ["town"],
  scope: "Town",
  kind: "special-non-working",
  authority: "Republic Act No. 1",
  signed: "2000-01-01",
  url: "https://lawphil.net/x",
  verified: "2026-12-15",
  ...e,
});
const world = (holidays: LocalEntry[]): LocalData => ({
  dataset: "test",
  version: "2026-12-15",
  notes: "",
  places: [
    { id: "town", name: "Town", area: "Province" },
    { id: "city", name: "City", area: "Province" },
  ],
  holidays,
});

describe("the local holiday data", () => {
  it("is well formed and every entry is traceable", () => {
    expect(validateLocal(DATA)).toEqual([]);
    expect(DATA.places.length).toBeGreaterThanOrEqual(30);
    for (const e of DATA.holidays) {
      expect(e.url).toMatch(/^https:\/\/(lawphil\.net|www\.officialgazette\.gov\.ph)\//);
      expect(e.quote, e.id).toBeTruthy();
    }
  });

  it("names Metro Manila's cities by the codes /sos uses", () => {
    for (const p of DATA.places.filter((p) => p.psgc)) expect(placeOf(p.psgc)?.short, p.id).toBe(p.name);
  });

  it("never counts a province's day in a highly urbanized city the text doesn't name", () => {
    // RA 7552: 7 May, Province of Pampanga; Angeles is not named, Mabalacat is a component city
    expect(dates(DATA, "angeles", "2027-01-01", "2027-12-31")).not.toContain("2027-05-07");
    expect(dates(DATA, "mabalacat", "2027-01-01", "2027-12-31")).toContain("2027-05-07");
    // RA 6709: 5 November, Negros Occidental, not Bacolod
    expect(dates(DATA, "bacolod", "2027-01-01", "2027-12-31")).not.toContain("2027-11-05");
    expect(dates(DATA, "negros-occidental", "2027-01-01", "2027-12-31")).toContain("2027-11-05");
    // a day in one city is nobody else's
    expect(dates(DATA, "makati", "2027-01-01", "2027-12-31")).not.toContain("2027-07-02");
    expect(dates(DATA, "pasig", "2027-01-01", "2027-12-31")).toContain("2027-07-02");
  });

  it("repeats a statute's day every year, and never a year's proclamation", () => {
    expect(dates(DATA, "pasay", "2026-01-01", "2028-12-31").filter((x) => x.endsWith("-12-02"))).toEqual(["2026-12-02", "2027-12-02", "2028-12-02"]);
    // 2026's Wattah Wattah proclamation for San Juan is 2026's only
    const sj = dates(DATA, "san-juan", "2026-01-01", "2027-12-31");
    expect(sj).toContain("2026-06-24");
    expect(sj).not.toContain("2027-06-24");
  });

  it("records special working days, but never counts them", () => {
    const qc = localFor(DATA, "quezon-city", d("2027-01-01"), d("2027-12-31"));
    expect(qc.days.map((x) => fromDay(x.day))).not.toContain("2027-01-06");
    expect(qc.notCounted.map((x) => fromDay(x.day))).toContain("2027-01-06");
  });

  it("gives an unsupported workplace nothing at all", () => {
    expect(localFor(DATA, "atlantis", d("2027-01-01"), d("2027-12-31"))).toEqual({ holidays: [], days: [], notCounted: [], excluded: [] });
  });
});

describe("local days, by the rules", () => {
  it("takes effect and stops when the law says", () => {
    const e = entry({ id: "a", rule: { annual: "03-10" }, from: "2027-01-15", to: "2028-06-30" });
    expect(datesOf(e, d("2026-01-01"), d("2029-12-31")).map(fromDay)).toEqual(["2027-03-10", "2028-03-10"]);
  });

  it("lets a proclamation move a recurring day for its own year only", () => {
    const data = world([entry({ id: "day", rule: { annual: "03-10" } }), entry({ id: "moved-2027", rule: { date: "2027-03-12" }, authority: "Proclamation No. 9, s. 2027", supersedes: "day" })]);
    expect(dates(data, "town", "2027-01-01", "2028-12-31")).toEqual(["2027-03-12", "2028-03-10"]);
  });

  it("leaves out what the employer doesn't observe, restated or not", () => {
    const data = world([entry({ id: "day", rule: { annual: "03-10" } }), entry({ id: "p", rule: { date: "2027-03-10" }, authority: "Proclamation No. 9, s. 2027", supersedes: "day" })]);
    const r = localFor(data, "town", d("2027-01-01"), d("2028-12-31"), new Set(["day"]));
    expect(r.days).toEqual([]);
    expect(r.excluded.map((x) => fromDay(x.day))).toEqual(["2027-03-10", "2028-03-10"]);
    expect(r.holidays).toEqual([]);
  });

  it("never counts a government-only suspension or a class suspension", () => {
    const data = world([entry({ id: "g", rule: { date: "2027-03-10" }, kind: "government-only", authority: "Memorandum Circular No. 1, s. 2027" }), entry({ id: "c", rule: { date: "2027-03-11" }, kind: "class-suspension", authority: "Memorandum" })]);
    const r = localFor(data, "town", d("2027-01-01"), d("2027-12-31"));
    expect(r.days).toEqual([]);
    expect(r.notCounted.map((x) => x.entry.kind)).toEqual(["government-only", "class-suspension"]);
  });

  it("counts a local day that shares a date with a national holiday once", () => {
    // Angeles' foundation day (RA 8315) is 8 December, also the national Immaculate Conception
    const angeles = localFor(DATA, "angeles", d("2027-01-01"), d("2027-12-31"));
    expect(angeles.days.map((x) => fromDay(x.day))).toContain("2027-12-08");
    const rules: CalendarRules = { workdays: [1, 2, 3, 4, 5], holidays: [...HOLIDAYS, ...angeles.holidays] };
    const national: CalendarRules = { workdays: [1, 2, 3, 4, 5], holidays: HOLIDAYS };
    const day = classify(rules, d("2027-12-08"), d("2027-12-08"))[0];
    expect(day.off).toBe(true);
    expect(day.holidays.length).toBe(2);
    const pools = [{ category: "vacation" as const, count: 0, first: d("2027-12-01"), last: d("2027-12-31"), conditional: false, primary: true }];
    expect(solve(setup(rules, d("2027-12-01"), d("2027-12-31"), pools, 0), "government", 0).days).toBe(solve(setup(national, d("2027-12-01"), d("2027-12-31"), pools, 0), "government", 0).days);
  });

  it("rejects badly formed data", () => {
    const bad = world([entry({ id: "x", rule: { date: "2027-02-30" }, url: "http://insecure", places: ["nowhere"] }), entry({ id: "y", rule: { date: "2027-03-01" }, supersedes: "gone" })]);
    const problems = validateLocal(bad).join("\n");
    expect(problems).toMatch(/x: unknown place/);
    expect(problems).toMatch(/x: rule/);
    expect(problems).toMatch(/x: source must be an https URL/);
    expect(problems).toMatch(/y: supersedes an unknown recurring entry/);
  });
});

describe("finding a workplace", () => {
  it("knows short forms, districts and towns", () => {
    expect(searchWorkplaces(DATA.places, "qc").map((p) => p.id)).toEqual(["quezon-city"]);
    expect(searchWorkplaces(DATA.places, "paranaque").map((p) => p.id)).toEqual(["paranaque"]);
    expect(searchWorkplaces(DATA.places, "clark").map((p) => p.id).sort()).toEqual(["angeles", "mabalacat"]);
    expect(searchWorkplaces(DATA.places, "santa rosa").map((p) => p.id)).toEqual(["laguna"]);
    expect(searchWorkplaces(DATA.places, "zzz")).toEqual([]);
  });

  it("offers /sos's remembered place only when it is one we cover", () => {
    expect(workplaceFrom(DATA.places, ["1380300000"], [])?.id).toBe("makati");
    expect(workplaceFrom(DATA.places, ["0000000001"], ["Cebu City"])?.id).toBe("cebu-city");
    expect(workplaceFrom(DATA.places, ["0000000001"], ["Somewhere"])).toBeUndefined();
  });
});
