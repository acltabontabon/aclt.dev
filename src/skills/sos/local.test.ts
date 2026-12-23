import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { candidates, significant } from "../../../scripts/check-sos-sources.mjs";
import { hasArea, loadArea, placesIn, type Area } from "./places/areas";
import { BARANGAY_LIMIT, inside, locate, pick, refine, type Outlines } from "./places/locate";
import { chain, describe as said, isPlace, label, learn, lguOf, NCR, PH, PLACES, placeOf } from "./places/places";
import { CITY_SHAPES, REGION_SHAPES } from "./places/shapes";
import { sameNumber } from "./dial";
import { localLines } from "./pocket";
import { CONTACTS, coverageOf, DATASETS, dispatches, essentials, forSituation, order } from "./registry/registry";
import { placesMatching, search } from "./registry/search";
import type { Contact } from "./registry/types";
import { cleanPrefs, learnedChain, outranks, type PlaceState } from "./usePlace";

/*
 * Barangays, provinces and towns: the outlines in places/areas, the places
 * they teach, and how local lines are put in front of the right visitor.
 */

const AREAS = path.join(__dirname, "places/areas");
const read = (code: string): Area => JSON.parse(fs.readFileSync(path.join(AREAS, `${code}.json`), "utf8"));
const ATLAS: Area[] = fs.readdirSync(AREAS).map((f) => read(f.slice(0, 10)));
const atlas = async (): Promise<Outlines[] | null> => ATLAS;
/** The place a code stands for, by its name in the outlines. */
const named = (code: string | undefined) => ATLAS.flatMap((a) => a.places).find((p) => p.code === code)?.name ?? placeOf(code)?.short;
const TAGUIG = "1381500000";
/** The city a barangay is in, or the city itself. */
const cityOf = (code: string | undefined) => ATLAS.find((a) => a.level === "barangay" && a.places.some((p) => p.code === code))?.of ?? code;
/** A position, all the way through: the coarse outlines first, then the finer ones, as the page does. */
const find = (lat: number, lon: number, accuracy = 15) => refine(fix(lat, lon, accuracy), locate(fix(lat, lon, accuracy), CITY_SHAPES, REGION_SHAPES), atlas);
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
    const r = await refine(fix(14.5683, 121.0294), makati, atlas);
    expect(r.sure).toBe(true);
    expect(named(r.code)).toBe("Poblacion");
  });

  it("puts Bonifacio Global City and the EMBO barangays in Taguig, not in the Makati of older maps", async () => {
    // High Street, Pitogo, and the Venice mall
    for (const [lat, lon] of [
      [14.5508, 121.0513],
      [14.5585, 121.0518],
      [14.5349, 121.051],
    ]) {
      const coarse = locate(fix(lat, lon), CITY_SHAPES, REGION_SHAPES);
      if (coarse.kind === "city" && coarse.sure) expect(coarse.code).toBe(TAGUIG);
      const r = await find(lat, lon);
      expect(cityOf(r.code), named(r.code)).toBe(TAGUIG);
      expect(r.others).toEqual([]);
      // an old outline saying Makati for certain changes nothing
      expect(cityOf((await refine(fix(lat, lon), makati, atlas)).code)).toBe(TAGUIG);
    }
  });

  it("knows the well-known places of Metro Manila, reclaimed land included", async () => {
    for (const [name, lat, lon, city] of [
      ["Mall of Asia", 14.535, 120.9822, "1381100000"],
      ["Solaire", 14.5236, 120.9807, "1381000000"],
      ["Ayala Triangle", 14.557, 121.023, MAKATI],
      ["Rizal Park", 14.5826, 120.9787, MANILA],
      ["UP Diliman", 14.6537, 121.0687, "1381300000"],
      ["Alabang", 14.4193, 121.044, "1380800000"],
    ] as const) {
      const r = await find(lat, lon);
      expect(cityOf(r.code), name).toBe(city);
      expect(r.others, name).toEqual([]);
    }
  });

  it("agrees with the barangays wherever it is sure of a city, all over Metro Manila", () => {
    const barangays = ATLAS.filter((a) => a.level === "barangay");
    let checked = 0;
    for (let lat = 14.36; lat < 14.78; lat += 0.006)
      for (let lon = 120.92; lon < 121.13; lon += 0.006) {
        const l = locate(fix(lat, lon), CITY_SHAPES, REGION_SHAPES);
        if (l.kind !== "city" || !l.sure) continue;
        const home = barangays.find((a) => a.places.some((p) => inside(p, a.scale, lon, lat)));
        if (!home) continue;
        checked++;
        expect(l.code, `${lat}, ${lon}`).toBe(home.of);
      }
    expect(checked).toBeGreaterThan(400);
  });

  it("never puts a neighbouring province's town in Metro Manila", async () => {
    // Obando's town hall, 200 m from Valenzuela: its own outline is too rough to reach it, so the province is what's said
    const obando = await find(14.7107, 120.9365);
    expect(named(obando.code)).toBe("Bulacan");
    expect(obando.sure).toBe(false);
    expect(obando.others.map(named)).toContain("Obando");
  });

  it("offers both sides where Metro Manila ends, and is only sure away from its edge", async () => {
    // Valenzuela's northern end, a few steps from Meycauayan
    const spots = ATLAS.find((a) => a.of === "1381600000")!.places.flatMap((p) => p.rings.flatMap((ring) => Array.from({ length: ring.length / 2 }, (_, i) => [ring[i * 2 + 1] / 1e5, ring[i * 2] / 1e5])));
    const [lat, lon] = spots.sort((a, b) => b[0] - a[0])[0];
    const r = await find(lat, lon);
    expect(r.sure).toBe(false);
    expect([r.code, ...r.others].map(named)).toContain("Valenzuela");
    expect(r.others.length).toBeGreaterThan(0);
  });

  it("trusts a town's outline over a rough province's, and says when another town is close", async () => {
    // Banaue is in Ifugao, though the outline of Mountain Province reaches over it
    const banaue = await find(16.9133, 121.0577);
    expect(named(banaue.code)).toBe("Banaue");
    for (const other of banaue.others) expect(other).not.toBe(banaue.code);
    expect(banaue.sure).toBe(banaue.others.length === 0);
  });

  it("knows the Kalayaan islands are the Philippines", async () => {
    expect(locate(fix(11.0533, 114.2842), CITY_SHAPES, REGION_SHAPES).kind).not.toBe("abroad");
    // and that Kota Kinabalu's neighbour across the border isn't placed in a Philippine town
    expect((await find(5.9804, 116.0735)).code).toBeUndefined();
  });

  it("stays at the city, with the barangays to pick from, on an edge", async () => {
    const manila = { kind: "city" as const, code: MANILA, sure: true as const, others: [] as [] };
    const r = await refine(fix(14.5896, 120.9747), manila, atlas);
    expect(r.code).toBe(MANILA);
    expect(r.between.length).toBeGreaterThanOrEqual(2);
  });

  it("won't name a barangay from a poor fix, or without its outlines", async () => {
    expect((await refine(fix(14.5683, 121.0294, BARANGAY_LIMIT + 1), makati, atlas)).code).toBe(MAKATI);
    expect((await refine(fix(14.5683, 121.0294), makati, async () => null)).code).toBe(MAKATI);
  });

  it("takes a region to its province and town", async () => {
    const r = await refine(fix(10.2935, 123.902), { kind: "region", code: "0700000000" }, atlas);
    expect(named(r.code)).toBe("Cebu City");
  });

  it("gives nothing for nowhere", async () => {
    expect((await refine(fix(35, 139), { kind: "abroad" }, atlas)).code).toBeUndefined();
    expect(pick(fix(NaN, 0), CITY_SHAPES, 1e4, 0)).toBeNull();
  });
});

