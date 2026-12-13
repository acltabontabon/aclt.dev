import { useMemo, useState } from "react";
import { useBlock } from "@/terminal/context";
import { Cmd, Next, Section } from "@/terminal/present";
import type { SkillViewProps } from "../catalog";
import { useNow } from "../hooks";
import { CopyButton, Flavor, Note, TextField } from "../ui";
import { isoWithOffset, relative, wallUtc } from "./epoch-core";
import {
  claimTime,
  CLAIMS,
  decodeJwt,
  HEADER_FIELDS,
  headerFindings,
  TIME_CLAIMS,
  timeFindings,
  timeStatus,
  type Finding,
  type Json,
  type JsonObject,
} from "./jwt-core";
import k from "../skills.module.css";
import e from "./engineering.module.css";

const FLAVOR = [
  "Inspecting claims. Trust has not been established.",
  "Investigating someone else's interpretation of identity.",
  "It says it's an admin. Many things say that.",
  "Claims noted. Evidence pending.",
  "The token seems confident. That is not the same as correct.",
];

const STATUS: Record<ReturnType<typeof timeStatus>, { tone: "ok" | "warn" | "error"; text: string }> = {
  expired: { tone: "error", text: "expired" },
  "not-yet": { tone: "error", text: "not valid yet" },
  current: { tone: "ok", text: "within its time window" },
  "no-expiry": { tone: "warn", text: "no expiry" },
  unknown: { tone: "warn", text: "no claims to check" },
};

function show(value: Json): string {
  return typeof value === "string" ? value : JSON.stringify(value);
}

function TimeValue({ value, now }: { value: Json; now: number | null }) {
  const ms = claimTime(value);
  if (ms === null || Math.abs(ms) > 8.64e15) return <>{show(value)}</>;
  return (
    <>
      {show(value)}
      <br />
      <span className={k.muted}>
        {isoWithOffset(wallUtc(ms))}
        {now !== null && ` · ${relative(ms, now)}`}
      </span>
    </>
  );
}

