import { useCallback, useEffect, useId, useMemo, useRef, useState, type ClipboardEvent, type CSSProperties, type KeyboardEvent } from "react";
import { site } from "@/site";
import { useBlock } from "@/terminal/context";
import { Cmd, Next } from "@/terminal/present";
import type { SkillViewProps } from "../catalog";
import { Word, type WordOption } from "../greet/Word";
import { copyText } from "../hooks";
import { isRecord, useStored } from "../lib/storage";
import { Serious } from "../Serious";
import { Top } from "../ui";
import { heavy } from "../urgent";
import { admit, clean, LIMITS, openQuestion, readArgs, sameName, spelledOut, splitNames, yesOrNo } from "./docket";
import { draw, MODES, ready, sizeRange, type Draw, type Mode } from "./draw";
import { Machine, type MachineHandle } from "./Machine";
import type { Run, Seat } from "./apparatus";
import { verdictText, type Phase } from "./scene";
import { ACCEPTED, appealLine, LIABILITY, pickFrom, procedure, SCENARIO, SCENARIOS, scenarioOf, verdictWords, type ScenarioId } from "./words";
import s from "./decide.module.css";

/**
 * Delegated Accountability. The visitor has a decision they would rather not
 * make. They say what it is and who or what the candidates are; the
 * Accountability Delegation Engine picks, fairly, and the visitor has
 * something else to blame.
 *
 * The draw (draw.ts) happens the moment they delegate, from the browser's
 * cryptographic generator; the machine's sequence is theatre played over a
 * result already made. Nothing is sent anywhere. The last few groups of
 * candidates are kept in this browser so a team's stand-up rota is one
 * click away, and can be forgotten from here or /privacy.
 */

interface Entry {
  id: number;
  name: string;
}

interface Group {
  q: string;
  n: string[];
  m: Mode;
  s?: number;
}

interface Remembered {
  groups: Group[];
}

const NONE: Remembered = { groups: [] };
const KEEP = 5;

const sameGroup = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.some((y) => sameName(x, y)));

function cleanRemembered(raw: unknown): Remembered | undefined {
  if (!isRecord(raw) || !Array.isArray(raw.groups)) return undefined;
  const groups: Group[] = [];
  for (const g of raw.groups) {
    if (!isRecord(g) || !Array.isArray(g.n)) continue;
    const n = g.n.filter((x): x is string => typeof x === "string").map(clean).filter(Boolean).slice(0, LIMITS.names);
    if (n.length < 2) continue;
    const m = MODES.includes(g.m as Mode) ? (g.m as Mode) : "one";
    const q = typeof g.q === "string" ? g.q.slice(0, LIMITS.question) : "";
    // newest first: an older list under the same question, or the same list, is left out
    if (groups.some((k) => sameGroup(k.n, n) || (q && sameName(k.q, q)))) continue;
    groups.push({ q, n, m, s: typeof g.s === "number" && g.s >= 2 && g.s <= 99 ? Math.floor(g.s) : undefined });
    if (groups.length >= KEEP) break;
  }
  return { groups };
}

const MODE_OPTIONS: WordOption<Mode>[] = [
  { id: "one", label: "choose one", motif: "the chosen one" },
  { id: "council", label: "choose a few", motif: "the council" },
  { id: "order", label: "put them in order", motif: "corporate reorganisation" },
  { id: "teams", label: "split them into teams", motif: "divide and conquer" },
];

const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII"];

