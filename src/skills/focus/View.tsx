import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";
import { useBlock } from "@/terminal/context";
import { Cmd } from "@/terminal/present";
import type { SkillViewProps } from "../catalog";
import { useMounted, useNow } from "../hooks";
import {
  abandon,
  DEFAULT_PREFS,
  ending,
  face,
  lastSeed,
  next,
  pause,
  remaining,
  resume,
  runOf,
  seedOf,
  span,
  spanWords,
  start,
  type Ambient,
  type Countdown,
  type FocusPrefs,
  type HistoryEntry,
  type Phase,
  type TimerState,
} from "./engine";
import type { LandInput } from "./horizon";
import { Record } from "./Record";
import { Picture } from "./Picture";
import type { Mood } from "./scene";
import { Sentence } from "./Sentence";
import { addHistory, clearHistory, INTENT_MAX, loadHistory, loadIntent, loadParked, loadPrefs, loadState, PARKED_LENGTH, PARKED_MAX, saveIntent, saveParked, savePrefs, saveState, subscribe } from "./store";
import { BREATH, lineFor, PHASE_NAME, PLACEHOLDER } from "./words";
import { ambient } from "./sound";
import { Stones } from "./Stones";
import f from "./focus.module.css";

/**
 * A little pocket of silence. The session looks out on mountains over a
 * still lake, and the sun crosses the sky while you focus, along a path you
 * can see: what's left of the path is what's left of the time, and it sets
 * behind the ridge as the session ends. A short rest is the afterglow, a
 * long one the night; when a session ends, a window lights up on the near
 * hillside.
 *
 * Three things are always clear: what the session is for (the line at the
 * top, optional), how much time is left (the figures in plain type, and the
 * sun's path), and whether it's focus or rest (the word above the figures,
 * and the light itself).
 *
 * The timer is engine.ts and clock.ts, stored in this browser; this view
 * only shows it and changes it. It keeps running while the visitor uses the
 * rest of the terminal, and opening /focus again finds it where it is.
 */

const LIMITS: Record<Phase, [number, number]> = { focus: [1, 240], short: [1, 60], long: [1, 120] };
const PRESETS: Record<Phase, number[]> = { focus: [15, 25, 45, 50, 90], short: [3, 5, 10], long: [10, 15, 20, 30] };
const lengthKey = (phase: Phase) => (phase === "focus" ? "focus" : phase === "short" ? "short" : "long") as "focus" | "short" | "long";

function useTimer() {
  const [value, setValue] = useState<{ state: TimerState | null; prefs: FocusPrefs; history: HistoryEntry[]; intent: string; parked: string[]; loaded: boolean }>({
    state: null,
    prefs: DEFAULT_PREFS,
    history: [],
    intent: "",
    parked: [],
    loaded: false,
  });
  useEffect(() => {
    // every read is a new object: keep the ones that say the same thing, so a keystroke in the intent
    // or a drag on the figures doesn't hand the picture a "new" scene and redraw the whole land
    const same = <T,>(was: T, now: T) => (JSON.stringify(was) === JSON.stringify(now) ? was : now);
    const load = () =>
      setValue((was) => {
        const state = same(was.state, loadState());
        const prefs = same(was.prefs, loadPrefs());
        const history = same(was.history, loadHistory());
        const intent = loadIntent();
        const parked = same(was.parked, loadParked());
        if (was.loaded && state === was.state && prefs === was.prefs && history === was.history && intent === was.intent && parked === was.parked) return was;
        return { state, prefs, history, intent, parked, loaded: true };
      });
    load();
    return subscribe(load);
  }, []);
  return value;
}

const clockTime = (ms: number) => {
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};

/** Local midnight of today, as the landscape's seed for the day. */
const dayKey = (ms: number) => {
  const d = new Date(ms);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
};

/** The ending the visitor set aside, for the rest of the visit: running /focus again shouldn't bring it back. */
let setAside: string | null = null;
/** The sound to bring back when the sound button is pressed again. */
let lastSound: Exclude<Ambient, "none"> = "music";

