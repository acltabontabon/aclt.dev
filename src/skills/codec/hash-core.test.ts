import { describe, expect, it } from "vitest";
import { digestAll, findMatch, formatBytes, hex, sri } from "./hash-core";

describe("hash", () => {
  it("matches the FIPS 180 test vectors for 'abc'", async () => {
    const d = await digestAll(new TextEncoder().encode("abc"));
    expect(hex(d["SHA-256"])).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    expect(hex(d["SHA-1"])).toBe("a9993e364706816aba3e25717850c26c9cd0d89d");
    expect(hex(d["SHA-384"])).toBe("cb00753f45a35e8bb5a03d699ac65007272c32ab0eded1631a8b605a43ff5bed8086072ba1e7cc2358baeca134c825a7");
    expect(hex(d["SHA-512"]).slice(0, 32)).toBe("ddaf35a193617abacc417349ae204131");
  });

  it("hashes the empty string too", async () => {
    const d = await digestAll(new Uint8Array(0));
    expect(hex(d["SHA-256"])).toBe("e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
  });

  it("recognises an expected hash in hex, base64 or SRI form", async () => {
    const d = await digestAll(new TextEncoder().encode("abc"));
    expect(findMatch("BA7816BF8F01CFEA414140DE5DAE2223B00361A396177A9CB410FF61F20015AD", d)).toEqual({ algorithm: "SHA-256", as: "hex" });
    expect(findMatch(sri("SHA-384", d["SHA-384"])!, d)).toEqual({ algorithm: "SHA-384", as: "sri" });
    expect(findMatch("qZk+NkcGgWq6PiVxeFDCbJzQ2J0=", d)).toEqual({ algorithm: "SHA-1", as: "base64" });
    expect(findMatch("nope", d)).toBeNull();
    expect(sri("SHA-1", d["SHA-1"])).toBeNull();
    expect(formatBytes(1536)).toBe("1.5 KB");
  });
});
