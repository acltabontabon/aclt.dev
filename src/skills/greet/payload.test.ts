import { afterEach, describe, expect, it, vi } from "vitest";
import { ARTS, cleanText, decode, encode, looksLikeGreeting, validate, type Greeting } from "./payload";
import { EN } from "./corpus/en";
import { generate } from "./generate";
import { GALLERY_IDS } from "./art/gallery/ids";
import { deflateRawSync } from "node:zlib";

const sample: Greeting = {
  v: 1,
  o: "birthday",
  c: "",
  to: "Juan",
  from: "Cris",
  h: "VERSION RELEASE SUCCESSFUL",
  b: "Another year older.\nStill no documentation.\n\nHappy birthday!",
  m: "Maligayang kaarawan, pare! Salamat sa lahat. Ingat lagi — ñ, é, 日本, 🍜.",
  l: "taglish",
  p: "witty",
  a: "cake",
  d: "2027-03-14",
  s: 123456789,
};

describe("greeting links", () => {
  it("round-trips exactly, Unicode included", async () => {
    const fragment = await encode(sample);
    expect(fragment).toMatch(/^3z?\.[A-Za-z0-9_-]+$/);
    expect(looksLikeGreeting(`#${fragment}`)).toBe(true);
    const result = await decode(`#${fragment}`);
    expect(result).toEqual({ ok: true, greeting: sample });
  });

  it("carries every design, the gallery's included, and the first eleven keep their places", async () => {
    for (const art of ["cake", "tide", ...GALLERY_IDS] as const) {
      const result = await decode(await encode({ ...sample, a: art }));
      expect(result.ok && result.greeting.a).toBe(art);
    }
    // links made before the gallery say "design 10" for the moon tide: it must still mean that
    expect(ARTS.slice(0, 11)).toEqual(["cake", "tree", "fireworks", "flowers", "hearts", "gift", "trophy", "sky", "orbit", "lanterns", "tide"]);
  });

  it("still opens version 2 links, sentences by number", async () => {
    const v2 = [2, 0, 0, 1, 0, 42, "Maya", 0, [["Dear ", 6], "", "See you soon."], "Cris"];
    const result = await decode(`2.${Buffer.from(JSON.stringify(v2)).toString("base64url")}`);
    expect(result).toMatchObject({ ok: true, greeting: { o: "birthday", p: "witty", to: "Maya", from: "Cris", s: 42, h: "HAPPY BIRTHDAY", b: "Dear Happy birthday, Maya!\n\nSee you soon." } });
  });

  it("refuses version 3 bytes that are cut short, run on, or point nowhere", async () => {
    const good = await encode(sample);
    const bytes = Buffer.from(good.replace(/^3z?\./, ""), "base64url");
    if (good.startsWith("3.")) {
      expect(await decode(`3.${Buffer.from(bytes.subarray(0, bytes.length - 1)).toString("base64url")}`)).toEqual({ ok: false, error: "malformed" });
      expect(await decode(`3.${Buffer.concat([bytes, Buffer.from([0])]).toString("base64url")}`)).toEqual({ ok: false, error: "malformed" });
    }
    expect(await decode(`3.${Buffer.from([0xff, 0xff, 0xff, 0xff, 0xff, 0xff]).toString("base64url")}`)).toMatchObject({ ok: false });
    // a sentence number past the table's end
    expect(await decode(`3.${Buffer.from([0, 0, 1, 0, 1, 4, 77, 97, 121, 97, 1, 0xfe, 0xff, 0x7f, 0, 0]).toString("base64url")}`)).toMatchObject({ ok: false });
  });

  it("still opens uncompressed links", async () => {
    const plain = `1.${Buffer.from(JSON.stringify(sample)).toString("base64url")}`;
    expect(await decode(plain)).toEqual({ ok: true, greeting: sample });
  });

  it("refuses other versions, junk and oversized fragments", async () => {
    expect(await decode("")).toEqual({ ok: false, error: "empty" });
    expect(await decode("4.abc")).toEqual({ ok: false, error: "version" });
    expect(await decode("1.***")).toEqual({ ok: false, error: "malformed" });
    expect(await decode("1z.AAAA")).toEqual({ ok: false, error: "malformed" });
    expect(await decode(`1.${"A".repeat(7000)}`)).toEqual({ ok: false, error: "too-large" });
    expect(await decode(`1.${Buffer.from("not json").toString("base64url")}`)).toEqual({ ok: false, error: "malformed" });
  });

  it("refuses a decompression bomb", async () => {
    const big = new TextEncoder().encode(JSON.stringify({ ...sample, b: "x".repeat(200_000) }));
    const stream = new Blob([big]).stream().pipeThrough(new CompressionStream("deflate-raw"));
    const packed = Buffer.from(await new Response(stream).arrayBuffer()).toString("base64url");
    expect(packed.length).toBeLessThan(6000);
    expect(await decode(`1z.${packed}`)).toEqual({ ok: false, error: "too-large" });
  });

  it("validates every field strictly", () => {
    expect(validate({ ...sample })).toEqual(sample);
    expect(validate({ ...sample, extra: "<script>" })).toBeNull();
    expect(validate({ ...sample, v: 2 })).toBeNull();
    expect(validate({ ...sample, a: "https://evil.example/art.png" })).toBeNull();
    expect(validate({ ...sample, o: "funeral" })).toBeNull();
    expect(validate({ ...sample, p: "javascript" })).toBeNull();
    expect(validate({ ...sample, s: -1 })).toBeNull();
    expect(validate({ ...sample, s: 1.5 })).toBeNull();
    expect(validate({ ...sample, d: "tomorrow" })).toBeNull();
    expect(validate({ ...sample, d: "2027-02-31" })).toBeNull();
    expect(validate({ ...sample, d: "2027-02-29" })).toBeNull();
    expect(validate({ ...sample, d: "2028-02-29" })?.d).toBe("2028-02-29");
    expect(validate({ ...sample, to: "" })).toBeNull();
    expect(validate({ ...sample, to: 42 })).toBeNull();
    expect(validate({ ...sample, from: false })).toBeNull();
    expect(validate({ ...sample, d: [] })).toBeNull();
    expect(validate({ ...sample, b: "x".repeat(2000) })).toBeNull();
    expect(validate([sample])).toBeNull();
    expect(validate(null)).toBeNull();
  });

  it("keeps markup as plain text", () => {
    const greeting = validate({ ...sample, m: '<img src=x onerror="alert(1)">' });
    expect(greeting?.m).toBe('<img src=x onerror="alert(1)">');
  });

  it("strips invisible control and direction-override characters", () => {
    expect(cleanText("Ju‮an\u0007", 60, false)).toBe("Juan");
    expect(cleanText("a\r\n\n\n\nb", 100, true)).toBe("a\n\nb");
    expect(cleanText("line\nbreak", 100, false)).toBe("line break");
    expect([...cleanText("🍜".repeat(100), 10, false)]).toHaveLength(10);
  });
});

