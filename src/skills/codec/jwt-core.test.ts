import { describe, expect, it } from "vitest";
import { encodeText } from "./base64-core";
import { decodeJwt, headerFindings, timeFindings, timeStatus } from "./jwt-core";

const b64 = (value: unknown) => encodeText(JSON.stringify(value), "url", false);
const make = (header: unknown, payload: unknown, sig = "c2lnbmF0dXJl") => `${b64(header)}.${b64(payload)}.${sig}`;

// the jwt.io example token
const JWT_IO =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c";

describe("jwt", () => {
  it("decodes header and claims and measures the signature", () => {
    const r = decodeJwt(JWT_IO);
    if (!r.ok) throw new Error();
    expect(r.jwt.header).toEqual({ alg: "HS256", typ: "JWT" });
    expect(r.jwt.payload).toEqual({ sub: "1234567890", name: "John Doe", iat: 1516239022 });
    expect(r.jwt.signatureBytes).toBe(32);
    expect(r.jwt.errors).toEqual([]);
  });

  it("strips a Bearer prefix, quotes and line breaks", () => {
    const r = decodeJwt(`Authorization: Bearer "${JWT_IO.slice(0, 40)}\n${JWT_IO.slice(40)}"`);
    expect(r.ok && r.jwt.stripped).toBe("Authorization: Bearer");
    expect(r.ok && r.jwt.payload?.sub).toBe("1234567890");
  });

  it("decodes UTF-8 claims", () => {
    const r = decodeJwt(make({ alg: "RS256" }, { name: "Alvin Cris ☕", sub: "麺" }));
    expect(r.ok && r.jwt.payload).toEqual({ name: "Alvin Cris ☕", sub: "麺" });
  });

  it("says what is wrong with broken tokens, per part", () => {
    expect(decodeJwt("")).toMatchObject({ ok: false });
    expect(decodeJwt("abc.def")).toMatchObject({ ok: false, errors: [{ part: "token", message: expect.stringMatching(/has 2/) }] });
    expect(decodeJwt("!!!.e30.")).toMatchObject({ ok: false, errors: [{ part: "header" }] });
    expect(decodeJwt(`${encodeText("{nope", "url")}.e30.`)).toMatchObject({ ok: false, errors: [{ part: "header", message: expect.stringMatching(/JSON/) }] });
    const badPayload = decodeJwt(`${b64({ alg: "HS256" })}.${encodeText("hello", "url", false)}.`);
    expect(badPayload.ok && badPayload.jwt.errors[0].part).toBe("payload");
    expect(badPayload.ok && badPayload.jwt.payloadText).toBe("hello");
    const arrayPayload = decodeJwt(`${b64({ alg: "HS256" })}.${b64([1, 2])}.`);
    expect(arrayPayload.ok && arrayPayload.jwt.payload).toBeNull();
  });

  it("reads only the header of an encrypted token", () => {
    const r = decodeJwt(`${b64({ alg: "RSA-OAEP", enc: "A256GCM" })}.a.b.c.d`);
    expect(r.ok && r.jwt.encrypted).toBe(true);
    expect(r.ok && r.jwt.payload).toBeNull();
  });

  it("flags alg none, shared secrets and embedded keys", () => {
    expect(headerFindings({ alg: "none" })[0]).toMatchObject({ severity: "error", message: expect.stringMatching(/unsigned/) });
    expect(headerFindings({ alg: "NONE" })[0].severity).toBe("error");
    expect(headerFindings({ alg: "HS256" })[0].severity).toBe("info");
    expect(headerFindings({ alg: "RS256", jku: "https://example.com/keys" })[0].severity).toBe("warn");
    expect(headerFindings({})[0].message).toMatch(/No alg/);
  });

  it("judges the clock, and only the clock", () => {
    const now = Date.UTC(2027, 0, 1) ;
    const s = now / 1000;
    expect(timeStatus({ exp: s - 1 }, now)).toBe("expired");
    expect(timeStatus({ exp: s }, now)).toBe("expired");
    expect(timeStatus({ exp: s + 60, nbf: s + 30 }, now)).toBe("not-yet");
    expect(timeStatus({ exp: s + 60 }, now)).toBe("current");
    expect(timeStatus({}, now)).toBe("no-expiry");
    expect(timeStatus(null, now)).toBe("unknown");
    const messages = (p: Record<string, number | string>) => timeFindings(p, now).map((f) => f.message).join(" | ");
    expect(messages({ exp: s - 10 })).toMatch(/Expired/);
    expect(messages({ iat: s })).toMatch(/No exp/);
    expect(messages({ exp: now })).toMatch(/milliseconds/);
    expect(messages({ exp: "tomorrow" })).toMatch(/seconds since 1970/);
    expect(messages({ exp: s + 10, iat: s + 3600 })).toMatch(/Issued in the future/);
  });
});