export default function FocusView({ args }: SkillViewProps) {
  const { block, depth } = useBlock();
  const mounted = useMounted();
  const { state, prefs, history, intent, parked, loaded } = useTimer();
  // breathing before a session: when it started, or null
  const [settling, setSettling] = useState<number | null>(null);
  const running = state?.status === "running";
  // only what changes by the minute is rendered here: the figures and the picture keep their own time
  const now = useNow(running ? 10_000 : 30_000, mounted);
  const section = useRef<HTMLElement>(null);
  const [sanctuary, setSanctuary] = useState(false);
  const [dismissed, setDismissedState] = useState<string | null>(setAside);
  const setDismissed = useCallback((id: string | null) => {
    setAside = id;
    setDismissedState(id);
  }, []);
  const [chosen, setChosen] = useState<Phase | null>(null);
  const [idle, setIdle] = useState(false);
  const [draft, setDraft] = useState<string | null>(null);
  const started = useRef(false);

  const word = (args[0] ?? "").toLowerCase();
  const askedMinutes = /^\d{1,3}$/.test(word) ? Math.min(240, Math.max(1, Number(word))) : undefined;
  const opening = word === "break" || word === "rest" ? "break" : word === "pomodoro" ? "pomodoro" : null;
  const openWeek = word === "stats" || word === "history" || word === "week";

  // where things stand
  const t = now ?? 0;
  const end = now !== null ? ending(history, state, now) : null;
  const showEnd = end && end.id !== dismissed ? end : null;
  const run = now !== null ? runOf(history, now) : 0;
  const completedToday = useMemo(() => (now === null ? 0 : history.filter((h) => h.phase === "focus" && h.outcome === "completed" && h.end >= dayKey(now)).length), [history, now]);
  // the mountains of the next session: new ones for every session of the day, the same ones across a refresh
  const readySeed = now === null ? 1 : seedOf(dayKey(now) + completedToday * 7919_000);
  const mood: Mood = state ? (state.phase === "focus" ? "focus" : state.phase) : showEnd ? (showEnd.phase === "focus" ? "done" : "rested") : "ready";
  const paused = state?.status === "paused";
  // what Space and the first control would begin
  const proposed: Phase = chosen ?? (mood === "done" ? next("focus", run, prefs) : "focus");
  const seed = state?.seed ?? (mood === "done" ? (showEnd?.seed ?? readySeed) : readySeed);

  const setPrefs = useCallback((patch: Partial<FocusPrefs>) => savePrefs({ ...loadPrefs(), ...patch }), []);

  const begin = useCallback(
    (phase: Phase, minutes?: number) => {
      const at = Date.now();
      const h = loadHistory();
      const streak = runOf(h, at);
      const landscape = phase === "focus" ? (mood === "ready" || mood === "rested" ? readySeed : seedOf(at)) : (lastSeed(h) ?? readySeed);
      setDismissed(null);
      setChosen(null);
      saveState(start(phase, loadPrefs(), at, streak, minutes, landscape));
    },
    [mood, readySeed, setDismissed],
  );

  // `/focus 45`, `/break` and `/pomodoro` mean "start now", unless something is already running
  useEffect(() => {
    if (started.current || block.id === "initial" || !loaded) return;
    started.current = true;
    if (loadState()) return;
    if (opening === "break") begin("short");
    else if (opening === "pomodoro") begin("focus", 25);
    else if (askedMinutes !== undefined) begin("focus", askedMinutes);
  }, [opening, askedMinutes, block.id, loaded, begin]);

  /**
   * Into the view: the picture takes the window, and the screen if the
   * browser allows it. Only ever from the visitor's own click or key (that is
   * what full screen needs); a session started by `/focus 25` stays put.
   */
  const fullscreen = useRef(false);
  const immerse = useCallback(() => {
    setSanctuary(true);
    const el = section.current;
    if (el && document.fullscreenEnabled && !document.fullscreenElement) {
      fullscreen.current = true;
      void el.requestFullscreen().catch(() => (fullscreen.current = false));
    }
  }, []);
  const leave = useCallback(() => {
    setSanctuary(false);
    fullscreen.current = false;
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
  }, []);

  // begins from the visitor's hand: into the view at the same time
  const go = useCallback(
    (phase: Phase) => {
      immerse();
      begin(phase);
    },
    [begin, immerse],
  );

  // three cyclic sighs, then the session begins by itself; skipping begins it at once
  const settle = () => {
    ambient.prime();
    immerse();
    setSettling(Date.now());
  };
  const settled = useCallback(() => {
    setSettling(null);
    if (!loadState()) begin("focus");
  }, [begin]);

  const toggle = useCallback(() => {
    if (settling !== null) return settled();
    const s = loadState();
    const at = Date.now();
    if (!s) go(proposed);
    else saveState(s.status === "running" ? pause(s, at) : resume(s, at));
  }, [go, proposed, settling, settled]);

  const stop = () => {
    const s = loadState();
    if (!s) return;
    const at = Date.now();
    const entry = abandon(s, at);
    if (entry) addHistory([entry], at);
    saveState(null);
    setChosen(null);
    leave();
  };

  // the length of what would begin, edited where it stands
  const lengthOf = (phase: Phase) => prefs[lengthKey(phase)];
  const setLength = (phase: Phase, minutes: number) => {
    const [lo, hi] = LIMITS[phase];
    setPrefs({ [lengthKey(phase)]: Math.min(hi, Math.max(lo, Math.round(minutes))) });
  };

  // ─── keys: Space begins, pauses and resumes; Escape leaves the sanctuary ───
  const live = useRef({ toggle, sanctuary, settling, leave });
  live.current = { toggle, sanctuary, settling, leave };
  useEffect(() => {
    const latest = () => {
      const article = section.current?.closest("article");
      return !!article && !article.nextElementSibling;
    };
    const onKey = (e: KeyboardEvent) => {
      if (!latest() || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const typing = !!target?.closest("input, textarea, select, [contenteditable], button, [role=spinbutton], [role=listbox], a");
      if (e.key === "Escape" && live.current.settling !== null && !typing) {
        e.preventDefault();
        setSettling(null);
        live.current.leave();
        return;
      }
      if (e.key === "Escape" && live.current.sanctuary && !target?.closest("[role=listbox]")) {
        e.preventDefault();
        live.current.leave();
        return;
      }
      if (typing) return;
      if (e.key === " ") {
        e.preventDefault();
        live.current.toggle();
      } else if (live.current.sanctuary && e.key.length === 1) {
        // the prompt is out of sight in here: typing shouldn't wake it
        e.preventDefault();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, []);

  // ─── the sanctuary: the picture takes the whole window, until Escape, back, or a click on "leave" ───
  useEffect(() => {
    if (!sanctuary) return;
    const html = document.documentElement;
    const overflow = html.style.overflow;
    html.style.overflow = "hidden";
    const back = () => setSanctuary(false);
    // Escape in full screen is the browser's: it leaves full screen, and the view with it
    const screen = () => {
      if (!document.fullscreenElement && fullscreen.current) {
        fullscreen.current = false;
        setSanctuary(false);
      }
    };
    window.addEventListener("popstate", back);
    document.addEventListener("fullscreenchange", screen);
    section.current?.focus({ preventScroll: true });
    return () => {
      html.style.overflow = overflow;
      window.removeEventListener("popstate", back);
      document.removeEventListener("fullscreenchange", screen);
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    };
  }, [sanctuary]);

  // controls step back while a phase runs and nobody moves; any movement brings them back
  useEffect(() => {
    if (!running) {
      setIdle(false);
      return;
    }
    let timer = window.setTimeout(() => setIdle(true), 4000);
    const wake = () => {
      setIdle(false);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setIdle(true), 4000);
    };
    window.addEventListener("pointermove", wake, { passive: true });
    window.addEventListener("pointerdown", wake, { passive: true });
    window.addEventListener("keydown", wake);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("pointermove", wake);
      window.removeEventListener("pointerdown", wake);
      window.removeEventListener("keydown", wake);
    };
  }, [running]);

  // ─── what the picture is told ───
  const editing = mood === "ready" || mood === "rested" || mood === "done";
  // the figures' colour: ivory while focusing, sand for rest, grey while paused
  const tone = paused ? "dim" : mood === "short" || mood === "long" || (editing && proposed !== "focus") ? "warm" : editing ? "soft" : "fg";
  const stillMinutes = lengthOf(proposed);
  const input: LandInput | null = useMemo(
    () =>
      loaded && mounted
        ? { seed, mood, timer: state ? { status: state.status, endsAt: state.endsAt, remainingMs: state.remainingMs, durationMs: state.durationMs } : null }
        : null,
    [loaded, mounted, seed, mood, state],
  );

  // ─── words ───
  const left = state && now !== null ? remaining(state, now) : null;
  const elapsed = state && now !== null ? state.durationMs - (left ?? 0) : 0;
  const line = lineFor(mood, paused, seed);
  // a focus session's line says its piece in the first minute, then leaves the silence alone
  const lineShown = depth >= 1 && (mood !== "focus" || paused || elapsed < 60_000);
  const shownIntent = draft ?? intent;
  const timeLabel = state && left !== null ? `${spanWords(Math.ceil(left / 60_000) * 60_000)} left of ${PHASE_NAME[state.phase]}${paused ? ", paused" : ""}` : `${spanWords(stillMinutes * 60_000)} of ${PHASE_NAME[proposed]}, ready to begin`;

  const kicker = (() => {
    if (state) {
      const name = PHASE_NAME[state.phase];
      const count = state.phase === "focus" ? `${(state.streak % prefs.longEvery) + 1} of ${prefs.longEvery}` : null;
      return (
        <>
          <span className={f.state} data-phase={state.phase}>
            {paused ? "paused" : name}
          </span>
          {paused && <span> · {name}</span>}
          {count && depth >= 1 && <span> · {count}</span>}
          {now !== null && !paused && depth >= 1 && <span> · until {clockTime(state.endsAt)}</span>}
          {paused && now !== null && <span> · {span(elapsed)} in</span>}
        </>
      );
    }
    return (
      <>
        {mood === "done" && showEnd && (
          <span className={f.state} data-phase="done">
            done · {span(showEnd.spentMs)}
            {depth >= 1 && <span className={f.dim}> · {clockTime(showEnd.start)}–{clockTime(showEnd.end)}</span>}
          </span>
        )}
        {mood === "rested" && (
          <span className={f.state} data-phase="rested">
            rest over
          </span>
        )}
        {mood !== "done" && <span className={f.phases} role="radiogroup" aria-label="What to begin">
          {(["focus", "short", "long"] as Phase[]).map((p) => (
            <button key={p} type="button" role="radio" aria-checked={proposed === p} className={f.phase} data-on={proposed === p || undefined} onClick={() => setChosen(p)}>
              {PHASE_NAME[p]}
            </button>
          ))}
        </span>}
      </>
    );
  })();

  return (
    <section
      ref={section}
      className={f.focus}
      data-mood={mood}
      data-paused={paused || undefined}
      data-sanctuary={sanctuary || undefined}
      data-idle={(idle && running) || undefined}
      aria-label="Focus"
      tabIndex={-1}
      data-keys={sanctuary || undefined}
    >
      <Picture input={input}>
        <div className={f.overlay}>
          <label className={f.intent} data-quiet>
            <span className="visually-hidden">What this session is for</span>
            <input
              className={f.intentInput}
              value={shownIntent}
              placeholder={PLACEHOLDER}
              maxLength={INTENT_MAX}
              spellCheck={false}
              autoComplete="off"
              enterKeyHint={state ? "done" : "go"}
              onChange={(e) => {
                setDraft(e.target.value);
                saveIntent(e.target.value);
              }}
              onBlur={(e) => {
                setDraft(null);
                if (e.target.value !== e.target.value.trim()) saveIntent(e.target.value.trim());
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  (e.target as HTMLInputElement).blur();
                  if (!loadState()) go(proposed);
                } else if (e.key === "Escape") (e.target as HTMLInputElement).blur();
              }}
            />
          </label>

          <p className={f.kicker} data-quiet>
            {kicker}
          </p>

          {settling !== null ? (
            <Breath onDone={settled} />
          ) : (
          <Dial
            editable={!state}
            state={state}
            countdown={prefs.countdown}
            tone={tone}
            minutes={stillMinutes}
            label={timeLabel}
            hidden={!!state && prefs.countdown === "hidden"}
            presets={PRESETS[proposed]}
            limits={LIMITS[proposed]}
            onChange={(m) => setLength(proposed, m)}
          />
          )}

          <div className={f.controls} data-quiet>
            {settling !== null && (
              <>
                <button type="button" className={f.primary} onClick={settled}>
                  begin now <kbd className={f.key}>space</kbd>
                </button>
                <button
                  type="button"
                  className={f.control}
                  onClick={() => {
                    setSettling(null);
                    leave();
                  }}
                >
                  not now
                </button>
              </>
            )}
            {!state && settling === null && (
              <>
                <button type="button" className={f.primary} onClick={() => go(proposed)}>
                  {mood === "done" ? (proposed === "focus" ? "another" : "rest") : "begin"} <kbd className={f.key}>space</kbd>
                </button>
                {proposed === "focus" && mood !== "done" && (
                  <button type="button" className={f.control} onClick={settle} title="Three slow breaths, about half a minute, then the session begins">
                    breathe first
                  </button>
                )}
                {(mood === "done" || mood === "rested") && (
                  <button
                    type="button"
                    className={f.control}
                    onClick={() => {
                      setDismissed(end?.id ?? null);
                      setChosen(null);
                      leave();
                    }}
                  >
                    not now
                  </button>
                )}
              </>
            )}
            {state && (
              <>
                <button type="button" className={f.primary} onClick={toggle}>
                  {paused ? "resume" : "pause"} <kbd className={f.key}>space</kbd>
                </button>
                <button type="button" className={f.control} onClick={stop}>
                  end
                </button>
              </>
            )}
            {sanctuary && (
              <button
                type="button"
                className={f.control}
                aria-pressed={prefs.ambient !== "none"}
                aria-label={prefs.ambient === "none" ? "Sound off. Turn it on" : "Sound on. Silence it"}
                onClick={() => {
                  if (prefs.ambient === "none") setPrefs({ ambient: lastSound });
                  else {
                    lastSound = prefs.ambient;
                    setPrefs({ ambient: "none" });
                  }
                }}
              >
                {prefs.ambient === "none" ? "♪ off" : `♪ ${state && state.phase !== "focus" ? "birdsong" : SOUND_NAME[prefs.ambient]}`}
              </button>
            )}
            {sanctuary ? (
              <button type="button" className={f.control} onClick={leave}>
                leave <kbd className={f.key}>esc</kbd>
              </button>
            ) : (
              state && (
                <button type="button" className={f.control} onClick={immerse}>
                  full view
                </button>
              )
            )}
          </div>

          {state?.phase === "focus" && <Park parked={parked} />}
          {!(state?.phase === "focus") && parked.length > 0 && <Parked parked={parked} />}

          {lineShown && settling === null && (
            <p className={f.remark} data-quiet aria-live="polite">
              {line}
            </p>
          )}
        </div>
      </Picture>

      {!sanctuary && (
        <div className={f.below}>
          {mounted && loaded && now !== null && (
            <Record
              history={history}
              now={t}
              openWeek={openWeek}
              onForget={() => {
                clearHistory();
              }}
            />
          )}
          <Stones prefs={prefs} phase={state?.phase ?? null} streak={state?.streak ?? 0} />
          <Sentence prefs={prefs} setPrefs={setPrefs} running={running} />
          <Science />
          <p className={f.note}>
            It keeps time while you use the rest of the terminal, and through a refresh or a sleeping laptop. Everything stays in this browser.{" "}
            <Cmd to="/privacy" className={f.link}>
              What's kept
            </Cmd>
          </p>
        </div>
      )}
    </section>
  );
}

const SOUND_NAME: Record<Exclude<Ambient, "none">, string> = { music: "music", rain: "rain", stream: "stream", brown: "brown noise" };

/** One cyclic sigh: in through the nose, a second short sip, then a long, slow breath out. Three of them. */
const CYCLE = 9000;
const ROUNDS = 3;

/**
 * Settling in before a session: three cyclic sighs, about half a minute,
 * drawn as a ring of dots that fills and empties with the breath. Then the
 * session begins by itself. Under reduced motion the words do the guiding.
 */
function Breath({ onDone }: { onDone: () => void }) {
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    const t0 = performance.now();
    const id = window.setInterval(() => {
      const e = performance.now() - t0;
      if (e >= CYCLE * ROUNDS) {
        window.clearInterval(id);
        onDone();
      } else setElapsed(e);
    }, 100);
    return () => window.clearInterval(id);
  }, [onDone]);
  const at = elapsed % CYCLE;
  const round = Math.min(ROUNDS, Math.floor(elapsed / CYCLE) + 1);
  const step = at < 2000 ? BREATH.in : at < 3000 ? BREATH.again : BREATH.out;
  return (
    <div className={f.breath} data-quiet role="timer" aria-label={`Breathing, ${round} of ${ROUNDS}`}>
      <span className={f.lung} aria-hidden="true" style={{ "--cycle": `${CYCLE}ms`, "--rounds": ROUNDS } as CSSProperties} />
      <span className={f.breathWord} aria-live="polite">
        {step}
      </span>
      <span className={f.breathCount}>
        {round} of {ROUNDS}
      </span>
    </div>
  );
}

