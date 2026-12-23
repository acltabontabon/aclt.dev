import { describe, expect, it } from "vitest";
import { numbersOn, published, significant } from "../../../scripts/check-sos-sources.mjs";
import { dialable, digits, sameNumber, smsHref, telHref } from "./dial";
import { accuracyWords, ageWords, compose, locationText, mapLink, messageLines, rebase, saysWhere, written } from "./message";
import { CITY_LIMIT, edgeDistance, inside, locate } from "./places/locate";
import { minimap } from "./places/minimap";
import { chain, describe as said, learn, NCR, PH, PLACES, pickable, placeOf } from "./places/places";
import { CITY_SHAPES, REGION_SHAPES } from "./places/shapes";
import { cardFooter, hasLocalCard, localLines, nationalLines, pocketText } from "./pocket";
import {
  applies,
  byKind,
  CONTACTS,
  contactById,
  coverageOf,
  DATASETS,
  directoryVersion,
  essentials,
  forSituation,
  isStale,
  KIND_ORDER,
  localTo,
  NATIONAL_EMERGENCY_ID,
  numberOf,
  order,
  validate,
} from "./registry/registry";
import { distance, placesMatching, search, situationsMatching } from "./registry/search";
import type { Contact, Dataset } from "./registry/types";
import { SITUATIONS } from "./situations";
import { cleanPrefs } from "./usePlace";

const at = (lat: number, lon: number, accuracy = 20) => locate({ lat, lon, accuracy }, CITY_SHAPES, REGION_SHAPES);
const ids = (cs: Contact[]) => cs.map((c) => c.id);
/** Everything a search finds, where the visitor is and elsewhere. */
const find = (query: string, place?: string) => {
  const { here, elsewhere } = search(query, place);
  return [...here, ...elsewhere];
};

describe("the registry", () => {
  it("meets every rule", () => {
    expect(validate()).toEqual([]);
  });

  it("leads with 911, nationwide, dialled as 911", () => {
    const e = contactById(NATIONAL_EMERGENCY_ID)!;
    expect(e.status).toBe("verified");
    expect(e.coverage).toBe(PH);
    expect(e.kind).toBe("emergency");
    expect(telHref(e.channels.find((c) => c.type === "phone")!.value)).toBe("tel:911");
  });

  it("never shows an unconfirmed entry, and keeps the retired 117 out", () => {
    expect(CONTACTS.some((c) => c.status === "unconfirmed")).toBe(false);
    expect(CONTACTS.flatMap((c) => c.channels).some((ch) => ch.value === "117")).toBe(false);
  });

  it("says who checked every entry", () => {
    for (const c of DATASETS.flatMap((d) => d.contacts)) expect(["person", "assistant"], c.id).toContain(c.checkedBy);
  });

  it("gives every situation a way to get help", () => {
    for (const s of SITUATIONS) expect(forSituation(s.id, undefined).length, s.id).toBeGreaterThan(0);
  });

  it("has every Metro Manila city either covered or looked into", () => {
    for (const city of pickable().filter((p) => p.parent === NCR)) {
      const coverage = coverageOf(city.code);
      expect(coverage.kind === "local" || (coverage.kind === "none" && coverage.surveyed), city.short).toBe(true);
    }
  });

  it("refuses entries that break the rules", () => {
    const bad = {
      id: "x",
      org: "Somewhere",
      service: "",
      kind: "emergency",
      for: ["nothing"],
      channels: [{ type: "web", value: "http://example.com" }],
      coverage: "9999999999",
      source: "http://example.com",
      checked: "2999-01-01",
      checkedBy: "someone",
      status: "conflict",
    } as unknown as Contact;
    const dataset: Dataset = { id: "test", label: "", coverage: PH, updated: "2026-12-14", surveyed: [], gaps: [], contacts: [bad, { ...bad }] };
    const problems = validate([dataset], Date.parse("2026-12-14")).join("\n");
    for (const words of ["duplicate id", "organisation and a service", "unknown situation", "not a known place", "https", "future", "disagree", "needs a phone number", "checkedBy"]) {
      expect(problems).toContain(words);
    }
  });

  it("refuses a date that doesn't exist", () => {
    // Date.parse("2026-02-31") rolls over into March instead of failing
    const real = DATASETS[0].contacts[0];
    const dataset: Dataset = { ...DATASETS[0], updated: "2026-02-30", contacts: [{ ...real, checked: "2026-02-31" }] };
    const problems = validate([dataset], Date.parse("2026-12-14")).join("\n");
    expect(problems).toContain('updated "2026-02-30" is not a date');
    expect(problems).toContain('checked "2026-02-31" is not a date');
  });

  it("keeps each regional file to its own area", () => {
    for (const d of DATASETS.filter((d) => d.coverage !== PH)) {
      for (const c of d.contacts) expect(chain(c.coverage).map((p) => p.code)).toContain(d.coverage);
    }
  });

  it("versions the directory by its content", () => {
    expect(directoryVersion()).toBe(directoryVersion());
    expect(directoryVersion([{ ...DATASETS[0], updated: "2000-01-01" }])).not.toBe(directoryVersion());
  });
});

