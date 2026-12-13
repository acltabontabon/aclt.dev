import { useEffect, useMemo, useRef, useState } from "react";
import Portrait, { type Expression } from "@/terminal/Portrait";
import { useBlock } from "@/terminal/context";
import { Cmd, Next, P } from "@/terminal/present";
import { pick } from "@/terminal/lib/seed";
import type { SkillViewProps } from "../catalog";
import { useMounted, useNow, useTicker } from "../hooks";
import { dayOf, MONTHS, WEEKDAYS, weekday, dateOf, monthOf } from "../lib/days";
import { Bar, Button, Choice, Note, Stats, Stepper, Toggle, Toolbar, Top } from "../ui";
import { abandon, clock, DEFAULT_PREFS, pause, remaining, resume, skip, start, stats, type FocusPrefs, type HistoryEntry, type Phase, type TimerState } from "./engine";
import { addHistory, clearHistory, loadHistory, loadPrefs, loadState, savePrefs, saveState, subscribe } from "./store";
import k from "../skills.module.css";
import f from "./focus.module.css";

const LINES: Record<Phase | "idle" | "done" | "abandoned", string[]> = {
  focus: [
    "Attempting to become a productive member of society.",
    "Do one thing. Resist the urge to create another side project.",
    "Establishing a temporary boundary with civilization.",
    "Distracting thoughts have been moved to the backlog.",
    "Focus mode enabled. Architecture astronauts grounded.",
    "Your other fourteen unfinished projects can wait.",
    "Suspending unnecessary framework migrations.",
    "You do not need another Rust project.",
    "Notifications are someone else's problem for a while.",
  ],
  short: [
    "Go outside. The codebase will still be broken when you return.",
    "Hydrate. You are not a Kubernetes pod.",
    "Human maintenance window initiated.",
    "Garbage collection in progress.",
    "Temporarily suspending the pursuit of shareholder value.",
    "No, reading Hacker News does not count as resting.",
    "Please acknowledge the existence of your spine.",
  ],
  long: [
    "Scaling down the human runtime.",
    "A long break. Eat something that isn't a snack bar.",
    "Temporarily suspending the pursuit of shareholder value.",
    "Go outside. The codebase will still be broken when you return.",
  ],
  idle: ["Ready when you are. Or when your coffee is.", "The timer is waiting. It is good at waiting.", "Pick a length. Twenty-five is traditional."],
  done: [
    "Congratulations. You have successfully done a thing.",
    "Productivity detected. Investigating root cause.",
    "Focus session completed without introducing a microservice.",
    "Human throughput temporarily exceeded expectations.",
    "One task completed. Only approximately infinity remaining.",
    "Unexpected productivity. Incident resolved.",
  ],
  abandoned: [
    "Session abandoned. No judgement. Some judgement. Mostly none.",
    "The timer has been stopped. The side project has won this round.",
    "Stopping is allowed. Starting again is also allowed.",
  ],
};

const PHASE_LABEL: Record<Phase, string> = { focus: "focus", short: "short break", long: "long break" };

/** Digits drawn in half blocks, three rows tall. */
const DIGITS: Record<string, [string, string, string]> = {
  "0": ["█▀▀█", "█  █", "▀▀▀▀"],
  "1": [" ▀█ ", "  █ ", " ▀▀▀"],
  "2": ["▀▀▀█", "█▀▀▀", "▀▀▀▀"],
  "3": ["▀▀▀█", " ▀▀█", "▀▀▀▀"],
  "4": ["█  █", "▀▀▀█", "   ▀"],
  "5": ["█▀▀▀", "▀▀▀█", "▀▀▀▀"],
  "6": ["█▀▀▀", "█▀▀█", "▀▀▀▀"],
  "7": ["▀▀▀█", "   █", "   ▀"],
  "8": ["█▀▀█", "█▀▀█", "▀▀▀▀"],
  "9": ["█▀▀█", "▀▀▀█", "▀▀▀▀"],
  ":": [" ", "▀", "▀"],
};

function BigClock({ text }: { text: string }) {
  const rows = [0, 1, 2].map((row) => [...text].map((ch) => DIGITS[ch]?.[row] ?? " ").join(" "));
  return (
    <pre className={f.digits} aria-hidden="true">
      {rows.join("\n")}
    </pre>
  );
}

