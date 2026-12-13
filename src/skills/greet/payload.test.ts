import { describe, expect, it } from "vitest";
import { cleanText, decode, encode, looksLikeGreeting, validate, type Greeting } from "./payload";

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
    expect(fragment).toMatch(/^1z?\.[A-Za-z0-9_-]+$/);
    expect(looksLikeGreeting(`#${fragment}`)).toBe(true);
    const result = await decode(`#${fragment}`);
    expect(result).toEqual({ ok: true, greeting: sample });
  });

  it("still opens uncompressed links", async () => {
    const plain = `1.${Buffer.from(JSON.stringify(sample)).toString("base64url")}`;
    expect(await decode(plain)).toEqual({ ok: true, greeting: sample });
  });

  it("refuses other versions, junk and oversized fragments", async () => {
    expect(await decode("")).toEqual({ ok: false, error: "empty" });
    expect(await decode("2.abc")).toEqual({ ok: false, error: "version" });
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
    expect(validate({ ...sample, to: "" })).toBeNull();
    expect(validate({ ...sample, to: 42 })).toBeNull();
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
