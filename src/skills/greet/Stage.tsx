import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { reducedMotion } from "../hooks";
import { lookOf, particles } from "./look";
import { decode, giftFragment, type DecodeError, type Greeting } from "./payload";
import Scene from "./Scene";
import { ART_LABEL } from "./templates";
import st from "./stage.module.css";

/**
 * A received greeting, on its own: no terminal, no prompt, no menus. The
 * words are in the page from the first frame; the reveal is decoration on
 * top, and a tap anywhere finishes it. Everything optional (touching the
 * artwork, the noodles in the corner) is a bonus, never a gate.
 *
 * `embedded` draws it inside the greeting composer as a preview, the same
 * way the recipient will see it.
 */

const SCRAMBLE = "/\\|-_=+*#%:;.,~^";

/** Text that settles into place from scattered characters, once. */
function useResolve(text: string, run: boolean): string {
  const [shown, setShown] = useState(text);
  useEffect(() => {
    if (!run || reducedMotion()) {
      setShown(text);
      return;
    }
    const chars = [...text];
    const start = performance.now();
    const duration = 900;
    let frame = 0;
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / duration);
      setShown(
        chars
          .map((ch, i) => {
            if (ch === " " || p >= 1) return ch;
            // each character lands a little after the one before it
            const at = (i / chars.length) * 0.65;
            return p > at + 0.25 ? ch : p > at ? SCRAMBLE[(i * 7 + Math.floor(now / 50)) % SCRAMBLE.length] : " ";
          })
          .join(""),
      );
      if (p < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [text, run]);
  return shown;
}

const same = (a: string, b: string) => a.toLowerCase().replace(/[^a-z0-9]/g, "") === b.toLowerCase().replace(/[^a-z0-9]/g, "");

const longDate = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

export function GreetingStage({ greeting, embedded = false }: { greeting: Greeting; embedded?: boolean }) {
  const look = useMemo(() => lookOf(greeting), [greeting]);
  const drift = useMemo(() => particles(greeting, embedded ? 22 : 38), [greeting, embedded]);
  const [skipped, setSkipped] = useState(false);
  const [touches, setTouches] = useState(0);
  const [outcome, setOutcome] = useState("");
  const [burst, setBurst] = useState(false);
  const [noodles, setNoodles] = useState(false);
  const headline = useResolve(greeting.h, !skipped);
  const sender = greeting.from || "someone who thought of you";

  useEffect(() => {
    if (!burst) return;
    const timer = window.setTimeout(() => setBurst(false), 2600);
    return () => window.clearTimeout(timer);
  }, [burst]);

  const touch = (on: boolean) => {
    if (!on) return setOutcome("");
    setOutcome(look.outcomes[touches % look.outcomes.length]);
    setTouches((n) => n + 1);
    setBurst(true);
  };

  const style = { "--g-accent": look.palette.accent, "--g-tint": look.palette.tint } as CSSProperties;

  return (
    <article
      className={st.stage}
      style={style}
      data-composition={look.composition}
      data-serif={look.serif || undefined}
      data-embedded={embedded || undefined}
      data-skipped={skipped || undefined}
      onPointerDown={() => setSkipped(true)}
      aria-label={`A greeting for ${greeting.to}`}
    >
      <div className={st.atmosphere} data-kind={look.atmosphere} data-burst={burst || undefined} aria-hidden="true">
        {drift.map((p, i) => (
          <span
            key={i}
            className={st.column}
            data-tone={p.tone}
            style={{ left: `${p.x}%`, "--y": `${p.y}%`, "--delay": `-${p.delay}s`, "--duration": `${p.duration}s`, fontSize: `${p.size}em` } as CSSProperties}
          >
            <i>{p.ch}</i>
          </span>
        ))}
      </div>

      <div className={st.inner}>
        {/* the occasion line, unless the headline already says it */}
        <p className={st.kicker} hidden={same(look.kicker, greeting.h)}>
          {look.kicker}
        </p>

        <div className={st.art}>
          <Scene art={greeting.a} seed={greeting.s} label={`${ART_LABEL[greeting.a]}, drawn in characters`} onTouch={touch} />
          <p className={st.outcome} role="status">
            {outcome}
          </p>
        </div>

        <div className={st.letter}>
          <h1 className={st.headline} aria-label={greeting.h}>
            <span aria-hidden="true">{headline}</span>
          </h1>
          <p className={st.body}>{greeting.b}</p>
          {greeting.m && <p className={st.message}>{greeting.m}</p>}
          <p className={st.signature}>
            — {sender}
            {greeting.d && <span className={st.date}>{longDate(greeting.d)}</span>}
          </p>
        </div>

        {look.stamp && <p className={st.stamp}>{look.stamp}</p>}
      </div>

      {/* nothing else down here: no buttons, no small print. Just a bowl, for whoever notices */}
      <div className={st.corner}>
        {noodles && <p className={st.noodleNote}>You found the noodles. There are always noodles.</p>}
        <button type="button" className={st.noodles} onClick={() => setNoodles((n) => !n)} aria-expanded={noodles} aria-label="A small bowl of noodles">
          <span aria-hidden="true">\≋/</span>
        </button>
      </div>
    </article>
  );
}

const BROKEN: Record<DecodeError, string> = {
  empty: "This link has no greeting in it.",
  version: "This greeting was made by a newer version of this page. Try reloading.",
  malformed: "This greeting link is damaged. Some apps cut long links short: ask the sender to send it again, or as an image.",
  "too-large": "This link is larger than any greeting this page makes, so it wasn't opened.",
  invalid: "This link isn't a greeting this page made, so it wasn't opened.",
};

/** The whole page, for a greeting link: decode the fragment, then present it. */
export default function GiftPage() {
  const [state, setState] = useState<{ greeting: Greeting } | { error: DecodeError } | null>(null);

  useEffect(() => {
    let cancelled = false;
    const fragment = giftFragment();
    void decode(fragment).then((result) => {
      if (cancelled) return;
      setState(result.ok ? { greeting: result.greeting } : { error: result.error });
      delete document.documentElement.dataset.transmission;
      // Opened: tidy the address bar. The greeting moves into this tab's own
      // history entry (not storage), so a reload or Back still shows it.
      if (result.ok && window.location.hash) {
        window.history.replaceState({ ...(window.history.state ?? {}), gift: fragment.replace(/^#/, "") }, "", window.location.pathname);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  if (!state) return null;
  if ("greeting" in state) return <GreetingStage greeting={state.greeting} />;
  return (
    <main className={st.broken}>
      <p className={st.kicker}>a greeting, almost</p>
      <p>{BROKEN[state.error]}</p>
      <p>
        <a href="/greet/">make a new one</a> · <a href="/">acltabontabon.com</a>
      </p>
    </main>
  );
}