/** A bowl of noodles that empties as the session goes on. */
function NoodleBowl({ fraction, steaming }: { fraction: number; steaming: boolean }) {
  const tick = useTicker(700, steaming);
  const width = 11;
  const top = Math.round(Math.max(0, Math.min(1, fraction)) * width * 2);
  const fill = (row: number) =>
    Array.from({ length: width }, (_, i) => (row * width + i < top ? ((i + row + tick) % 3 === 0 ? "s" : "~") : " ")).join("");
  const steam = ["  (  )  (   ", "   )  (  )  ", "  (  (   )  "][tick % 3];
  return (
    <pre className={f.bowl} aria-hidden="true">
      {[steaming && fraction > 0 ? steam : " ", ` .${fill(1)}.`, ` \\${fill(0)}/`, "  `-----------'"].join("\n")}
    </pre>
  );
}

/** Noodles rising out of a bowl, toward a mouth just out of frame. */
const SLURP = ["      )  (       ", "     (    )      ", "  \\\\  )  (       ", "   \\\\(~~~~~~~~). ", "    \\~~~~~~~~~/  ", "     `-------'   "];

const DELUSIONAL = [
  "Proposed session: 14 hours, uninterrupted, no food, no water, no standing.",
  "Projected output: one complete rewrite of everything, in Rust, documented.",
  "Risk assessment: you are a person, not a CI runner.",
];

function useTimer() {
  const [state, setState] = useState<TimerState | null>(null);
  const [prefs, setPrefsState] = useState<FocusPrefs>(DEFAULT_PREFS);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  useEffect(() => {
    const load = () => {
      setState(loadState());
      setPrefsState(loadPrefs());
      setHistory(loadHistory());
    };
    load();
    return subscribe(load);
  }, []);
  return { state, prefs, history };
}

function minutes(ms: number): string {
  const total = Math.round(ms / 60_000);
  return total >= 60 ? `${Math.floor(total / 60)}h ${total % 60}m` : `${total}m`;
}

/** "1h 15m · 3 sessions", beside the Today summary. */
function TodayLine({ history }: { history: HistoryEntry[] }) {
  const now = new Date();
  const today = dayOf(now.getFullYear(), now.getMonth() + 1, now.getDate());
  const localDay = (ms: number) => {
    const d = new Date(ms);
    return dayOf(d.getFullYear(), d.getMonth() + 1, d.getDate());
  };
  const result = stats(history, today, localDay);
  return (
    <span className={k.muted}>
      {" "}
      · {minutes(result.today.focusMs)} focused · {result.today.sessions} session{result.today.sessions === 1 ? "" : "s"}
    </span>
  );
}

function StatsView({ history, depth }: { history: HistoryEntry[]; depth: number }) {
  const mounted = useMounted();
  if (!mounted) return <P dim>Counting what you did…</P>;
  const now = new Date();
  const today = dayOf(now.getFullYear(), now.getMonth() + 1, now.getDate());
  const localDay = (ms: number) => {
    const d = new Date(ms);
    return dayOf(d.getFullYear(), d.getMonth() + 1, d.getDate());
  };
  const result = stats(history, today, localDay);
  const max = Math.max(...result.week.map((d) => d.focusMs), 1);
  return (
    <>
      <Stats
        rows={[
          ["Focused today", minutes(result.today.focusMs)],
          ["Sessions completed today", result.today.sessions],
          ["Streak", `${result.streakDays} day${result.streakDays === 1 ? "" : "s"}`],
          depth >= 1 && ["Completed, all time here", result.completed],
          depth >= 2 && ["Abandoned, no judgement", result.abandoned],
        ]}
      />
      {depth >= 1 && (
        <div className={f.week} aria-label="Focus over the last seven days">
          {result.week.map((d) => (
            <p key={d.day} className={f.weekRow}>
              <span className={k.muted}>
                {WEEKDAYS[weekday(d.day)]} {String(dateOf(d.day)).padStart(2, " ")} {MONTHS[monthOf(d.day) - 1]}
              </span>
              <Bar value={d.focusMs} max={max} width={18} />
              <span className={k.mono}>{minutes(d.focusMs)}</span>
            </p>
          ))}
        </div>
      )}
      {result.completed === 0 && <P dim>No sessions yet. The history is empty and so far blameless.</P>}
    </>
  );
}

