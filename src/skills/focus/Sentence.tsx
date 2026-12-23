import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { AMBIENTS, VOLUMES, type Ambient, type Chime, type Countdown, type FocusPrefs } from "./engine";
import { ambient, chime } from "./sound";
import f from "./focus.module.css";

/**
 * The settings, as few words as will do: the rhythm as one line under the
 * drawing of a round, the rest as three short rows. Every underlined word is
 * the control that changes it. Nothing here is a form; nothing needs saving.
 */

interface Option<T> {
  value: T;
  label: string;
}

/** One underlined word and the short list it opens. Arrows move, Enter chooses, Escape puts it back. */
export function Word<T extends string | number>({ value, options, label, onChoose, shown }: { value: T; options: Option<T>[]; label: string; onChoose: (v: T) => void; shown?: ReactNode }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const root = useRef<HTMLSpanElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const current = options.find((o) => o.value === value);

  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener("pointerdown", outside);
    return () => window.removeEventListener("pointerdown", outside);
  }, [open]);

  const choose = (v: T) => {
    setOpen(false);
    onChoose(v);
    button.current?.focus();
  };

  return (
    <span ref={root} className={f.word} data-open={open || undefined}>
      <button
        ref={button}
        type="button"
        className={f.wordButton}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        aria-label={`${label}: ${current?.label ?? value}`}
        onClick={() => {
          setActive(Math.max(0, options.findIndex((o) => o.value === value)));
          setOpen(!open);
        }}
        onKeyDown={(e) => {
          if (!open && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
            e.preventDefault();
            setActive(Math.max(0, options.findIndex((o) => o.value === value)));
            setOpen(true);
            return;
          }
          if (!open) return;
          if (e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            setOpen(false);
          } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            setActive((a) => (a + (e.key === "ArrowDown" ? 1 : -1) + options.length) % options.length);
          } else if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            choose(options[active].value);
          } else if (e.key === "Tab") setOpen(false);
        }}
      >
        {shown ?? current?.label ?? value}
      </button>
      {open && (
        <span id={id} role="listbox" aria-label={label} className={f.list}>
          {options.map((o, i) => (
            <span
              key={String(o.value)}
              role="option"
              aria-selected={o.value === value}
              data-active={i === active || undefined}
              className={f.option}
              onPointerEnter={() => setActive(i)}
              onClick={() => choose(o.value)}
            >
              {o.label}
            </span>
          ))}
        </span>
      )}
    </span>
  );
}

const minutes = (values: number[]) => values.map((v) => ({ value: v, label: String(v) }));

const CHIME_WORDS: Record<Chime, string> = { bowl: "a singing bowl", bell: "a small bell", wood: "two knocks on wood", off: "silence" };
const COUNT_WORDS: Record<Countdown, string> = { minutes: "in minutes", seconds: "to the second", hidden: "hidden" };
const AMBIENT_WORDS: Record<Ambient, string> = { music: "quiet music", rain: "rain", stream: "a stream", brown: "brown noise", none: "silence" };
const VOLUME_WORDS = ["softly", "quietly", "clearly"] as const;

/** The round's lengths, in one line: "4 × 25 min · 5 min rests · then 15". */
export function Rhythm({ prefs, setPrefs }: { prefs: FocusPrefs; setPrefs: (patch: Partial<FocusPrefs>) => void }) {
  const focusOptions = [...new Set([15, 20, 25, 30, 45, 50, 60, 90, prefs.focus])].sort((a, b) => a - b);
  const shortOptions = [...new Set([3, 5, 7, 10, prefs.short])].sort((a, b) => a - b);
  const longOptions = [...new Set([10, 15, 20, 30, 45, prefs.long])].sort((a, b) => a - b);
  return (
    <p className={f.rhythm}>
      <Word label="Sessions before a long rest" value={prefs.longEvery} options={[2, 3, 4, 5, 6].map((v) => ({ value: v, label: String(v) }))} onChoose={(v) => setPrefs({ longEvery: v })} />
      {" × "}
      <Word label="Focus length" value={prefs.focus} options={minutes(focusOptions)} onChoose={(v) => setPrefs({ focus: v })} /> min
      <span className={f.sep}>·</span>
      <Word label="Short rest" value={prefs.short} options={minutes(shortOptions)} onChoose={(v) => setPrefs({ short: v })} /> min rests
      <span className={f.sep}>·</span>
      then <Word label="Long rest" value={prefs.long} options={minutes(longOptions)} onChoose={(v) => setPrefs({ long: v })} />
    </p>
  );
}

