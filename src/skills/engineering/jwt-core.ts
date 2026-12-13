/**
 * Reads a JWT's header and claims. That's all it does: the signature is
 * never checked, so nothing here says a token is genuine or valid.
 */
import { decode, utf8 } from "./base64-core";

export type Json = null | boolean | number | string | Json[] | { [key: string]: Json };
export type JsonObject = { [key: string]: Json };

export interface PartError {
  part: "header" | "payload" | "signature" | "token";
  message: string;
}

export interface DecodedJwt {
  header: JsonObject;
  /** Parsed claims, or null when the payload isn't a JSON object. */
  payload: JsonObject | null;
  /** The payload as text when it isn't JSON (or isn't text at all). */
  payloadText?: string;
  /** Signature length in bytes, 0 for an unsecured token. */
  signatureBytes: number;
  /** Five segments: an encrypted JWE whose payload can't be read without the key. */
  encrypted: boolean;
  /** Something before the token that was removed ("Bearer "). */
  stripped?: string;
  errors: PartError[];
}

export type JwtResult = { ok: true; jwt: DecodedJwt } | { ok: false; errors: PartError[] };

function decodeJsonPart(segment: string, part: "header" | "payload"): { value?: Json; text?: string; error?: string } {
  if (segment === "") return { error: `The ${part} is empty.` };
  // lenient: some libraries pad, or use the standard alphabet
  const bytes = decode(segment);
  if (!bytes.ok) return { error: `The ${part} isn't Base64URL: ${bytes.error}` };
  const text = utf8(bytes.bytes);
  if (!text.ok) return { error: `The ${part} decodes to bytes that aren't UTF-8 text (first bad byte at ${text.at}).` };
  try {
    return { value: JSON.parse(text.text) as Json, text: text.text };
  } catch (e) {
    return { text: text.text, error: `The ${part} isn't valid JSON: ${(e as Error).message}` };
  }
}

const isObject = (v: Json | undefined): v is JsonObject => typeof v === "object" && v !== null && !Array.isArray(v);