function FieldTable({ object, known, now, label }: { object: JsonObject; known: Record<string, string>; now: number | null; label: string }) {
  const keys = Object.keys(object);
  if (keys.length === 0) return <p className={k.muted}>Empty.</p>;
  return (
    <div className={k.scrollX}>
      <table className={e.table} aria-label={label}>
        <thead>
          <tr>
            <th scope="col">field</th>
            <th scope="col">value</th>
            <th scope="col">means</th>
          </tr>
        </thead>
        <tbody>
          {keys.map((key) => (
            <tr key={key}>
              <td className={k.tint}>{key}</td>
              <td>{(TIME_CLAIMS as readonly string[]).includes(key) ? <TimeValue value={object[key]} now={now} /> : show(object[key])}</td>
              <td className={k.muted}>{known[key] ?? "custom"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Findings({ list }: { list: Finding[] }) {
  if (list.length === 0) return null;
  return (
    <>
      {list.map((f) => (
        <Note key={f.message} tone={f.severity === "info" ? "info" : f.severity}>
          {f.message}
        </Note>
      ))}
    </>
  );
}

export default function JwtView({ args }: SkillViewProps) {
  const { depth } = useBlock();
  const now = useNow(1000);
  // never persisted: this lives in component state and nowhere else
  const [token, setToken] = useState(args[0] ?? "");
  const result = useMemo(() => (token.trim() ? decodeJwt(token) : null), [token]);
  const jwt = result?.ok ? result.jwt : null;
  const status = jwt && !jwt.encrypted && now !== null ? timeStatus(jwt.payload, now) : null;

  return (
    <>
      <div>
        <p className={k.banner}>TRUST ISSUES</p>
        <p className={k.muted}>Reads a JSON Web Token's header and claims in your browser. The token isn't sent, logged or stored.</p>
      </div>

      <p className={e.notice} data-tone="error">
        <strong>SIGNATURE NOT VERIFIED.</strong> Decoding is not verifying. Anyone can write a token that decodes exactly like this one; only a
        server holding the right key can tell whether it's genuine. Nothing below means it is trusted or valid.
      </p>

      <TextField label="token" value={token} onChange={setToken} multiline rows={4} placeholder="eyJhbGciOi…" />

      {result && !result.ok && (
        <>
          {result.errors.map((err) => (
            <Note key={err.message} tone="error">
              {err.message}
            </Note>
          ))}
        </>
      )}

      {jwt && (
        <>
          {jwt.stripped && depth >= 1 && <p className={k.muted}>Removed "{jwt.stripped}" from the front.</p>}

          <section aria-label="Summary" className={e.stack}>
            <p>
              <span className={k.muted}>alg </span>
              <span className={k.tint}>{show(jwt.header.alg ?? "(none given)")}</span>
              {jwt.header.typ !== undefined && (
                <>
                  <span className={k.muted}> · typ </span>
                  {show(jwt.header.typ)}
                </>
              )}
              {jwt.header.kid !== undefined && (
                <>
                  <span className={k.muted}> · kid </span>
                  {show(jwt.header.kid)}
                </>
              )}
              {!jwt.encrypted && (
                <>
                  <span className={k.muted}> · signature </span>
                  {jwt.signatureBytes === 0 ? "none" : `${jwt.signatureBytes} bytes, not checked`}
                </>
              )}
            </p>
            {status && (
              <p>
                <span className={k.muted}>clock check: </span>
                <span className={e.badge} data-tone={STATUS[status].tone}>
                  {STATUS[status].text}
                </span>
                {depth >= 1 && <span className={k.muted}> · about time only, not about whether to trust it</span>}
              </p>
            )}
            <Findings list={headerFindings(jwt.header)} />
            {jwt.payload && now !== null && <Findings list={timeFindings(jwt.payload, now)} />}
            {jwt.errors.map((err) => (
              <Note key={err.message} tone="error">
                {err.message}
              </Note>
            ))}
            {jwt.encrypted && (
              <Note>
                Five parts: this is an encrypted token (JWE). Its claims can only be read with the recipient's private key, which is as it should be. Only
                the header is shown.
              </Note>
            )}
          </section>

          <Section label="header" meta={<CopyButton text={JSON.stringify(jwt.header, null, 2)} label="copy JSON" />}>
            {depth >= 1 ? <FieldTable object={jwt.header} known={HEADER_FIELDS} now={now} label="Header fields" /> : <pre className={e.out}>{JSON.stringify(jwt.header, null, 2)}</pre>}
          </Section>

          {jwt.payload && (
            <Section label="claims" meta={<CopyButton text={JSON.stringify(jwt.payload, null, 2)} label="copy JSON" />}>
              <FieldTable object={jwt.payload} known={CLAIMS} now={now} label="Claims" />
              {depth >= 2 && <pre className={e.out}>{JSON.stringify(jwt.payload, null, 2)}</pre>}
            </Section>
          )}

          {!jwt.payload && jwt.payloadText !== undefined && (
            <Section label="payload, as text">
              <pre className={e.out}>{jwt.payloadText}</pre>
            </Section>
          )}

          {depth >= 2 && (
            <Section label="what a server should check">
              <ul className={k.catalog}>
                <li>The signature, with a key it already trusts, and only the algorithms it expects. Never the alg the token asks for.</li>
                <li>exp and nbf, allowing a little clock skew.</li>
                <li>iss and aud: issued by whom it trusts, for itself.</li>
                <li>Then, and only then, the claims.</li>
              </ul>
            </Section>
          )}
        </>
      )}

      {depth >= 1 && <Flavor lines={FLAVOR} />}

      <Next>
        <Cmd chip to="/base64">
          decode Base64
        </Cmd>
        <Cmd chip to="/epoch">
          convert a timestamp
        </Cmd>
        <Cmd chip to="/json">
          format JSON
        </Cmd>
      </Next>
    </>
  );
}
