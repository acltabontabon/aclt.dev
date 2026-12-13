import { useEffect, useId, useState } from "react";
import { useBlock } from "@/terminal/context";
import { Cmd, Next, Section } from "@/terminal/present";
import type { SkillViewProps } from "../catalog";
import { Choice, CopyButton, Flavor, Note, TextField, Toggle } from "../ui";
import { ALGORITHMS, base64, digestAll, findMatch, formatBytes, hex, MAX_FILE_BYTES, sri, type Algorithm } from "./hash-core";
import k from "../skills.module.css";
import e from "./engineering.module.css";

type Source = "text" | "file";
type Format = "hex" | "base64";

const SOURCES = [
  { value: "text", label: "text" },
  { value: "file", label: "a file" },
] as const;

const FORMATS = [
  { value: "hex", label: "hex" },
  { value: "base64", label: "base64" },
] as const;

const FLAVOR = [
  "Making irreversible decisions with mathematical confidence.",
  "Change one letter and everything changes. Like production.",
  "There is no undo. There was never going to be an undo.",
  "Same input, same answer. Rarer than it should be.",
];

interface Picked {
  name: string;
  size: number;
  data: ArrayBuffer;
}

type Digests = Record<Algorithm, Uint8Array>;

export default function HashView({ args }: SkillViewProps) {
  const { depth } = useBlock();
  const fileId = useId();
  const [source, setSource] = useState<Source>("text");
  const [text, setText] = useState(args[0] ?? "");
  const [file, setFile] = useState<Picked | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  const [format, setFormat] = useState<Format>("hex");
  const [upper, setUpper] = useState(false);
  const [expected, setExpected] = useState("");
  const [digests, setDigests] = useState<Digests | null>(null);
  const [error, setError] = useState<string | null>(null);

  // hashing is async and browser-only: it runs in an effect, never during render
  useEffect(() => {
    let cancelled = false;
    if (typeof crypto === "undefined" || !crypto.subtle) {
      setError("This browser doesn't offer Web Crypto here. It needs a secure (https) page.");
      return;
    }
    const data = source === "text" ? new TextEncoder().encode(text) : file?.data;
    if (!data) {
      setDigests(null);
      return;
    }
    digestAll(data).then(
      (d) => {
        if (cancelled) return;
        setDigests(d);
        setError(null);
      },
      (err: Error) => !cancelled && setError(`Hashing failed: ${err.message}`),
    );
    return () => {
      cancelled = true;
    };
  }, [source, text, file]);

  const pick = async (picked: File | undefined) => {
    setFileError(null);
    if (!picked) return;
    if (picked.size > MAX_FILE_BYTES) {
      setFile(null);
      setFileError(`${picked.name} is ${formatBytes(picked.size)}. Up to ${formatBytes(MAX_FILE_BYTES)} here: the browser hashes it all in memory. Use sha256sum or shasum for bigger files.`);
      return;
    }
    setReading(true);
    try {
      setFile({ name: picked.name, size: picked.size, data: await picked.arrayBuffer() });
    } catch (err) {
      setFile(null);
      setFileError(`Couldn't read ${picked.name}: ${(err as Error).message}`);
    } finally {
      setReading(false);
    }
  };

  const render = (bytes: Uint8Array) => (format === "base64" ? base64(bytes) : upper ? hex(bytes).toUpperCase() : hex(bytes));
  const match = digests && expected.trim() ? findMatch(expected, digests) : null;
  const shown = source === "text" || file ? digests : null;

  return (
    <>
      <div>
        <p className={k.banner}>IRREVERSIBLE DECISIONS</p>
        <p className={k.muted}>SHA digests of text or a file, computed by your browser's Web Crypto. Nothing is uploaded.</p>
      </div>

      <p className={e.notice}>
        <strong>NOT ENCRYPTION.</strong> A hash is a one-way fingerprint: the same input always gives the same digest, and a digest can't be turned
        back into its input. Nothing here is encrypted.
      </p>

      <div className={k.grid}>
        <Choice label="hash" value={source} options={SOURCES} onChange={setSource} />
        <Choice label="digest as" value={format} options={FORMATS} onChange={setFormat} compact />
        {format === "hex" && (
          <div className={e.stack}>
            <span className={k.label}>case</span>
            <Toggle checked={upper} onChange={setUpper}>
              uppercase
            </Toggle>
          </div>
        )}
      </div>

      {source === "text" ? (
        <TextField
          label="text"
          value={text}
          onChange={setText}
          multiline
          rows={4}
          placeholder="noodles"
          hint={depth >= 1 ? "Hashed as UTF-8, exactly as typed. A trailing newline is a different input (that's why echo -n exists)." : undefined}
        />
      ) : (
        <div className={k.field}>
          <span className={k.label}>file</span>
          <div className={k.toolbar}>
            <span className={`${k.button} ${e.fileButton}`}>
              <label htmlFor={fileId}>{reading ? "reading…" : file ? "choose another file" : "choose a file"}</label>
              <input id={fileId} type="file" onChange={(event) => void pick(event.target.files?.[0])} />
            </span>
            {file && (
              <span>
                {file.name} <span className={k.muted}>· {formatBytes(file.size)}</span>
              </span>
            )}
          </div>
          <span className={k.hint}>Read by your browser, on this device. It never leaves it.</span>
        </div>
      )}

      {fileError && <Note tone="error">{fileError}</Note>}
      {error && <Note tone="error">{error}</Note>}

      <section aria-label="Digests">
        {ALGORITHMS.map(({ id, bits, broken }) => {
          const value = shown ? render(shown[id]) : null;
          const isMatch = match?.algorithm === id;
          return (
            <div key={id} className={e.digest}>
              <span className={e.digestName}>
                {id}
                {broken && (
                  <>
                    {" "}
                    <span className={e.badge} data-tone="warn" title="Collisions have been produced in practice since 2017.">
                      broken
                    </span>
                  </>
                )}
                {depth >= 2 && <span className={k.muted}> · {bits} bits</span>}
              </span>
              <span className={e.digestValue} data-match={isMatch || undefined}>
                {value ?? <span className={k.muted}>{source === "file" && !file ? "no file yet" : "…"}</span>}
              </span>
              <span>{value && <CopyButton text={value} />}</span>
            </div>
          );
        })}
      </section>

      {depth >= 1 && <p className={k.muted}>SHA-1 is broken for security: collisions can be made on purpose. Fine for checksums against accidents, not against attackers.</p>}

      <TextField label="compare with an expected hash" value={expected} onChange={setExpected} placeholder="paste a hex, base64 or sha256-… value" />
      {expected.trim() !== "" && digests && (
        <p role="status">
          {match ? (
            <span className={k.okText}>
              Matches {match.algorithm} ({match.as === "sri" ? "SRI" : match.as}).
            </span>
          ) : (
            <span className={k.errText}>Matches none of these. Different input, or a different algorithm.</span>
          )}
        </p>
      )}

      {depth >= 2 && shown && (
        <Section label="subresource integrity">
          {ALGORITHMS.filter((a) => !a.broken).map(({ id }) => {
            const value = sri(id, shown[id])!;
            return (
              <div key={id} className={e.digest}>
                <span className={e.digestName}>integrity</span>
                <span className={e.digestValue}>{value}</span>
                <CopyButton text={value} />
              </div>
            );
          })}
        </Section>
      )}

      {depth >= 2 && (
        <Section label="what hashes are for">
          <ul className={k.catalog}>
            <li>Checking a download is the file it claims to be, when the expected hash comes from somewhere you trust.</li>
            <li>Cache keys, content addressing, deduplication.</li>
            <li>
              Not passwords. Plain SHA is fast, which is exactly wrong for them: use bcrypt, scrypt or Argon2, which are slow on purpose and salted.
            </li>
            <li>Not secrecy. Anyone can hash a guess and compare.</li>
          </ul>
        </Section>
      )}

      {depth >= 1 && <Flavor lines={FLAVOR} />}

      <Next>
        <Cmd chip to="/base64">
          encode instead
        </Cmd>
        <Cmd chip to="/uuid">
          generate an id
        </Cmd>
        <Cmd chip to="/diff">
          compare two texts
        </Cmd>
      </Next>
    </>
  );
}