describe("keeping the place on the page", () => {
  const at = (source: PlaceState["source"], code?: string): PlaceState => ({ code, source, others: [], between: [] });
  it("gives up a chosen city only for a better answer", () => {
    const chosen = at("chosen", MAKATI);
    // a position that couldn't be placed, a rough one, or only the region the city is in: the city stays
    expect(outranks(at("default"), chosen, false)).toBe(false);
    expect(outranks(at("approximate", "1381500000"), chosen, true)).toBe(false);
    expect(outranks(at("approximate", NCR), chosen, false)).toBe(false);
    // the city their barangay is in says nothing new, unless they are between two other barangays of it
    const poblacion = read(MAKATI).places.find((p) => p.name === "Poblacion")!.code;
    learn(placesIn(read(MAKATI)).filter(isPlace));
    expect(outranks(at("detected", MAKATI), at("chosen", poblacion), false)).toBe(false);
    expect(outranks({ ...at("detected", MAKATI), between: [poblacion, "1380300001"] }, at("chosen", poblacion), false)).toBe(false);
    expect(outranks({ ...at("detected", MAKATI), between: ["1380300001", "1380300002"] }, at("chosen", poblacion), false)).toBe(true);
    // somewhere else, or something finer: that's where they are
    expect(outranks(at("detected", "1381500000"), chosen, false)).toBe(true);
    expect(outranks(at("approximate", "0700000000"), at("remembered", MAKATI), false)).toBe(true);
    // nothing was chosen, or the page had worked it out itself
    expect(outranks(at("default"), at("default"), false)).toBe(true);
    expect(outranks(at("approximate", NCR), at("detected", MAKATI), false)).toBe(true);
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

describe("a city that only lists its offices", () => {
  const offices = synthetic.map((c) => (c.coverage === MAKATI ? { ...c, kind: "support" as const, line: "office" as const } : c));
  it("puts its responders' offices with the key numbers, as the office lines they are", () => {
    expect(dispatches(MAKATI, offices)).toBe(false);
    expect(dispatches(MAKATI, synthetic)).toBe(true);
    const key = essentials(MAKATI, offices);
    expect(key.map((c) => c.id)).toEqual(expect.arrayContaining(["city-rescue", "city-fire"]));
    for (const c of key) if (c.coverage === MAKATI) expect([c.kind, c.line]).toEqual(["support", "office"]);
  });
  it("is said of Las Piñas, Muntinlupa and Navotas, and each still has something of its own to show", () => {
    for (const city of ["1380200000", "1380800000", "1380900000"]) {
      expect(dispatches(city), city).toBe(false);
      expect(essentials(city).some((c) => c.coverage === city), city).toBe(true);
    }
    expect(dispatches("1381300000")).toBe(true);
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
    const halls = search("barangay hall", withHall.coverage).here.filter((c) => c.category === "barangay");
    expect(halls[0].coverage).toBe(withHall.coverage);
  });

  it("puts a barangay's own lines on its card, with its city's", () => {
    const hall = CONTACTS.find((c) => c.category === "barangay" && c.kind === "support" && c.channels[0].type === "phone");
    if (!hall) return;
    const lines = localLines(hall.coverage);
    expect(lines.some((l) => sameNumber(l.number, hall.channels[0].value))).toBe(true);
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

  it("knows a number written with its area code from the same one without it", () => {
    const html = `<p>TAGUIG BFP: 8837-0740</p><p>Rescue: (02) 8988-4242</p><p>Fire sub-station: 8292-7339</p>`;
    const listed = new Set([significant("(02) 8837 0740"), significant("8988-4242")]);
    expect(candidates(html, listed).map((f) => f.written)).toEqual(["8292-7339"]);
  });

  it("leaves dates, years and bare digits alone", () => {
    expect(candidates("<p>Since 1975, call us. Ref 20202025, ZIP 1630, 14-12-2026</p>")).toEqual([]);
  });

  it("only offers numbers labelled as help, not every office in a directory", () => {
    const html = `<tr><td>Accounting</td><td>8478-1099</td></tr><tr><td>Assessors</td><td>8511-0779</td></tr><tr><td>8874-6177</td><td>Bureau of Fire Protection</td></tr>`;
    expect(candidates(html).map((f) => f.written)).toEqual(["8874-6177"]);
  });
});