describe("short links (version 2)", () => {
  const composed = (occasion: Greeting["o"], tone: Greeting["p"], seed: number, m = ""): Greeting => {
    const c = generate(EN, { occasion, custom: "", to: "Maya", tone, relation: "friend", seed });
    return { v: 1, o: occasion, c: "", to: "Maya", from: "Cris", h: c.headline, b: c.body, m, l: "en", p: tone, a: "cake", d: "", s: seed };
  };

  it("reproduces generated wording exactly, for every personality", async () => {
    for (const tone of ["wholesome", "witty", "unhinged", "spicy", "sincere"] as const) {
      for (const occasion of ["birthday", "christmas", "thank-you", "custom"] as const) {
        const greeting = composed(occasion, tone, 4242);
        expect(await decode(await encode(greeting))).toEqual({ ok: true, greeting });
      }
    }
  });

  it("uses names literally and preserves them across a share link", async () => {
    const to = "Maya $& {what}";
    const { headline, body } = generate(EN, { occasion: "birthday", custom: "", to, tone: "witty", relation: "friend", seed: 4242 });
    expect(body).toContain(to);
    const greeting = { ...sample, to, h: headline, b: body };
    expect(await decode(await encode(greeting))).toEqual({ ok: true, greeting });
  });

  it("keeps edits and the personal message, character for character", async () => {
    const edited = { ...composed("birthday", "witty", 7), b: `${composed("birthday", "witty", 7).b}\nOne more line, mine. 🍜`, m: "Para sa'yo." };
    expect(await decode(await encode(edited))).toEqual({ ok: true, greeting: edited });
  });

  it("is several times shorter than spelling the wording out", async () => {
    const greeting = composed("birthday", "spicy", 99);
    const v1 = `1z.${deflateRawSync(Buffer.from(JSON.stringify(greeting))).toString("base64url")}`;
    const v2 = await encode(greeting);
    expect(v2.length * 2.5).toBeLessThan(v1.length);
    expect(v2.length).toBeLessThan(120);
  });

  it("still opens version 1 links made before", async () => {
    const greeting = composed("christmas", "unhinged", 3);
    const v1 = `1z.${deflateRawSync(Buffer.from(JSON.stringify(greeting))).toString("base64url")}`;
    expect(await decode(v1)).toEqual({ ok: true, greeting });
  });

  it("opens whatever it seals: many short lines, or a line made of many sentences", async () => {
    const base = composed("birthday", "witty", 5);
    const bodies = ["x\n".repeat(80).trim(), "HAPPY BIRTHDAY ".repeat(40).trim(), Array.from({ length: 440 }, (_, i) => String(i % 10)).join("\n")];
    for (const b of bodies) {
      const greeting = validate({ ...base, b });
      expect(greeting).not.toBeNull();
      expect(await decode(await encode(greeting!))).toEqual({ ok: true, greeting });
    }
  });

  it("refuses sentence numbers that don't exist, and wrong shapes", async () => {
    const link = (value: unknown) => `2.${Buffer.from(JSON.stringify(value)).toString("base64url")}`;
    expect(await decode(link([2, 0, 0, 1, 0, 5, "Maya", 999999, [""]]))).toEqual({ ok: false, error: "invalid" });
    expect(await decode(link([2, 99, 0, 1, 0, 5, "Maya", "Hi", [""]]))).toEqual({ ok: false, error: "invalid" });
    expect(await decode(link([2, 0, 0, 1, 0, 5, "Maya", "Hi", [[1.5]]]))).toEqual({ ok: false, error: "invalid" });
    expect(await decode(link([2, 0, 0, 1, 0, 5, "x".repeat(64), 0, [6]]))).toEqual({ ok: false, error: "invalid" });
    expect(await decode(link([2, 0, 0, 1, 0, 5, "Maya", 0, [Array(400).fill(6)]]))).toEqual({ ok: false, error: "invalid" });
    expect(await decode(link({ v: 2 }))).toEqual({ ok: false, error: "invalid" });
  });
});

describe("sealing without a connection", () => {
  afterEach(() => {
    vi.doUnmock("./phrases/003.ts");
    vi.resetModules();
  });

  it("spells everything out when the sentence table never came", async () => {
    vi.resetModules();
    vi.doMock("./phrases/003.ts", () => {
      throw new Error("offline");
    });
    const offline = await import("./payload");
    await expect(offline.loadPhrases()).rejects.toThrow();
    const generated = generate(EN, { occasion: "birthday", custom: "", to: "Juan", tone: "witty", relation: "friend", seed: 7, length: "letter" });
    const greeting = { ...sample, h: generated.headline, b: generated.body };
    const fragment = await offline.encode(greeting);
    expect(fragment.length).toBeLessThan(6000);
    // whoever opens it, with a connection, reads the same thing
    expect(await decode(fragment)).toEqual({ ok: true, greeting });
  });
});
