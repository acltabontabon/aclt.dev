import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { isRecord, read, write } from "../../skills/lib/storage";
import { prefersReducedMotion } from "../art/motion";
import { useBlock, useTerminal } from "../context";
import { useBackCloses } from "../navigation";
import { P } from "../present";
import { createAir, draw, layout, palette, project, unproject, type Hand, type View } from "./draw";
import { createRemarks, type Moment } from "./remarks";
import { add, createBowl, grab, heart, moveHold, refill, release, ripple, step, type Event } from "./sim";
import { startSound, type Sound } from "./sound";
import { takeSound, unlockSound } from "./unlock";
import { variety, VARIETIES, type Kind, type VarietyId } from "./varieties";
import n from "./noodles.module.css";
import s from "../terminal.module.css";

/**
 * /noodles: Just Noodles. One bowl, drawn in type. Lift a noodle with the
 * chopsticks and it hangs and swings and falls back; lift it high enough
 * and it's eaten; stir and the broth turns and ripples; drop in an egg;
 * ask for more. Or touch nothing and watch the steam. There is nothing to
 * win, nothing to finish, nothing to fail. Now and then the bowl says
 * something. Mostly it doesn't.
 */

const KEY = "act.noodles";

interface Kept {
  visits: number;
  muted: boolean;
  volume: number;
  variety: VarietyId | null;
  heard: string[];
}

const FRESH: Kept = { visits: 0, muted: false, volume: 0.5, variety: null, heard: [] };

function clean(raw: unknown): Kept | undefined {
  if (!isRecord(raw)) return undefined;
  return {
    visits: typeof raw.visits === "number" && raw.visits >= 0 ? Math.floor(raw.visits) : 0,
    muted: raw.muted === true,
    volume: typeof raw.volume === "number" && raw.volume >= 0 && raw.volume <= 1 ? raw.volume : FRESH.volume,
    variety: VARIETIES.some((v) => v.id === raw.variety) ? (raw.variety as VarietyId) : null,
    heard: Array.isArray(raw.heard) ? raw.heard.filter((x): x is string => typeof x === "string").slice(-160) : [],
  };
}

const TOPPINGS: [Kind, string][] = [
  ["egg", "egg"],
  ["nori", "nori"],
  ["negi", "negi"],
  ["chashu", "chashu"],
  ["naruto", "naruto"],
  ["chili", "chili"],
];
const WORDS = ["∞", "?", "zZ", "act.", "♡", "ok", "~", ":)", "hm"];

