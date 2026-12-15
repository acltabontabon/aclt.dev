import { useMemo, useState } from "react";
import { useBlock } from "@/terminal/context";
import { Cmd, Next, P, Section } from "@/terminal/present";
import type { SkillViewProps } from "../catalog";
import { useMounted, useNow } from "../hooks";
import { MONTHS, WEEKDAYS } from "../lib/days";
import { findPlace } from "../timezone/cities";
import { DAY, hhmm, hhmmss, localZone, transitionWalls, wallTime, zoneAbbrev, type Transition } from "../timezone/zones";
import { Button, Choice, Flavor, Note, Stepper, TextField } from "../ui";
import { describe, fieldMeaning } from "./describe";
import { Panel } from "./Panel";
import { hourGrid, localDay, nextRuns, type DstEvent, type Run } from "./next";
import { detectDialect, DIALECT_LABEL, FIELD_ORDER, isWildcardJob, parseCron, SPECS, unquote, type Cron, type CronError, type Dialect } from "./parse";
import k from "../skills.module.css";
import c from "./cron.module.css";

const FLAVOR = [
  "Deciphering ancient scheduling rituals...",
  "Discovering why production jobs run at 3 AM...",
  "Translating forbidden asterisks into human language...",
  "Time is an illusion. Batch jobs are not.",
  "Scheduling future disappointment with mathematical precision...",
  "Investigating whether anyone actually understands this expression...",
];

const EXAMPLES: { expr: string; hint: string }[] = [
  { expr: "0 9 * * MON-FRI", hint: "weekdays at nine" },
  { expr: "*/15 * * * *", hint: "every quarter hour" },
  { expr: "0 0 1 * *", hint: "first of the month" },
  { expr: "30 2 * * *", hint: "inside the DST gap" },
  { expr: "0 0 13 * 5", hint: "the 13th, or any Friday" },
  { expr: "@daily", hint: "a macro" },
  { expr: "0 0/15 * * * *", hint: "Spring, every 15 minutes" },
  { expr: "0 0 12 L * ?", hint: "Spring, last day of the month" },
  { expr: "0 0 9 ? * MON#1", hint: "Spring, first Monday" },
  { expr: "0 0 0 13 * FRI", hint: "Spring, Friday the 13th" },
];

type DialectChoice = "auto" | Dialect;

interface Initial {
  expr: string;
  mode?: "next" | "explain";
  dialect?: Dialect;
  zone?: string;
  count?: number;
}