/**
 * A thought that arrives mid-session, written down so it stops pulling at
 * you. It comes back when the session ends. Enter keeps it.
 */
function Park({ parked }: { parked: string[] }) {
  const [text, setText] = useState("");
  const full = parked.length >= PARKED_MAX;
  return (
    <form
      className={f.park}
      data-quiet
      onSubmit={(e) => {
        e.preventDefault();
        const clean = text.replace(/\s+/g, " ").trim().slice(0, PARKED_LENGTH);
        if (!clean || full) return;
        saveParked([...parked, clean]);
        setText("");
      }}
    >
      <label className={f.parkLabel}>
        <span className="visually-hidden">Park a stray thought for later</span>
        <input
          className={f.parkInput}
          value={text}
          maxLength={PARKED_LENGTH}
          placeholder={full ? "that's plenty for one session" : "a stray thought? park it here ↵"}
          disabled={full}
          spellCheck={false}
          autoComplete="off"
          enterKeyHint="done"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              setText("");
              (e.target as HTMLInputElement).blur();
            }
          }}
        />
      </label>
      {parked.length > 0 && <span className={f.parkCount}>{parked.length} parked for later</span>}
    </form>
  );
}

/** What was parked, handed back once the session is over: copy it somewhere real, or let it go. */
function Parked({ parked }: { parked: string[] }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className={f.parked} data-quiet>
      <p className={f.parkedHead}>parked while you focused</p>
      <ul className={f.parkedList}>
        {parked.map((t, i) => (
          <li key={`${i}-${t}`}>{t}</li>
        ))}
      </ul>
      <p className={f.parkedActions}>
        <button
          type="button"
          className={f.control}
          onClick={() => {
            void navigator.clipboard?.writeText(parked.map((t) => `- ${t}`).join("\n")).then(
              () => setCopied(true),
              () => {},
            );
          }}
        >
          {copied ? "copied" : "copy them"}
        </button>
        <button type="button" className={f.control} onClick={() => saveParked([])}>
          let them go
        </button>
      </p>
    </div>
  );
}

