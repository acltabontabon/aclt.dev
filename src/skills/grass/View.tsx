import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { useBlock } from "@/terminal/context";
import type { SkillViewProps } from "../catalog";
import { useMounted } from "../hooks";
import {
  airAt,
  atmosphereOf,
  forward,
  hourOf,
  localHour,
  nameOf,
  nextAtmosphere,
  travelTime,
  type AtmosphereId,
} from "./day";
import { Meadow } from "./meadow";
import { Ambience } from "./sound";
import { OUTSIDE, remarkFor, type Moment } from "./words";
import s from "./grass.module.css";

/**
 * Outdoor Environment. A meadow set in type, for touching: the grass bends
 * where a hand passes and rings out where it taps, clouds come apart, the
 * tree shivers, butterflies keep their distance until you keep still. The
 * light follows the device's clock unless someone changes it.
 *
 * There is nothing to do here, nothing to collect and nothing to finish;
 * leaving is always fine, and there's a button for the better version.
 */

const WORDS: Record<string, AtmosphereId | "rain"> = {
  morning: "morning",
  fog: "morning",
  foggy: "morning",
  dawn: "morning",
  afternoon: "afternoon",
  day: "afternoon",
  noon: "afternoon",
  golden: "golden",
  sunset: "golden",
  evening: "golden",
  dusk: "golden",
  night: "night",
  moon: "night",
  moonlit: "night",
  rain: "rain",
  rainy: "rain",
};

/** `/touch-grass golden`, `/touch-grass night rain`: where to begin. */
function opening(args: string[]): { atmosphere: AtmosphereId | null; rain: boolean } {
  let atmosphere: AtmosphereId | null = null;
  let rain = false;
  for (const a of args) {
    const w = WORDS[a.toLowerCase()];
    if (w === "rain") rain = true;
    else if (w) atmosphere = w;
  }
  return { atmosphere, rain };
}

interface Said {
  text: string;
  /** Where it happened, or null for a line of the place itself. */
  at: { x: number; y: number } | null;
  key: number;
}