export function decodeJwt(input: string): JwtResult {
  let token = input.trim();
  let stripped: string | undefined;
  const prefix = /^(?:authorization:\s*)?(bearer|jwt)\s+/i.exec(token);
  if (prefix) {
    stripped = prefix[0].trim();
    token = token.slice(prefix[0].length).trim();
  }
  token = token.replace(/^["']|["']$/g, "");
  if (token === "") return { ok: false, errors: [{ part: "token", message: "Nothing to decode." }] };
  if (/\s/.test(token)) token = token.replace(/\s+/g, "");
  const parts = token.split(".");
  if (parts.length !== 3 && parts.length !== 5) {
    return {
      ok: false,
      errors: [{ part: "token", message: `A JWT has three parts separated by dots (five if encrypted). This has ${parts.length}.` }],
    };
  }
  const errors: PartError[] = [];
  const header = decodeJsonPart(parts[0], "header");
  if (header.error) errors.push({ part: "header", message: header.error });
  else if (!isObject(header.value)) errors.push({ part: "header", message: "The header is JSON, but not an object." });
  if (errors.length > 0 || !isObject(header.value)) return { ok: false, errors };

  if (parts.length === 5) {
    return { ok: true, jwt: { header: header.value, payload: null, signatureBytes: 0, encrypted: true, stripped, errors } };
  }

  let payload: JsonObject | null = null;
  let payloadText: string | undefined;
  const p = decodeJsonPart(parts[1], "payload");
  if (p.error) {
    errors.push({ part: "payload", message: p.error });
    payloadText = p.text;
  } else if (isObject(p.value)) payload = p.value;
  else {
    errors.push({ part: "payload", message: "The payload is JSON, but not an object, so it has no claims." });
    payloadText = p.text;
  }

  let signatureBytes = 0;
  if (parts[2] !== "") {
    const sig = decode(parts[2]);
    if (sig.ok) signatureBytes = sig.bytes.length;
    else errors.push({ part: "signature", message: `The signature isn't Base64URL: ${sig.error}` });
  }
  return { ok: true, jwt: { header: header.value, payload, payloadText, signatureBytes, encrypted: false, stripped, errors } };
}

/* ───────── what the claims say ───────── */

export const CLAIMS: Record<string, string> = {
  iss: "Issuer: who created and signed it",
  sub: "Subject: who it is about, usually a user id",
  aud: "Audience: who it is meant for",
  exp: "Expires at",
  nbf: "Not valid before",
  iat: "Issued at",
  jti: "Token id, for revocation or replay checks",
  azp: "Authorized party: the client it was issued to",
  scope: "Scopes granted",
  scp: "Scopes granted",
  nonce: "Nonce from the login request (OpenID Connect)",
  auth_time: "When the user actually authenticated",
  sid: "Session id",
  client_id: "Client the token was issued to",
  roles: "Roles",
  email: "Email address",
  name: "Name",
};

export const HEADER_FIELDS: Record<string, string> = {
  alg: "Signing algorithm",
  typ: "Type",
  kid: "Key id: which key should verify it",
  cty: "Content type of the payload",
  jku: "URL of a key set",
  jwk: "A key, embedded in the token itself",
  x5u: "URL of an X.509 certificate",
  x5c: "X.509 certificate chain",
  x5t: "Certificate thumbprint",
  enc: "Content encryption algorithm",
  zip: "Compression",
  crit: "Extensions the verifier must understand",
};

export const TIME_CLAIMS = ["exp", "nbf", "iat", "auth_time"] as const;

export type Severity = "error" | "warn" | "info";

export interface Finding {
  severity: Severity;
  message: string;
}

/** A NumericDate claim in milliseconds, or null when it isn't one. */
export function claimTime(value: Json | undefined): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  return value * 1000;
}

/** Facts about the header that matter whatever time it is. */
export function headerFindings(header: JsonObject): Finding[] {
  const out: Finding[] = [];
  const alg = header.alg;
  if (typeof alg !== "string") out.push({ severity: "warn", message: "No alg in the header. A verifier has nothing to go on." });
  else if (alg.toLowerCase() === "none") {
    out.push({
      severity: "error",
      message: 'alg is "none": this token is unsigned. Anyone can write one. A server that accepts it accepts anything.',
    });
  } else if (/^HS/i.test(alg)) {
    out.push({ severity: "info", message: `${alg} uses a shared secret: whoever can verify it can also mint new ones.` });
  }
  for (const key of ["jku", "x5u", "jwk"] as const) {
    if (key in header) out.push({ severity: "warn", message: `The header carries ${key}. A verifier must not trust keys the token brings with it.` });
  }
  return out;
}

/** What the time claims mean at `now`. */
export function timeFindings(payload: JsonObject, now: number): Finding[] {
  const out: Finding[] = [];
  for (const key of TIME_CLAIMS) {
    if (!(key in payload)) continue;
    const v = payload[key];
    if (claimTime(v) === null) out.push({ severity: "warn", message: `${key} should be a number of seconds since 1970. It's ${JSON.stringify(v)}.` });
    else if ((v as number) > 1e11) out.push({ severity: "warn", message: `${key} looks like milliseconds. JWT times are in seconds, so this reads as a date thousands of years away.` });
  }
  const exp = claimTime(payload.exp);
  const nbf = claimTime(payload.nbf);
  const iat = claimTime(payload.iat);
  if (exp !== null && now >= exp) out.push({ severity: "error", message: "Expired. A correct server rejects it." });
  if (nbf !== null && now < nbf) out.push({ severity: "error", message: "Not valid yet (nbf is in the future)." });
  if (iat !== null && iat > now + 60_000) out.push({ severity: "warn", message: "Issued in the future. Either the clocks disagree or someone made it up." });
  if (exp === null && !("exp" in payload)) out.push({ severity: "warn", message: "No exp: it never expires unless the server decides otherwise." });
  if (exp !== null && iat !== null && exp < iat) out.push({ severity: "warn", message: "exp is before iat: it expired before it was issued." });
  return out;
}

/** "valid for 2 more hours"-style status. Not a verdict on the token, only on the clock. */
export function timeStatus(payload: JsonObject | null, now: number): "expired" | "not-yet" | "current" | "no-expiry" | "unknown" {
  if (!payload) return "unknown";
  const exp = claimTime(payload.exp);
  const nbf = claimTime(payload.nbf);
  if (exp !== null && now >= exp) return "expired";
  if (nbf !== null && now < nbf) return "not-yet";
  if (exp === null) return "no-expiry";
  return "current";
}
