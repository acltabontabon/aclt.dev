import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { ArtRuntime } from "./art/runtime";
import { Editable } from "./Editable";
import { displayHeadline, nameFit, occasionTitle, paletteOf, sceneOf, scatter, TOUCH, variantOf } from "./look";
import { LIMITS, type Greeting } from "./payload";
import st from "./stage.module.css";
import { longDate as spellDate } from "@/terminal/lib/dates";

/**
 * A greeting, as one composition: the recipient's name sculpted large out of
 * the occasion's own material, and under it the letter, set in the
 * personality's type. The workshop (View.tsx) uses it with `edit`: the name
 * is typed into the art itself and every piece of text is edited where it
 * stands. The recipient's page (Stage.tsx) uses it as it is.
 */

export interface EditApi {
  name: string;
  setName: (value: string) => void;
  onNameEnter: () => void;
  setHeadline: (value: string) => void;
  setBody: (value: string) => void;
  setMessage: (value: string) => void;
  setFrom: (value: string) => void;
  setDate: (value: string) => void;
  /** No name yet: the letter waits until there is one. */
  pending: boolean;
}

const longDate = (iso: string) => spellDate(new Date(`${iso}T00:00:00Z`));

export function Composition({
  greeting,
  year,
  edit,
  header,
  footer,
  play = 0,
  opening = false,
  full = false,
  resting = false,
  wordsKey,
}: {
  greeting: Greeting;
  year: number;
  edit?: EditApi;
  /** Replaces the occasion line at the top (the workshop's sentence). */
  header?: ReactNode;
  footer?: ReactNode;
  /** Bump to play the opening again. */
  play?: number;
  /** Start with the opening: the name gathers, the letter arrives line by line. */
  opening?: boolean;
  /** The whole page, not a part of one. */
  full?: boolean;
  /** Hidden behind something else on the page: the artwork stops drawing until it isn't. */
  resting?: boolean;
  /** Changes when the wording is made anew (not when it's typed): the new words ease in. */
  wordsKey?: string;
}) {
  const hero = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const runtime = useRef<ArtRuntime | null>(null);
  const letter = useRef<HTMLElement>(null);
  const [skipped, setSkipped] = useState(!opening);
  const [touched, setTouched] = useState(false);
  const variant = variantOf(greeting.o, greeting.a);
  const scene = sceneOf(greeting.o, variant);
  const palette = useMemo(() => paletteOf(greeting.o, variant, greeting.p), [greeting.o, variant, greeting.p]);
  const config = useMemo(() => ({ occasion: greeting.o, variant, tone: greeting.p, seed: greeting.s, year }), [greeting.o, variant, greeting.p, greeting.s, year]);
  const nameText = edit ? edit.name : greeting.to;
  const [box, setBox] = useState<{ w: number; h: number } | null>(null);
  const fit = box ? nameFit(nameText.trim() || "their name", box.w, box.h, scene) : null;

  useEffect(() => {
    if (!hero.current || !canvas.current) return;
    const art = new ArtRuntime(hero.current, canvas.current, { opening });
    runtime.current = art;
    return () => art.destroy();
    // the runtime lives as long as the composition; changes reach it below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => runtime.current?.configure(config), [config]);
  // new words settle in rather than snap: a short fade and lift on the headline and the words,
  // never on the first paint, never while someone types (the key doesn't change then), never under reduced motion
  const lastWords = useRef(wordsKey);
  useEffect(() => {
    if (wordsKey === lastWords.current) return;
    lastWords.current = wordsKey;
    const box = letter.current;
    if (!box || typeof box.animate !== "function" || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    box.querySelectorAll<HTMLElement>(`.${CSS.escape(st.headline)}, .${CSS.escape(st.words)}`).forEach((el, i) =>
      el.animate([{ opacity: 0.2, transform: "translateY(5px)" }, { opacity: 1, transform: "none" }], { duration: 280, delay: i * 50, easing: "cubic-bezier(0.2, 0.7, 0.2, 1)", fill: "backwards" }),
    );
  }, [wordsKey]);
  useEffect(() => runtime.current?.rest(resting), [resting]);
  // the letter waits, untouchable, until there's someone to write it to
  useEffect(() => {
    if (letter.current) letter.current.inert = Boolean(edit?.pending);
  }, [edit?.pending]);
  useEffect(() => setTouched(false), [scene]);
  useEffect(() => runtime.current?.layout(), [nameText, greeting.p, scene, edit?.pending, fit?.size, fit?.lines]);
  useEffect(() => {
    if (!play) return;
    setSkipped(false);
    setTouched(false);
    runtime.current?.replay();
  }, [play]);

  // the opening is decoration: any key or tap finishes it
  useEffect(() => {
    if (skipped) return;
    const finish = () => {
      setSkipped(true);
      runtime.current?.skip();
    };
    const timer = window.setTimeout(() => setSkipped(true), 4200);
    window.addEventListener("keydown", finish, { once: true });
    window.addEventListener("pointerdown", finish, { once: true });
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("keydown", finish);
      window.removeEventListener("pointerdown", finish);
    };
  }, [skipped, play]);

  // the name is sized from the art region's own size
  useEffect(() => {
    const el = hero.current;
    if (!el) return;
    const watch = new ResizeObserver(() => setBox({ w: el.clientWidth, h: el.clientHeight }));
    watch.observe(el);
    return () => watch.disconnect();
  }, []);

  useEffect(() => {
    const el = hero.current;
    if (!el) return;
    const onTouch = () => setTouched(true);
    el.addEventListener("arttouch", onTouch);
    return () => el.removeEventListener("arttouch", onTouch);
  }, []);

  const [ink, a, b, c] = palette.colors;
  const style = { "--bg": palette.bg, "--ink": ink, "--a": a, "--b": b, "--c": c, "--n": Math.max(3, [...(nameText || "their name")].length), ...(fit && { "--name-size": `${fit.size.toFixed(1)}px` }) } as CSSProperties;
  const headline = displayHeadline(greeting.h, greeting.p);
  const words = headline.split(/\s+/);
  const scattered = greeting.p === "unhinged" ? scatter(words, greeting.s) : null;
  const shownHeadline = scattered
    ? words.map((word, i) => (
        <span key={i} className={st.scatter} style={{ "--size": scattered[i].size, "--turn": `${scattered[i].turn}deg`, "--lift": `${scattered[i].lift}em` } as CSSProperties}>
          {word}{" "}
        </span>
      ))
    : headline;
  const sender = greeting.from || "someone who thought of you";

  return (
    <article
      className={st.stage}
      style={style}
      data-tone={greeting.p}
      data-scene={scene}
      data-mode={edit ? "edit" : "view"}
      data-full={full || undefined}
      data-opening={!skipped || undefined}
      data-pending={edit?.pending || undefined}
      aria-label={edit ? "The greeting you're making" : `A greeting for ${greeting.to}`}
    >
      <header className={st.top}>
        {header ?? (
          <>
            <p className={st.occasion}>{occasionTitle(greeting.o, greeting.c)}</p>
            {greeting.d && <p className={st.when}>{longDate(greeting.d)}</p>}
          </>
        )}
      </header>

      <div ref={hero} className={st.hero} data-art-hero>
        <canvas ref={canvas} className={st.canvas} aria-hidden="true" />
        {edit ? (
          <div className={st.nameBox}>
            {/* the field you type in, and a hidden copy of the name the artwork measures its lines from */}
            <span className={st.name} data-art-text aria-hidden="true" data-mirror>
              {edit.name}
            </span>
            <textarea
              className={st.name}
              data-art-name
              value={edit.name}
              rows={fit?.lines ?? 1}
              onChange={(e) => edit.setName(e.target.value.replace(/\s*\n\s*/g, " "))}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  edit.onNameEnter();
                }
              }}
              placeholder="their name"
              aria-label="Who is it for? Their name"
              maxLength={LIMITS.to}
              autoComplete="off"
              autoCapitalize="words"
              spellCheck={false}
              name="greet-to"
            />
          </div>
        ) : (
          <div className={st.nameBox}>
            <h1 className={st.name}>
              <span className="visually-hidden">For </span>
              <span data-art-text>{greeting.to}</span>
            </h1>
          </div>
        )}
        <p className={st.touch} data-quiet data-hidden={touched && !edit?.pending || undefined} aria-hidden="true">
          {edit?.pending ? "Type a name to open the card" : TOUCH[scene]}
        </p>
      </div>

      <section ref={letter} className={st.letter} aria-label="The letter">
        <div className={st.letterInner}>
          {edit ? (
            <Editable as="h2" className={st.headline} value={greeting.h} onChange={edit.setHeadline} label="Headline" max={LIMITS.h} placeholder="A headline">
              {shownHeadline}
            </Editable>
          ) : (
            <h2 className={st.headline} aria-label={greeting.h}>
              <span aria-hidden="true">{shownHeadline}</span>
            </h2>
          )}
          <div className={st.words}>
            {edit ? (
              <Editable className={st.body} value={greeting.b} onChange={edit.setBody} label="The words" max={LIMITS.b} multiline placeholder="The words" />
            ) : (
              <p className={st.body}>{greeting.b}</p>
            )}
            {edit ? (
              <Editable className={st.message} value={greeting.m} onChange={edit.setMessage} label="Your own words" max={LIMITS.m} multiline placeholder="Add a line only you would write." />
            ) : (
              greeting.m && <p className={st.message}>{greeting.m}</p>
            )}
            <p className={st.sign}>
              <span className={st.dash} aria-hidden="true">
                —
              </span>
              {edit ? (
                <input
                  className={st.from}
                  value={greeting.from}
                  onChange={(e) => edit.setFrom(e.target.value)}
                  placeholder="your name"
                  aria-label="From (your name, as you'd sign it)"
                  maxLength={LIMITS.from}
                  spellCheck={false}
                  autoComplete="off"
                  style={{ "--len": Math.max(9, [...greeting.from].length + 1) } as CSSProperties}
                />
              ) : (
                <span>{sender}</span>
              )}
              {edit ? <DateEdit value={greeting.d} onChange={edit.setDate} /> : null}
            </p>
          </div>
        </div>
      </section>

      {footer && <footer className={st.after}>{footer}</footer>}
    </article>
  );
}

/**
 * The letter's date, set where it stands. The words are a button that opens
 * the browser's own date picker under them (`showPicker`); a browser without
 * one gets the date field itself, in plain sight. Once there is a date, a
 * small × takes it away again.
 */
function DateEdit({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [field, setField] = useState(false);

  const open = () => {
    const el = input.current;
    if (!el) return;
    try {
      el.showPicker();
    } catch {
      setField(true);
      requestAnimationFrame(() => input.current?.focus());
    }
  };

  return (
    <span className={st.dateEdit} data-field={field || undefined}>
      <button type="button" className={st.dateOpen} onClick={open} aria-label={value ? `Date: ${longDate(value)}. Change it` : "Add a date (optional)"}>
        {value ? longDate(value) : "add a date"}
      </button>
      <input
        ref={input}
        type="date"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onBlur={() => setField(false)}
        aria-label="Date (optional)"
        tabIndex={field ? 0 : -1}
        aria-hidden={field ? undefined : true}
      />
      {value && (
        <button type="button" className={st.dateClear} onClick={() => onChange("")} aria-label="Remove the date">
          ×
        </button>
      )}
    </span>
  );
}