/** Why it's built this way, with the studies. Small ones, mostly; said as such. */
function Science() {
  return (
    <details className={f.science}>
      <summary>Why it works this way, allegedly</summary>
      <ul>
        <li>
          <b>Breaks on a schedule.</b> Students given fixed breaks finished the same work in less time, and in a better mood, than students who rested when they felt like it.{" "}
          <cite>Biwer et al., 2023, “Understanding effort regulation: Comparing ‘Pomodoro’ breaks and self-regulated breaks”, British Journal of Educational Psychology.</cite>
        </li>
        <li>
          <b>Short breaks keep you on task.</b> Attention on one thing fades with time; stepping away briefly and coming back prevents the drop.{" "}
          <cite>Ariga &amp; Lleras, 2011, “Brief and rare mental ‘breaks’ keep you focused”, Cognition.</cite>
        </li>
        <li>
          <b>Say what it's for.</b> A concrete intention makes starting likelier than good intentions do.{" "}
          <cite>Gollwitzer, 1999, “Implementation intentions: Strong effects of simple plans”, American Psychologist.</cite>
        </li>
        <li>
          <b>Park stray thoughts.</b> An unfinished task keeps intruding on the one in front of you; writing down a plan for it makes it stop.{" "}
          <cite>Masicampo &amp; Baumeister, 2011, “Consider it done!”, Journal of Personality and Social Psychology.</cite>
        </li>
        <li>
          <b>One thing per session.</b> Switching tasks leaves part of your attention on the last one.{" "}
          <cite>Leroy, 2009, “Why is it so hard to do my work? The challenge of attention residue”, Organizational Behavior and Human Decision Processes.</cite>
        </li>
        <li>
          <b>Breathe first, if you like.</b> Five minutes a day of cyclic sighing (two breaths in, one long breath out) lifted mood and slowed breathing more than mindfulness meditation did. Here it's three, about half a minute.{" "}
          <cite>Balban et al., 2023, “Brief structured respiration practices enhance mood and reduce physiological arousal”, Cell Reports Medicine.</cite>
        </li>
        <li>
          <b>Rest on something green.</b> Forty seconds of looking at a meadow sustained attention better than looking at concrete, and nature sounds restored attention better than city sounds. Hence the landscape, and birdsong in the rests.{" "}
          <cite>Lee et al., 2015, Journal of Environmental Psychology; Van Hedger et al., 2019, Psychonomic Bulletin &amp; Review.</cite>
        </li>
        <li>
          <b>A far view over water.</b> Of every kind of scene, people rate the ones with water in them the most restorative. Hence the lake, and the ranges going back into the distance.{" "}
          <cite>White et al., 2010, “Blue space”, Journal of Environmental Psychology.</cite>
        </li>
        <li>
          <b>Nothing that demands to be looked at.</b> Slow, gentle movement, like drifting mist or moving water, holds the eye without effort. Psychologists call it soft fascination, and it's what lets the attention you spend on work recover.{" "}
          <cite>Kaplan, 1995, “The restorative benefits of nature: Toward an integrative framework”, Journal of Environmental Psychology.</cite>
        </li>
        <li>
          <b>Ridges with the right roughness.</b> Natural fractals of middling complexity (a dimension around 1.3 to 1.5) are the ones people prefer, and looking at them lowers physiological stress. The nearer ridgelines here are tuned to that range; the far ones are smoother, the way distance makes them.{" "}
          <cite>Taylor, 2006, “Reduction of physiological stress using fractal art and architecture”, Leonardo.</cite>
        </li>
        <li>
          <b>A light that breathes.</b> The glints on the lake swell and settle every ten seconds: six times a minute, the pace of slow, resonant breathing, which raises heart rate variability. Breathe with it, or don't.{" "}
          <cite>Lehrer &amp; Gevirtz, 2014, “Heart rate variability biofeedback: how and why does it work?”, Frontiers in Psychology.</cite>
        </li>
        <li>
          <b>Still figures.</b> Movement appearing at the edge of your vision takes your attention, and a clock changing every second is exactly that. So the time shows minutes, unless you ask for seconds.{" "}
          <cite>Abrams &amp; Christ, 2003, “Motion onset captures attention”, Psychological Science.</cite>
        </li>
        <li>
          <b>Music that asks nothing.</b> The default sound is music written by rules as it plays, so it never loops: no words, slow and soft, no beat, a scale in which no two notes clash, and harmony that changes about every fourteen seconds. Fast, loud music hurts reading comprehension where slow, soft music doesn't, and across studies background music gets in the way most when it's arousing or has lyrics. Brian Eno's rule for ambient music was that it be “as ignorable as it is interesting”.{" "}
          <cite>Thompson, Schellenberg &amp; Letnic, 2012, “Fast and loud background music disrupts reading comprehension”, Psychology of Music; Kämpfe, Sedlmeier &amp; Renkewitz, 2011, “The impact of background music on adult listeners: a meta-analysis”, Psychology of Music; Eno, 1978, Music for Airports.</cite>
        </li>
        <li>
          <b>Steady sound, no words.</b> Steady noise helps some people concentrate (studied mostly in people with ADHD), while speech and lyrics get in the way of reading. So the other sounds are rain, water or brown noise, soft by default, and one click silences any of them.{" "}
          <cite>Söderlund et al., 2007, Journal of Child Psychology and Psychiatry.</cite>
        </li>
        <li>
          <b>Rest your eyes.</b> Look at something about six metres away for twenty seconds. <cite>The 20-20-20 rule, American Academy of Ophthalmology.</cite>
        </li>
      </ul>
      <p className={f.scienceNote}>Small studies, mostly students and lab tasks. It's a timer, not a treatment.</p>
    </details>
  );
}

