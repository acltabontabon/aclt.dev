import { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { useBlock } from "@/terminal/context";
import { Cmd, Next, Section } from "@/terminal/present";
import type { SkillViewProps } from "../catalog";
import { Button, CopyButton, Flavor, Note, TextField, Toggle, Toolbar } from "../ui";
import { Railroad } from "./Railroad";
import { compile, explain, FLAG_INFO, FLAGS, parseLiteral, toLiteral, type Match, type MatchResult } from "./regex-core";
import type { RegexRequest, RegexResponse } from "./regex.worker";
import k from "../skills.module.css";
import e from "./engineering.module.css";

const TIMEOUT_MS = 1000;
/** How long the matcher's own code may take to arrive before that is given up on. */
const STARTUP_MS = 15_000;
const TABLE_ROWS = 200;
const MAX_TEXT = 100_000;

const SAMPLE = {
  pattern: "(?<year>\\d{4})-(?<month>\\d{2})-(?<day>\\d{2})",
  flags: "g",
  text: "Released 2026-12-13. Patched 2027-01-04. Regretted 2027-01-05.",
};

const FLAVOR = [
  "Summoning an ancient language nobody admits to understanding.",
  "Sacrificing readability for pattern recognition.",
  "Now you have two problems. The tool can only help with one.",
  "Write-only code, read-only courage.",
  "It matches. Nobody will know why in six months, including you.",
];

type Run =
  | { status: "waiting" }
  | { status: "done"; key: string; result: MatchResult; ms: number }
  | { status: "timeout"; key: string }
  | { status: "error"; key: string; error: string };

const keyOf = (pattern: string, flags: string, text: string) => `${pattern}\u0000${flags}\u0000${text}`;

/** The test text with every match marked. Zero-length matches get a thin caret. */
function Highlighted({ text, matches }: { text: string; matches: Match[] }) {
  const out: ReactNode[] = [];
  let pos = 0;
  matches.forEach((m, i) => {
    if (m.index < pos) return; // never overlaps, but be safe
    if (m.index > pos) out.push(text.slice(pos, m.index));
    if (m.end === m.index) out.push(<span key={i} className={e.zero} title={`empty match at ${m.index}`} />);
    else
      out.push(
        <mark key={i} className={i % 2 ? e.m1 : e.m0}>
          {m.text}
        </mark>,
      );
    pos = m.end;
  });
  if (pos < text.length) out.push(text.slice(pos));
  return <pre className={`${e.out} ${e.highlight}`}>{out.length ? out : " "}</pre>;
}

function Value({ value, range }: { value: string | undefined; range?: [number, number] }) {
  if (value === undefined) return <span className={e.undef}>did not take part</span>;
  return (
    <>
      {value === "" ? <span className={e.undef}>empty</span> : value}
      {range && <span className={k.muted}> [{range[0]}–{range[1]}]</span>}
    </>
  );
}

function MatchTable({ result, withIndices }: { result: MatchResult; withIndices: boolean }) {
  const names = result.groupNames;
  const rows = result.matches.slice(0, TABLE_ROWS);
  return (
    <div className={k.scrollX}>
      <table className={e.table} aria-label="Matches">
        <thead>
          <tr>
            <th scope="col">#</th>
            <th scope="col">index</th>
            <th scope="col">match</th>
            {names.map((name, i) => (
              <th key={i} scope="col">
                {name ? `${name}` : `$${i + 1}`}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((m, i) => (
            <tr key={i}>
              <td className={e.num}>{i + 1}</td>
              <td className={e.num}>
                {m.index}–{m.end}
              </td>
              <td>
                <Value value={m.text} />
              </td>
              {names.map((_, g) => (
                <td key={g}>
                  <Value value={m.groups[g]} range={withIndices ? m.indices?.[g] : undefined} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function RegexView({ args }: SkillViewProps) {
  const { depth } = useBlock();
  const patternId = useId();
  const initial = useMemo(() => {
    const raw = args[0] ?? "";
    if (!raw.trim()) return SAMPLE;
    const lit = parseLiteral(raw);
    return { pattern: lit.pattern, flags: lit.flags, text: lit.rest };
  }, [args]);
  const [pattern, setPattern] = useState(initial.pattern);
  const [flags, setFlags] = useState(initial.flags);
  const [text, setText] = useState(initial.text);
  const [run, setRun] = useState<Run>({ status: "waiting" });

  const compiled = useMemo(() => compile(pattern, flags), [pattern, flags]);
  const key = keyOf(pattern, flags, text);

  /* ───────── the worker: created in the browser, killed when it takes too long ───────── */
  const worker = useRef<Worker | null>(null);
  // whether the worker's code has loaded: until then a run is waiting for the download, not matching
  const ready = useRef(false);
  const pending = useRef<{ id: number; key: string; timer: number } | null>(null);
  const nextId = useRef(0);

  const kill = useCallback(() => {
    worker.current?.terminate();
    worker.current = null;
    ready.current = false;
    if (pending.current) window.clearTimeout(pending.current.timer);
    pending.current = null;
  }, []);

  // the second is the pattern's, so it starts once the matcher is running; a matcher that never loads gives up later
  const arm = useCallback(
    (runKey: string) =>
      window.setTimeout(
        () => {
          const loading = !ready.current;
          kill();
          setRun(loading ? { status: "error", key: runKey, error: "The matcher didn’t start. Check the connection; the next edit tries again." } : { status: "timeout", key: runKey });
        },
        ready.current ? TIMEOUT_MS : STARTUP_MS,
      ),
    [kill],
  );

  const start = useCallback(
    (request: Omit<RegexRequest, "id">) => {
      if (pending.current) {
        // a run still going on a running matcher is probably stuck: don't queue behind it.
        // One still loading isn't: restarting it would only begin the download again
        if (ready.current) kill();
        else {
          window.clearTimeout(pending.current.timer);
          pending.current = null;
        }
      }
      if (!worker.current) {
        let w: Worker;
        try {
          w = new Worker(new URL("./regex.worker.ts", import.meta.url), { type: "module" });
        } catch {
          setRun({ status: "error", key: keyOf(request.pattern, request.flags, request.text), error: "Couldn’t start the matcher in this browser. Your pattern and text are still here." });
          return;
        }
        w.onmessage = (event: MessageEvent<RegexResponse>) => {
          if (worker.current !== w) return;
          const data = event.data;
          const p = pending.current;
          if ("ready" in data) {
            ready.current = true;
            if (p) {
              window.clearTimeout(p.timer);
              p.timer = arm(p.key);
            }
            return;
          }
          if (!p || data.id !== p.id) return;
          window.clearTimeout(p.timer);
          pending.current = null;
          setRun(data.ok ? { status: "done", key: p.key, result: data.result, ms: data.ms } : { status: "error", key: p.key, error: data.error });
        };
        w.onerror = (event) => {
          if (worker.current !== w) return;
          const p = pending.current;
          kill();
          if (p) setRun({ status: "error", key: p.key, error: event.message || "The matcher stopped unexpectedly." });
        };
        worker.current = w;
      }
      const id = ++nextId.current;
      const runKey = keyOf(request.pattern, request.flags, request.text);
      pending.current = { id, key: runKey, timer: arm(runKey) };
      worker.current.postMessage({ id, ...request } satisfies RegexRequest);
    },
    [kill, arm],
  );

  useEffect(() => kill, [kill]);

  useEffect(() => {
    if (!compiled.ok) {
      kill();
      return;
    }
    const debounce = window.setTimeout(() => start({ pattern, flags, text }), 120);
    return () => window.clearTimeout(debounce);
  }, [compiled.ok, pattern, flags, text, start, kill]);

  const toggleFlag = (flag: string, on: boolean) => setFlags((current) => (on ? current + flag : current.replace(flag, "")));

  const current = run.status !== "waiting" && run.key === key ? run : null;
  const tokens = useMemo(() => (depth >= 1 && compiled.ok ? explain(pattern, flags) : []), [depth, compiled.ok, pattern, flags]);
  // the same array while the pattern stays, so the railroad isn't laid out again on every keystroke in the test text
  const drawn = useMemo(() => tokens.slice(0, 200), [tokens]);
  const literal = compiled.ok ? toLiteral(pattern, flags) : "";

  return (
    <>
      <div>
        <p className={k.banner}>SUMMON THE REGEX DEMON</p>
        <p className={k.muted}>JavaScript regular expressions, matched in a separate worker that is stopped after one second. Nothing leaves your browser.</p>
      </div>

      <div className={k.field}>
        <label className={k.label} htmlFor={patternId}>
          pattern
        </label>
        <div className={e.patternRow}>
          <span className={e.slash} aria-hidden="true">
            /
          </span>
          <input
            id={patternId}
            value={pattern}
            onChange={(event) => setPattern(event.target.value)}
            spellCheck={false}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            placeholder="\d+"
          />
          <span className={e.slash} aria-hidden="true">
            /{flags.length > 8 ? flags.slice(0, 8) + "…" : flags}
          </span>
        </div>
      </div>

      <div className={k.field}>
        <span className={k.label} id={`${patternId}-flags`}>
          flags
        </span>
        <div className={k.toolbar} role="group" aria-labelledby={`${patternId}-flags`}>
          {FLAGS.map((f) => (
            <Toggle key={f} checked={flags.includes(f)} onChange={(on) => toggleFlag(f, on)}>
              {f}
              {depth >= 2 && <span className={k.muted}> {FLAG_INFO[f].split(":")[0]}</span>}
            </Toggle>
          ))}
          {flags && !compiled.ok && <Button onClick={() => setFlags("")}>clear flags</Button>}
        </div>
        {depth >= 1 && flags && flags.length <= 8 && depth < 2 && (
          <span className={k.hint}>
            {[...flags].map((f) => FLAG_INFO[f]?.split(":")[0] ?? f).join(" · ")}
          </span>
        )}
      </div>

      {!compiled.ok && <Note tone="error">Not a valid pattern: {compiled.error}</Note>}

      <TextField label="test text" value={text} onChange={setText} multiline rows={5} maxLength={MAX_TEXT} placeholder="paste something to match against" />

      {compiled.ok && current?.status === "timeout" && (
        <Note tone="error">
          Stopped after {TIMEOUT_MS / 1000} second. A long input or excessive backtracking can cause a timeout.
          Try a shorter sample or simplify the pattern. The next edit starts a fresh matcher.
        </Note>
      )}
      {compiled.ok && current?.status === "error" && <Note tone="error">{current.error}</Note>}

      {compiled.ok && (
        <section aria-label="Matches" className={e.stack}>
          <div className={e.outHead}>
            <p role="status">
              {current?.status === "done" ? (
                <>
                  <span className={current.result.matches.length ? k.okText : k.warnText}>
                    {current.result.matches.length === 0
                      ? "No match."
                      : `${current.result.matches.length}${current.result.truncated ? "+" : ""} match${current.result.matches.length === 1 ? "" : "es"}`}
                  </span>
                  {!flags.includes("g") && current.result.matches.length === 1 && <span className={k.muted}> · first only, without g</span>}
                  {depth >= 2 && <span className={k.muted}> · {current.ms < 1 ? "<1" : Math.round(current.ms)} ms</span>}
                </>
              ) : current?.status === "error" ? (
                <span className={k.errText}>matching stopped</span>
              ) : current?.status === "timeout" ? (
                <span className={k.errText}>timed out</span>
              ) : (
                <span className={k.muted}>matching…</span>
              )}
            </p>
            <Toolbar label="Pattern actions">
              <CopyButton text={literal} label="copy as /literal/" />
              {(pattern !== SAMPLE.pattern || flags !== SAMPLE.flags || text !== SAMPLE.text) && (
                <Button
                  onClick={() => {
                    setPattern(SAMPLE.pattern);
                    setFlags(SAMPLE.flags);
                    setText(SAMPLE.text);
                  }}
                >
                  example
                </Button>
              )}
            </Toolbar>
          </div>
          {current?.status === "done" && text !== "" && <Highlighted text={text} matches={current.result.matches} />}
          {current?.status === "done" && current.result.truncated && <Note tone="warn">Showing the first {current.result.matches.length.toLocaleString("en-US")} matches.</Note>}
          {current?.status === "done" && current.result.matches.length > 0 && (
            <>
              <MatchTable result={current.result} withIndices={flags.includes("d")} />
              {current.result.matches.length > TABLE_ROWS && <p className={k.muted}>The table lists the first {TABLE_ROWS}.</p>}
            </>
          )}
        </section>
      )}

      {tokens.length > 0 && (
        <Section label="the pattern, drawn" meta="common syntax only">
          <Railroad tokens={drawn} />
          {depth >= 2 && (
            <ul className={e.tokens}>
              {tokens.slice(0, 80).map((t, i) => (
                <li key={i} className={e.token} style={{ paddingLeft: `min(${t.depth * 2}ch, 15%)` }}>
                  <code>{t.token}</code>
                  <span>{t.meaning}</span>
                </li>
              ))}
            </ul>
          )}
          {tokens.length > 200 && <p className={k.muted}>…and {tokens.length - 200} more. That is a lot of regex.</p>}
        </Section>
      )}

      {depth >= 2 && (
        <Section label="notes">
          <ul className={k.catalog}>
            <li>This is the JavaScript flavour. PCRE, Java and .NET differ on lookbehind, possessive quantifiers and named groups.</li>
            <li>A browser timeout alone can’t tell you how a server’s regex engine will behave.</li>
          </ul>
        </Section>
      )}

      {depth >= 2 && <Flavor lines={FLAVOR} />}

      <Next>
        <Cmd chip to={`/regex /^(a+)+$/ ${"a".repeat(32)}!`}>
          watch one time out
        </Cmd>
        <Cmd chip to="/json">
          format JSON
        </Cmd>
      </Next>
    </>
  );
}
