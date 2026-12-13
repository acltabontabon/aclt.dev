import { describe, expect, it } from "vitest";
import { decode, encodeBytes, encodeText, looksLikeBase64, parseBase64Args, toHex, utf8 } from "./base64-core";

const text = (input: string) => {
  const d = decode(input);
  if (!d.ok) throw new Error(d.error);
  const u = utf8(d.bytes);
  if (!u.ok) throw new Error("not utf-8");
  return u.text;
};

describe("base64", () => {
  it("encodes the RFC 4648 test vectors", () => {
    const vectors: [string, string][] = [
      ["", ""],
      ["f", "Zg=="],
      ["fo", "Zm8="],
      ["foo", "Zm9v"],
      ["foob", "Zm9vYg=="],
      ["fooba", "Zm9vYmE="],
      ["foobar", "Zm9vYmFy"],
    ];
    for (const [plain, encoded] of vectors) {
      expect(encodeText(plain)).toBe(encoded);
      expect(text(encoded)).toBe(plain);
    }
  });

  it("matches the platform's btoa for every byte value", () => {
    const bytes = Uint8Array.from({ length: 256 }, (_, i) => i);
    expect(encodeBytes(bytes)).toBe(btoa(String.fromCharCode(...bytes)));
  });

  it("is UTF-8 correct both ways", () => {
    expect(encodeText("kumusta")).toBe("a3VtdXN0YQ==");
    expect(encodeText("café ☕ 麺")).toBe("Y2Fmw6kg4piVIOm6ug==");
    expect(text("Y2Fmw6kg4piVIOm6ug==")).toBe("café ☕ 麺");
    expect(text(encodeText("🍜 noodles"))).toBe("🍜 noodles");
  });

  it("does URL-safe, with or without padding", () => {
    const bytes = Uint8Array.from([0xfb, 0xff, 0xbf]);
    expect(encodeBytes(bytes)).toBe("+/+/");
    expect(encodeBytes(bytes, "url")).toBe("-_-_");
    expect(encodeText("f", "url", false)).toBe("Zg");
    const d = decode("-_-_");
    expect(d.ok && Array.from(d.bytes)).toEqual([0xfb, 0xff, 0xbf]);
    expect(d.ok && d.alphabet).toBe("url");
  });

  it("tolerates missing padding, whitespace and data: prefixes, and says so", () => {
    expect(text("a3VtdXN0YQ")).toBe("kumusta");
    expect(text("a3Vt\r\ndXN0\n YQ==")).toBe("kumusta");
    const d = decode("data:text/plain;base64,a3VtdXN0YQ==");
    expect(d.ok && d.notes.join(" ")).toMatch(/data: URL/);
  });

  it("refuses what isn't Base64, with a position", () => {
    expect(decode("abc!")).toMatchObject({ ok: false, at: 3 });
    expect(decode("ab=c")).toMatchObject({ ok: false, at: 3 });
    expect(decode("abcde")).toMatchObject({ ok: false });
    expect(decode("ab+-")).toMatchObject({ ok: false, error: expect.stringMatching(/mixes/) });
    expect(decode("ab===")).toMatchObject({ ok: false });
    expect(decode("abc==")).toMatchObject({ ok: false });
    expect(decode("====")).toMatchObject({ ok: false });
  });

  it("reports bytes that aren't UTF-8 instead of mangling them", () => {
    const d = decode("/w==");
    if (!d.ok) throw new Error();
    expect(utf8(d.bytes)).toEqual({ ok: false, at: 0 });
    expect(utf8(Uint8Array.from([0x61, 0x62, 0xc3]))).toEqual({ ok: false, at: 2 });
    expect(toHex(Uint8Array.from([0, 15, 255]))).toBe("00 0f ff");
  });

  it("parses the command's arguments", () => {
    expect(parseBase64Args("encode kumusta")).toEqual({ mode: "encode", text: "kumusta", guessed: false });
    expect(parseBase64Args("encode   two  spaces ")).toEqual({ mode: "encode", text: "  two  spaces ", guessed: false });
    expect(parseBase64Args("decode a3VtdXN0YQ==")).toEqual({ mode: "decode", text: "a3VtdXN0YQ==", guessed: false });
    expect(parseBase64Args("a3VtdXN0YQ==")).toMatchObject({ mode: "decode", guessed: true });
    expect(parseBase64Args("hello world")).toMatchObject({ mode: "encode", guessed: true });
    expect(parseBase64Args("noodles")).toMatchObject({ mode: "encode" });
    expect(parseBase64Args("")).toMatchObject({ mode: "encode", text: "" });
    expect(looksLikeBase64("/w==")).toBe(false);
  });
});