/**
 * The time, as plain type: minutes large, seconds small beside them when
 * asked for. It re-renders only when what it shows changes (once a minute
 * by default), never the rest of the view.
 */
function Face({ state, countdown, still }: { state: TimerState | null; countdown: Countdown; still: { big: string; small: string } }) {
  const [, tick] = useState(0);
  useEffect(() => {
    if (!state || state.status !== "running" || countdown === "hidden") return;
    const unit = countdown === "seconds" ? 1000 : 60_000;
    let timer = 0;
    const next = () => {
      const left = state.endsAt - Date.now();
      if (left <= 0) return;
      timer = window.setTimeout(() => {
        tick((n) => n + 1);
        next();
      }, (left % unit || unit) + 15);
    };
    next();
    return () => window.clearTimeout(timer);
  }, [state, countdown]);
  const shown = state ? face(state.status === "paused" ? state.remainingMs : Math.max(0, state.endsAt - Date.now()), countdown) : still;
  return (
    <span className={f.face} aria-hidden="true">
      {shown.big}
      {shown.small && <span className={f.seconds}>{shown.small}</span>}
    </span>
  );
}

/**
 * The figures, and before a session begins, the control for its length,
 * right where it reads: arrows, Page Up and Down, typing a number, or
 * dragging up and down. Assistive technology hears the time in words.
 */
