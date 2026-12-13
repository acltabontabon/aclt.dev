import { useCallback, useEffect, useRef, useState, type CSSProperties, type PointerEvent, type RefObject } from "react";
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

/** Said now and then, quietly, when something is touched. Most touches say nothing. */
const MURMURS = [
  "The broth acknowledges you.",
  "Still hot. Take your time.",
  "This is not a distributed system. Please leave it alone.",
  "No Kubernetes clusters were harmed in the preparation of this meal.",
  "Nothing to do here. That's the point.",
  "The noodles do not require a retrospective.",
  "Emotional stability temporarily restored.",
];

type Broth = "tonkotsu" | "spicy" | "forbidden";
type Bowlful = "full" | "lifted";
const BOWLFULS: Bowlful[] = ["full", "lifted"];
/** Noodle effort picks the broth. Only tonkotsu is rendered so far (scripts/ramen/render.sh), so everything gets it for now. */
const RENDERED: Broth[] = ["tonkotsu"];
const brothFor = (effort: EffortId): Broth => {
  const wanted: Broth = effort === "spicy" ? "spicy" : effort === "forbidden" ? "forbidden" : "tonkotsu";
  return RENDERED.includes(wanted) ? wanted : "tonkotsu";
};
const src = (broth: Broth, state: Bowlful) => `/images/noodles/${broth}-${state}.webp`;

/** The bowl: one render per state, stacked, crossfading as it's eaten. Steam is drawn live on top. */
function Photo({ broth, state, onReady, steam, onTouch }: { broth: Broth; state: Bowlful; onReady: () => void; steam: RefObject<SteamHandle>; onTouch: (x: number, y: number) => void }) {
  const at = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    return [(event.clientX - box.left) / box.width, (event.clientY - box.top) / box.height] as const;
  };
  return (
    <div
      className={n.photo}
      // press and hold: the steam billows until you let go
      onPointerDown={() => steam.current?.hold(true)}
      onPointerUp={(event) => {
        steam.current?.hold(false);
        onTouch(...at(event));
      }}
      onPointerLeave={() => steam.current?.hold(false)}
      onPointerCancel={() => steam.current?.hold(false)}
    >
      {BOWLFULS.map((s) => (
        <img key={`${broth}-${s}`} src={src(broth, s)} alt="" draggable={false} data-on={s === state || undefined} onLoad={s === "full" ? onReady : undefined} decoding="async" />
      ))}
      <Steam ref={steam} intensity={1} tint={broth === "forbidden" ? "rgba(214, 204, 255" : undefined} />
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

function Shop({ start, onLeave }: { start: Broth; onLeave: () => void }) {
  const [broth] = useState<Broth>(start);
  const [line] = useState(() => LINES[Math.floor(Math.random() * LINES.length)]);
  const [state, setState] = useState<Bowlful>("full");
  const [ready, setReady] = useState(false);
  const [said, setSaid] = useState("");
  const [leaving, setLeaving] = useState(false);
  const [sound, setSound] = useState<Ambience | null>(null);
  const touches = useRef(0);
  const timers = useRef<number[]>([]);
  const root = useRef<HTMLDivElement>(null);
  const steam = useRef<SteamHandle>(null);
  const rain = useRain(prefersReducedMotion() ? 0 : 46);

  const later = (fn: () => void, ms: number) => timers.current.push(window.setTimeout(fn, ms));
  // most touches say nothing; now and then, something quiet
  const murmur = () => {
    touches.current += 1;
    if (touches.current % 5 === 3) setSaid(MURMURS[Math.floor(touches.current / 5) % MURMURS.length]);
  };

  const leave = useCallback(() => {
    setLeaving(true);
    window.setTimeout(onLeave, prefersReducedMotion() ? 0 : 450);
  }, [onLeave]);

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

  /** Touching the bowl: the chopsticks lift a mouthful and put it back; the broth ripples. */
  const touch = (x: number, y: number) => {
    murmur();
    if (x > 0.62 && y < 0.62) {
      if (state === "lifted") return;
      setState("lifted");
      sound?.clink();
      steam.current?.puff(0.5);
      later(() => {
        setState("full");
        steam.current?.ripple(0.48, 0.5);
      }, 2400);
      return;
    }
    steam.current?.ripple(x, y);
    steam.current?.puff(0.7);
    sound?.bubble();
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
      aria-label="A bowl of noodles to idle with. Press Escape to go back to the terminal."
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
      </div>
    </div>
  );
}

const REMNANT = ["   ~    ~   ", " .________. ", "  \\ ≋≋≋≋ /  ", "   `----'   "].join("\n");

/** What /noodles leaves in the transcript: the shop while you're in it, a note after. */
export default function NoodleShop() {
  const { prefs } = useTerminal();
  const [open, setOpen] = useState(true);
  const [visit, setVisit] = useState<{ minutes: number } | null>(null);
  const [since, setSince] = useState(() => Date.now());
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const leave = useCallback(() => {
    setOpen(false);
    setVisit({ minutes: Math.max(1, Math.round((Date.now() - since) / 60000)) });
    document.getElementById("prompt")?.focus({ preventScroll: true });
  }, [since]);

  return (
    <>
      <div className={n.remnant}>
        <pre className={n.remnantArt} aria-hidden="true">
          {REMNANT}
        </pre>
        <div className={n.remnantText}>
          {visit ? (
            <P>
              You sat with the noodles for {visit.minutes === 1 ? "a minute" : `${visit.minutes} minutes`}. Nothing was accomplished. Good.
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