/** The raw argument: an expression, maybe quoted, maybe after "next"/"explain", maybe with --tz, --spring, --unix, --n. */
function readArgs(raw: string): Initial {
  let t = raw.trim();
  const out: Initial = { expr: "" };
  const mode = /^(next|explain)\b\s*/i.exec(t);
  if (mode) {
    out.mode = mode[1].toLowerCase() as Initial["mode"];
    t = t.slice(mode[0].length);
  }
  // the expression is the quoted part, or everything before the first --flag
  let rest: string;
  const quoted = /^(["'`“‘])(.*?)(["'`”’])(.*)$/.exec(t);
  if (quoted) {
    out.expr = quoted[2].trim();
    rest = quoted[4];
  } else {
    const flag = t.search(/(^|\s)--[a-z]/i);
    out.expr = (flag < 0 ? t : t.slice(0, flag)).trim();
    rest = flag < 0 ? "" : t.slice(flag);
  }
  // each flag takes the words up to the next flag, so --tz New York works
  for (const segment of rest.split(/\s+(?=--)/)) {
    const m = /^--([a-z]+)(?:=|\s+)?(.*)$/i.exec(segment.trim());
    if (!m) continue;
    const [name, value] = [m[1].toLowerCase(), unquote(m[2])];
    if (name === "tz" || name === "zone") out.zone = value;
    else if ((name === "n" || name === "count" || name === "runs") && /^\d{1,2}$/.test(value)) out.count = Math.min(50, Math.max(1, Number(value)));
    else if (name === "spring" || (name === "dialect" && /^spring$/i.test(value))) out.dialect = "spring";
    else if (name === "unix" || name === "vixie" || (name === "dialect" && /^(unix|vixie)$/i.test(value))) out.dialect = "unix";
  }
  return out;
}

const pad = (n: number) => String(n).padStart(2, "0");

function dateLabel(zone: string, ms: number, withYear = true): string {
  const w = wallTime(zone, ms);
  return `${WEEKDAYS[w.weekday]} ${w.day} ${MONTHS[w.month - 1]}${withYear ? ` ${w.year}` : ""}`;
}

function relative(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 60) return `in ${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `in ${m}m`;
  const h = Math.floor(m / 60);
  if (h < 48) return `in ${h}h ${pad(m % 60)}m`;
  const d = Math.floor(h / 24);
  if (d < 730) return `in ${d}d ${h % 24}h`;
  return `in ${Math.round(d / 365.25)} years`;
}

/** Where in the typed text each field sits, for the caret under an error. */
function caretLine(text: string, index: number): { line: string; caret: string } {
  const parts = unquote(text).replace(/\s+/g, " ").trim().split(" ");
  const start = parts.slice(0, index).reduce((n, p) => n + p.length + 1, 0);
  const width = Math.max(1, parts[index]?.length ?? 1);
  return { line: parts.join(" "), caret: " ".repeat(start) + "^".repeat(width) };
}

function ErrorBox({ text, error, onSwitch }: { text: string; error: CronError; onSwitch: (d: Dialect) => void }) {
  const caret = error.index !== undefined ? caretLine(text, error.index) : null;
  return (
    <div className={c.error} role="alert">
      <p className={c.errorTitle}>{error.field ? `Invalid ${SPECS[error.field].label} field` : "Can't read that expression"}</p>
      {caret && (
        <pre className={c.caretBox}>
          {caret.line}
          {"\n"}
          <span className={c.caret}>{caret.caret}</span>
        </pre>
      )}
      <p>{error.message}</p>
      {error.suggest && (
        <div>
          <Button onClick={() => onSwitch(error.suggest!)}>read it as {DIALECT_LABEL[error.suggest]} instead</Button>
        </div>
      )}
    </div>
  );
}

function FieldTable({ cron }: { cron: Cron }) {
  return (
    <div className={k.scrollX}>
      <table className={c.table}>
        <thead>
          <tr>
            <th scope="col">field</th>
            <th scope="col">written</th>
            <th scope="col">means</th>
          </tr>
        </thead>
        <tbody>
          {FIELD_ORDER[cron.dialect].map((name) => (
            <tr key={name}>
              <td>{SPECS[name].label}</td>
              <td>{cron.fields[name].source}</td>
              <td>{fieldMeaning(cron.fields[name])}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function noteFor(run: Run, dialect: Dialect): string | undefined {
  switch (run.note) {
    case "catch-up":
      return run.covers && run.covers > 1 ? `catch-up for ${run.covers} skipped times` : `catch-up: ${hhmm(wallFromLocal(run.local))} didn't exist`;
    case "first-of-two":
      return "1st of 2: this hour repeats";
    case "second-of-two":
      return "2nd of 2: same wall time, new offset";
    case "once-of-two":
      return dialect === "unix" ? "repeated hour: runs once" : undefined;
    default:
      return undefined;
  }
}

function wallFromLocal(local: number) {
  const d = new Date(local);
  return { hour: d.getUTCHours(), minute: d.getUTCMinutes(), second: d.getUTCSeconds() };
}

function readings(event: DstEvent): string {
  const list = event.readings.map((l) => {
    const w = wallFromLocal(l);
    return w.second ? hhmmss(w) : hhmm(w);
  });
  const more = event.total - event.readings.length;
  return `${list.join(", ")}${more > 0 ? ` and ${more} more` : ""}`;
}

