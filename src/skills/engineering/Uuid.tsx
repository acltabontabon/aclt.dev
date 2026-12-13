import { useCallback, useEffect, useMemo, useState } from "react";
import { useBlock } from "@/terminal/context";
import { Cmd, Next, P, Section } from "@/terminal/present";
import type { SkillViewProps } from "../catalog";
import { Button, Choice, CopyButton, Flavor, Note, Stepper, Toggle, Toolbar } from "../ui";
import { generate, inspectUuid, MAX_COUNT, parseUuidArgs, type UuidVersion } from "./uuid-core";
import { isoWithOffset, wallUtc } from "../time/epoch-core";
import k from "../skills.module.css";
import e from "./engineering.module.css";

const VERSIONS = [
  { value: "v4", label: "v4 random", hint: "122 random bits. The usual choice." },
  { value: "v7", label: "v7 time-ordered", hint: "Starts with the creation time in milliseconds, so they sort by age. Kind to database indexes." },
] as const;

const PRESETS = [1, 10, 50, 100];

const TEMPLATE: Record<UuidVersion, string> = {
  v4: "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx",
  v7: "tttttttt-tttt-7xxx-yxxx-xxxxxxxxxxxx",
};

const FLAVOR = [
  "You are now unique. Statistically.",
  "Generating identities without finding yourself.",
  "Collision risk: negligible. Existential risk: ongoing.",
  "Each one is one of a kind. Like everyone else.",
  "Identity issued. Purpose not included.",
];

function fill(bytes: Uint8Array) {
  crypto.getRandomValues(bytes);
}

function shape(id: string, upper: boolean, hyphens: boolean): string {
  const s = hyphens ? id : id.replace(/-/g, "");
  return upper ? s.toUpperCase() : s;
}

/** The bits that make a UUID what it is, pointed at. */
function Anatomy({ id }: { id: string }) {
  const info = inspectUuid(id);
  if (!info) return null;
  const pad = (n: number) => " ".repeat(n);
  const lines =
    info.version === 7
      ? [id, `└${"─".repeat(11)}┘ │    │`, `  unix ms${pad(5)}│    variant 10xx: ${info.variant}`, `${pad(14)}version 7`]
      : [id, `${pad(14)}│    │`, `${pad(14)}│    variant 10xx: ${info.variant}`, `${pad(14)}version ${info.version}, the rest is random`];
  return (
    <div>
      <pre className={e.anatomy} role="img" aria-label={`Version ${info.version}, variant ${info.variant}`}>
        {lines.map((line, i) => (
          <span key={i} className={i === 0 ? undefined : e.part}>
            {line}
            {"\n"}
          </span>
        ))}
      </pre>
      {info.ms !== undefined && (
        <p>
          <span className={k.muted}>created </span>
          {isoWithOffset(wallUtc(info.ms))}
        </p>
      )}
    </div>
  );
}

export default function UuidView({ args }: SkillViewProps) {
  const { depth } = useBlock();
  const parsed = useMemo(() => parseUuidArgs(args), [args]);
  const [version, setVersion] = useState<UuidVersion>(parsed.version);
  const [count, setCount] = useState(parsed.count);
  const [upper, setUpper] = useState(false);
  const [hyphens, setHyphens] = useState(true);
  // null until mounted: random values never exist on the server
  const [ids, setIds] = useState<string[] | null>(null);

  const regenerate = useCallback(() => setIds(generate(version, count, Date.now(), fill)), [version, count]);
  useEffect(() => regenerate(), [regenerate]);

  const shown = ids ? ids.map((id) => shape(id, upper, hyphens)) : [];
  const placeholder = shape(TEMPLATE[version], upper, hyphens);
  const rows = ids ? shown : Array.from({ length: count }, () => placeholder);

  return (
    <>
      <div>
        <p className={k.banner}>IDENTITY CRISIS</p>
        <p className={k.muted}>UUIDs from your browser's cryptographic random source. Nothing is sent anywhere or kept.</p>
      </div>

      {parsed.ignored.length > 0 && <Note tone="warn">I didn't understand {parsed.ignored.map((w) => `"${w}"`).join(", ")}, so I ignored it. Try /uuid 10 --v7.</Note>}
      {parsed.clamped && <Note tone="warn">Between 1 and {MAX_COUNT} at a time. You get {count}.</Note>}

      <div className={k.grid}>
        <Choice label="version" value={version} options={VERSIONS} onChange={setVersion} />
        <div className={e.stack}>
          <Stepper label="how many" value={count} min={1} max={MAX_COUNT} onChange={setCount} />
          <Toolbar label="Quick counts">
            {PRESETS.map((n) => (
              <Button key={n} pressed={count === n} onClick={() => setCount(n)}>
                {n}
              </Button>
            ))}
          </Toolbar>
        </div>
        <div className={e.stack}>
          <span className={k.label}>format</span>
          <Toggle checked={upper} onChange={setUpper}>
            uppercase
          </Toggle>
          <Toggle checked={hyphens} onChange={setHyphens}>
            hyphens
          </Toggle>
        </div>
      </div>

      <section aria-label="Generated UUIDs" className={e.stack}>
        <Toolbar label="UUID actions">
          <Button primary onClick={regenerate} disabled={!ids}>
            generate again
          </Button>
          <CopyButton text={shown.join("\n")} label={count === 1 ? "copy" : `copy all ${count}`} disabled={!ids} />
        </Toolbar>
        <ol className={e.ids} aria-busy={!ids}>
          {rows.map((id, i) => (
            <li key={ids ? `${i}-${id}` : i} className={e.id}>
              <span className={`${k.muted} ${e.num}`}>{String(i + 1).padStart(String(count).length, " ")}</span>
              <span className={ids ? e.idText : k.muted}>{id}</span>
              {ids && count > 1 && <CopyButton text={id} />}
            </li>
          ))}
        </ol>
      </section>

      {depth >= 1 && ids && ids[0] && (
        <Section label="anatomy">
          <Anatomy id={ids[0]} />
        </Section>
      )}

      {depth >= 2 && (
        <Section label="which one">
          <ul className={k.catalog}>
            <li>v4 is 122 random bits. Use it when an id should reveal nothing.</li>
            <li>
              v7 starts with the time it was made, to the millisecond, so new rows land at the end of a B-tree index instead of all over it. It also
              tells anyone who sees it when it was created. These are ordered even within one millisecond.
            </li>
            <li>Either way, a collision needs around 2⁶¹ ids before it becomes likely. You will run out of other things first.</li>
          </ul>
        </Section>
      )}

      {depth >= 2 && <Flavor lines={FLAVOR} />}
      {depth >= 3 && <P dim>Not one of these has been used before. Most of them never will be.</P>}

      <Next>
        {version === "v4" ? (
          <Cmd chip to="/uuid 10 --v7">
            ten time-ordered
          </Cmd>
        ) : (
          <Cmd chip to="/uuid 10">
            ten random
          </Cmd>
        )}
        <Cmd chip to="/time timestamp">
          what time is it, in seconds
        </Cmd>
        <Cmd chip to="/codec hash">
          hash something
        </Cmd>
      </Next>
    </>
  );
}
