import { useId, useMemo, useState, type ReactNode } from "react";
import { useBlock } from "@/terminal/context";
import { Cmd, Next, P, Section } from "@/terminal/present";
import type { SkillViewProps } from "../catalog";
import { useMounted, useNow } from "../hooks";
import { Choice, CopyButton, Flavor, Note, TextField } from "../ui";
import {
  COMMON_ZONES,
  formatWall,
  isoWithOffset,
  offsetLabel,
  parseInput,
  relative,
  secondsOf,
  UNIT_NAME,
  wallIn,
  wallUtc,
  type NoOffset,
  type Reading,
} from "./epoch-core";
import k from "../skills.module.css";
import e from "./engineering.module.css";

const FLAVOR = [
  "Converting machine time into existential awareness.",
  "Counting seconds since 1970. Again.",
  "Time is a construct. Deadlines, unfortunately, are not.",
  "Every timestamp is a moment someone was waiting for a build.",
  "2038 is closer than it looks.",
];

const NO_OFFSET = [
  { value: "utc", label: "UTC", hint: "Dates without Z or +hh:mm are read as UTC." },
  { value: "local", label: "my time zone", hint: "Dates without Z or +hh:mm are read in your browser's time zone." },
] as const;

interface Line {
  k: string;
  v: ReactNode;
  copy?: string;
}

function Rows({ lines }: { lines: (Line | false | null)[] }) {
  return (
    <dl className={e.rows}>
      {(lines.filter(Boolean) as Line[]).map((line) => (
        <div key={line.k} className={e.rowItem}>
          <dt>{line.k}</dt>
          <dd>{line.v}</dd>
          <span>{line.copy !== undefined && <CopyButton text={line.copy} />}</span>
        </div>
      ))}
    </dl>
  );
}

function zoneLine(label: string, ms: number, zone: string | null): Line | null {
  if (!zone) return null;
  const w = wallIn(ms, zone);
  if (!w) return { k: label, v: <span className={k.errText}>unknown time zone {zone}</span> };
  return {
    k: label,
    v: (
      <>
        {formatWall(w)} <span className={k.muted}>{offsetLabel(w.offsetMin)}</span>
      </>
    ),
    copy: isoWithOffset(w),
  };
}

/** Everything one instant is, in every way worth reading it. */
function Instant({ ms, now, localZone, zone, depth }: { ms: number; now: number | null; localZone: string | null; zone: string; depth: number }) {
  const utc = wallUtc(ms);
  return (
    <Rows
      lines={[
        { k: "UTC", v: formatWall(utc), copy: isoWithOffset(utc) },
        localZone ? zoneLine(`local`, ms, localZone) : { k: "local", v: <span className={k.muted}>(your zone, once the page has loaded)</span> },
        zone !== localZone && zone !== "UTC" && zoneLine(zone.split("/").pop()!.replace(/_/g, " "), ms, zone),
        now !== null && { k: "relative", v: relative(ms, now) },
        { k: "seconds", v: secondsOf(ms), copy: secondsOf(ms) },
        { k: "millis", v: String(Math.round(ms)), copy: String(Math.round(ms)) },
        depth >= 1 && { k: "ISO 8601", v: isoWithOffset(utc), copy: isoWithOffset(utc) },
        depth >= 2 && { k: "RFC 7231", v: new Date(ms).toUTCString(), copy: new Date(ms).toUTCString() },
      ]}
    />
  );
}