export default function FocusView({ args }: SkillViewProps) {
  const { block, depth } = useBlock();
  const mounted = useMounted();
  const { state, prefs, history } = useTimer();
  const running = state?.status === "running";
  const now = useNow(running ? 250 : 5000, true);
  const [moment, setMoment] = useState<"done" | "abandoned" | null>(null);
  const [lastPoke, setLastPoke] = useState(0);
  const [permission, setPermission] = useState<string>("default");
  const started = useRef(false);

  const word = (args[0] ?? "").toLowerCase();
  const askedMinutes = /^\d{1,3}$/.test(word) ? Math.min(240, Math.max(1, Number(word))) : undefined;
  const mode = word === "stats" || word === "history" ? "stats" : word === "delusional" ? "delusional" : "timer";
  const opening = word === "break" || word === "rest" ? "break" : word === "pomodoro" ? "pomodoro" : null;

  useEffect(() => {
    setLastPoke(Date.now());
    if (typeof Notification !== "undefined") setPermission(Notification.permission);
    const poke = () => setLastPoke(Date.now());
    window.addEventListener("pointerdown", poke, { passive: true });
    window.addEventListener("keydown", poke);
    return () => {
      window.removeEventListener("pointerdown", poke);
      window.removeEventListener("keydown", poke);
    };
  }, []);

  // `/focus 45`, `/focus break` (or `/break`) and `/pomodoro` mean "start now", unless something is already running.
  useEffect(() => {
    // only for a command just run, not for the page the visitor loaded
    if (started.current || block.id === "initial") return;
    started.current = true;
    const current = loadState();
    if (current) return;
    const p = loadPrefs();
    const t = Date.now();
    if (opening === "break") saveState(start("short", p, t));
    else if (opening === "pomodoro") saveState(start("focus", { ...p, focus: 25 }, t));
    else if (askedMinutes !== undefined && mode === "timer") saveState(start("focus", p, t, 0, askedMinutes));
  }, [opening, askedMinutes, mode, block.id]);

  // A finished session gets a moment of celebration.
  const previous = useRef<TimerState | null>(null);
  useEffect(() => {
    const before = previous.current;
    previous.current = state;
    if (before && !state && history.some((h) => h.id === before.id && h.outcome === "completed")) setMoment("done");
  }, [state, history]);
  useEffect(() => {
    if (!moment) return;
    const timer = window.setTimeout(() => setMoment(null), 6000);
    return () => window.clearTimeout(timer);
  }, [moment]);

  const setPrefs = (patch: Partial<FocusPrefs>) => savePrefs({ ...prefs, ...patch });
  const t = () => Date.now();

  const begin = (phase: Phase, minutesOverride?: number) => {
    setMoment(null);
    saveState(start(phase, prefs, t(), state?.streak ?? 0, minutesOverride));
  };
  const stop = () => {
    if (!state) return;
    const entry = abandon(state, t());
    if (entry) addHistory([entry], t());
    saveState(null);
    if (state.phase === "focus" && entry) setMoment("abandoned");
  };
  const next = () => {
    if (!state) return;
    const result = skip(state, prefs, t());
    if (result.entry) addHistory([result.entry], t());
    saveState(result.state);
  };
  const askNotify = async () => {
    if (typeof Notification === "undefined") return;
    const answer = await Notification.requestPermission();
    setPermission(answer);
    if (answer === "granted") setPrefs({ notify: true });
  };

  const left = state && now !== null ? remaining(state, now) : null;
  const fraction = state && left !== null ? left / state.durationMs : 1;
  const idleFor = now !== null && lastPoke > 0 ? now - lastPoke : 0;
  const asleep = mounted && !state && !moment && idleFor > 3 * 60_000;
  const expression: Expression = moment === "abandoned" ? "wide" : moment === "done" ? "brow" : "neutral";
  const phase = state?.phase;
  const line = useMemo(() => {
    const pool = moment ? LINES[moment] : phase ? LINES[phase] : LINES.idle;
    return pick(pool, block.seed + (state ? state.startedAt % 997 : 0) + (moment ? 7 : 0));
  }, [moment, phase, state, block.seed]);

  return (
    <>
      <Top name="Productivity, Allegedly">It keeps running while you use the rest of the terminal.</Top>

      {mode === "delusional" && (
        <section aria-label="An ambitious proposal">
          {DELUSIONAL.map((text) => (
            <p key={text}>{text}</p>
          ))}
          <p className={k.big}>Recommendation: 25 minutes. Then a break. Then, maybe, another 25.</p>
          <Toolbar>
            <Button primary onClick={() => begin("focus", 25)}>
              accept the reasonable alternative
            </Button>
          </Toolbar>
        </section>
      )}

      <div className={f.stage} data-phase={phase ?? "idle"}>
        <div className={f.face}>
          <Portrait
            className={f.portrait}
            gear={phase === "focus" ? "headphones" : undefined}
            asleep={asleep}
            expression={expression}
            label={
              phase === "focus"
                ? "The portrait, wearing headphones. Do not disturb."
                : phase
                  ? "The portrait, on a break, eating noodles."
                  : asleep
                    ? "The portrait, asleep."
                    : "The portrait, waiting."
            }
          />
          {asleep && (
            <span className={f.zzz} aria-hidden="true">
              z z Z
            </span>
          )}
          {phase && phase !== "focus" && <pre className={f.slurp} aria-hidden="true">{SLURP.join("\n")}</pre>}
        </div>

        <div className={f.panel}>
          <p className={f.phase}>
            {state ? PHASE_LABEL[state.phase] : moment === "done" ? "complete" : "ready"}
            {state?.status === "paused" && " · paused"}
            {state && depth >= 1 && state.phase === "focus" && <span className={k.muted}> · session {(state.streak % prefs.longEvery) + 1} of {prefs.longEvery}</span>}
          </p>
          <div role="timer" aria-live="off" aria-label={left !== null ? `${clock(left)} left` : "Timer not running"}>
            <BigClock text={left !== null ? clock(left) : `${prefs.focus}:00`} />
          </div>
          {depth >= 1 && <NoodleBowl fraction={state ? fraction : 1} steaming={running} />}
          <p className={f.line} aria-live="polite">
            {line}
          </p>

          <Toolbar label="Timer controls">
            {!state ? (
              <>
                <Button primary onClick={() => begin("focus")}>
                  focus {prefs.focus}
                </Button>
                <Button onClick={() => begin("short")}>short break {prefs.short}</Button>
                <Button onClick={() => begin("long")}>long break {prefs.long}</Button>
              </>
            ) : (
              <>
                {state.status === "running" ? (
                  <Button primary onClick={() => saveState(pause(state, t()))}>
                    pause
                  </Button>
                ) : (
                  <Button primary onClick={() => saveState(resume(state, t()))}>
                    resume
                  </Button>
                )}
                <Button onClick={next}>skip to {state.phase === "focus" ? "break" : "focus"}</Button>
                <Button onClick={stop}>stop</Button>
              </>
            )}
          </Toolbar>
        </div>
      </div>

      <details className={f.details} open={mode === "stats" || undefined}>
        <summary>
          Today
          {mounted && <TodayLine history={history} />}
        </summary>
        <StatsView history={history} depth={Math.max(depth, 1)} />
        {history.length > 0 && (
          <Toolbar>
            <Button onClick={() => clearHistory()}>clear history</Button>
          </Toolbar>
        )}
      </details>

      <details className={f.details}>
        <summary>Lengths, chime and notifications</summary>
          <div className={f.settings}>
            <Choice
              label="focus length"
              value={String(prefs.focus)}
              compact
              options={[15, 25, 45, 50, 90].map((m) => ({ value: String(m), label: `${m}m` }))}
              onChange={(v) => setPrefs({ focus: Number(v) })}
            />
            <div className={k.grid}>
              <Stepper label="Short break" value={prefs.short} min={1} max={30} unit="min" onChange={(v) => setPrefs({ short: v })} />
              <Stepper label="Long break" value={prefs.long} min={5} max={60} unit="min" onChange={(v) => setPrefs({ long: v })} />
              <Stepper label="Long break every" value={prefs.longEvery} min={2} max={8} unit="sessions" onChange={(v) => setPrefs({ longEvery: v })} />
            </div>
            <div className={k.toolbar}>
              <Toggle checked={prefs.auto} onChange={(v) => setPrefs({ auto: v })}>
                start the next phase automatically
              </Toggle>
              <Toggle checked={prefs.sound} onChange={(v) => setPrefs({ sound: v })}>
                a quiet chime at the end
              </Toggle>
              {permission === "granted" ? (
                <Toggle checked={prefs.notify} onChange={(v) => setPrefs({ notify: v })}>
                  notify me
                </Toggle>
              ) : permission === "denied" ? (
                <span className={k.muted}>notifications are blocked in this browser</span>
              ) : (
                <Button onClick={askNotify}>allow notifications</Button>
              )}
            </div>
            <Note>
              The chime and notifications work while this tab is open, even in the background. Close the browser and the timer goes quiet; when you come
              back it still knows exactly what happened.
            </Note>
          </div>
      </details>

      <Next>
        <Cmd chip to="/touch-grass">
          go outside instead
        </Cmd>
        <Cmd chip to="/escape">
          plan a longer break
        </Cmd>
      </Next>
    </>
  );
}