function DstNote({ event, zone, cron }: { event: DstEvent; zone: string; cron: Cron }) {
  const t: Transition = event.transition;
  const { from, to } = transitionWalls(t);
  const day = dateLabel(zone, t.at);
  const times = readings(event);
  const wildcard = isWildcardJob(cron);
  const them = event.total > 1 ? "them" : "it";
  const gap = event.kind === "gap";
  // what the dialect in use does, then what the other one would do
  const spring = gap
    ? [`Spring skips ${them}: java.time has no such time to run at.`, `Spring would skip ${them}.`]
    : [`Spring runs at both: java.time keeps the first offset, then moves along the real timeline to the second.`, "Spring would run at both."];
  const vixie = gap
    ? wildcard
      ? [`Vixie cron skips ${them} too: a job with * in its minute or hour field follows the clock.`, `Vixie cron would skip ${them} too.`]
      : [`Vixie cron runs ${them} right after the jump, at ${to}.`, `Vixie cron would run ${them} right after the jump, at ${to}.`]
    : wildcard
      ? ["Vixie cron runs at both: a job with * in its minute or hour field follows the clock.", "Vixie cron would run at both."]
      : ["Vixie cron runs once, at the first: a fixed-time job isn't re-run when the clock goes back.", "Vixie cron would run once, at the first."];
  const [mine, other] = cron.dialect === "spring" ? [spring[0], vixie[1]] : [vixie[0], spring[1]];
  return (
    <Note tone="warn">
      {day}: clocks in {zone} {gap ? "jump" : "go back"} from {from} to {to}, so {times}{" "}
      {gap ? (event.total > 1 ? "don't exist" : "doesn't exist") : event.total > 1 ? "happen twice" : "happens twice"}. {mine} <span className={k.muted}>({other})</span>
    </Note>
  );
}

const LEVEL = [".", "▂", "▄", "▆", "█"];
const level = (n: number) => (n <= 0 ? 0 : n === 1 ? 1 : n <= 4 ? 2 : n <= 30 ? 3 : 4);

function Week({ cron, zone, now }: { cron: Cron; zone: string; now: number }) {
  const today = localDay(zone, now);
  const rows = useMemo(() => hourGrid(cron, zone, today, 7), [cron, zone, today]);
  const nowHour = wallTime(zone, now).hour;
  return (
    <>
      <div className={c.grid} role="img" aria-label={`Runs per hour over the next 7 days in ${zone}`}>
        <div className={c.gridRow} aria-hidden="true">
          <span className={c.gridLabel} />
          <span className={c.legend}>{"0     6     12    18    "}</span>
        </div>
        {rows.map((row) => {
          const d = new Date(row.day * DAY);
          return (
            <div key={row.day} className={c.gridRow} aria-hidden="true">
              <span className={c.gridLabel}>
                {WEEKDAYS[d.getUTCDay()]} {pad(d.getUTCDate())}
              </span>
              <span className={c.cells}>
                {row.cells.map((n, h) => (
                  <span key={h} className={c.cell} data-level={level(n)} data-missing={n < 0 || undefined} data-now={(row.day === today && h === nowHour) || undefined}>
                    {n < 0 ? "╳" : LEVEL[level(n)]}
                  </span>
                ))}
              </span>
            </div>
          );
        })}
      </div>
      <p className={c.legend}>
        one column per hour, {zone} · ▂ 1 run · ▄ 2–4 · ▆ 5–30 · █ more{rows.some((r) => r.cells.includes(-1)) && " · ╳ hour skipped by daylight saving"} · highlighted: now
      </p>
    </>
  );
}