describe("priority", () => {
  const ncrLine: Contact = { ...contactById(NATIONAL_EMERGENCY_ID)!, id: "ncr-line", coverage: NCR };
  const cityLine: Contact = { ...ncrLine, id: "city-line", coverage: "1380300000" };

  it("applies national lines everywhere and local lines only where they belong", () => {
    expect(applies(contactById(NATIONAL_EMERGENCY_ID)!, "1380300000")).toBe(true);
    expect(applies(cityLine, "1380300000")).toBe(true);
    expect(applies(cityLine, "1381300000")).toBe(false);
    expect(applies(ncrLine, "1381300000")).toBe(true);
    expect(applies(ncrLine, "0700000000")).toBe(false);
  });

  it("puts responders before everything, and the most local first within a tier", () => {
    expect(ids(order([ncrLine, cityLine]))).toEqual(["city-line", "ncr-line"]);
    const mixed = order([contactById("meralco")!, contactById("pagasa")!, contactById("ncmh")!, contactById("prc-143")!]);
    expect(mixed.map((c) => c.kind)).toEqual(["emergency", "crisis", "service", "information"]);
    expect(byKind(mixed).map((g) => g.kind)).toEqual(["emergency", "crisis", "service", "information"]);
  });

  it("never lets a known city put utilities or information among the key numbers", () => {
    for (const place of [undefined, "1381300000", "1380600000", "1380300000"]) {
      for (const c of essentials(place)) expect(["emergency", "crisis"], `${place} ${c.id}`).toContain(c.kind);
    }
    expect(ids(essentials("1381300000"))[0]).toBe("qc-122");
  });

  it("says plainly when a place has no verified numbers of its own", () => {
    const none: Dataset = { id: "t", label: "", coverage: PH, updated: "2026-12-14", surveyed: [], gaps: [], contacts: [] };
    const looked: Dataset = { ...none, surveyed: ["1380300000"] };
    expect(coverageOf("0700000000", [none], [])).toEqual({ kind: "none", surveyed: false });
    expect(coverageOf("1380300000", [looked], [])).toEqual({ kind: "none", surveyed: true });
    expect(coverageOf("1380300000", [none], [cityLine])).toEqual({ kind: "local", count: 1, at: "1380300000" });
    expect(coverageOf(undefined)).toEqual({ kind: "national" });
    expect(localTo(PH)).toEqual([]);
  });
});