export default function EpochView({ args }: SkillViewProps) {
  const { depth } = useBlock();
  const mounted = useMounted();
  const now = useNow(1000);
  const zoneId = useId();
  const [input, setInput] = useState(args[0] ?? "");
  const [noOffset, setNoOffset] = useState<NoOffset>("utc");
  const [zone, setZone] = useState("Asia/Manila");

  const localZone = mounted ? Intl.DateTimeFormat().resolvedOptions().timeZone : null;
  const zones = useMemo(() => {
    if (!mounted || typeof Intl.supportedValuesOf !== "function") return COMMON_ZONES;
    return [...new Set([...COMMON_ZONES, ...Intl.supportedValuesOf("timeZone")])];
  }, [mounted]);

  // local readings depend on the browser's zone: only after mount
  const parsed = useMemo(() => parseInput(input, mounted ? noOffset : "utc"), [input, noOffset, mounted]);
  const lenient = useMemo(() => {
    if (parsed.kind !== "other" || !mounted) return null;
    const ms = Date.parse(parsed.raw);
    return Number.isNaN(ms) ? undefined : ms;
  }, [parsed, mounted]);

  const instant = (ms: number) => <Instant ms={ms} now={now} localZone={localZone} zone={zone} depth={depth} />;

  return (
    <>
      <div>
        <p className={k.banner}>TIME IS A CONSTRUCT</p>
        <p className={k.muted}>Unix timestamps to dates and back. Seconds and milliseconds are never guessed silently.</p>
      </div>

      <div className={k.grid}>
        <TextField
          label="timestamp or date"
          value={input}
          onChange={setInput}
          placeholder="1767225600 · 1767225600000 · 2027-01-01T09:00+08:00"
          hint="Add s or ms to a number to say which it is."
        />
        <div className={k.field}>
          <label className={k.label} htmlFor={zoneId}>
            also show in
          </label>
          <select id={zoneId} className={e.select} value={zone} onChange={(event) => setZone(event.target.value)}>
            {zones.map((z) => (
              <option key={z} value={z}>
                {z}
              </option>
            ))}
          </select>
          {depth >= 1 && localZone && <span className={k.hint}>Your browser says you're in {localZone}.</span>}
        </div>
      </div>

      {parsed.kind === "empty" && (
        <section aria-label="Current time" className={e.stack}>
          <p className={k.muted}>Right now, in seconds since 1970-01-01 00:00 UTC:</p>
          <p className={e.clock} aria-live="off">
            {now === null ? "··········" : Math.floor(now / 1000)}
          </p>
          {now !== null ? instant(Math.floor(now / 1000) * 1000) : <P dim>The clock starts once the page has loaded.</P>}
        </section>
      )}

      {parsed.kind === "number" && (
        <section aria-label="Readings" className={e.stack}>
          {parsed.certain ? (
            <p className={k.muted}>{parsed.why}</p>
          ) : (
            <Note tone="warn">
              {parsed.why} Below is every reading that gives a real date.
            </Note>
          )}
          <div className={e.readings}>
            {parsed.readings.map((r: Reading) => (
              <div key={r.unit} className={e.stack}>
                <p className={e.label}>{parsed.certain ? `${UNIT_NAME[r.unit]}` : `if it's ${UNIT_NAME[r.unit]}`}</p>
                <p className={k.big}>{isoWithOffset(wallUtc(r.ms))}</p>
                {instant(r.ms)}
              </div>
            ))}
          </div>
        </section>
      )}

      {parsed.kind === "date" && (
        <section aria-label="Timestamp" className={e.stack}>
          {parsed.zone !== "explicit" && (
            <>
              <Note tone="warn">
                No offset given, so I read it as {parsed.zone === "utc" ? "UTC" : `your time zone (${localZone})`}. Add Z or +08:00 to be explicit.
              </Note>
              <Choice label="without an offset, read it as" value={noOffset} options={NO_OFFSET} onChange={setNoOffset} compact />
            </>
          )}
          <p className={e.clock}>{secondsOf(parsed.ms)}</p>
          {instant(parsed.ms)}
        </section>
      )}

      {parsed.kind === "other" &&
        (lenient === null ? (
          <P dim>Reading it once the page has loaded.</P>
        ) : lenient === undefined ? (
          <Note tone="error">
            I can't read "{parsed.raw}". Use a Unix timestamp or ISO 8601, such as 2027-01-01 or 2027-01-01T09:00+08:00.
          </Note>
        ) : (
          <section aria-label="Timestamp" className={e.stack}>
            <Note tone="warn">That isn't ISO 8601, so your browser's own parser read it. Browsers disagree on formats like this; check the result.</Note>
            <p className={e.clock}>{secondsOf(lenient)}</p>
            {instant(lenient)}
          </section>
        ))}

      {parsed.kind === "error" && <Note tone="error">{parsed.message}</Note>}

      {depth >= 2 && (
        <Section label="how it decides">
          <ul className={k.catalog}>
            <li>10 digits are seconds and 13 are milliseconds. A suffix (s, ms, us, ns) always wins.</li>
            <li>Any other length is ambiguous, so every reading that lands on a real date is shown, labelled.</li>
            <li>Unix time ignores leap seconds: every day is exactly 86,400 seconds long.</li>
            <li>Signed 32-bit seconds run out at 2038-01-19T03:14:07Z. Check your database columns.</li>
          </ul>
        </Section>
      )}

      {depth >= 1 && <Flavor lines={FLAVOR} />}

      <Next>
        {parsed.kind !== "empty" && (
          <Cmd chip to="/epoch">
            what time is it now
          </Cmd>
        )}
        <Cmd chip to="/epoch 2147483647">
          the end of 32-bit time
        </Cmd>
        <Cmd chip to="/timezone">
          time zones for meetings
        </Cmd>
        <Cmd chip to="/cron">
          explain a cron
        </Cmd>
      </Next>
    </>
  );
}
