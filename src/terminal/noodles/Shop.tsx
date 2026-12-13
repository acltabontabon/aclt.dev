import { useCallback, useEffect, useRef, useState, type CSSProperties, type Ref } from "react";
import { createPortal } from "react-dom";
import { prefersReducedMotion } from "../art/motion";
import { useTerminal } from "../context";
import { P } from "../present";
import type { Ambience } from "./ambience";
import type { EffortId } from "../types";
import Steam, { type SteamHandle } from "./Steam";
import n from "./noodles.module.css";
import s from "../terminal.module.css";

/**
 * /noodles: a small noodle shop hidden inside the terminal. One bowl, rain
 * outside, nothing to accomplish. It takes the whole screen while you sit
 * with it, and leaves a line in the transcript when you go (Esc, or the way
 * out at the top).
 */

const LINES = [
  "No deadlines.\nNo architecture reviews.\nJust noodles.",
  "Not everything needs to be optimized.",
  "For a moment, nothing else needs your attention.",
  "The reason behind all this engineering.",
];

const BITES = [
  "Noodle consumption successful.",
  "Emotional stability temporarily restored.",
  "Broth availability remains at 99.99%.",
  "The noodles do not require a retrospective.",
  "You cannot horizontally scale happiness. Have another bite.",
  "Nutritional review deferred indefinitely.",
];
const STEAM = ["The broth acknowledges you.", "Steam levels: elevated. Feelings: warm.", "Still hot. Take your time."];
const LIFTS = ["A modest portion. Very sustainable.", "Lifted. No sprint planning required.", "Chopsticks: operational."];
const RARE = [
  "This is not a distributed system. Please leave it alone.",
  "No Kubernetes clusters were harmed in the preparation of this meal.",
  "Achievement unlocked: existing peacefully.",
];
const EMPTY = "Bowl complete. Congratulations: you've accomplished absolutely nothing. It was necessary.";
const REFILL = "Replenished. As if by magic, which it is.";
const FORBIDDEN = "Something in the broth has noticed you. Forbidden Broth unlocked.";

type Broth = "tonkotsu" | "spicy" | "forbidden";
type Bowlful = "full" | "lifted" | "half" | "low" | "empty";
const BOWLFULS: Bowlful[] = ["full", "lifted", "half", "low", "empty"];
/** Noodle effort decides the broth; the gentler efforts all get the house tonkotsu. */
const brothFor = (effort: EffortId): Broth => (effort === "spicy" ? "spicy" : effort === "forbidden" ? "forbidden" : "tonkotsu");
const src = (broth: Broth, state: Bowlful) => `/images/noodles/${broth}-${state}.webp`;

/** The bowl: one render per state, stacked, crossfading as it's eaten. Steam is drawn live on top. */
function Photo({ broth, state, onReady, steam, onTouch }: { broth: Broth; state: Bowlful; onReady: () => void; steam: Ref<SteamHandle>; onTouch: (x: number) => void }) {
  return (
    <div
      className={n.photo}
      onClick={(event) => {
        const box = event.currentTarget.getBoundingClientRect();
        onTouch((event.clientX - box.left) / box.width);
      }}
    >
      {BOWLFULS.map((s) => (
        <img
          key={`${broth}-${s}`}
          src={src(broth, s)}
          alt=""
          draggable={false}
          data-on={s === state || undefined}
          onLoad={s === "full" ? onReady : undefined}
          decoding="async"
        />
      ))}
      <Steam ref={steam} intensity={broth === "spicy" ? 1.4 : state === "empty" ? 0.5 : 1} tint={broth === "forbidden" ? "rgba(214, 204, 255" : undefined} />
    </div>
  );
}

const SKETCH = ["   ~    ~   ~    ", "    ~   ~    ~   ", " .______________. ", "  \\ ≋≋≋≋≋≋≋≋≋≋ /  ", "   \\ ≋≋≋≋≋≋≋≋ /   ", "    `--------'    "].join("\n");

/** Rain streaks: placed once per visit, then left to fall. */
function useRain(count: number) {
  return useState(() =>
    Array.from({ length: count }, () => ({
      left: `${Math.random() * 100}%`,
      o: (0.25 + Math.random() * 0.6).toFixed(2),
      d: `${0.9 + Math.random() * 0.9}s`,
      delay: `${-Math.random() * 2}s`,
    })),
  )[0];
}

/** Each bite: what the bowl looks like after it. */
const NEXT: Partial<Record<Bowlful, Bowlful>> = { full: "half", half: "low", low: "empty" };