describe("search", () => {
  const MAKATI = "1380300000";
  const QC = "1381300000";

  it("understands everyday words, in English and Filipino", () => {
    for (const [word, expected] of [
      ["ambulance", "prc-143"],
      ["sunog", "bfp"],
      ["pulis", "pnp-text"],
      ["baha", "ndrrmc"],
      ["aksidente", "prc-143"],
      ["rescue", NATIONAL_EMERGENCY_ID],
      ["brownout", "meralco"],
      ["nawawala", "pnp-text"],
      ["red cross", "prc-143"],
      ["prc", "prc-143"],
      ["kuryente", "meralco"],
      ["ofw", "owwa-dmw"],
      ["bfp", "bfp"],
      ["coast guard", "pcg"],
      ["embassy", "dfa-atn"],
    ] as const) {
      expect(ids(find(word)), word).toContain(expected);
    }
  });

  it("puts 911 first for anything that sounds like an emergency, however it's put", () => {
    for (const said of ["emergency", "emergency number", "help", "tulong!", "saklolo", "atake sa puso", "hindi makahinga", "Hindi ako makahinga", "di makahinga", "may sunog sa bahay namin", "my father had a stroke", "can't breathe", "baha", "ninakawan ako", "manganganak na", "gas leak", "rescue"]) {
      for (const place of [undefined, MAKATI, QC]) expect(search(said, place).here[0]?.id, `${said} at ${place}`).toBe(NATIONAL_EMERGENCY_ID);
    }
    // and never when it's someone to talk to that they need: the crisis lines lead
    for (const said of ["suicide", "want to die", "gusto ko nang mamatay", "I want to end it all"]) expect(search(said).here[0].kind, said).toBe("crisis");
  });

  it("takes words whole: a flood isn't Bahay Toro, an ER isn't water, Maynila isn't Maynilad", () => {
    expect(ids(find("baha")).filter((id) => /bahay/i.test(id))).toEqual([]);
    expect(placesMatching("baha")).toEqual([]);
    for (const c of find("er", QC).filter((c) => c.id !== NATIONAL_EMERGENCY_ID)) expect(c.for).toContain("medical");
    expect(ids(find("maynila"))).not.toContain("maynilad");
    expect(find("maynila").every((c) => c.coverage !== PH && c.coverage !== NCR)).toBe(true);
    expect(placesMatching("maynila")[0]).toBe("1380600000");
    expect(ids(find("maynilad"))).toEqual(["maynilad"]);
  });

  it("knows a name from a need: the Red Cross, not everything medical", () => {
    for (const c of find("red cross")) expect(c.org).toMatch(/red cross/i);
    expect(ids(find("manila water"))).toEqual(["manila-water"]);
    // an agency nothing is listed under still leads to the right kind of help
    expect(find("slex").length).toBeGreaterThan(0);
    for (const c of find("slex")) expect(c.for).toContain("transport");
  });

  it("finds nothing for a barangay it doesn't know, rather than somebody else's hall", () => {
    expect(find("barangay 9999")).toEqual([]);
    expect(find("brgy nonesuch")).toEqual([]);
  });

  it("looks where the search says, before where the visitor is", () => {
    const qc = search("ambulance quezon city", MAKATI);
    expect(qc.place).toBe(QC);
    expect(qc.here.some((c) => c.coverage === QC)).toBe(true);
    expect(qc.here.some((c) => c.coverage === MAKATI)).toBe(false);
    expect(search("bgc police").place).toBe("1381500000");
  });

  it("keeps other cities' lines apart from the visitor's own", () => {
    const { here, elsewhere } = search("fire station", QC);
    expect(here.length).toBeGreaterThan(0);
    expect(elsewhere.length).toBeGreaterThan(0);
    expect(here.every((c) => applies(c, QC))).toBe(true);
    expect(elsewhere.some((c) => applies(c, QC))).toBe(false);
    // with nowhere chosen, only what works everywhere is certain to help
    expect(search("fire station").here.every((c) => c.coverage === PH)).toBe(true);
  });

  it("forgives a slip of the thumb, but never guesses short words", () => {
    expect(ids(find("ambulanse"))).toContain("prc-143");
    expect(ids(find("earthqauke"))).toContain("phivolcs");
    expect(distance("sunog", "sunog")).toBe(0);
    expect(distance("ambulanse", "ambulansya")).toBe(2);
    expect(find("xyz")).toEqual([]);
  });

  it("finds while it is still being typed", () => {
    expect(ids(find("ambul"))).toContain("prc-143");
    expect(ids(find("sun"))).toContain("bfp");
    expect(ids(find("meral"))).toEqual(["meralco"]);
  });

  it("puts responders first", () => {
    const fire = find("sunog");
    expect(fire[0].id).toBe(NATIONAL_EMERGENCY_ID);
    const here = search("sunog").here;
    const firstNonEmergency = here.findIndex((c) => c.kind !== "emergency");
    if (firstNonEmergency >= 0) expect(here.slice(firstNonEmergency).every((c) => c.kind !== "emergency")).toBe(true);
  });

  it("finds by number however it is spaced, and finds nothing rather than inventing", () => {
    expect(ids(find("911"))).toContain(NATIONAL_EMERGENCY_ID);
    expect(ids(find("(02) 8790-2300"))).toContain("prc-143");
    expect(ids(find("8790 2300"))).toContain("prc-143");
    expect(ids(find("143"))).toEqual(["prc-143"]);
    expect(find("qwertyuiop")).toEqual([]);
    expect(find("   ")).toEqual([]);
    expect(find("PARANAQUE")).toEqual(find("Parañaque"));
  });

  it("offers a place when one is typed", () => {
    expect(placesMatching("makati")).toEqual([MAKATI]);
    expect(placesMatching("quezon")).toContain(QC);
    expect(placesMatching("qc")).toEqual([QC]);
    expect(placesMatching("ambulance makati")).toEqual([MAKATI]);
    expect(placesMatching("ma")).toEqual([]);
  });

  it("points words to situations", () => {
    expect(situationsMatching("flood")).toEqual(["disaster"]);
    expect(situationsMatching("baha")).toEqual(["disaster"]);
    expect(situationsMatching("sunog")).toContain("fire");
    expect(situationsMatching("binugbog")).toContain("violence");
    expect(situationsMatching("zzzz")).toEqual([]);
  });

  it("has no phrase that means nothing once its little words are gone", () => {
    for (const s of SITUATIONS) for (const word of [...s.words, ...s.agencies]) expect(situationsMatching(word), word).toContain(s.id);
  });
});

