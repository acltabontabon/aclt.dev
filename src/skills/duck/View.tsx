import { useCallback, useEffect, useId, useMemo, useReducer, useRef, useState } from "react";
import { useBlock } from "@/terminal/context";
import { Cmd } from "@/terminal/present";
import { modeOf, type SkillViewProps } from "../catalog";
import { Word } from "../greet/Word";
import { copyText, download, useMounted } from "../hooks";
import { Serious } from "../Serious";
import { Top } from "../ui";
import { heavy } from "../urgent";
import { Pond, type PondHandle } from "./Pond";
import { PATHS, PROMPT, type Path } from "./prompts";
import { EMPTY, hasNotes, nextPrompt, pathFor, reduce, sections, summary, suspect, type Ending, type Thinking } from "./thinking";
import type { PondLight } from "./water";
import { arrival, LINES, Speaker, type Moment, type Voice } from "./words";
import { Note, Surface, Written, type SurfaceHandle } from "./Writing";
import s from "./duck.module.css";

/**
 * Rubber Duck Therapy: a small pond to think out loud beside. Write whatever
 * is tangled, in any order; set each thought down and it floats on the water
 * as a small light. Ask for a question when one would help. Stop whenever
 * it's clear: the water settles, the thoughts line up, and the notes are
 * yours to copy. Nothing is kept: the session lives in this component and
 * goes with it.
 *
 * The duck reads nothing it pretends to understand. It notices a handful of
 * literal words (and quotes them), it turns towards the page while you
 * write, and it is otherwise a duck.
 */

/** `/duck decision`: start with a question of that kind. */
const STARTS: Record<string, Path> = {
  bug: "understand",
  debug: "understand",
  problem: "understand",
  stuck: "assume",
  assumptions: "assume",
  simplify: "simplify",
  smaller: "simplify",
  complicated: "simplify",
  decision: "decide",
  decide: "decide",
  architecture: "decide",
  tradeoff: "decide",
  next: "forward",
};

const ENDINGS: { id: Ending; label: string }[] = [
  { id: "solved", label: "I figured it out." },
  { id: "next", label: "I know what to try next." },
  { id: "enough", label: "That's enough thinking for now." },
];

const CONCLUDE: Record<Ending, { question: string; aside: string }> = {
  solved: { question: "What was it?", aside: "One honest sentence. Future you will search for it." },
  next: { question: "What will you try next?", aside: "Small enough to fail in ten minutes." },
  enough: { question: "Where are you leaving it?", aside: "Optional. A breadcrumb for whoever picks this up. Probably you." },
};

const AFTER = ["Go on.", "And then?", "What else?", "Keep going.", "Mm."];

/** The conclusion's light on the water. */
const CONCLUSION = -1;