/** Ana; Ana and Ben; Ana, Ben and Carla. */
function together(names: string[]): string {
  if (names.length <= 2) return names.join(" and ");
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

function randomSeed(): number {
  const b = new Uint32Array(1);
  globalThis.crypto.getRandomValues(b);
  return b[0];
}

export default function DecideView({ args }: SkillViewProps) {
  const { block, depth } = useBlock();
  const start = useMemo(() => readArgs(args), [args]);
  const [question, setQuestion] = useState(start.question);
  const [entries, setEntries] = useState<Entry[]>(() => start.names.map((name, id) => ({ id, name })));
  const nextId = useRef(start.names.length);
  const [draft, setDraft] = useState("");
  const [mode, setMode] = useState<Mode>(start.mode);
  const [size, setSize] = useState(start.size ?? (start.mode === "council" ? 3 : 2));
  const [scenarioId, setScenarioId] = useState<ScenarioId | null>(null);
  const [run, setRun] = useState<Run | null>(null);
  const [settled, setSettled] = useState(false);
  const [sealed, setSealed] = useState(false);
  const [phase, setPhase] = useState<Phase>("done");
  const [hover, setHover] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(start.note ?? null);
  const [copied, setCopied] = useState(false);
  const [remembered, setRemembered] = useStored<Remembered>("act.decide", NONE, cleanRemembered);
  const first = useRef("");
  const runs = useRef(0);
  const machine = useRef<MachineHandle>(null);
  const figure = useRef<HTMLDivElement>(null);
  const questionField = useRef<HTMLInputElement>(null);
  const draftField = useRef<HTMLInputElement>(null);
  const preset = useRef(start.run && /^(Roll a d|Heads or tails)/.test(start.question) ? start.names.join("\n") : "");
  const questionId = useId();
  const docketId = useId();

  const names = useMemo(() => entries.map((e) => e.name), [entries]);
  const count = entries.length;
  const scenario = scenarioId && SCENARIO[scenarioId].question === question ? SCENARIO[scenarioId] : scenarioOf(question);
  const [lo, hi] = sizeRange(mode, count);
  const shownSize = mode === "council" || mode === "teams" ? Math.min(hi, Math.max(lo, size)) : 1;
  const ask = useMemo(() => ({ mode, count, size: shownSize }), [mode, count, shownSize]);
  const readiness = ready(ask, question);
  // a name still being typed counts as one: it will be, as soon as they decide
  const exec = mode === "one" && count + (clean(draft) ? 1 : 0) <= 1;
  const running = run !== null && !settled;
  const appeals = run?.appeals ?? 0;
  // someone's life isn't a low stake: the machine steps aside, however the question is put
  const serious = useMemo(() => [question, draft, ...names].some(heavy), [question, draft, names]);

  const seats = useMemo<Seat[]>(
    () =>
      exec
        ? count === 1 || (question.trim() && !openQuestion(question))
          ? [
              { id: -1, label: "Yes" },
              { id: -2, label: "No" },
            ]
          : []
        : entries.map((e) => ({ id: e.id, label: e.name })),
    [exec, entries, count, question],
  );

  /** Anything changed on the docket: the verdict no longer applies. */
  const reset = useCallback(() => {
    setRun(null);
    setSettled(false);
    setSealed(false);
    setPhase("done");
    setCopied(false);
    first.current = "";
  }, []);

  const add = useCallback(
    (incoming: string[]) => {
      if (!incoming.length) return;
      setEntries((current) => {
        const r = admit(
          current.map((e) => e.name),
          incoming,
        );
        const added = r.names.slice(current.length).map((name) => ({ id: nextId.current++, name }));
        const said: string[] = [];
        if (r.duplicates.length) said.push(r.duplicates.length === 1 ? `${r.duplicates[0]} is already in. Nobody gets two tickets.` : `${r.duplicates.length} duplicates left out. Nobody gets two tickets.`);
        if (r.overflow) said.push(`The machine seats ${LIMITS.names}. ${r.overflow} didn't fit.`);
        setNotice(said.length ? said.join(" ") : null);
        return added.length ? [...current, ...added] : current;
      });
      reset();
    },
    [reset],
  );

  const remove = (id: number) => {
    setEntries((current) => current.filter((e) => e.id !== id));
    setNotice(null);
    reset();
    draftField.current?.focus();
  };

  const remember = useCallback(() => {
    if (count < 2 || names.join("\n") === preset.current) return;
    setRemembered((r) => ({
      // one group per question (the newest list wins), or per list when there's no question
      groups: [
        { q: question.trim(), n: names, m: mode, s: mode === "council" || mode === "teams" ? shownSize : undefined },
        ...r.groups.filter((g) => !sameGroup(g.n, names) && !(question.trim() && sameName(g.q, question.trim()))),
      ].slice(0, KEEP),
    }));
  }, [count, names, question, mode, shownSize, setRemembered]);

  const delegate = useCallback(() => {
    if (serious) return;
    if (!readiness.ok) {
      setNotice(readiness.reason);
      return;
    }
    // the draw: made now, before any of the theatre, and never touched again
    const result: Draw = draw(ask);
    const appeals = run && run.mode === mode ? run.appeals + 1 : 0;
    if (!run) remember();
    setRun({ id: ++runs.current, draw: result, mode, seed: randomSeed(), appeals });
    setSettled(false);
    setSealed(false);
    setCopied(false);
    setNotice(null);
    const el = figure.current;
    if (el) {
      const r = el.getBoundingClientRect();
      if (r.top < 0 || r.bottom > window.innerHeight) el.scrollIntoView?.({ block: "center", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    }
  }, [serious, readiness, ask, run, mode, remember]);
  const delegateRef = useRef(delegate);
  delegateRef.current = delegate;

  // arrived with enough to decide (/decide tea or coffee, /coin): decide at once.
  // Not tied to block.fresh, which can lapse before this chunk has loaded;
  // arguments only ever come from a command just typed or a shortcut's page.
  const autorun = useRef(start.run);
  useEffect(() => {
    if (autorun.current) {
      // after the terminal has brought the new block into view, so the machine can be seen deciding
      const timer = window.setTimeout(() => {
        if (!autorun.current) return;
        autorun.current = false;
        delegateRef.current();
      }, 650);
      return () => window.clearTimeout(timer);
    } else if (block.fresh && window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
      (question ? draftField : questionField).current?.focus({ preventScroll: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, on arrival
  }, []);

  // while it deliberates, any key or tap skips to the verdict
  useEffect(() => {
    if (!running) return;
    const skip = (e: Event) => {
      if (e instanceof KeyboardEvent && (e.metaKey || e.ctrlKey || e.altKey || e.key === "Tab" || e.key === "Shift")) return;
      machine.current?.skip();
    };
    window.addEventListener("keydown", skip);
    window.addEventListener("pointerdown", skip);
    return () => {
      window.removeEventListener("keydown", skip);
      window.removeEventListener("pointerdown", skip);
    };
  }, [running]);

  // the controls swap as the machine works (delegate → the verdict's actions → delegate again), and the
  // button just pressed is often the one that goes: the keyboard moves to what took its place
  const controls = useRef<HTMLDivElement>(null);
  const inControls = useRef(false);
  const delegateButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const el = controls.current;
    const lost = !document.activeElement || document.activeElement === document.body;
    if (!el || !lost || !inControls.current) return;
    (settled ? el.querySelector("button") : delegateButton.current)?.focus({ preventScroll: true });
  }, [settled, sealed, run]);

  const onSettle = useCallback((id: number) => {
    setSettled((was) => was || id === runs.current);
  }, []);

  // ───────── the verdict ─────────

  const verdict = useMemo(() => {
    if (!run) return null;
    const d = run.draw;
    const alone = d.kind === "exec" && count === 1 ? names[0] : undefined;
    const words = verdictWords(d, run.mode, scenario, run.seed, alone);
    let chosen = "";
    if (d.kind === "one") chosen = names[d.index] ?? "";
    else if (d.kind === "exec") chosen = d.yes ? "Yes" : "No";
    else if (d.kind === "council") chosen = together(d.indices.map((i) => names[i]));
    else if (d.kind === "order") chosen = names[d.order[0]] ?? "";
    return { words, chosen, named: d.kind === "one" || d.kind === "exec" };
  }, [run, names, count, scenario]);

  useEffect(() => {
    if (settled && verdict && !first.current) first.current = verdict.chosen;
  }, [settled, verdict]);

  const appeal = run && settled ? appealLine(run.appeals, scenario, first.current && first.current !== verdict?.chosen ? first.current : "") : null;
  const line = sealed ? pickFrom(ACCEPTED, run?.seed ?? 0, 4) : (appeal ?? verdict?.words.line ?? "");

  const transcript = useMemo(() => {
    if (!run || !verdict) return "";
    const d = run.draw;
    const lines: string[] = [];
    const q = question.trim() || (d.kind === "exec" && count === 1 ? `${names[0]}?` : "");
    if (q) lines.push(q);
    if (d.kind === "one" || d.kind === "exec") lines.push(`→ ${verdictText(verdict.chosen)}`);
    else if (d.kind === "council") lines.push(`→ ${verdict.chosen}.`);
    else if (d.kind === "order") d.order.forEach((index, r) => lines.push(`${String(r + 1).padStart(2, " ")}. ${names[index]}`));
    else d.teams.forEach((team, k) => lines.push(`Team ${ROMAN[k]}: ${team.map((i) => names[i]).join(", ")}`));
    lines.push("", `${verdict.words.kicker}, by the Accountability Delegation Engine at ${site.url.replace(/^https:\/\//, "")}/decide. All blame may be redirected to CrisGPT.`);
    return lines.join("\n");
  }, [run, verdict, question, names, count]);

  const copy = async () => {
    if (await copyText(transcript)) setCopied(true);
  };
  // "copied" goes back by itself, and no timer outlives the view
  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 1800);
    return () => window.clearTimeout(timer);
  }, [copied]);

  // ───────── input ─────────

  const onDraft = (value: string) => {
    // a comma or semicolon seats everything before it
    if (/[,;\t]/.test(value)) {
      const parts = value.split(/[,;\t]/);
      const rest = parts.pop() ?? "";
      add(parts.map(clean).filter(Boolean));
      setDraft(rest.replace(/^\s+/, ""));
      return;
    }
    setDraft(value);
  };

  // delegate once the docket has caught up with what was just typed
  const [pending, setPending] = useState(false);
  useEffect(() => {
    if (!pending) return;
    setPending(false);
    delegate();
  }, [pending, delegate]);

  /**
   * Every way of saying "go": the button, ⏎, ⌘⏎. What's typed but not entered
   * counts, and so do the options a question spells out ("tea or coffee?").
   */
  const decide = () => {
    const typed = splitNames(draft);
    if (typed.length) {
      setDraft("");
      add(typed);
      return setPending(true);
    }
    const told = count === 0 ? spelledOut(question) : null;
    if (told?.names.length) {
      if (told.question) setQuestion(told.question);
      add(told.names);
      if (told.names.length > 1) return setPending(true);
      return draftField.current?.focus();
    }
    delegate();
  };

  const addDraft = () => {
    add(splitNames(draft));
    setDraft("");
    draftField.current?.focus();
  };

  const onDraftKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" && !e.nativeEvent.isComposing) {
      e.preventDefault();
      if (!clean(draft) || e.metaKey || e.ctrlKey) decide();
      else addDraft();
    } else if (e.key === "Backspace" && draft === "" && entries.length) {
      e.preventDefault();
      const last = entries[entries.length - 1];
      setEntries((current) => current.slice(0, -1));
      setDraft(last.name);
      setNotice(null);
      reset();
    }
  };

  const onPaste = (e: ClipboardEvent<HTMLInputElement>) => {
    const text = e.clipboardData.getData("text");
    if (!/[\n,;\t]/.test(text)) return;
    e.preventDefault();
    add(splitNames(draft + text));
    setDraft("");
  };

  const onQuestionKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
    e.preventDefault();
    // a question that needs nothing more, a yes or a no or its own options: straight to the machine
    if (e.metaKey || e.ctrlKey || (count === 0 && !draft.trim() && (spelledOut(question).names.length > 0 || yesOrNo(question)))) decide();
    else draftField.current?.focus();
  };

  // a list pasted into the question is still a list
  const onQuestionPaste = (e: ClipboardEvent<HTMLInputElement>) => {
    const text = e.clipboardData.getData("text").trim();
    if (!/[\n\t]/.test(text)) return;
    e.preventDefault();
    add(splitNames(text));
    draftField.current?.focus();
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && !(e.target instanceof HTMLInputElement)) {
      e.preventDefault();
      decide();
    }
  };

  const startWith = (id: ScenarioId) => {
    const sc = SCENARIO[id];
    setScenarioId(id);
    setQuestion(sc.question);
    reset();
    if (id === "yesno") {
      setEntries([]);
      setMode("one");
      questionField.current?.focus();
    } else draftField.current?.focus();
  };

  const restore = (g: Group) => {
    setQuestion(g.q);
    setScenarioId(null);
    setEntries(g.n.map((name) => ({ id: nextId.current++, name })));
    setMode(g.m);
    if (g.s) setSize(g.s);
    setNotice(null);
    reset();
    draftField.current?.focus();
  };

  const clearAll = () => {
    setQuestion("");
    setScenarioId(null);
    setEntries([]);
    setDraft("");
    setNotice(null);
    reset();
    questionField.current?.focus();
  };

  const changeCandidates = () => {
    reset();
    draftField.current?.focus();
  };

  const forgetAll = () => {
    setRemembered(NONE);
    setNotice("Forgotten. The machine never knew them anyway.");
  };

  // ───────── what the plate says ─────────

  const liability = sealed ? LIABILITY.accepted : settled ? LIABILITY.machine : running ? LIABILITY.pending : LIABILITY.yours;
  const steps = run ? procedure(run.seed) : [];
  const status = running ? (phase === "intake" ? steps[0] : phase === "deliberate" ? steps[1] : steps[2]) : null;
  const multi = run && settled && verdict && !verdict.named;
  const empty = count === 0 && !question.trim();
  const placeholder = exec && count === 0 && question.trim() && !openQuestion(question) ? "or leave it empty for a yes or a no" : scenario.placeholder;

  const head = (
    <>
      <span>A.D.E.{depth >= 1 && <span className={s.wide}> · Accountability Delegation Engine</span>}</span>
      <span>
        {exec && seats.length ? "Candidates · yes, no" : `Candidates · ${String(count).padStart(2, "0")}`}
        {appeals > 0 && (
          <span>
            {" "}
            · Appeals <Scratches n={appeals} />
            <span className="visually-hidden">{appeals}</span>
          </span>
        )}
      </span>
    </>
  );
  const foot = (
    <>
      <span className={s.wide}>Entropy · web crypto</span>
      <span className={s.status} aria-hidden="true">
        {status && (
          <span key={status} className={s.step}>
            {status}…
          </span>
        )}
      </span>
      <span data-liability={liability}>Liability · {liability}</span>
    </>
  );

  return (
    <div className={s.decide} onKeyDown={onKeyDown}>
      <Top name="Delegated Accountability">Make it the algorithm's fault.</Top>

      <div className={s.docket}>
        <label className={s.srOnly} htmlFor={questionId}>
          What are we deciding?
        </label>
        <input
          ref={questionField}
          id={questionId}
          className={s.question}
          value={question}
          onChange={(e) => {
            setQuestion(e.target.value.slice(0, LIMITS.question));
            if (run) reset();
          }}
          onKeyDown={onQuestionKey}
          onPaste={onQuestionPaste}
          placeholder="What are we deciding?"
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="next"
        />

        <div className={s.candidates} hidden={heavy(question)} onClick={(e) => e.target === e.currentTarget && draftField.current?.focus()}>
          <span className={s.label} id={docketId}>
            {exec && count === 1 ? "Ruling on" : "Candidates"}
          </span>
          <ul className={s.names} aria-labelledby={docketId}>
            {entries.map((e) => (
              <li key={e.id} data-lit={e.id === hover || undefined} data-seated={e.id >= start.names.length || undefined}>
                <button type="button" className={s.entry} onClick={() => remove(e.id)} onPointerEnter={() => setHover(e.id)} onPointerLeave={() => setHover(null)} onFocus={() => setHover(e.id)} onBlur={() => setHover(null)} aria-label={`Remove ${e.name}`} title="Remove">
                  {e.name}
                </button>
              </li>
            ))}
            <li className={s.draftHold}>
              <input
                ref={draftField}
                className={s.draft}
                value={draft}
                onChange={(e) => onDraft(e.target.value)}
                onKeyDown={onDraftKey}
                onPaste={onPaste}
                placeholder={count ? "another" : placeholder}
                aria-label="Add a candidate"
                autoComplete="off"
                spellCheck={false}
                enterKeyHint="enter"
                maxLength={LIMITS.length * 4}
                size={Math.max(8, Math.min(40, (draft || (count ? "another" : placeholder)).length + 1))}
              />
              {clean(draft) && (
                <button type="button" className={s.addDraft} onClick={addDraft}>
                  add
                </button>
              )}
            </li>
          </ul>
        </div>

        <p className={s.hint} aria-live="polite" hidden={serious}>
          {notice ??
            (exec && count === 1 ? (
              "One candidate isn't a decision. The machine will rule on it: yes or no."
            ) : (
              <>
                Add them one at a time, or paste a list.
                <span className={s.keys}> ⏎ adds, ⏎ again decides.</span>
              </>
            ))}
        </p>

        {empty && !serious && (
          <p className={s.starts}>
            <span className={s.label}>Perhaps</span>
            {SCENARIOS.map((sc) => (
              <button key={sc.id} type="button" onClick={() => startWith(sc.id)}>
                {sc.start}
              </button>
            ))}
          </p>
        )}
        {count === 0 && !run && remembered.groups.length > 0 && (
          <p className={s.starts}>
            <span className={s.label}>Again</span>
            {remembered.groups.map((g, i) => (
              <button key={i} type="button" onClick={() => restore(g)} title={g.n.join(", ")}>
                {(g.q || g.n.slice(0, 3).join(", ")).replace(/\?$/, "")} <span className={s.count}>{g.n.length}</span>
              </button>
            ))}
            <button type="button" className={s.forget} onClick={forgetAll}>
              forget these
            </button>
          </p>
        )}
      </div>

      <div ref={figure} hidden={serious}>
        <Machine
          ref={machine}
          seats={seats}
          ghost={exec}
          run={run}
          name={run && verdict?.named ? verdictText(verdict.chosen) : null}
          kicker={verdict?.named ? (sealed ? "Final*" : verdict.words.kicker) : null}
          line={
            <>
              {line}
              {sealed && <span className={s.footnote}>*until you disagree with it</span>}
            </>
          }
          settled={settled}
          sealed={sealed}
          highlight={hover}
          head={head}
          foot={foot}
          onHover={setHover}
          onPhase={setPhase}
          onSettle={onSettle}
        />
      </div>

      <p className={s.srOnly} aria-live="assertive">
        {settled && verdict ? `${verdict.words.kicker}${verdict.named || run?.draw.kind === "council" ? `: ${verdict.chosen}` : ""}. ${line}` : ""}
      </p>

      {multi && run && verdict && (
        <section className={s.ruling} aria-label="Verdict">
          <p className={s.kicker}>{sealed ? "Final*" : verdict.words.kicker}</p>
          {run.draw.kind === "council" && <p className={s.council}>{verdict.chosen}.</p>}
          {run.draw.kind === "order" && (
            <ol className={s.order} style={{ "--rows": Math.ceil(count / (count > 12 ? 3 : count > 5 ? 2 : 1)) } as CSSProperties}>
              {run.draw.order.map((index, r) => (
                <li key={index} data-first={r === 0 || undefined}>
                  <span className={s.rank}>{String(r + 1).padStart(2, "0")}</span>
                  {names[index]}
                </li>
              ))}
            </ol>
          )}
          {run.draw.kind === "teams" && (
            <div className={s.teams}>
              {run.draw.teams.map((team, k) => (
                <div key={k} className={s.team} data-team={k}>
                  <p className={s.teamName}>Team {ROMAN[k]}</p>
                  <ul>
                    {team.map((i) => (
                      <li key={i}>{names[i]}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
          <p className={s.line}>
            {line}
            {sealed && <span className={s.footnote}>*until you disagree with it</span>}
          </p>
        </section>
      )}

      <div
        ref={controls}
        className={s.controls}
        onFocus={() => (inControls.current = true)}
        onBlur={(e) => {
          // a button removed while focused blurs with nowhere to go: that isn't the visitor leaving
          if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget as Node)) inControls.current = false;
        }}
      >
        {serious ? (
          <Serious>This isn’t one for a machine.</Serious>
        ) : settled ? (
          <div className={s.actions}>
            {!sealed && (
              <button type="button" className={s.primary} onClick={() => setSealed(true)}>
                accept the verdict
              </button>
            )}
            <button type="button" className={sealed ? s.primary : s.action} onClick={sealed ? clearAll : decide}>
              {sealed ? "decide something else" : "decide again"}
            </button>
            <button type="button" className={s.action} onClick={changeCandidates}>
              change the candidates
            </button>
            <button type="button" className={s.action} onClick={copy}>
              {copied ? <span className={s.done}>copied</span> : "copy the verdict"}
            </button>
          </div>
        ) : (
          <>
            <p className={s.sentence}>
              <span className={s.dim}>The machine will </span>
              <Word
                value={mode}
                shown={mode === "one" ? "choose one" : mode === "council" ? "choose" : mode === "order" ? "put them in order" : "split them into"}
                options={MODE_OPTIONS}
                label="What the machine does"
                onChoose={(m) => {
                  setMode(m);
                  if (m === "council") setSize((v) => Math.max(v, 2));
                  setNotice(null);
                  reset();
                }}
              />
              {(mode === "council" || mode === "teams") && (
                <span className={s.size}>
                  <button type="button" aria-label="Fewer" disabled={shownSize <= lo} onClick={() => (setSize(shownSize - 1), reset())}>
                    ‹
                  </button>
                  <span aria-live="polite">{shownSize}</span>
                  <button type="button" aria-label="More" disabled={shownSize >= hi} onClick={() => (setSize(shownSize + 1), reset())}>
                    ›
                  </button>
                </span>
              )}
              {mode === "teams" && <span> teams</span>}
              <span className={s.dim}>.</span>
            </p>
            <button ref={delegateButton} type="button" className={s.delegate} onClick={running ? () => machine.current?.skip() : decide} aria-disabled={(!readiness.ok && !clean(draft)) || undefined} data-running={running || undefined}>
              <span>{running ? "Deciding" : "Decide for me"}</span>
              <kbd aria-hidden="true">{running ? "skip" : "⏎"}</kbd>
            </button>
          </>
        )}
      </div>

      <p className={s.fine}>
        For lunch, stand-ups, games and other low stakes. Not for health, money, jobs or anyone's safety.
        {depth >= 2 && (
          <>
            {" "}
            The draw happens the instant you ask, from your browser's cryptographic random source, with every candidate given exactly the
            same chance. The deliberation is theatre. Like most deliberation.
          </>
        )}
        {remembered.groups.length > 0 && depth >= 1 && (
          <>
            {" "}
            The last few groups you gave it stay in this browser, and nowhere else (<Cmd to="/privacy">/privacy</Cmd>).
          </>
        )}
      </p>

      {/* "then get on with it" is not something to say under that */}
      {!serious && (
        <Next>
          <Cmd chip to="/duck">
            talk it through first
          </Cmd>
          <Cmd chip to="/focus">
            then get on with it
          </Cmd>
        </Next>
      )}
    </div>
  );
}

/** Appeals scratched into the plate, five to a gate, as a cell wall keeps count. */
function Scratches({ n }: { n: number }) {
  const gates = Math.ceil(Math.min(n, 30) / 5);
  const shown = Math.min(n, 30);
  return (
    <svg className={s.scratches} viewBox={`0 0 ${gates * 11} 10`} style={{ width: `${gates * 0.75}rem` }} aria-hidden="true">
      {Array.from({ length: gates }, (_, g) => {
        const k = Math.min(5, shown - g * 5);
        return (
          <g key={g}>
            {Array.from({ length: Math.min(4, k) }, (_, i) => (
              <line key={i} x1={g * 11 + 1.5 + i * 2} x2={g * 11 + 1.2 + i * 2 + (i % 2) * 0.6} y1="1" y2="9" />
            ))}
            {k === 5 && <line x1={g * 11} x2={g * 11 + 8.5} y1="7.5" y2="2.5" />}
          </g>
        );
      })}
    </svg>
  );
}
