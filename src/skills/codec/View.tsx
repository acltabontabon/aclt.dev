import { useMemo, useState } from "react";
import { Cmd, Next } from "@/terminal/present";
import { modeOf, type SkillViewProps } from "../catalog";
import { Modes, Top } from "../ui";
import Base64 from "./Base64";
import Hash from "./Hash";
import Jwt from "./Jwt";

type Mode = "base64" | "jwt" | "hash";

const MODES: { value: Mode; label: string }[] = [
  { value: "base64", label: "base64" },
  { value: "jwt", label: "jwt" },
  { value: "hash", label: "hash" },
];

const WORDS: Record<string, Mode> = { base64: "base64", b64: "base64", encode: "base64", decode: "base64", jwt: "jwt", token: "jwt", hash: "hash", sha: "hash", sha256: "hash", digest: "hash" };

/** Three dot-separated Base64URL parts starting with a JSON header: someone pasted a JWT. */
const LOOKS_LIKE_JWT = /^(bearer\s+)?eyJ[\w-]*\.[\w-]*\.[\w-]*$/i;

/**
 * Trust Issues: encoding, decoding and hashing, kept explicitly apart. Each
 * tab says what its operation is not (encryption, verification) before it
 * does anything. Nothing typed here is stored or sent.
 */
export default function CodecView({ args }: SkillViewProps) {
  const start = useMemo(() => {
    const { mode, rest } = modeOf(args, Object.keys(WORDS));
    const word = args.join(" ").trim().split(/\s+/)[0]?.toLowerCase();
    const text = rest.trim();
    if (LOOKS_LIKE_JWT.test(text)) return { mode: "jwt" as Mode, text };
    // "encode kumusta" and "decode a3Vt…" are Base64's own words: keep them
    if (word === "encode" || word === "decode") return { mode: "base64" as Mode, text: `${word} ${text}` };
    return { mode: mode ? WORDS[mode] : ("base64" as Mode), text };
  }, [args]);
  const [mode, setMode] = useState<Mode>(start.mode);
  const input = (m: Mode) => (m === start.mode ? start.text : "");

  return (
    <>
      <Top name="Trust Issues" />
      <Modes label="Operations" value={mode} options={MODES} onChange={setMode}>
        {mode === "base64" ? <Base64 input={input("base64")} /> : mode === "jwt" ? <Jwt input={input("jwt")} /> : <Hash input={input("hash")} />}
      </Modes>
      <Next>
        <Cmd chip to="/json">
          format the JSON inside
        </Cmd>
        <Cmd chip to="/uuid">
          generate an id
        </Cmd>
      </Next>
    </>
  );
}