function Bowl({ onLeave, start, open }: { onLeave: (parting: string) => void; start: VarietyId; open: boolean }) {
  const calm = useMemo(prefersReducedMotion, []);
  const kept = useMemo(() => read(KEY, FRESH, clean), []);
  const remarks = useMemo(() => createRemarks(kept.heard), [kept]);
  const [kind, setKind] = useState<VarietyId>(() => {
    const first = kept.variety ?? start;
    return first === "forbidden" && !open ? "aldente" : first;
  });
  const [forbidden, setForbidden] = useState(open || kind === "forbidden");
  const [remark, setRemark] = useState<{ id: number; text: string } | null>(null);
  const [welcome, setWelcome] = useState(true);
  const [calmControls, setCalmControls] = useState(false);
  const [sound, setSound] = useState<Sound | null>(null);
  const [blocked, setBlocked] = useState(false);
  const [muted, setMuted] = useState(kept.muted);
  const [volume, setVolume] = useState(kept.volume);
  const [empty, setEmpty] = useState(false);
  const [leaving, setLeaving] = useState(false);

  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const bowl = useRef(createBowl(variety(kind)));
  const air = useRef(createAir());
  const hand = useRef<Hand>({ x: -999, y: -999, on: 0, holding: false });
  const view = useRef<View>(layout(800, 600));
  const blend = useRef({ from: variety(kind), since: -10 });
  const live = useRef({ kind, sound });
  live.current = { kind, sound };
  const said = useRef({ at: -999, id: 0 });
  const quiet = useRef({ since: 0, nextSurprise: 70 + Math.random() * 90, nextIdle: 120 + Math.random() * 120 });
  const pointer = useRef<{ id: number; x: number; y: number; t: number; stirring: boolean } | null>(null);
  const stirSaid = useRef(false);
  // the S and E keys run short animations on timers; they must not outlive the bowl
  const ticking = useRef(new Set<number>());
  useEffect(() => {
    const running = ticking.current;
    return () => {
      running.forEach((id) => window.clearInterval(id));
      running.clear();
    };
  }, []);

  /** Say something about this moment, perhaps. Not too often, and never over the last thing said. */
  const say = useCallback((moment: Moment, force = false) => {
    const now = bowl.current.time;
    if (!force && now - said.current.at < 22) return;
    const text = remarks.about(moment);
    if (!text) return;
    said.current = { at: now, id: said.current.id + 1 };
    setRemark({ id: said.current.id, text });
  }, [remarks]);

  useEffect(() => {
    if (!remark) return;
    const timer = window.setTimeout(() => setRemark((now) => (now?.id === remark.id ? null : now)), 6500);
    return () => window.clearTimeout(timer);
  }, [remark]);

  // ——— the loop: physics at a steady 60 steps a second, drawn every frame ———

  const react = useCallback((events: Event[]) => {
    const sfx = live.current.sound;
    for (const e of events) {
      if (e.type === "tap") sfx?.tap();
      else if (e.type === "slurp") sfx?.slurp();
      else if (e.type === "plop") sfx?.plop();
      else if (e.type === "splash") sfx?.splash(e.strength);
      else if (e.type === "eaten") say(e.what === "egg" ? "egg-eaten" : "eat");
      else if (e.type === "empty") {
        setEmpty(true);
        say("empty", true);
      }
    }
  }, [say]);

  useEffect(() => {
    const c = canvas.current!;
    const ctx = c.getContext("2d")!;
    let frame = 0;
    let last = performance.now();
    let spare = 0;
    let dpr = 1;
    const resize = () => {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      const { width, height } = c.getBoundingClientRect();
      c.width = Math.round(width * dpr);
      c.height = Math.round(height * dpr);
      view.current = layout(width, height);
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(c);
    // the font has to be there before the first glyph is drawn
    let ready = false;
    void document.fonts?.ready.then(() => (ready = true));
    // under reduced motion nothing moves by itself: once the hands have been away a while, a few
    // pictures a second are plenty to finish settling, instead of one for every frame the screen shows
    let handled = performance.now();
    let painted = 0;
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      if (pointer.current || bowl.current.hold) handled = now;
      if (calm && now - handled > 2500 && now - painted < 250) return;
      painted = now;
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const va = variety(live.current.kind);
      const b = bowl.current;
      spare += dt;
      let steps = 0;
      while (spare >= 1 / 60 && steps < 4) {
        react(step(b, va, 1 / 60, calm && !pointer.current));
        spare -= 1 / 60;
        steps++;
      }
      if (steps === 4) spare = 0;
      // the chopsticks fade in and out with the pointer
      const h = hand.current;
      const want = pointer.current || h.x > -900 ? 1 : 0;
      h.on += (want - h.on) * Math.min(1, dt * 6);
      h.holding = Boolean(b.hold);
      const mix = palette(blend.current.from, va, Math.min(1, (b.time - blend.current.since) / 2.5));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (ready || document.fonts?.status === "loaded") draw(ctx, view.current, dpr, b, va, mix, air.current, h, dt, calm);
      // left alone a while: a surprise, or a remark, now and then
      const q = quiet.current;
      if (b.time > q.nextSurprise) {
        q.nextSurprise = b.time + 90 + Math.random() * 150;
        surprise();
      }
      if (b.time > q.nextIdle && b.time - said.current.at > 60) {
        q.nextIdle = b.time + 110 + Math.random() * 160;
        say("idle");
      }
      // a long, patient stir does something
      if (b.stirred > 4 && !stirSaid.current) {
        stirSaid.current = true;
        say("stir");
      }
      if (b.stirred < 1) stirSaid.current = false;
      if (b.stirred > 28 && live.current.kind !== "forbidden") {
        b.stirred = 0;
        setForbidden(true);
        changeTo("forbidden");
        say("forbidden", true);
      }
      live.current.sound?.swish(b.stir ? Math.hypot(b.stir.vx, b.stir.vz) : 0);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one loop for the life of the bowl
  }, []);

  /** Small things that happen by themselves, rarely. */
  const surprise = () => {
    const b = bowl.current;
    const a = air.current;
    const options: [() => void, number][] = [
      [() => ((a.cat = { at: b.time, stay: 11 }), window.setTimeout(() => say("cat", true), 3500)), a.cat ? 0 : 1],
      [() => ((a.word = { text: WORDS[Math.floor(Math.random() * WORDS.length)], at: b.time }), window.setTimeout(() => say("word"), 4000)), calm ? 0 : 0.8],
      [() => (add(b, "duck"), say("duck", true)), b.pieces.some((p) => p.kind === "duck") ? 0 : 0.45],
      [() => (heart(b), window.setTimeout(() => say("heart"), 2500)), calm || !b.strands.length ? 0 : 0.7],
    ];
    let roll = Math.random() * options.reduce((sum, [, w]) => sum + w, 0);
    for (const [run, w] of options) if ((roll -= w) <= 0 && w > 0) return run();
  };

  const changeTo = (next: VarietyId) => {
    const b = bowl.current;
    blend.current = { from: variety(live.current.kind), since: b.time };
    setKind(next);
    air.current.wisps = [];
  };

  // ——— hands on the bowl ———

  const toWorld = (x: number, y: number) => unproject(view.current, x, y);
  const local = (e: React.PointerEvent) => {
    const r = canvas.current!.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top] as const;
  };
  const touched = () => {
    setWelcome(false);
    quiet.current.since = bowl.current.time;
  };

  const onDown = (e: React.PointerEvent) => {
    const [x, y] = local(e);
    touched();
    canvas.current?.setPointerCapture(e.pointerId);
    const v = view.current;
    hand.current.x = x;
    hand.current.y = y;
    const b = bowl.current;
    const pick = (wx: number, wz: number, wy: number) => {
      const [sx, sy] = project(v, wx, wz, wy);
      return Math.hypot(sx - x, sy - y) / v.S;
    };
    react(grab(b, pick, 0.11));
    const [wx, wz] = toWorld(x, y);
    pointer.current = { id: e.pointerId, x, y, t: performance.now(), stirring: !b.hold && wx * wx + wz * wz < 1 };
    if (pointer.current.stirring) ripple(b, wx, wz, 0.12);
  };

  const onMove = (e: React.PointerEvent) => {
    const [x, y] = local(e);
    const h = hand.current;
    const v = view.current;
    const b = bowl.current;
    const p = pointer.current;
    h.x = x;
    h.y = y;
    if (p && p.id === e.pointerId) {
      const now = performance.now();
      const dt = Math.max(0.008, (now - p.t) / 1000);
      if (b.hold) {
        const z = b.hold.z;
        const [, sy0] = project(v, 0, z, 0);
        moveHold(b, (x - v.cx) / v.S, z, (sy0 - y) / v.S);
      } else {
        const [wx, wz] = toWorld(x, y);
        const [px, pz] = toWorld(p.x, p.y);
        if (wx * wx + wz * wz < 1.05) {
          const vx = (wx - px) / dt;
          const vz = (wz - pz) / dt;
          const prev = b.stir;
          b.stir = { x: wx, z: wz, vx: prev ? prev.vx * 0.7 + vx * 0.3 : vx * 0.3, vz: prev ? prev.vz * 0.7 + vz * 0.3 : vz * 0.3 };
        } else b.stir = null;
      }
      p.x = x;
      p.y = y;
      p.t = now;
    } else if (!calm) {
      // just passing over the broth: it notices, a little
      const [wx, wz] = toWorld(x, y);
      if (wx * wx + wz * wz < 0.95 && Math.random() < 0.3) ripple(b, wx, wz, 0.02);
    }
  };

  const onUp = (e: React.PointerEvent) => {
    if (pointer.current?.id !== e.pointerId) return;
    release(bowl.current);
    bowl.current.stir = null;
    pointer.current = null;
    if (e.pointerType !== "mouse") window.setTimeout(() => !pointer.current && (hand.current.x = -999), 900);
  };

  const onLeaveCanvas = () => {
    if (!pointer.current) hand.current.x = -999;
  };

  // ——— the few buttons ———

  const refillBowl = () => {
    touched();
    const b = bowl.current;
    refill(b, variety(kind));
    setEmpty(false);
    sound?.pour();
    say("refill", true);
  };

  const addTopping = (what: Kind) => {
    touched();
    add(bowl.current, what);
    window.setTimeout(() => say(what), 900);
  };

  const order = VARIETIES.filter((v) => v.id !== "forbidden" || forbidden).map((v) => v.id);
  const nextVariety = () => {
    touched();
    const at = order.indexOf(kind);
    changeTo(order[(at + 1) % order.length]);
    say("variety");
  };

  /** Without a pointer: stir for a moment, or lift a noodle and eat it. */
  const keys = useCallback(
    (e: KeyboardEvent) => {
      // a held key repeats: one stir or one lift per press, or the timers pile up on the same noodle
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || (e.target as HTMLElement).tagName === "INPUT") return;
      const b = bowl.current;
      const key = e.key.toLowerCase();
      if (key === "s") {
        touched();
        let t = 0;
        const turn = window.setInterval(() => {
          t += 0.05;
          const a = t * 4;
          b.stir = { x: Math.cos(a) * 0.45, z: Math.sin(a) * 0.45, vx: -Math.sin(a) * 1.8, vz: Math.cos(a) * 1.8 };
          if (t > 2) {
            b.stir = null;
            window.clearInterval(turn);
            ticking.current.delete(turn);
          }
        }, 50);
        ticking.current.add(turn);
      } else if (key === "e") {
        touched();
        const strand = b.strands.find((x) => x.eaten === undefined);
        if (!strand) return;
        const i = Math.floor(strand.n / 2);
        const held = (b.hold = { kind: "strand", id: strand.id, index: i, x: strand.x[i], z: strand.z[i], y: 0 });
        react([{ type: "tap" }]);
        const lift = window.setInterval(() => {
          // eaten, or taken over by the chopsticks: the key's lift is done
          if (b.hold !== held) {
            window.clearInterval(lift);
            ticking.current.delete(lift);
            return;
          }
          held.y += 0.03;
          held.x *= 0.97;
        }, 30);
        ticking.current.add(lift);
      }
    },
    [react],
  );

  // ——— coming and going ———

  const gone = useRef(false);
  const leave = useCallback(() => {
    // Escape and "back" can both land inside the fade: leave once
    if (gone.current) return;
    gone.current = true;
    setLeaving(true);
    const parting = remarks.about("idle") ?? "Some moments are better left uninterrupted.";
    window.setTimeout(() => onLeave(parting), calm ? 0 : 400);
  }, [calm, onLeave, remarks]);

  // it has the whole screen and no page of its own: Back puts the bowl down instead of leaving the site
  useBackCloses(true, leave);

  useEffect(() => {
    root.current?.focus();
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const timer = window.setTimeout(() => setWelcome(false), calm ? 4000 : 9000);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") leave();
      else if (e.key === "Tab") {
        // the bowl has the whole screen: Tab goes round its own controls, never to the page hidden behind it
        const room = root.current;
        if (!room) return;
        const stops = [...room.querySelectorAll<HTMLElement>("button:not([disabled]), input, [href], [tabindex]:not([tabindex='-1'])")];
        if (!stops.length) return;
        const at = stops.indexOf(document.activeElement as HTMLElement);
        const next = e.shiftKey ? (at <= 0 ? stops.length - 1 : at - 1) : at === -1 || at === stops.length - 1 ? 0 : at + 1;
        e.preventDefault();
        stops[next].focus();
      } else keys(e);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.clearTimeout(timer);
      window.removeEventListener("keydown", onKey);
    };
  }, [calm, keys, leave]);

  // the controls step back while nothing is touched
  useEffect(() => {
    let timer = 0;
    const wake = () => {
      setCalmControls(false);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setCalmControls(true), 4500);
    };
    wake();
    window.addEventListener("pointermove", wake);
    window.addEventListener("keydown", wake);
    window.addEventListener("pointerdown", wake);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("pointermove", wake);
      window.removeEventListener("keydown", wake);
      window.removeEventListener("pointerdown", wake);
    };
  }, []);

  // ——— sound ———

  const begin = useCallback((primed: ReturnType<typeof takeSound>) => {
    setBlocked(false);
    setSound(startSound(volume, primed, () => setBlocked(true)));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- volume is applied separately
  }, []);

  // typed /noodles (or clicked): the music and the broth fade in, unless they were turned off before
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const primed = takeSound();
      if (!primed) return;
      if (kept.muted) void primed.ctx.close().catch(() => undefined);
      else begin(primed);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [begin, kept]);

  useEffect(() => () => sound?.stop(), [sound]);
  useEffect(() => sound?.volume(volume), [sound, volume]);

  const toggleSound = () => {
    if (sound && !blocked) {
      sound.stop();
      setSound(null);
      setMuted(true);
      return;
    }
    sound?.stop();
    unlockSound();
    begin(takeSound());
    setMuted(false);
  };

  // remember the settings, the variety, and which remarks have had their turn
  useEffect(() => {
    const save = () => { write(KEY, { visits: kept.visits + 1, muted, volume, variety: kind, heard: remarks.heard() } satisfies Kept); };
    save();
    return save;
  }, [kept, muted, volume, kind, remarks, remark]);

  const on = Boolean(sound) && !blocked;
  const name = variety(kind).name;
  return (
    <div
      ref={root}
      className={n.room}
      data-calm={calmControls || undefined}
      data-leaving={leaving || undefined}
      data-variety={kind}
      role="dialog"
      aria-modal="true"
      data-keys
      aria-label="Just Noodles: a bowl of noodles to play with, or just to watch. Drag a noodle up with the chopsticks to lift it, high enough to eat it; drag through the broth to stir. Keys: S stirs, E eats a noodle, Escape goes back to the terminal."
      tabIndex={-1}
    >
      <canvas
        ref={canvas}
        className={n.canvas}
        role="img"
        aria-label={`A bowl of ${name} noodles, steaming.`}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onPointerLeave={onLeaveCanvas}
      />

      <div className={n.bar}>
        <button type="button" className={n.plain} onClick={leave} aria-label="Back to civilization">
          ← back<span className={n.long}> to civilization</span>
        </button>
        <div className={n.tools}>
          <button type="button" className={n.plain} onClick={nextVariety} aria-label={`Noodles: ${name}. Change`}>
            {name}
          </button>
          <button type="button" className={n.plain} data-glow={empty || undefined} onClick={refillBowl}>
            refill
          </button>
          {/* the state is in aria-pressed; a label that also changed would be read as "on, not pressed" */}
          <button type="button" className={n.plain} aria-pressed={on} aria-label="Sound" onClick={toggleSound}>
            {on ? "♪ on" : blocked ? "♪ sound" : "♪ off"}
          </button>
          {on && (
            <input
              className={n.volume}
              type="range"
              min="0"
              max="1"
              step="0.05"
              value={volume}
              aria-label="Volume"
              onChange={(event) => setVolume(Number(event.target.value))}
            />
          )}
        </div>
      </div>

      <div className={n.foot}>
        <p className={n.remark} aria-live="polite">
          {remark && <span key={remark.id}>{remark.text}</span>}
        </p>
        <div className={n.toppings} role="group" aria-label="Add to the bowl">
          {TOPPINGS.map(([what, label]) => (
            <button key={what} type="button" className={n.plain} onClick={() => addTopping(what)}>
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className={n.welcome} data-done={!welcome || undefined} aria-hidden="true">
        <h2>Just noodles.</h2>
        <p>
          No deadlines.
          <br />
          No meetings.
          <br />
          No architecture reviews.
        </p>
        <p>
          <em>Take your time.</em>
        </p>
      </div>
    </div>
  );
}

const REMNANT = ["  )  (  ) ", " .______. ", " \\ ≋≋≋≋ / ", "  `----'  "].join("\n");

/** What /noodles leaves in the transcript: the bowl while you're at it, a note after. */
export default function JustNoodles() {
  const { effort, model } = useBlock();
  const { prefs } = useTerminal();
  const [open, setOpen] = useState(true);
  const [visit, setVisit] = useState<{ minutes: number; parting: string } | null>(null);
  const [since, setSince] = useState(() => Date.now());
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const leave = useCallback(
    (parting: string) => {
      setOpen(false);
      setVisit({ minutes: Math.max(1, Math.round((Date.now() - since) / 60000)), parting });
      document.getElementById("prompt")?.focus({ preventScroll: true });
    },
    [since],
  );

  const forbiddenOpen = prefs.unlocked.includes("forbidden");
  // the bowl is served in the block's effort; Unhinged doesn't do mild
  const start: VarietyId = model.id === "unhinged" ? "spicy" : effort.id;
  return (
    <>
      <div className={n.remnant}>
        <pre className={n.remnantArt} aria-hidden="true">
          {REMNANT}
        </pre>
        <div className={n.remnantText}>
          {visit ? (
            <>
              <P>
                You spent {visit.minutes === 1 ? "a minute" : `${visit.minutes} minutes`} with a bowl of noodles. Nothing was accomplished. Good.
              </P>
              <P dim>{visit.parting}</P>
            </>
          ) : (
            <P dim>Just noodles, full screen. Esc, or “back”, brings you back.</P>
          )}
          {!open && (
            <button
              type="button"
              className={s.cmd}
              onClick={() => {
                unlockSound();
                setSince(Date.now());
                setOpen(true);
              }}
            >
              another bowl
            </button>
          )}
        </div>
      </div>
      {open && mounted && createPortal(<Bowl onLeave={leave} start={start} open={forbiddenOpen} />, document.body)}
    </>
  );
}
