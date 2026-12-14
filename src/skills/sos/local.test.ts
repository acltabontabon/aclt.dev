import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { candidates } from "../../../scripts/check-sos-sources.mjs";
import { hasArea, loadArea, placesIn, type Area } from "./places/areas";
import { BARANGAY_LIMIT, pick, refine, type Outlines } from "./places/locate";
import { chain, describe as said, isPlace, label, learn, lguOf, NCR, PH, PLACES, placeOf } from "./places/places";
import { CITY_SHAPES } from "./places/shapes";
import { localLines } from "./pocket";
import { CONTACTS, coverageOf, DATASETS, essentials, forSituation, order, placesMatching, search } from "./registry/registry";
import type { Contact } from "./registry/types";
import { cleanPrefs, learnedChain } from "./usePlace";

/*
 * Barangays, provinces and towns: the outlines in places/areas, the places
 * they teach, and how local lines are put in front of the right visitor.
 */

const AREAS = path.join(__dirname, "places/areas");
const read = (code: string): Area => JSON.parse(fs.readFileSync(path.join(AREAS, `${code}.json`), "utf8"));
const load = async (code: string): Promise<Outlines | null> => (fs.existsSync(path.join(AREAS, `${code}.json`)) ? read(code) : null);
const MAKATI = "1380300000";
const MANILA = "1380600000";
const fix = (lat: number, lon: number, accuracy = 15) => ({ lat, lon, accuracy });

describe("area files", () => {
  const files = fs.readdirSync(AREAS).filter((f) => f.endsWith(".json"));

  it("has the barangays of every Metro Manila city and municipality", () => {
    for (const shape of CITY_SHAPES) {
      expect(hasArea(shape.code), shape.code).toBe(true);
      const area = read(shape.code);
      expect(area.level).toBe("barangay");
      expect(area.places.length, shape.code).toBeGreaterThan(5);
    }
    // PSGC 2026: Manila's 896 (and a few), Makati's 23 after the EMBO barangays went to Taguig
    expect(read(MANILA).places.length).toBeGreaterThan(890);
    expect(read(MAKATI).places.length).toBe(23);
  });

  it("holds only valid places, each under the file's own parent, codes unique across files", () => {
    const seen = new Set<string>();
    for (const file of files) {
      const area: Area = JSON.parse(fs.readFileSync(path.join(AREAS, file), "utf8"));
      expect(`${area.of}.json`).toBe(file);
      for (const p of placesIn(area)) {
        expect(isPlace(p), `${file} ${p.code}`).toBe(true);
        expect(p.parent).toBe(area.of);
        expect(seen.has(p.code), p.code).toBe(false);
        seen.add(p.code);
      }
    }
  });

  it("loads a city's barangays and learns their names", async () => {
    const area = await loadArea(MAKATI);
    expect(area?.places.length).toBe(23);
    const poblacion = area!.places.find((p) => p.name === "Poblacion")!;
    expect(placeOf(poblacion.code)?.parent).toBe(MAKATI);
    expect(said(poblacion.code)).toBe("Poblacion, Makati");
    expect(label(poblacion.code)).toBe("Brgy. Poblacion");
    expect(lguOf(poblacion.code)?.code).toBe(MAKATI);
    expect(await loadArea("0000000000")).toBeNull();
  });

  it("keeps Manila's barangays under the city, though their codes sit under its districts", async () => {
    const area = await loadArea(MANILA);
    const b = area!.places.find((p) => p.name === "Barangay 649")!;
    expect(b.code.slice(7)).not.toBe("000");
    expect(b.code.slice(0, 7) + "000").not.toBe(MANILA);
    expect(chain(b.code).map((p) => p.code)).toEqual([b.code, MANILA, NCR, PH]);
    expect(label(b.code)).toBe("Barangay 649");
  });

  it("never lets a learned place rename a fixed one", () => {
    learn([{ code: MAKATI, name: "Not Makati", short: "Nope", level: "city", parent: NCR }]);
    expect(placeOf(MAKATI)?.short).toBe("Makati");
  });
});