/** Everything else, as three rows: what you hear while it runs, what happens when it ends, how the time shows. */
export function Settings({ prefs, setPrefs, running }: { prefs: FocusPrefs; setPrefs: (patch: Partial<FocusPrefs>) => void; running: boolean }) {
  const [permission, setPermission] = useState<string>("default");
  useEffect(() => {
    if (typeof Notification === "undefined") setPermission("unsupported");
    else setPermission(Notification.permission);
  }, []);

  const notify = async (on: boolean) => {
    if (!on) return setPrefs({ notify: false });
    if (typeof Notification === "undefined") return;
    const answer = Notification.permission === "default" ? await Notification.requestPermission() : Notification.permission;
    setPermission(answer);
    setPrefs({ notify: answer === "granted" });
  };

  return (
    <dl className={f.settings}>
      <div>
        <dt>while it runs</dt>
        <dd>
          <Word
            label="Sound while focusing"
            value={prefs.ambient}
            options={AMBIENTS.map((v) => ({ value: v, label: AMBIENT_WORDS[v] }))}
            onChoose={(v) => {
              setPrefs({ ambient: v });
              // choosing is a click: hear a few seconds of it (a running session just switches)
              if (!running) ambient.preview(v, prefs.volume);
            }}
          />
          {prefs.ambient !== "none" && (
            <>
              ,{" "}
              <Word
                label="Volume"
                value={prefs.volume}
                options={VOLUMES.map((v, i) => ({ value: v, label: VOLUME_WORDS[i] }))}
                onChoose={(v) => {
                  setPrefs({ volume: v });
                  if (!running) ambient.preview(prefs.ambient, v);
                }}
              />
              <span className={f.aside}> · birdsong in rests</span>
            </>
          )}
        </dd>
      </div>
      <div>
        <dt>when it ends</dt>
        <dd>
          <Word
            label="Chime"
            value={prefs.sound}
            options={(Object.keys(CHIME_WORDS) as Chime[]).map((v) => ({ value: v, label: CHIME_WORDS[v] }))}
            onChoose={(v) => {
              setPrefs({ sound: v });
              // choosing one is a click: hear it once
              chime(v, true);
            }}
          />
          {permission !== "unsupported" && permission !== "denied" && (
            <>
              {" · "}
              <Word
                label="Notification"
                value={prefs.notify && permission === "granted" ? "on" : "off"}
                options={[
                  { value: "off", label: "no notification" },
                  { value: "on", label: "a notification" },
                ]}
                onChoose={(v) => void notify(v === "on")}
              />
            </>
          )}
          {" · "}
          <Word
            label="What happens next"
            value={prefs.auto ? "auto" : "manual"}
            options={[
              { value: "manual", label: "I start each one" },
              { value: "auto", label: "each starts the next" },
            ]}
            onChoose={(v) => setPrefs({ auto: v === "auto" })}
          />
        </dd>
      </div>
      <div>
        <dt>time left</dt>
        <dd>
          <Word
            label="Countdown"
            value={prefs.countdown}
            options={(Object.keys(COUNT_WORDS) as Countdown[]).map((v) => ({ value: v, label: COUNT_WORDS[v] }))}
            onChoose={(v) => setPrefs({ countdown: v })}
          />
        </dd>
      </div>
    </dl>
  );
}