describe("dialling", () => {
  it("dials short codes as they are and domestic numbers with +63", () => {
    expect(telHref("911")).toBe("tel:911");
    expect(telHref("1-35000")).toBe("tel:135000");
    expect(telHref("(02) 8790-2300")).toBe("tel:+63287902300");
    expect(telHref("0917 899 8727")).toBe("tel:+639178998727");
    expect(telHref("9682507956")).toBe("tel:+639682507956");
    expect(telHref("(+63 2) 8790-2300")).toBe("tel:+63287902300");
    expect(telHref("(632) 8 834-4000")).toBe("tel:+63288344000");
    expect(telHref("(02) 16211")).toBe("tel:0216211");
    expect(telHref("8352-5000")).toBe("tel:+63283525000");
    expect(telHref("call us")).toBeNull();
    expect(digits("(02) 8-911")).toBe("028911");
  });

  it("dials every number in the registry", () => {
    for (const c of CONTACTS) for (const ch of c.channels.filter((ch) => ch.type !== "web")) expect(telHref(ch.value), `${c.id} ${ch.value}`).not.toBeNull();
  });

  it("knows two ways of writing the same number", () => {
    expect(sameNumber("(02) 8790-2300", "+63 2 8790 2300")).toBe(true);
    expect(sameNumber("911", "143")).toBe(false);
  });

  it("writes every number the way any phone can dial it", () => {
    expect(dialable("9682507956")).toBe("0968 250 7956");
    expect(dialable("0917-899-8727")).toBe("0917 899 8727");
    expect(dialable("+63 919 056 0709")).toBe("0919 056 0709");
    for (const same of ["8887-1798", "88871798", "8-887-1798", "(02) 8887 1798", "(632) 8-887-17-98", "+63 2 8887 1798"]) expect(dialable(same)).toBe("(02) 8887-1798");
    expect(dialable("(074) 442-1234")).toBe("(074) 442-1234");
    for (const short of ["911", "143", "1-35000", "(02) 16211", "8-161"]) expect(dialable(short)).toBe(short);
    // for someone abroad
    expect(dialable("(632) 8 834-4000", true)).toBe("+63 2 8834-4000");
    expect(dialable("0917 899 8727", true)).toBe("+63 917 899 8727");
  });

  it("never changes which phone rings, and leaves no mobile without its 0 or landline without its area code", () => {
    for (const c of CONTACTS)
      for (const ch of c.channels.filter((ch) => ch.type !== "web")) {
        const shown = numberOf(c, ch);
        expect(telHref(shown), `${c.id} ${ch.value}`).toBe(telHref(ch.value));
        expect(shown, `${c.id} ${ch.value}`).toMatch(/^(\d[\d-]{2,6}|\(02\) \d{4,5}|\(0\d{1,2}\) \d{3,4}-\d{4}|09\d{2} \d{3} \d{4}|\+63[\d -]+)$/);
      }
  });

  it("puts a message in a text without sending it", () => {
    expect(smsHref("0917 899 8727", "help me")).toBe("sms:+639178998727?&body=help%20me");
  });
});