export default function DuckView({ args }: SkillViewProps) {
  const { block, depth } = useBlock();
  const mounted = useMounted();
  const start = useMemo(() => {
    const { mode, rest } = modeOf(args, Object.keys(STARTS));
    if (mode && !rest.trim()) return { path: STARTS[mode], text: "" };
    return { path: null, text: args.join(" ").trim() };
  }, [args]);

  const [thinking, dispatch] = useReducer(reduce, start.path, (path): Thinking => (path ? reduce(EMPTY, { type: "ask", path }) : EMPTY));
  const [draft, setDraft] = useState(start.text);
  const [voice, setVoice] = useState<Voice>(() => ({ text: arrival(block.seed), key: 0, hold: true }));
  const [highlight, setHighlight] = useState<number | null>(null);
  const [writing, setWriting] = useState(false);
  const [closing, setClosing] = useState(false);
  const [forgetting, setForgetting] = useState(false);
  const [mac, setMac] = useState(true);

  const speaker = useRef<Speaker | null>(null);
  speaker.current ??= new Speaker(block.seed);
  const pond = useRef<PondHandle>(null);
  const surface = useRef<SurfaceHandle>(null);
  const ending = useRef<SurfaceHandle>(null);
  // the buttons that open and close a question go away when pressed: these are where the keyboard goes instead
  const firstEnding = useRef<HTMLButtonElement>(null);
  const keepIt = useRef<HTMLButtonElement>(null);
  const forgetNow = useRef<HTMLButtonElement>(null);
  const pause = useRef(0);
  const lastSpoke = useRef(-2);
  const quoted = useRef(new Set<string>());
  const skipped = useRef(false);
  const fieldId = useId();
  const asideId = useId();
  const endId = useId();

  const hushed = useRef(false);
  const say = useCallback((moment: Moment, vars?: Record<string, string>) => {
    if (hushed.current) return;
    const text = speaker.current!.say(moment, vars);
    setVoice((v) => ({ text, key: v.key + 1 }));
  }, []);

  // a fresh /duck, typed at a keyboard: the cursor goes straight to the page
  useEffect(() => {
    setMac(/Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent));
    if (block.fresh && window.matchMedia("(hover: hover) and (pointer: fine)").matches) surface.current?.focus();
    return () => window.clearTimeout(pause.current);
  }, [block.fresh]);

  const prompt = thinking.prompt ? PROMPT[thinking.prompt] : null;
  const { entries } = thinking;
  // the duck keeps its remarks to itself when what was written is about someone's life
  const serious = useMemo(() => entries.some((entry) => heavy(entry.text)), [entries]);
  hushed.current = serious;
  // the duck's jokes, and where it sends people next, are for smaller things
  const asides = depth >= 1 && !serious;
  const conclusion = thinking.conclusion.trim();

  // the thoughts on the water, and the conclusion's light once there is one
  const lights = useMemo<PondLight[]>(() => {
    const list: PondLight[] = entries.map((e) => ({ id: e.id, kind: e.kind }));
    if (thinking.ending && conclusion) list.push({ id: CONCLUSION, kind: "conclusion" });
    return list;
  }, [entries, thinking.ending, conclusion]);

  // whatever just arrived on the water lands with a ring
  const known = useRef(new Set<number>());
  useEffect(() => {
    const ids = new Set(lights.map((l) => l.id));
    for (const id of ids) if (!known.current.has(id)) pond.current?.drop(id);
    known.current = ids;
  }, [lights]);

  // ───────── writing ─────────

  const type = (value: string) => {
    setDraft(value);
    pond.current?.typing();
    window.clearTimeout(pause.current);
    // a pause mid-thought: the duck tilts its head, and waits
    if (value.trim()) pause.current = window.setTimeout(() => pond.current?.wonder(1.8), 2800);
  };

  const setDown = () => {
    const text = draft;
    if (!text.trim()) return;
    const index = entries.length;
    dispatch({ type: "write", text });
    setDraft("");
    window.clearTimeout(pause.current);
    const word = suspect(text);
    if (heavy(text)) setVoice((v) => ({ text: null, key: v.key + 1 }));
    else if (word && !quoted.current.has(word.toLowerCase())) {
      quoted.current.add(word.toLowerCase());
      say("suspect", { word });
      lastSpoke.current = index;
      pond.current?.wonder(2.4);
    } else if (index === 11) {
      say("long");
      lastSpoke.current = index;
    } else if (speaker.current!.speaks(index, lastSpoke.current)) {
      say("capture");
      lastSpoke.current = index;
    }
    surface.current?.focus();
  };

  const ask = (path?: Path) => {
    if (!nextPrompt(thinking, path ?? thinking.path)) return say("spent");
    dispatch({ type: "ask", path });
    pond.current?.wonder(2.4);
    surface.current?.focus();
  };

  const another = () => {
    if (!nextPrompt(thinking, prompt?.path ?? thinking.path)) {
      dispatch({ type: "dismiss" });
      return say("spent");
    }
    dispatch({ type: "another" });
    if (!skipped.current) {
      skipped.current = true;
      say("skip");
    }
    pond.current?.wonder(1.6);
    surface.current?.focus();
  };

  const dismiss = () => {
    dispatch({ type: "dismiss" });
    surface.current?.focus();
  };

  // ───────── ending ─────────

  const end = (how: Ending) => {
    if (draft.trim()) {
      dispatch({ type: "write", text: draft });
      setDraft("");
    }
    dispatch({ type: "end", ending: how });
    setClosing(false);
    say(how);
    window.setTimeout(() => ending.current?.focus(), 0);
  };

  const resume = () => {
    dispatch({ type: "resume" });
    say("resume");
    window.setTimeout(() => surface.current?.focus(), 0);
  };

  const forget = () => {
    dispatch({ type: "forget" });
    setDraft("");
    setClosing(false);
    setForgetting(false);
    setHighlight(null);
    quoted.current.clear();
    say("forget");
    window.setTimeout(() => surface.current?.focus(), 0);
  };

  const copy = async () => {
    if (await copyText(summary(thinking))) say("copied");
  };

  const pick = useCallback((id: number) => {
    setHighlight(id);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    document.getElementById(`duck-note-${id}`)?.scrollIntoView({ block: "nearest", behavior: reduce ? "auto" : "smooth" });
  }, []);
  const onPoke = useCallback(() => say("poke"), [say]);
  const noop = useCallback(() => {}, []);

  // what a question would be about: the one on the page, or where the duck would go next
  const about: Path = prompt ? prompt.path : pathFor(thinking);
  const asked = (path: Path) => thinking.asked.some((id) => PROMPT[id]?.path === path);
  const placeholder = prompt ? "" : entries.length === 0 ? "Start anywhere. A bug, a decision, a feeling that something is off." : AFTER[entries.length % AFTER.length];
  const keys = mounted ? (mac ? "⌘↵" : "Ctrl+↵") : null;

  return (
    <div className={s.duck}>
      <div className={s.spread} data-ending={thinking.ending ?? undefined}>
        <div className={s.top}>
          <Top name="Rubber Duck Therapy">Explain it to the duck. Answers not included.</Top>
        </div>
        <div className={s.pondHold}>
          <Pond
            ref={pond}
            lights={lights}
            ending={thinking.ending !== null}
            highlight={highlight}
            writing={writing}
            seed={block.seed}
            voice={voice}
            onPoke={onPoke}
            onSplash={noop}
            onHover={setHighlight}
            onPick={pick}
          />
        </div>

        <div className={s.page}>
          {!thinking.ending && entries.length > 0 && (
            <div className={s.notes}>
              {entries.map((entry) => (
                <Note
                  key={entry.id}
                  entry={entry}
                  lit={highlight === entry.id}
                  onHover={setHighlight}
                  onEdit={(text) => dispatch({ type: "edit", id: entry.id, text })}
                  onKind={(kind) => dispatch({ type: "kind", id: entry.id, kind })}
                />
              ))}
            </div>
          )}

          {serious && <Serious>That sounds heavier than anything a duck can help with.</Serious>}

          {!thinking.ending && !closing && (
            <div className={s.compose} data-asking={prompt ? true : undefined}>
              {prompt ? (
                <div className={s.ask} key={prompt.id}>
                  <label htmlFor={fieldId} className={s.question}>
                    {prompt.text}
                  </label>
                  {asides && prompt.aside && (
                    <p className={s.aside} id={asideId}>
                      {prompt.aside}
                    </p>
                  )}
                  {prompt.path === "decide" && asides && (
                    <p className={s.aside}>
                      Still torn between options? <Cmd to="/decide" className={s.link}>/decide</Cmd> will pick, and take the blame.
                    </p>
                  )}
                </div>
              ) : (
                <label htmlFor={fieldId} className={entries.length ? s.hidden : s.question}>
                  {entries.length ? "Your next thought" : "What's on your mind?"}
                </label>
              )}

              <Surface
                ref={surface}
                id={fieldId}
                value={draft}
                onChange={type}
                onSubmit={setDown}
                onEscape={prompt ? dismiss : () => surface.current?.el()?.blur()}
                onFocus={() => setWriting(true)}
                onBlur={() => setWriting(false)}
                placeholder={placeholder}
                describedBy={prompt && asides && prompt.aside ? asideId : undefined}
                rows={entries.length || prompt ? 2 : 3}
              />

              <div className={s.actions}>
                <span className={s.lead}>
                  {draft.trim() && (
                    <button type="button" className={s.act} data-strong onClick={setDown}>
                      set it down {keys && <kbd className={s.kbd}>{keys}</kbd>}
                    </button>
                  )}
                  <span className={s.phrase}>
                    <button type="button" className={s.act} onClick={() => (prompt ? another() : ask())}>
                      {prompt ? "another question" : "ask me something"}
                    </button>
                    <span className={s.about}>
                      about <Word value={about} shown={PATHS.find((p) => p.id === about)!.label} options={PATHS} label="What to ask about" onChoose={ask} />
                    </span>
                  </span>
                  {prompt && (
                    <button type="button" className={s.act} onClick={dismiss}>
                      never mind
                    </button>
                  )}
                </span>
                <button
                  type="button"
                  className={s.act}
                  onClick={() => {
                    setClosing(true);
                    window.setTimeout(() => firstEnding.current?.focus(), 0);
                  }}
                >
                  I'm done thinking
                </button>
              </div>
            </div>
          )}

          {!thinking.ending && closing && (
            <div className={s.closing}>
              <p className={s.question}>How did it end?</p>
              <ul className={s.endings}>
                {ENDINGS.map((e, i) => (
                  <li key={e.id}>
                    <button ref={i === 0 ? firstEnding : undefined} type="button" className={s.endingChoice} onClick={() => end(e.id)}>
                      {e.label}
                    </button>
                  </li>
                ))}
              </ul>
              <div className={s.actions}>
                <button
                  type="button"
                  className={s.act}
                  onClick={() => {
                    setClosing(false);
                    window.setTimeout(() => surface.current?.focus(), 0);
                  }}
                >
                  actually, keep thinking
                </button>
              </div>
            </div>
          )}

          {thinking.ending && (
            <div className={s.resolution}>
              <label htmlFor={endId} className={s.question}>
                {CONCLUDE[thinking.ending].question}
              </label>
              {!serious && <p className={s.aside}>{CONCLUDE[thinking.ending].aside}</p>}
              <Surface
                ref={ending}
                id={endId}
                value={thinking.conclusion}
                onChange={(text) => {
                  dispatch({ type: "conclude", text });
                  pond.current?.typing();
                }}
                onSubmit={() => ending.current?.el()?.blur()}
                onFocus={() => setWriting(true)}
                onBlur={() => setWriting(false)}
                rows={1}
              />

              {hasNotes(thinking) ? (
                <section className={s.handover} aria-label="Your notes">
                  {sections(thinking).map((section) => (
                    <div key={section.heading} className={s.section}>
                      <p className={s.sectionHead}>{section.heading}</p>
                      <div className={s.sectionBody}>
                        {section.list ? (
                          <ul className={s.items}>
                            {section.items.map((item, i) => (
                              <li key={i}>
                                <Written text={item} />
                              </li>
                            ))}
                          </ul>
                        ) : (
                          section.items.map((item, i) => <Written key={i} text={item} />)
                        )}
                      </div>
                    </div>
                  ))}
                  <div className={s.actions}>
                    <span className={s.lead}>
                      <button type="button" className={s.act} data-strong onClick={copy}>
                        copy as Markdown
                      </button>
                      <button type="button" className={s.act} onClick={() => download("rubber-duck-notes.md", summary(thinking), "text/markdown;charset=utf-8")}>
                        download .md
                      </button>
                    </span>
                  </div>
                </section>
              ) : (
                <p className={s.aside}>{LINES.empty[0]}</p>
              )}

              {!serious && (
                <p className={s.onward}>
                  {thinking.ending === "solved" && (
                    <>
                      Now go and <Cmd to="/deploy" className={s.link}>deploy it on a Friday</Cmd>.{" "}
                    </>
                  )}
                  {thinking.ending === "next" && (
                    <>
                      Give it <Cmd to="/focus" className={s.link}>twenty-five quiet minutes</Cmd>.{" "}
                    </>
                  )}
                  {thinking.ending === "enough" && (
                    <>
                      Or step outside: <Cmd to="/touch-grass" className={s.link}>/touch-grass</Cmd>.{" "}
                    </>
                  )}
                  {asked("decide") && (
                    <>
                      Still choosing between options? <Cmd to="/decide" className={s.link}>/decide</Cmd>.
                    </>
                  )}
                </p>
              )}

              <div className={s.actions}>
                <button type="button" className={s.act} onClick={resume}>
                  keep thinking
                </button>
              </div>
            </div>
          )}

          <div className={s.privacy}>
            {forgetting ? (
              <p>
                Forget everything written here?{" "}
                <button type="button" className={s.act} data-strong onClick={forget}>
                  forget it
                </button>{" "}
                <button
                  ref={keepIt}
                  type="button"
                  className={s.act}
                  onClick={() => {
                    setForgetting(false);
                    window.setTimeout(() => forgetNow.current?.focus(), 0);
                  }}
                >
                  keep it
                </button>
              </p>
            ) : (
              <p>
                Nothing here is saved or sent anywhere. Close the page and the duck forgets; it's very good at that.
                {(hasNotes(thinking) || draft.trim() !== "") && (
                  <>
                    {" "}
                    <button
                      ref={forgetNow}
                      type="button"
                      className={s.act}
                      onClick={() => {
                        setForgetting(true);
                        window.setTimeout(() => keepIt.current?.focus(), 0);
                      }}
                    >
                      forget it now
                    </button>
                  </>
                )}
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