describe("finer locating", () => {
  const makati = { kind: "city" as const, code: MAKATI, sure: true as const, others: [] as [] };

  it("names the barangay when the fix is well inside it", async () => {
    const r = await refine(fix(14.5683, 121.0294), makati, load);
    expect(r.sure).toBe(true);
    expect(placeOf(r.code)?.name ?? read(MAKATI).places.find((p) => p.code === r.code)?.name).toBe("Poblacion");
  });

  it("stays at the city, with the barangays to pick from, on an edge", async () => {
    const manila = { kind: "city" as const, code: MANILA, sure: true as const, others: [] as [] };
    const r = await refine(fix(14.5896, 120.9747), manila, load);
    expect(r.code).toBe(MANILA);
    expect(r.between.length).toBeGreaterThanOrEqual(2);
  });

  it("won't name a barangay from a poor fix, or without its outlines", async () => {
    expect((await refine(fix(14.5683, 121.0294, BARANGAY_LIMIT + 1), makati, load)).code).toBe(MAKATI);
    expect((await refine(fix(14.5683, 121.0294), makati, async () => null)).code).toBe(MAKATI);
  });

  it("takes a region to its province and town", async () => {
    const r = await refine(fix(10.2935, 123.902), { kind: "region", code: "0700000000" }, load);
    const town = (await load("0702200000"))!;
    expect(r.code).toBeDefined();
    expect((town as Area).places.find((p) => p.code === r.code)?.name).toBe("Cebu City");
  });

  it("gives nothing for nowhere", async () => {
    expect((await refine(fix(35, 139), { kind: "abroad" }, load)).code).toBeUndefined();
    expect(pick(fix(NaN, 0), CITY_SHAPES, 1e4, 0)).toBeNull();
  });
});

describe("remembering a barangay", () => {
  it("keeps the names that lead to a chosen barangay, so it can be said offline", async () => {
    const area = await loadArea(MAKATI);
    const bel = area!.places.find((p) => p.name === "Bel-Air")!;
    const learned = learnedChain(bel.code);
    expect(learned.map((p) => p.code)).toEqual([bel.code]);
    expect(cleanPrefs({ place: bel.code, learned })).toEqual({ place: bel.code, learned });
    // a stored barangay with nothing to say it by is dropped
    expect(cleanPrefs({ place: "1399999999" })).toEqual({});
    expect(cleanPrefs({ place: bel.code, learned: [{ code: "x" }] })?.place).toBe(bel.code); // learned when the area loaded
  });
});

// --- local lines, on synthetic contacts so the rules hold whatever the data says ---

const BGY = "1380300034"; // a made-up code under Makati, taught below
learn([
  { code: BGY, name: "Testbarangay", short: "Testbarangay", level: "barangay", parent: MAKATI },
  { code: "1380300035", name: "Otherbarangay", short: "Otherbarangay", level: "barangay", parent: MAKATI },
]);
const base = { for: ["local"], checked: "2026-12-14", checkedBy: "assistant", status: "verified", source: "https://example.gov.ph/" } as const;
const C = (id: string, coverage: string, extra: Partial<Contact>): Contact =>
  ({ ...base, id, org: id, service: id, kind: "support", category: "government", line: "office", channels: [{ type: "phone", value: "8888-0000" }], coverage, ...extra }) as Contact;
const synthetic: Contact[] = [
  C("nat-911", PH, { kind: "emergency", category: "command", line: "dispatch", for: ["medical", "danger"] }),
  C("city-rescue", MAKATI, { kind: "emergency", category: "rescue", line: "dispatch", for: ["medical"] }),
  C("city-police-1", MAKATI, { kind: "emergency", category: "police", line: "dispatch", for: ["danger"] }),
  C("city-police-2", MAKATI, { kind: "emergency", category: "police", line: "dispatch", for: ["danger"] }),
  C("city-fire", MAKATI, { kind: "emergency", category: "fire", line: "dispatch", for: ["fire"] }),
  C("bgy-hall", BGY, { category: "barangay" }),
  C("bgy-tanod", BGY, { category: "tanod", line: "hotline", for: ["danger", "local"] }),
  C("other-hall", "1380300035", { category: "barangay" }),
];