describe("places", () => {
  it("chains a city up to the country", () => {
    expect(chain("1380300000").map((p) => p.short)).toEqual(["Makati", "Metro Manila", "the Philippines"]);
    expect(chain(undefined).map((p) => p.code)).toEqual([PH]);
    expect(said("1380300000")).toBe("Makati, Metro Manila");
    expect(said(NCR)).toBe("Metro Manila");
  });

  it("has an outline for every Metro Manila local government, and every region", () => {
    const ncr = PLACES.filter((p) => p.parent === NCR).map((p) => p.code).sort();
    expect(CITY_SHAPES.map((s) => s.code).sort()).toEqual(ncr);
    const regions = PLACES.filter((p) => p.level === "region").map((p) => p.code).sort();
    expect(REGION_SHAPES.map((s) => s.code).sort()).toEqual(regions);
  });

  it("has unique codes, each with a known parent", () => {
    const codes = PLACES.map((p) => p.code);
    expect(new Set(codes).size).toBe(codes.length);
    for (const p of PLACES) if (p.parent) expect(placeOf(p.parent), p.code).toBeDefined();
  });

  it("ends a chain that loops back on itself", () => {
    // a saved choice whose places name each other as parents must not hang the page
    const mine = (code: string, parent: string) => ({ code, name: "Loop", short: "Loop", level: "barangay" as const, parent });
    const prefs = cleanPrefs({ place: "9999900001", learned: [mine("9999900001", "9999900002"), mine("9999900002", "9999900001")] });
    expect(prefs?.place).toBe("9999900001");
    learn(prefs!.learned!);
    expect(chain("9999900001").map((p) => p.code)).toEqual(["9999900001", "9999900002"]);
    learn([mine("9999900003", "9999900003")]);
    expect(chain("9999900003").map((p) => p.code)).toEqual(["9999900003"]);
  });

  it("remembers only a known place, never a position", () => {
    expect(cleanPrefs({ place: "1380300000", lat: 14.5, lon: 121 })).toEqual({ place: "1380300000" });
    expect(cleanPrefs({ place: "nowhere" })).toEqual({});
    expect(cleanPrefs("junk")).toBeUndefined();
  });
});

describe("locating", () => {
  it("names a city when the fix is clear of its edges", () => {
    expect(at(14.5572, 121.0233)).toMatchObject({ kind: "city", code: "1380300000", sure: true });
    expect(at(14.651, 121.0493)).toMatchObject({ kind: "city", code: "1381300000", sure: true });
    expect(at(14.5826, 120.9787)).toMatchObject({ kind: "city", code: "1380600000" });
  });

  it("says approximate, with the neighbours, near a boundary", () => {
    const makati = CITY_SHAPES.find((s) => s.code === "1380300000")!;
    const [x, y] = makati.rings[0];
    const result = at(y / 1e4, x / 1e4, 30);
    expect(result.kind).toBe("city");
    if (result.kind === "city") {
      expect(result.sure).toBe(false);
      expect([result.code, ...result.others]).toContain("1380300000");
    }
  });

  it("won't name a city from a poor fix", () => {
    expect(at(14.5572, 121.0233, CITY_LIMIT + 1).kind).not.toBe("city");
  });

  it("names only the region outside Metro Manila", () => {
    expect(at(10.3157, 123.8854)).toEqual({ kind: "region", code: "0700000000" });
    expect(at(7.0731, 125.6128)).toEqual({ kind: "region", code: "1100000000" });
  });

  it("knows the sea from abroad", () => {
    expect(at(12.6, 122.7).kind).toMatch(/country|region/);
    expect(at(35.68, 139.76)).toEqual({ kind: "abroad" });
    expect(at(NaN, 121)).toEqual({ kind: "country" });
  });

  it("measures distance to an edge in metres", () => {
    const makati = CITY_SHAPES.find((s) => s.code === "1380300000")!;
    expect(inside(makati, 1e4, 121.0233, 14.5572)).toBe(true);
    const d = edgeDistance(makati, 1e4, 121.0233, 14.5572);
    expect(d).toBeGreaterThan(200);
    expect(d).toBeLessThan(5000);
  });
});

