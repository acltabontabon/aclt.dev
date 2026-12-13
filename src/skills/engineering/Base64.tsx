import { useMemo, useState } from "react";
import { useBlock } from "@/terminal/context";
import { Cmd, Next, Section } from "@/terminal/present";
import type { SkillViewProps } from "../catalog";
import { Button, Choice, CopyButton, Flavor, Note, Stats, TextField, Toggle, Toolbar } from "../ui";
import { decode, encodeText, looksBinary, parseBase64Args, toHex, utf8, type Alphabet, type Mode } from "./base64-core";
import k from "../skills.module.css";
import e from "./engineering.module.css";

const MODES = [
  { value: "encode", label: "encode" },
  { value: "decode", label: "decode" },
] as const;

const ALPHABETS = [
  { value: "standard", label: "standard", hint: "A–Z a–z 0–9 + /, as in MIME, PEM and data: URLs." },
  { value: "url", label: "URL-safe", hint: "- and _ instead of + and /, as in JWTs and URLs." },
] as const;

const FLAVOR = [
  "Making data look mysterious without making it secure.",
  "Your secret is now 33% longer and 0% safer.",
  "Obfuscation achieved. Security not included.",
  "Somewhere, a password is stored like this. Do not let it be yours.",
];

const plural = (n: number, word: string) => `${n.toLocaleString("en-US")} ${word}${n === 1 ? "" : "s"}`;

export default function Base64View({ args }: SkillViewProps) {
  const { depth } = useBlock();
  const initial = useMemo(() => parseBase64Args(args[0] ?? ""), [args]);
  const [mode, setMode] = useState<Mode>(initial.mode);
  const [text, setText] = useState(initial.text);
  const [alphabet, setAlphabet] = useState<Alphabet>("standard");
  const [pad, setPad] = useState(true);
  const [hex, setHex] = useState(false);
  const [guessed, setGuessed] = useState(initial.guessed);

  const encoded = useMemo(() => (mode === "encode" ? encodeText(text, alphabet, pad) : ""), [mode, text, alphabet, pad]);
  const decoded = useMemo(() => {
    if (mode !== "decode") return null;
    const d = decode(text);
    if (!d.ok) return d;
    return { ...d, text: utf8(d.bytes) };
  }, [mode, text]);

  const output =
    mode === "encode" ? encoded : decoded?.ok ? (hex || !decoded.text.ok ? toHex(decoded.bytes) : decoded.text.text) : "";

  const swap = () => {
    setText(output);
    setMode(mode === "encode" ? "decode" : "encode");
    setHex(false);
    setGuessed(false);
  };

  return (
    <>
      <div>
        <p className={k.banner}>QUESTIONABLE ENCRYPTION</p>
        <p className={k.muted}>Base64 and Base64URL, with UTF-8 done properly. Everything stays in your browser.</p>
      </div>

      <p className={e.notice}>
        <strong>NOT ENCRYPTION.</strong> Base64 is an encoding: it makes bytes safe to put in text, not secret. Anyone can reverse it, as this page
        is about to demonstrate.
      </p>

      <div className={k.grid}>
        <Choice
          label="direction"
          value={mode}
          options={MODES}
          onChange={(m) => {
            setMode(m);
            setGuessed(false);
          }}
        />
        {mode === "encode" ? (
          <div className={e.stack}>
            <Choice label="alphabet" value={alphabet} options={ALPHABETS} onChange={setAlphabet} compact />
            <Toggle checked={pad} onChange={setPad}>
              = padding
            </Toggle>
          </div>
        ) : (
          <div className={e.stack}>
            <span className={k.label}>show as</span>
            <Toggle checked={hex} onChange={setHex}>
              hex bytes
            </Toggle>
          </div>
        )}
      </div>

      {guessed && (
        <Note>
          That looked like Base64 of readable text, so I decoded it.{" "}
          <button type="button" className={k.accent} onClick={() => {
              setMode("encode");
              setGuessed(false);
            }}>
            Encode it instead
          </button>
          .
        </Note>
      )}

      <TextField
        label={mode === "encode" ? "text to encode" : "Base64 to decode"}
        value={text}
        onChange={setText}
        multiline
        rows={5}
        placeholder={mode === "encode" ? "kumusta" : "a3VtdXN0YQ=="}
        hint={mode === "decode" && depth >= 1 ? "Whitespace, line breaks, missing padding and data: prefixes are fine." : undefined}
      />

      {decoded && !decoded.ok && (
        <Note tone="error">
          {decoded.error}
          {decoded.at !== undefined && ` (character ${decoded.at + 1})`}
        </Note>
      )}

      {decoded?.ok && !decoded.text.ok && (
        <Note tone="error">
          These bytes aren't valid UTF-8 text (the first bad byte is at offset {decoded.text.at}), so they're shown as hex. It may be binary: an
          image, compressed data, or text in another encoding.
        </Note>
      )}

      {(mode === "encode" || decoded?.ok) && text !== "" && (
        <section aria-label="Result" className={e.stack}>
          <div className={e.outHead}>
            <span className={e.label}>{mode === "encode" ? `Base64${alphabet === "url" ? "URL" : ""}` : hex || (decoded?.ok && !decoded.text.ok) ? "bytes, in hex" : "text"}</span>
            <Toolbar label="Result actions">
              <CopyButton text={output} />
              <Button onClick={swap} disabled={mode === "decode" && (hex || (decoded?.ok === true && !decoded.text.ok))}>
                {mode === "encode" ? "decode it back" : "encode it again"}
              </Button>
            </Toolbar>
          </div>
          <pre className={e.out}>{output}</pre>
          {decoded?.ok && decoded.text.ok && !hex && looksBinary(decoded.text.text) && (
            <Note tone="warn">Valid UTF-8, but with control characters in it. It may not be text; try hex.</Note>
          )}
          {decoded?.ok && decoded.notes.length > 0 && depth >= 1 && <Note>{decoded.notes.join(" ")}</Note>}
          {depth >= 1 && (
            <Stats
              rows={
                mode === "encode"
                  ? [
                      ["Input", plural(new TextEncoder().encode(text).length, "byte")],
                      ["Output", plural(encoded.length, "character")],
                    ]
                  : decoded?.ok
                    ? [
                        ["Decoded", plural(decoded.bytes.length, "byte")],
                        depth >= 2 && ["Alphabet", decoded.alphabet === "either" ? "no + / - _ in it, so either" : decoded.alphabet === "url" ? "URL-safe" : "standard"],
                      ]
                    : []
              }
            />
          )}
        </section>
      )}

      {depth >= 2 && (
        <Section label="what it actually does">
          <ul className={k.catalog}>
            <li>Every 3 bytes become 4 characters from a 64-letter alphabet, so the output is about a third larger.</li>
            <li>= pads the end to a multiple of 4. Base64URL usually drops it; decoders here don't need it.</li>
            <li>Text is turned into bytes as UTF-8 first, so é and 麺 survive the round trip.</li>
            <li>To keep something secret, encrypt it. To check it wasn't changed, sign or hash it. Base64 does neither.</li>
          </ul>
        </Section>
      )}

      {depth >= 1 && <Flavor lines={FLAVOR} />}

      <Next>
        <Cmd chip to="/jwt">
          decode a JWT
        </Cmd>
        <Cmd chip to="/hash">
          hash it instead
        </Cmd>
        <Cmd chip to="/json">
          format the JSON inside
        </Cmd>
      </Next>
    </>
  );
}