describe("local lines", () => {
  const ids = (cs: Contact[]) => cs.map((c) => c.id);

  it("puts the visitor's own barangay and city first, and never another barangay's", () => {
    const key = ids(essentials(BGY, synthetic));
    expect(key).toContain("bgy-hall");
    expect(key).toContain("bgy-tanod");
    expect(key).toContain("city-rescue");
    expect(key).not.toContain("other-hall");
    expect(key.indexOf("city-rescue")).toBeLessThan(key.indexOf("nat-911") === -1 ? Infinity : key.indexOf("nat-911"));
  });

  it("keeps many stations of a kind for their situation, one on the first screen", () => {
    const key = ids(essentials(MAKATI, synthetic));
    expect(key).not.toContain("city-police-1");
    expect(key).toContain("city-fire");
    expect(ids(forSituation("danger", MAKATI, synthetic))).toEqual(expect.arrayContaining(["city-police-1", "city-police-2", "nat-911"]));
  });

  it("orders barangay, city, then country within a tier", () => {
    const danger = ids(order(synthetic.filter((c) => c.kind === "emergency")));
    expect(danger.indexOf("city-police-1")).toBeLessThan(danger.indexOf("nat-911"));
    const support = ids(forSituation("danger", BGY, synthetic)).filter((id) => id.startsWith("bgy") || id === "nat-911");
    expect(support).toEqual(["nat-911", "bgy-tanod"]); // tiers first: the emergency line, then the barangay's help line
  });

  it("falls back to the city's numbers when the barangay has none, and says where they come from", () => {
    const cityOnly = synthetic.filter((c) => c.coverage !== BGY);
    expect(coverageOf(BGY, DATASETS, synthetic)).toEqual({ kind: "local", count: 2, at: BGY });
    expect(coverageOf(BGY, DATASETS, cityOnly)).toMatchObject({ kind: "local", at: MAKATI });
    expect(coverageOf("0702200000", DATASETS, synthetic)).toMatchObject({ kind: "none" });
  });

  it("finds a barangay by its own name", () => {
    expect(placesMatching("testbaran")).toContain(BGY);
    expect(placesMatching("brgy testbaran")).toContain(BGY);
    expect(placesMatching("mak")[0]).toBe(MAKATI);
  });
});

describe("the directory's local data", () => {
  it("has every barangay a file names in the PSGC outlines, by the same name and parent", () => {
    for (const d of DATASETS) {
      for (const place of d.places ?? []) {
        const area = read(place.parent!);
        const official = area.places.find((p) => p.code === place.code);
        expect(official, `${d.id}: ${place.code}`).toBeDefined();
        expect(official!.name).toBe(place.name);
        expect(placeOf(place.code)?.level).toBe("barangay");
      }
    }
  });

  it("keeps office numbers out of the emergency tier", () => {
    for (const c of CONTACTS) if (c.kind === "emergency") expect(c.line, c.id).toBe("dispatch");
  });

  it("finds a barangay hall where the visitor is before anyone else's", () => {
    const withHall = CONTACTS.find((c) => c.category === "barangay");
    if (!withHall) return;
    // the page groups results by tier: within the help lines, the visitor's own hall comes first
    const halls = search("barangay hall", withHall.coverage).filter((c) => c.category === "barangay");
    expect(halls[0].coverage).toBe(withHall.coverage);
  });

  it("puts a barangay's own lines on its card, with its city's", () => {
    const hall = CONTACTS.find((c) => c.category === "barangay" && c.kind === "support" && c.channels[0].type === "phone");
    if (!hall) return;
    const lines = localLines(hall.coverage);
    expect(lines.some((l) => l.number === hall.channels[0].value)).toBe(true);
    expect(lines.length).toBeLessThanOrEqual(6);
  });

  it("only knows places it was taught or always knew", () => {
    for (const c of CONTACTS) expect(placeOf(c.coverage) ?? (c.coverage === PH ? true : undefined), c.id).toBeDefined();
    for (const p of PLACES) if (p.code !== PH) expect(isPlace(p), p.code).toBe(true);
  });
});

describe("discovery", () => {
  it("finds phone numbers on a page that the directory doesn't have, with what precedes them", () => {
    const html = `<table><tr><td>Rescue Hotline</td><td>(02) 8790-2300</td></tr><tr><td>Barangay Hall</td><td>8-643-0000 loc 12</td></tr><tr><td>Mobile</td><td>0917 899 8727</td></tr><tr><td>Zip</td><td>1200</td><td>2026-12-14</td></tr></table>`;
    const found = candidates(html, new Set(["9178998727"]));
    expect(found.map((f) => f.written.replace(/\s/g, ""))).toEqual(["(02)8790-2300", "8-643-0000"]);
    expect(found[0].context).toContain("Rescue Hotline");
  });

  it("leaves dates, years and bare digits alone", () => {
    expect(candidates("<p>Since 1975, call us. Ref 20202025, ZIP 1630, 14-12-2026</p>")).toEqual([]);
  });

  it("only offers numbers labelled as help, not every office in a directory", () => {
    const html = `<tr><td>Accounting</td><td>8478-1099</td></tr><tr><td>Assessors</td><td>8511-0779</td></tr><tr><td>8874-6177</td><td>Bureau of Fire Protection</td></tr>`;
    expect(candidates(html).map((f) => f.written)).toEqual(["8874-6177"]);
  });
});