export default function CronView({ args }: SkillViewProps) {
  const { depth } = useBlock();
  const mounted = useMounted();
  const initial = useMemo(() => readArgs(args.join(" ")), [args]);
  const [text, setText] = useState(initial.expr || "0 9 * * MON-FRI");
  const [choice, setChoice] = useState<DialectChoice>(initial.dialect ?? "auto");
  const [zoneText, setZoneText] = useState(initial.zone ?? "");
  const [count, setCount] = useState(initial.count ?? (depth === 0 ? 5 : 10));
  const now = useNow(30_000);

  const detected = detectDialect(unquote(text));
  const dialect: Dialect | undefined = choice === "auto" ? detected.dialect : choice;
  const parsed = useMemo(() => (dialect ? parseCron(text, dialect) : null), [text, dialect]);
  const cron = parsed?.ok ? parsed.cron : null;
  const summary = cron ? describe(cron) : null;

  const visitorZone = mounted ? localZone() : null;
  const typedZone = zoneText.trim() ? findPlace(zoneText.trim()) : undefined;
  const zone = zoneText.trim() ? typedZone?.zone : (visitorZone ?? undefined);
  const result = useMemo(() => (cron && zone && now !== null ? nextRuns(cron, zone, now, count) : null), [cron, zone, now, count]);
  const thisYear = zone && now !== null ? wallTime(zone, now).year : undefined;

  const autoError: CronError | null =
    !dialect && unquote(text).trim()
      ? detected.fields === 7
        ? { message: "7 fields looks like Quartz with a year at the end. Neither Unix cron nor Spring accepts a year field; drop it." }
        : { message: `${detected.reason}. Unix cron has 5 (minute hour day month weekday); Spring has 6, with seconds first.` }
      : null;
  const error = autoError ?? (parsed && !parsed.ok ? parsed.error : null);
  const reboot = parsed && !parsed.ok && parsed.reboot && dialect === "unix";

  const runsFirst = initial.mode === "next";
  const showFields = cron && (depth >= 1 || initial.mode === "explain");

  const explanation = cron && summary && (
    <section aria-label="What it means">
      <p className={c.summary}>{summary.summary}</p>
      <p className={c.dialect}>
        Read as {DIALECT_LABEL[cron.dialect]}
        {choice === "auto" ? ` · auto: ${detected.reason}` : " · chosen by you"}
        {cron.dialect === "unix" && depth >= 1 && " · runs in the machine's time zone"}
      </p>
      {summary.dayNote && <Note tone={cron.dialect === "unix" && summary.dayNote.includes("EITHER") ? "warn" : "info"}>{summary.dayNote}</Note>}
      {showFields && <Panel cron={cron} />}
      {showFields && depth >= 2 && <FieldTable cron={cron} />}
    </section>
  );

  const runs = cron && (
    <Section label="next runs" meta={zone ? `${zone}${now !== null ? ` · ${zoneAbbrev(zone, now)}` : ""}` : undefined}>
      <div className={c.row}>
        <div className={c.grow}>
          <TextField
            label="Time zone"
            value={zoneText}
            onChange={setZoneText}
            placeholder={visitorZone ? `yours: ${visitorZone}` : "yours"}
            hint="A city or an IANA name: Manila, London, America/New_York, UTC."
            maxLength={64}
          />
        </div>
        <Stepper label="Runs" value={count} min={1} max={50} onChange={setCount} />
      </div>
      <div className={k.choice}>
        <button type="button" className={c.example} onClick={() => setZoneText("")} aria-pressed={!zoneText.trim()}>
          yours
        </button>
        {["UTC", "America/New_York", "Europe/London", "Asia/Manila"].map((z) => (
          <button key={z} type="button" className={c.example} onClick={() => setZoneText(z)} aria-pressed={zoneText === z}>
            {z}
          </button>
        ))}
      </div>
      {zoneText.trim() && !typedZone && <Note tone="error">I don't know "{zoneText.trim()}" as a place or time zone. Try a city, or an IANA name like Europe/Paris.</Note>}
      {!result ? (
        zone && <P dim>Reading your clock…</P>
      ) : result.never ? (
        <Note tone="warn">This never runs: no date in the next 100 years matches it. Check the day-of-month against the month (there is no 30 February).</Note>
      ) : (
        <>
          <ol className={c.runs}>
            {result.runs.map((run, i) => {
              const note = noteFor(run, cron.dialect);
              const w = wallTime(zone!, run.ms);
              return (
                <li key={`${run.ms}-${run.local}`} className={c.run}>
                  <span className={c.runIndex}>{i + 1}</span>
                  <span className={c.runDate}>{dateLabel(zone!, run.ms, w.year !== thisYear || depth >= 2)}</span>
                  <span className={c.runTime}>{cron.dialect === "spring" ? hhmmss(w) : hhmm(w)}</span>
                  <span className={c.runZone}>{zoneAbbrev(zone!, run.ms)}</span>
                  {now !== null && depth >= 1 && <span className={c.runIn}>{relative(run.ms - now)}</span>}
                  {note && <span className={c.tag}>{note}</span>}
                </li>
              );
            })}
          </ol>
          {result.events.map((event) => (
            <DstNote key={`${event.kind}-${event.transition.at}`} event={event} zone={zone!} cron={cron} />
          ))}
        </>
      )}
      {depth >= 1 && zone && now !== null && <Week cron={cron} zone={zone} now={now} />}
    </Section>
  );

  return (
    <>
      <div>
        <p className={k.banner}>CHRONOLOGICAL WITCHCRAFT</p>
        <p className={k.muted}>Explains a cron expression in plain English and lists when it will actually run.</p>
      </div>

      <div className={c.controls}>
        <div className={c.row}>
          <div className={c.grow}>
            <TextField
              label="Expression"
              value={text}
              onChange={setText}
              placeholder="0 9 * * MON-FRI"
              maxLength={200}
              hint={depth >= 1 ? "5 fields is Unix cron; 6 fields is Spring, with seconds first." : undefined}
            />
          </div>
          <Choice
            label="Dialect"
            compact
            value={choice}
            onChange={setChoice}
            options={[
              { value: "auto", label: detected.dialect ? `auto: ${detected.dialect === "unix" ? "Unix" : "Spring"}` : "auto", hint: "By the number of fields" },
              { value: "unix", label: "Unix", hint: "Vixie cron and cronie: minute hour day month weekday" },
              { value: "spring", label: "Spring", hint: "Spring CronExpression: second minute hour day month weekday" },
            ]}
          />
        </div>
        <div className={c.examples} role="group" aria-label="Examples">
          {EXAMPLES.slice(0, depth === 0 ? 6 : EXAMPLES.length).map((e) => (
            <button
              key={e.expr}
              type="button"
              className={c.example}
              title={e.hint}
              aria-label={`${e.expr}: ${e.hint}`}
              onClick={() => {
                setText(e.expr);
                setChoice("auto");
              }}
            >
              {e.expr}
            </button>
          ))}
        </div>
      </div>

      {reboot ? (
        <Note tone="info">{error!.message}</Note>
      ) : error ? (
        <ErrorBox text={text} error={error} onSwitch={setChoice} />
      ) : null}

      {runsFirst ? (
        <>
          {runs}
          {explanation}
        </>
      ) : (
        <>
          {explanation}
          {runs}
        </>
      )}

      {depth >= 2 && (
        <Section label="daylight saving, explained">
          <ul className={k.catalog}>
            <li>
              <span className={k.tint}>Spring</span> works on java.time: a wall time that doesn't exist (clocks jump forward) is skipped that day; a wall time that
              happens twice (clocks go back) runs twice, once per offset. Set the zone with @Scheduled(cron = …, zone = "…").
            </li>
            <li>
              <span className={k.tint}>Vixie cron</span> and cronie handle clock changes under 3 hours specially. A job with a fixed minute and hour whose time
              was skipped runs right after the jump; in a repeated hour it runs once. A job with * in its minute or hour field just follows the clock.
            </li>
            <li>Unix cron uses the machine's zone; cronie also reads CRON_TZ. Servers on UTC have no daylight saving, which is the quiet reason many run on UTC.</li>
          </ul>
        </Section>
      )}

      {depth >= 2 && <Flavor lines={FLAVOR} />}
      

      <Next>
        <Cmd chip to="/epoch">
          convert a timestamp
        </Cmd>
        <Cmd chip to="/meanwhile">
          the same moment, elsewhere
        </Cmd>
        <Cmd chip to='/cron "30 2 * * *"'>
          a job in the DST gap
        </Cmd>
      </Next>
    </>
  );
}