describe("the map", () => {
  const fix = { lat: 14.5572, lon: 121.0233, accuracy: 400 };

  it("frames the city and the whole accuracy circle", () => {
    const map = minimap(fix, CITY_SHAPES, "1380300000");
    expect(map.outlines.some((o) => o.home && o.code === "1380300000")).toBe(true);
    expect(map.outlines.at(-1)?.home).toBe(true);
    expect(map.x - map.r).toBeGreaterThanOrEqual(0);
    expect(map.x + map.r).toBeLessThanOrEqual(map.width);
    expect(map.y - map.r).toBeGreaterThanOrEqual(0);
    expect(map.y + map.r).toBeLessThanOrEqual(map.height);
  });

  it("never draws the circle smaller than the accuracy", () => {
    const loose = minimap({ ...fix, accuracy: 5000 }, CITY_SHAPES, "1380300000");
    expect((loose.r / loose.width) * loose.span).toBeCloseTo(5000, 0);
    expect(loose.x - loose.r).toBeGreaterThanOrEqual(0);
  });
});

describe("the message", () => {
  const fix = { lat: 14.557201, lon: 121.023345, accuracy: 23, at: Date.UTC(2026, 11, 14, 5, 41) };
  const clock = (ms: number) => new Date(ms).toISOString().slice(11, 16);

  it("says where, with coordinates, accuracy, a map link, and when", () => {
    const text = compose({ fix, area: "Makati, Metro Manila", areaFrom: "detected", landmark: "Ayala Triangle, north gate", happened: "Someone collapsed", clock, now: fix.at + 60_000 });
    expect(text.split("\n")).toEqual([
      "I need help.",
      "I'm at: Ayala Triangle, north gate",
      "My location at 05:41: 14.55720, 121.02335 (within about 25 m)",
      `Map: ${mapLink(fix)}`,
      "Area: Makati, Metro Manila (from my phone's location)",
      "What happened: Someone collapsed",
      "(Message prepared 05:42)",
    ]);
  });

  it("never says it was sent", () => {
    expect(compose({ fix, clock, now: fix.at }).toLowerCase()).not.toContain("sent");
  });

  it("keeps what someone wrote when they add a landmark, or their position is taken again", () => {
    const before = messageLines({ area: "Makati, Metro Manila", fix: { lat: 14.5571, lon: 121.0231, accuracy: 20 } });
    const edited = written(before).replace("I need help.", "My mother collapsed, please come.") + "\nWe have a dog.";
    // a landmark typed after the edit goes in, and nothing they wrote goes missing
    const landmark = messageLines({ area: "Makati, Metro Manila", fix: { lat: 14.5571, lon: 121.0231, accuracy: 20 }, landmark: "Blue gate" });
    const one = rebase(edited, before, landmark);
    expect(one).toContain("My mother collapsed, please come.");
    expect(one).toContain("We have a dog.");
    expect(one.split("\n").filter((l) => l === "I'm at: Blue gate")).toHaveLength(1);
    // a newer position replaces the old one, and only it
    const moved = messageLines({ area: "Makati, Metro Manila", fix: { lat: 14.56, lon: 121.03, accuracy: 10 }, landmark: "Blue gate" });
    const two = rebase(one, landmark, moved);
    expect(two).toContain("14.56000, 121.03000");
    expect(two).not.toContain("14.55710");
    expect(two).toContain("We have a dog.");
    // a line they rewrote themselves stays theirs
    const mine = one.replace("Area: Makati, Metro Manila", "Area: near the mall");
    expect(rebase(mine, landmark, messageLines({ area: "Pasay, Metro Manila", landmark: "Blue gate" }))).toContain("Area: near the mall");
    // and one taken out again leaves
    expect(rebase(one, landmark, before)).not.toContain("Blue gate");
  });

  it("is useful before anything is typed, and works with coordinates alone", () => {
    expect(compose({ fix })).toContain("14.55720, 121.02335");
    expect(compose({ fix, area: "Makati, Metro Manila", areaFrom: "approximate" })).toContain("(approximate)");
    expect(saysWhere({ fix })).toBe(true);
    expect(saysWhere({ happened: "help" })).toBe(false);
    expect(locationText(fix)).toContain("within about 25 m");
  });

  it("says accuracy and age the way a person would", () => {
    expect(accuracyWords(3)).toBe("within about 5 m");
    expect(accuracyWords(1400)).toBe("within about 1.4 km");
    expect(accuracyWords(NaN)).toBe("accuracy unknown");
    expect(ageWords(0, 20_000)).toBe("just now");
    expect(ageWords(0, 3 * 60_000)).toBe("3 min ago");
  });
});