function Shop({ start, onLeave }: { start: Broth; onLeave: (bowls: number) => void }) {
  const { prefs, setPrefs } = useTerminal();
  const [broth, setBroth] = useState<Broth>(start);
  const [line] = useState(() => LINES[Math.floor(Math.random() * LINES.length)]);
  const [state, setState] = useState<Bowlful>("full");
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [bowls, setBowls] = useState(0);
  const [said, setSaid] = useState("");
  const [leaving, setLeaving] = useState(false);
  const [sound, setSound] = useState<Ambience | null>(null);
  const counts = useRef({ bites: 0, steam: 0, lifts: 0 });
  const timers = useRef<number[]>([]);
  const root = useRef<HTMLDivElement>(null);
  const steam = useRef<SteamHandle>(null);
  const rain = useRain(prefersReducedMotion() ? 0 : 46);

  const later = (fn: () => void, ms: number) => timers.current.push(window.setTimeout(fn, ms));
  // now and then, something rarer than what was asked for
  const say = (pool: string[], index: number) => setSaid(Math.random() < 0.08 ? RARE[Math.floor(Math.random() * RARE.length)] : pool[index % pool.length]);

  const leave = useCallback(() => {
    setLeaving(true);
    window.setTimeout(() => onLeave(bowls), prefersReducedMotion() ? 0 : 450);
  }, [bowls, onLeave]);

  useEffect(() => {
    root.current?.focus();
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const pending = timers.current;
    return () => {
      document.body.style.overflow = previous;
      pending.forEach((t) => window.clearTimeout(t));
    };
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") leave();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [leave]);

  // the sound never outlives the shop
  useEffect(() => () => sound?.stop(), [sound]);

  const toggleSound = async () => {
    if (sound) {
      sound.stop();
      setSound(null);
      return;
    }
    const { startAmbience } = await import("./ambience");
    setSound(startAmbience());
  };

  /** Touching the bowl: the chopsticks side lifts a mouthful (and puts it back); anywhere else, the steam answers. */
  const touch = (x: number) => {
    if (busy) return;
    if (x > 0.62 && state === "full") {
      setBusy(true);
      setState("lifted");
      sound?.clink();
      steam.current?.puff(0.6);
      say(LIFTS, counts.current.lifts++);
      later(() => {
        setState("full");
        setBusy(false);
      }, 2200);
      return;
    }
    steam.current?.puff(1.2);
    sound?.bubble();
    say(STEAM, counts.current.steam++);
  };

  const bite = () => {
    const next = NEXT[state];
    if (busy || !next) return;
    setBusy(true);
    sound?.clink();
    // a full bowl gets the proper lift first; after that it's just eating
    const lifted = state === "full";
    if (lifted) setState("lifted");
    later(
      () => {
        setState(next);
        steam.current?.puff(0.8);
        setBusy(false);
        if (next !== "empty") {
          say(BITES, counts.current.bites++);
          return;
        }
        const finished = bowls + 1;
        setBowls(finished);
        // three bowls in, the broth starts to look back
        if (finished >= 3 && broth !== "forbidden" && !prefs.unlocked.includes("forbidden")) {
          setPrefs({ unlocked: [...new Set([...prefs.unlocked, "forbidden", "broth"])] });
          setSaid(FORBIDDEN);
          later(() => {
            setBroth("forbidden");
            setState("full");
          }, 1800);
        } else {
          setSaid(EMPTY);
        }
      },
      lifted ? 1500 : 450,
    );
  };

  const refill = () => {
    setState("full");
    steam.current?.puff(1.5);
    setSaid(REFILL);
  };

  return (
    <div
      ref={root}
      className={n.shop}
      data-broth={broth}
      data-ready={ready || undefined}
      data-leaving={leaving || undefined}
      role="dialog"
      aria-modal="true"
      aria-label="A bowl of noodles. Press Escape to go back to the terminal."
      tabIndex={-1}
    >
      <div className={n.rain} aria-hidden="true">
        {rain.map((drop, i) => (
          <i key={i} style={{ left: drop.left, "--o": drop.o, "--d": drop.d, "--delay": drop.delay } as CSSProperties} />
        ))}
      </div>

      <div className={n.bar}>
        <button type="button" onClick={leave}>
          ← back to the terminal
        </button>
        <button type="button" aria-pressed={Boolean(sound)} onClick={() => void toggleSound()}>
          {sound ? "♪ the broth is listening back" : "listen to the broth"}
        </button>
      </div>

      <div className={n.stage}>
        <pre className={n.sketch} aria-hidden="true">
          {SKETCH}
        </pre>
        <Photo broth={broth} state={state} onReady={() => setReady(true)} steam={steam} onTouch={touch} />
      </div>

      <div className={n.words}>
        <p className={n.line}>{line}</p>
        <p className={n.said} role="status">
          {said}
        </p>
        <div className={n.actions}>
          {state !== "empty" ? (
            <button type="button" onClick={bite} disabled={busy}>
              have a bite
            </button>
          ) : (
            <button type="button" onClick={refill}>
              more noodles
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

const REMNANT = ["   ~    ~   ", " .________. ", "  \\ ≋≋≋≋ /  ", "   `----'   "].join("\n");

/** What /noodles leaves in the transcript: the shop while you're in it, a note after. */
export default function NoodleShop() {
  const { prefs } = useTerminal();
  const [open, setOpen] = useState(true);
  const [visit, setVisit] = useState<{ minutes: number; bowls: number } | null>(null);
  const [since, setSince] = useState(() => Date.now());
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const leave = useCallback(
    (bowls: number) => {
      setOpen(false);
      setVisit({ minutes: Math.max(1, Math.round((Date.now() - since) / 60000)), bowls });
      document.getElementById("prompt")?.focus({ preventScroll: true });
    },
    [since],
  );

  return (
    <>
      <div className={n.remnant}>
        <pre className={n.remnantArt} aria-hidden="true">
          {REMNANT}
        </pre>
        <div className={n.remnantText}>
          {visit ? (
            <P>
              You sat with the noodles for {visit.minutes === 1 ? "a minute" : `${visit.minutes} minutes`}
              {visit.bowls > 0 ? ` and finished ${visit.bowls === 1 ? "a bowl" : `${visit.bowls} bowls`}` : ""}. Nothing was accomplished. Good.
            </P>
          ) : (
            <P dim>A bowl is being served, full screen. Esc brings you back.</P>
          )}
          {!open && (
            <button
              type="button"
              className={s.cmd}
              onClick={() => {
                setSince(Date.now());
                setOpen(true);
              }}
            >
              sit down again
            </button>
          )}
        </div>
      </div>
      {open && mounted && createPortal(<Shop start={brothFor(prefs.effort)} onLeave={leave} />, document.body)}
    </>
  );
}