export default function GrassView({ args }: SkillViewProps) {
  const { depth } = useBlock();
  const mounted = useMounted();
  const keysId = useId();
  const [start] = useState(() => opening(args));
  const section = useRef<HTMLElement>(null);
  const scene = useRef<HTMLDivElement>(null);
  const back = useRef<HTMLCanvasElement>(null);
  const mid = useRef<HTMLCanvasElement>(null);
  const near = useRef<HTMLCanvasElement>(null);
  const meadow = useRef<Meadow | null>(null);
  const ambience = useRef<Ambience | null>(null);

  const [held, setHeld] = useState<AtmosphereId | null>(start.atmosphere);
  const [shown, setShown] = useState<AtmosphereId | null>(start.atmosphere);
  const [rain, setRain] = useState(start.rain);
  // the ambience reads the weather as it goes: a change of weather mustn't be a new audio context
  const raining = useRef(rain);
  raining.current = rain;
  const [sound, setSound] = useState(false);
  const [immersive, setImmersive] = useState(false);
  const [outside, setOutside] = useState(false);
  const [idle, setIdle] = useState(false);
  const [said, setSaid] = useState<Said | null>(null);

  // ─── what the meadow says: rarely, one line at a time ───
  const spoken = useRef(new Set<Moment>());
  const lastSaid = useRef(-1e9);
  const lastTouch = useRef(Date.now());
  const live = useRef({ depth, outside });
  live.current = { depth, outside };
  const say = useCallback((moment: Moment, at: { x: number; y: number } | null = null) => {
    if (live.current.depth < 1 || live.current.outside) return;
    const now = Date.now();
    const text = remarkFor(moment, spoken.current, lastSaid.current, now, Math.random());
    if (!text) return;
    spoken.current.add(moment);
    lastSaid.current = now;
    setSaid({ text, at, key: now });
  }, []);
  useEffect(() => {
    if (!said) return;
    const timer = window.setTimeout(() => setSaid((s) => (s?.key === said.key ? null : s)), 6500);
    return () => window.clearTimeout(timer);
  }, [said]);

  // ─── the meadow itself ───
  useEffect(() => {
    const root = scene.current;
    if (!root || !back.current || !mid.current || !near.current) return;
    // without these (very old browsers, test environments) there is only the description
    if (typeof ResizeObserver === "undefined" || typeof IntersectionObserver === "undefined") return;
    const m = new Meadow(root, [back.current, mid.current, near.current], {
      onMoment: (moment, x, y) => {
        lastTouch.current = Date.now();
        say(moment, { x, y });
      },
      onOrb: () => changeRef.current(),
      onTouch: (kind, amount) => {
        lastTouch.current = Date.now();
        ambience.current?.touch(kind, amount);
      },
    });
    m.setHour(start.atmosphere ? hourOf(start.atmosphere) : localHour(Date.now()));
    m.setRain(start.rain);
    meadow.current = m;
    setShown(start.atmosphere ?? atmosphereOf(localHour(Date.now())));
    return () => {
      m.destroy();
      meadow.current = null;
    };
  }, [say, start]);

  useEffect(() => {
    meadow.current?.setLife(depth);
  }, [depth]);

  // left alone, the light follows the clock
  useEffect(() => {
    if (held || !mounted) return;
    const follow = () => {
      const h = localHour(Date.now());
      meadow.current?.setHour(h);
      setShown(atmosphereOf(h));
    };
    const timer = window.setInterval(follow, 60_000);
    return () => window.clearInterval(timer);
  }, [held, mounted]);

  // a first word, once the place has assembled; another if nobody does anything for a long while
  useEffect(() => {
    if (!mounted) return;
    const first = window.setTimeout(() => say("arrive"), 7000);
    const quiet = window.setInterval(() => {
      if (Date.now() - lastTouch.current > 120_000) say("still");
    }, 20_000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(quiet);
    };
  }, [mounted, say]);

  // ─── the light ───
  const arrival = useRef(0);
  const change = useCallback(() => {
    const m = meadow.current;
    if (!m) return;
    const now = m.hourNow();
    const next = nextAtmosphere(now);
    const to = hourOf(next);
    const seconds = travelTime(forward(now, to));
    m.setHour(to, seconds);
    setHeld(next);
    setShown(next);
    window.clearTimeout(arrival.current);
    arrival.current = window.setTimeout(() => say(next), seconds * 1000 + 1500);
  }, [say]);
  const changeRef = useRef(change);
  changeRef.current = change;
  useEffect(() => () => window.clearTimeout(arrival.current), []);

  const toggleRain = () => {
    const on = !rain;
    setRain(on);
    meadow.current?.setRain(on);
    // only if it's still raining by then: cleared within five seconds, there's nothing to remark on
    if (on) window.setTimeout(() => raining.current && say("rain"), 5000);
  };

  // ─── sound: off until asked for, never remembered ───
  useEffect(() => {
    if (!sound) return;
    let a: Ambience;
    try {
      a = new Ambience();
    } catch {
      setSound(false);
      return;
    }
    ambience.current = a;
    const feed = () => {
      const m = meadow.current;
      if (!m) return;
      const wet = raining.current ? 1 : 0;
      const air = airAt(m.hourNow(), wet);
      a.set({
        gust: m.gust(),
        rain: wet,
        night: 1 - Math.min(1, Math.max(0, (air.light - 0.5) / 0.35)),
        birds: air.birds,
      });
      // a meadow further up the transcript stays quiet
      const article = section.current?.closest("article");
      if (article && article.nextElementSibling) setSound(false);
    };
    feed();
    const timer = window.setInterval(feed, 700);
    return () => {
      window.clearInterval(timer);
      a.stop();
      ambience.current = null;
    };
  }, [sound]);

  // ─── going outside: the rendering stops, the real thing is recommended ───
  const goOutside = () => {
    setOutside(true);
    setSound(false);
    setSaid(null);
    meadow.current?.setResting(true);
  };
  const stay = () => {
    setOutside(false);
    meadow.current?.setResting(false);
    // the button that was pressed goes away with the note: the keyboard lands back in the meadow
    scene.current?.focus({ preventScroll: true });
  };

  // ─── immersion: the meadow takes the window, until Escape, back or its own control ───
  useEffect(() => {
    if (!immersive) return;
    const html = document.documentElement;
    const overflow = html.style.overflow;
    html.style.overflow = "hidden";
    const leave = () => setImmersive(false);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setImmersive(false);
      }
    };
    window.addEventListener("popstate", leave);
    window.addEventListener("keydown", onKey, true);
    scene.current?.focus({ preventScroll: true });
    return () => {
      html.style.overflow = overflow;
      window.removeEventListener("popstate", leave);
      window.removeEventListener("keydown", onKey, true);
    };
  }, [immersive]);

  // the controls step back when nobody moves; any movement brings them back
  useEffect(() => {
    if (!mounted) return;
    const el = section.current;
    if (!el) return;
    let timer = window.setTimeout(() => setIdle(true), 4000);
    const wake = () => {
      setIdle(false);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setIdle(true), 4000);
    };
    el.addEventListener("pointermove", wake, { passive: true });
    el.addEventListener("pointerdown", wake, { passive: true });
    el.addEventListener("keydown", wake);
    el.addEventListener("focusin", wake);
    return () => {
      window.clearTimeout(timer);
      el.removeEventListener("pointermove", wake);
      el.removeEventListener("pointerdown", wake);
      el.removeEventListener("keydown", wake);
      el.removeEventListener("focusin", wake);
    };
  }, [mounted]);

  const onKeyDown = (e: ReactKeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey || outside) return;
    const m = meadow.current;
    if (!m) return;
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      m.key("ripple");
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      m.key("east");
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      m.key("west");
    }
  };

  const name = shown ? nameOf(shown) : "";
  const place = (at: { x: number; y: number }) => {
    const w = scene.current?.clientWidth ?? 800;
    const h = scene.current?.clientHeight ?? 600;
    return {
      left: Math.max(12, Math.min(w - 280, at.x - 40)),
      top: Math.max(44, Math.min(h - 48, at.y - 46)),
    };
  };

  return (
    <section
      ref={section}
      className={s.grass}
      data-immersive={immersive || undefined}
      data-idle={idle || undefined}
      data-outside={outside || undefined}
      data-mounted={mounted || undefined}
      aria-label="Outdoor environment"
    >
      <div
        ref={scene}
        className={s.scene}
        tabIndex={0}
        role="group"
        aria-roledescription="meadow"
        aria-label={`A meadow set in type: grass, wildflowers, a tree, a small pond, low hills and the sky${name ? `, ${name}` : ""}${rain ? ", in gentle rain" : ""}.`}
        aria-describedby={keysId}
        onKeyDown={onKeyDown}
      >
        <div className={s.canvases} aria-hidden="true">
          <canvas ref={back} className={s.canvas} />
          <canvas ref={mid} className={s.canvas} />
          <canvas ref={near} className={s.canvas} />
        </div>
        <span id={keysId} className="visually-hidden">
          Move through the grass to bend it, or tap it. With the keyboard, Enter sends a ripple through the
          field and the arrow keys send a breeze.
        </span>

        <div className={s.top}>
          {mounted && (
            <div className={s.controls}>
              <button
                type="button"
                className={s.control}
                onClick={change}
                aria-label={`${name}: change the light`}
                title="change the light"
              >
                {name}
              </button>
              <button type="button" className={s.control} data-on={rain || undefined} onClick={toggleRain}>
                {rain ? "let it clear" : "invite rain"}
              </button>
              <button
                type="button"
                className={s.control}
                aria-label="sound"
                aria-pressed={sound}
                onClick={() => setSound(!sound)}
                disabled={outside}
              >
                {sound ? "sound on" : "sound off"}
              </button>
              <button
                type="button"
                className={s.control}
                data-on={immersive || undefined}
                onClick={() => setImmersive(!immersive)}
              >
                {immersive ? "step back" : "step inside"}
              </button>
              <button type="button" className={s.outsideButton} onClick={goOutside} disabled={outside}>
                {OUTSIDE.button}
              </button>
            </div>
          )}

          {said && !said.at && !outside && (
            <p key={said.key} className={s.remark}>
              {said.text}
            </p>
          )}
        </div>

        {said?.at && !outside && (
          <p key={said.key} className={s.remark} data-at="" style={place(said.at)}>
            {said.text}
          </p>
        )}
        <p className="visually-hidden" aria-live="polite">
          {said?.text ?? ""}
        </p>

        {outside && (
          <div className={s.outside}>
            <p className={s.outsideSaid}>{OUTSIDE.said}</p>
            <p className={s.outsideAfter}>{OUTSIDE.after}</p>
            <button type="button" className={s.control} onClick={stay} autoFocus>
              {OUTSIDE.stay}
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