describe("the card", () => {
  it("leads with 911 and holds only responders, crisis and help lines", () => {
    const lines = nationalLines();
    expect(lines[0].number).toBe("911");
    const allowed = new Set(CONTACTS.filter((c) => KIND_ORDER.indexOf(c.kind) <= 2).flatMap((c) => c.channels.map((ch) => numberOf(c, ch))));
    for (const l of lines) expect(allowed.has(l.number), l.label).toBe(true);
  });

  it("adds a place's own side only when it has verified numbers", () => {
    expect(hasLocalCard("1381300000")).toBe(true);
    expect(localLines("1381300000")[0].number).toBe("122");
    expect(hasLocalCard("1381701000")).toBe(false);
    expect(hasLocalCard(undefined)).toBe(false);
  });

  it("says what a city's responders are for in a word, and a hospital by its name", () => {
    const manila = localLines("1380600000").map((l) => l.label);
    expect(manila[0]).toBe("Rescue");
    expect(manila.filter((l) => /medical center|hospital/i.test(l)).length).toBeGreaterThan(0);
    for (const p of pickable()) for (const l of localLines(p.code)) expect(l.label, p.short).not.toMatch(/[(:]|listed/);
  });

  it("never prints the same number twice, or a number nobody can dial", () => {
    for (const p of pickable()) {
      const numbers = localLines(p.code).map((l) => telHref(l.number));
      expect(new Set(numbers).size, p.short).toBe(numbers.length);
      expect(numbers.length, p.short).toBeLessThanOrEqual(6);
      for (const n of numbers) expect(n, p.short).not.toBeNull();
    }
  });

  it("never carries a position, and says when it was read", () => {
    const text = pocketText("1381300000");
    expect(text).toContain("Quezon City, Metro Manila");
    expect(text).toContain(cardFooter());
    expect(text).not.toMatch(/\d+\.\d{4,}/);
    expect(pocketText("1381701000")).toContain("No verified numbers for Pateros");
  });
});

describe("freshness", () => {
  it("calls a check stale after six months, and nothing before the page is live", () => {
    expect(isStale("2026-01-01", Date.parse("2026-12-14"))).toBe(true);
    expect(isStale("2026-12-01", Date.parse("2026-12-14"))).toBe(false);
    expect(isStale("2020-01-01", null)).toBe(false);
  });
});

describe("the source check", () => {
  it("finds a number however the page writes it", () => {
    const page = `<p>Call <b>(02) 8790-2300</b> or 0917&nbsp;899&nbsp;8727 / 1553</p><a href="tel:+639663514518">x</a><p>Hotline 911</p>`;
    const numbers = numbersOn(page);
    expect(published("(02) 8790-2300", numbers)).toBe(true);
    expect(published("+63 2 8790 2300", numbers)).toBe(true);
    expect(published("0917 899 8727", numbers)).toBe(true);
    expect(published("1553", numbers)).toBe(true);
    expect(published("0966 351 4518", numbers)).toBe(true);
    expect(published("911", numbers)).toBe(true);
    expect(published("143", numbers)).toBe(false);
    expect(significant("+63 917 899 8727")).toBe("9178998727");
  });

  it("reads numbers run together, slashed, or written with the area code", () => {
    const page = `<p>Command Center 0917-867-2263 / 7758-5746</p><li>(02) 8640 7006<br/>0929 631 5924</li><div>(+632) 8-283-7415</div><p>Hotline 1626 and 16211</p>`;
    const numbers = numbersOn(page);
    for (const n of ["0917-867-2263", "7758-5746", "(02) 8640 7006", "0929 631 5924", "8-283-7415", "1626"]) expect(published(n, numbers), n).toBe(true);
    expect(published("162", numbers)).toBe(false);
  });

  it("never mistakes a page that loaded for a number that works", () => {
    expect(published("8888", numbersOn("<p>Nothing here</p>"))).toBe(false);
  });
});