function Dial({
  editable,
  state,
  countdown,
  tone,
  minutes,
  label,
  hidden,
  presets,
  limits,
  onChange,
}: {
  editable: boolean;
  state: TimerState | null;
  countdown: Countdown;
  tone: string;
  minutes: number;
  label: string;
  hidden: boolean;
  presets: number[];
  limits: [number, number];
  onChange: (minutes: number) => void;
}) {
  const typed = useRef({ text: "", at: 0 });
  const drag = useRef<{ y: number; from: number; moved: boolean } | null>(null);
  const [lo, hi] = limits;
  // a drag reports every pixel, and a held arrow key goes on past the end: only a real change is saved
  const set = (m: number) => {
    const value = Math.min(hi, Math.max(lo, Math.round(m)));
    if (value !== minutes) onChange(value);
  };

  const onKeyDown = (e: ReactKeyboardEvent) => {
    // Cmd+1 and Ctrl+PageUp switch browser tabs: not the dial's to take
    if (e.altKey || e.metaKey || e.ctrlKey) return;
    const step = e.key === "ArrowUp" ? 1 : e.key === "ArrowDown" ? -1 : e.key === "PageUp" ? 5 : e.key === "PageDown" ? -5 : 0;
    if (step) {
      e.preventDefault();
      set(minutes + step);
    } else if (e.key === "Home") {
      e.preventDefault();
      set(lo);
    } else if (e.key === "End") {
      e.preventDefault();
      set(hi);
    } else if (/^\d$/.test(e.key)) {
      e.preventDefault();
      const at = Date.now();
      const text = at - typed.current.at < 1200 ? typed.current.text + e.key : e.key;
      typed.current = { text: text.slice(-3), at };
      const value = Number(typed.current.text);
      if (value >= lo) set(value);
    }
  };

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!editable) return;
    drag.current = { y: e.clientY, from: minutes, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d) return;
    const dy = d.y - e.clientY;
    if (!d.moved && Math.abs(dy) < 6) return;
    d.moved = true;
    set(d.from + Math.round(dy / 10));
  };
  const onPointerUp = () => {
    drag.current = null;
  };

  return (
    <div className={f.dial} data-editable={editable || undefined}>
      <div
        className={f.numerals}
        data-numerals
        data-quiet
        data-hidden={hidden || undefined}
        data-tone={tone}
        role={editable ? "spinbutton" : "timer"}
        tabIndex={editable ? 0 : undefined}
        aria-label={editable ? "Length in minutes" : label}
        aria-valuenow={editable ? minutes : undefined}
        aria-valuemin={editable ? lo : undefined}
        aria-valuemax={editable ? hi : undefined}
        aria-valuetext={editable ? label : undefined}
        aria-live="off"
        onKeyDown={editable ? onKeyDown : undefined}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        <span className="visually-hidden">{label}</span>
        <Face state={state} countdown={countdown} still={{ big: String(minutes), small: countdown === "seconds" ? "00" : "" }} />
      </div>
      {editable && (
        <div className={f.presets} role="group" aria-label="Lengths">
          {presets.map((m) => (
            <button key={m} type="button" className={f.preset} data-on={m === minutes || undefined} onClick={() => onChange(m)} tabIndex={-1}>
              {m}
            </button>
          ))}
          <span className={f.hint}>↑↓ or drag</span>
        </div>
      )}
    </div>
  );
}
