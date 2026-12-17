import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type FormEvent,
  type KeyboardEvent,
  type ReactElement,
  type ReactNode,
} from "react";
import { flushSync } from "react-dom";
import { prefersReducedMotion } from "./art/motion";
import { complete, ghostOf, type Suggestion } from "./complete";
import { EFFORTS, effortOf } from "./flavor/efforts";
import { MODELS, modelOf } from "./flavor/models";
import { THEMES } from "./flavor/runtime";
import { findCommand } from "./registry";
import { shortClock, spokenLeft } from "@/skills/focus/engine";
import type { FocusClock } from "@/skills/focus/clock";
import type { Notice } from "./Terminal";
import type { PrefKind, Prefs } from "./types";
import s from "./composer.module.css";

// A short command line, with larger documents handled by the tools' editors.
const PROMPT_LIMIT = 8192;

type Panel = PrefKind | null;

export interface ComposerHandle {
  focus: () => void;
  open: (panel: Exclude<Panel, null> | "commands") => void;
}

interface ComposerProps {
  prefs: Prefs;
  history: string[];
  /** Words read this session. Shown once there is a session, never on the welcome. */
  noodles: number;
  /** The last preference change, said quietly by the prompt. */
  notice: Notice | null;
  onRun: (input: string) => void;
  /** A preference, chosen in a picker: never a command, never a block. */
  onConfigure: (kind: PrefKind, value: string) => void;
  onUnlock: (secret: string) => void;
  /** Lets the theme picker preview a theme without committing to it. */
  onPreviewTheme: (theme: string | null) => void;
  /** A focus timer running somewhere in the session. */
  focus?: FocusClock | null;
  /** "welcome": right under the welcome, as its last line. "session": docked at the bottom. */
  stage: "welcome" | "session";
  /** Under the prompt and its settings: the welcome's menu, while the welcome is alone. */
  below?: ReactNode;
  /** A workshop is open: just a small way back, until asked for. */
  workshopId?: string;
  /** Tucked at the end of the page rather than at the foot of the screen: nothing floats over the block (/sos). */
  settled?: boolean;
}

/** A long silence at the prompt, in ms, before the placeholder drifts off. */
const IDLE_AFTER = 120_000;
// layout effects only mean something in the browser
const useClientLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

const isMac = () => typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);
const finePointer = () => typeof window !== "undefined" && window.matchMedia("(hover: hover) and (pointer: fine)").matches;

interface Option {
  id: string;
  label: string;
  note: string;
  /** A second line: how a personality sounds, what an effort shows. */
  more?: string;
}

function optionsFor(panel: PrefKind, prefs: Prefs): Option[] {
  if (panel === "effort") return EFFORTS.map((e) => ({ id: e.id, label: e.label, note: e.note, more: `shows ${e.shows}` }));
  if (panel === "model") return MODELS.map((m) => ({ id: m.id, label: m.label, note: m.tagline, more: `“${m.sample}”` }));
  return THEMES.filter((t) => !t.hidden || prefs.unlocked.includes("forbidden")).map((t) => ({ id: t.id, label: t.label, note: t.note }));
}

const PANEL_TITLE: Record<PrefKind, string> = { effort: "Noodle effort", model: "Personality", theme: "Theme" };
/** One line under the title, only where the choice needs explaining. */
const PANEL_NOTE: Record<PrefKind, string> = {
  effort: "How much is shown. Never different facts.",
  model: "Who answers. Same facts, different voice.",
  theme: "How the terminal looks.",
};

/**
 * The personality, effort and theme pickers: one small listbox, anchored to
 * what opened it. Choosing is a preference, so it closes, keeps everything
 * else where it was, and hands focus back.
 */
function Selector({
  panel,
  prefs,
  onChoose,
  onClose,
  onOvershoot,
  onPreviewTheme,
}: {
  panel: PrefKind;
  prefs: Prefs;
  onChoose: (id: string) => void;
  /** `restore`: hand focus back to what opened it (false when the visitor has already put it somewhere else). */
  onClose: (restore?: boolean) => void;
  /** Pressing on past the last effort. Something answers, eventually. */
  onOvershoot: () => void;
  onPreviewTheme: (theme: string | null) => void;
}) {
  const options = optionsFor(panel, prefs);
  const current = prefs[panel];
  const [active, setActive] = useState(() => Math.max(0, options.findIndex((o) => o.id === current)));
  const overshoot = useRef(0);
  const list = useRef<HTMLUListElement>(null);
  const box = useRef<HTMLDivElement>(null);
  // it opens where the composer says (down under the welcome, up from the dock), unless that side is too short
  const [flip, setFlip] = useState<"up" | "down">();
  useClientLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const anchor = el.parentElement!.getBoundingClientRect();
    const below = window.innerHeight - anchor.bottom;
    const above = anchor.top;
    if (rect.bottom > window.innerHeight && above > below) setFlip("up");
    else if (rect.top < 0 && below > above) setFlip("down");
  }, []);

  useEffect(() => {
    list.current?.focus({ preventScroll: true });
  }, [panel]);

  // Arrowing through themes tries each one on.
  useEffect(() => {
    if (panel !== "theme") return;
    onPreviewTheme(options[active]?.id ?? null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, panel]);
  useEffect(() => () => onPreviewTheme(null), [onPreviewTheme]);

  const move = (delta: number) => {
    const next = active + delta;
    if (next >= options.length && panel === "effort" && !prefs.unlocked.includes("forbidden") && ++overshoot.current >= 3) onOvershoot();
    if (next < options.length) overshoot.current = 0;
    setActive(Math.max(0, Math.min(options.length - 1, next)));
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "ArrowDown") move(1);
    else if (event.key === "ArrowUp") move(-1);
    else if (event.key === "Home") setActive(0);
    else if (event.key === "End") setActive(options.length - 1);
    else if (event.key === "Enter" || event.key === " ") onChoose(options[active].id);
    else if (event.key === "Escape" || event.key === "Tab") onClose();
    else return;
    event.preventDefault();
  };

  return (
    <div ref={box} className={s.popover} data-panel={panel} data-flip={flip}>
      <p className={s.popTitle}>
        <span id={`${panel}-title`}>{PANEL_TITLE[panel]}</span>
        <span className={s.popNote}>{PANEL_NOTE[panel]}</span>
      </p>
      <ul
        ref={list}
        className={s.options}
        role="listbox"
        tabIndex={0}
        aria-labelledby={`${panel}-title`}
        aria-activedescendant={`opt-${options[active]?.id}`}
        onKeyDown={onKeyDown}
        onBlur={(event) => {
          // a click on the control that opened it toggles it; anywhere else closes it, leaving focus where the click put it
          if (!event.currentTarget.closest("[data-anchor]")?.contains(event.relatedTarget as Node | null)) onClose(!event.relatedTarget);
        }}
      >
        {options.map((option, index) => {
          const effort = panel === "effort" ? effortOf(option.id as Prefs["effort"]) : undefined;
          return (
            <li
              key={option.id}
              id={`opt-${option.id}`}
              role="option"
              aria-selected={option.id === current}
              className={s.option}
              data-active={index === active || undefined}
              data-effort={effort?.id}
              data-voice={panel === "model" ? option.id : undefined}
              data-theme-swatch={panel === "theme" ? option.id : undefined}
              onPointerMove={() => setActive(index)}
              onPointerDown={(event) => event.preventDefault()}
              onClick={() => onChoose(option.id)}
            >
              {effort && (
                <span className={s.optionBowl} aria-hidden="true">
                  {effort.bowl.trim()}
                </span>
              )}
              {panel === "theme" && <span className={s.swatch} aria-hidden="true" />}
              {panel === "model" && (
                <span className={s.optionMark} aria-hidden="true">
                  {modelOf(option.id as Prefs["model"]).mark}
                </span>
              )}
              <span className={s.optionText}>
                <span className={s.optionHead}>
                  <span className={s.optionLabel}>{option.label}</span>
                  {option.more && <span className={s.optionMore}>{option.more}</span>}
                </span>
                <span className={s.optionNote}>{option.note}</span>
              </span>
              <span className={s.check} aria-hidden="true">
                {option.id === current ? "✓" : ""}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/**
 * What the input says, drawn: the command in the accent, its arguments, the
 * ghost of a completion, and a block cursor that restarts its blink on every
 * keystroke so it never vanishes mid-word.
 */
function Typed({ value, head, known, caret, ghost }: { value: string; head: string; known: boolean; caret: number | null; ghost: string }) {
  const parts: { text: string; className?: string }[] = head
    ? [
        { text: head, className: known ? s.tokCommand : s.tokUnknown },
        { text: value.slice(head.length), className: s.tokArg },
      ]
    : [{ text: value }];
  if (caret === null) {
    return (
      <>
        {parts.map((part, i) => (
          <span key={i} className={part.className}>
            {part.text}
          </span>
        ))}
        {ghost && <span className={s.ghost}>{ghost}</span>}
      </>
    );
  }
  const out: ReactElement[] = [];
  let offset = 0;
  parts.forEach((part, i) => {
    const end = offset + part.text.length;
    if (caret >= offset && caret < end) {
      const at = caret - offset;
      out.push(
        <span key={`${i}a`} className={part.className}>
          {part.text.slice(0, at)}
        </span>,
        <span key={`c${value.length}-${caret}`} className={s.cursor}>
          {part.text[at]}
        </span>,
        <span key={`${i}b`} className={part.className}>
          {part.text.slice(at + 1)}
        </span>,
      );
    } else {
      out.push(
        <span key={i} className={part.className}>
          {part.text}
        </span>,
      );
    }
    offset = end;
  });
  if (caret >= value.length) {
    out.push(
      <span key={`c${value.length}-${caret}`} className={s.cursor}>
        {ghost ? ghost[0] : " "}
      </span>,
    );
    if (ghost.length > 1) out.push(<span key="ghost" className={s.ghost}>{ghost.slice(1)}</span>);
  } else if (ghost) {
    out.push(<span key="ghost" className={s.ghost}>{ghost}</span>);
  }
  return <>{out}</>;
}

const Composer = forwardRef<ComposerHandle, ComposerProps>(function Composer(
  { prefs, history, noodles, notice, onRun, onConfigure, onUnlock, onPreviewTheme, focus, stage, below, workshopId, settled = false },
  ref,
) {
  // collapsed until the visitor asks for the prompt; a new workshop collapses it again
  const [expandedFor, setExpandedFor] = useState<string>();
  const launcher = useRef<HTMLButtonElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const tucked = Boolean(workshopId && expandedFor !== workshopId);
  const root = useRef<HTMLDivElement>(null);
  const lastTop = useRef<number | null>(null);
  const [value, setValue] = useState("");
  const [tooLong, setTooLong] = useState(false);
  const [panel, setPanel] = useState<Panel>(null);
  const [dismissed, setDismissed] = useState(false);
  const [active, setActive] = useState(0);
  const [cursor, setCursor] = useState<number | null>(null); // position in history, null = not browsing
  // where the drawn cursor sits; null while the input doesn't have focus
  const [caret, setCaret] = useState<number | null>(null);
  const [idle, setIdle] = useState(false);
  // what to hand focus back to when a picker closes: the control that opened it, or the prompt
  const opener = useRef<HTMLElement | null>(null);
  const draft = useRef("");
  const beforeMenu = useRef("");
  const input = useRef<HTMLInputElement>(null);
  const mirror = useRef<HTMLDivElement>(null);
  const menu = useRef<HTMLUListElement>(null);
  const palette = useRef<HTMLDivElement>(null);
  // Under the welcome the menu opens downward, as long as the screen has room for it there.
  const [room, setRoom] = useState<{ px: number; flip?: "up" } | null>(null);

  const completion = useMemo(() => complete(value, prefs), [value, prefs]);
  const menuOpen = !panel && !dismissed && value.startsWith("/") && completion.items.length > 0;
  const ghost = panel || dismissed ? "" : ghostOf(value, completion);

  useEffect(() => {
    setActive(completion.initial);
  }, [completion]);

  // The placeholder is the personality's; a long silence gets its own line.
  useEffect(() => {
    let timer = 0;
    const restart = () => {
      window.clearTimeout(timer);
      setIdle(false);
      timer = window.setTimeout(() => setIdle(true), IDLE_AFTER);
    };
    restart();
    window.addEventListener("keydown", restart);
    window.addEventListener("pointerdown", restart, { passive: true });
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("keydown", restart);
      window.removeEventListener("pointerdown", restart);
    };
  }, []);

  const trackCaret = () => {
    const el = input.current;
    if (!el || document.activeElement !== el) return setCaret(null);
    setCaret(el.selectionStart === el.selectionEnd ? el.selectionStart : null);
  };
  // a value set from history or a completion moves the caret without a select event
  useEffect(() => {
    trackCaret();
  }, [value]);

  // Reveal the field during the gesture so the first keystroke and touch keyboard both work.
  const showPrompt = () => {
    if (tucked) {
      flushSync(() => setExpandedFor(workshopId));
      // the prompt comes back up out of the pill it was tucked into, not out of nowhere
      const el = inner.current;
      if (el && typeof el.animate === "function" && !prefersReducedMotion()) {
        el.animate([{ opacity: 0, transform: "translateY(4px)" }, { opacity: 1, transform: "none" }], {
          duration: 220,
          easing: "cubic-bezier(0.2, 0.7, 0.2, 1)",
        });
      }
    }
    input.current?.focus({ preventScroll: true });
  };
  const hidePrompt = () => {
    setPanel(null);
    setDismissed(true);
    flushSync(() => setExpandedFor(undefined));
    launcher.current?.focus({ preventScroll: true });
  };

  /** A picker closes and hands focus back to what opened it; the draft and the page stay as they were. */
  const closePanel = (restore = true) => {
    setPanel(null);
    const back = opener.current;
    opener.current = null;
    if (!restore) return;
    if (back?.isConnected) back.focus({ preventScroll: true });
    else if (finePointer()) input.current?.focus({ preventScroll: true });
  };
  const togglePanel = (which: PrefKind, from: HTMLElement) => {
    if (panel === which) return closePanel();
    opener.current = from;
    setDismissed(true);
    setPanel(which);
  };

  // The last preference change, said for a moment by the controls, then gone.
  const [shown, setShown] = useState<Notice | null>(null);
  useEffect(() => {
    if (!notice) return;
    setShown(notice);
    const timer = window.setTimeout(() => setShown(null), 3600);
    return () => window.clearTimeout(timer);
  }, [notice]);

  useImperativeHandle(ref, () => ({
    focus: showPrompt,
    open: (which) => {
      if (tucked) setExpandedFor(workshopId);
      if (which === "commands") {
        setPanel(null);
        setDismissed(false);
        if (value !== "/") beforeMenu.current = value;
        setValue("/");
        // the menu is a list of buttons: no need to summon a keyboard on touch
        if (finePointer()) input.current?.focus({ preventScroll: true });
      } else {
        // asked for by name (/model): focus comes back to the prompt
        opener.current = finePointer() ? input.current : null;
        setPanel(which);
      }
    },
  }));

  useClientLayoutEffect(() => {
    if (!menuOpen || stage !== "welcome") return setRoom(null);
    const dock = palette.current?.parentElement?.getBoundingClientRect();
    if (!dock) return;
    const below = window.innerHeight - dock.bottom - 16;
    setRoom(below >= 180 || below >= dock.top ? { px: Math.round(below) } : { px: Math.round(dock.top - 16), flip: "up" });
  }, [menuOpen, stage]);

  // Keep the highlighted mirror scrolled with the real input on long lines.
  useEffect(() => {
    if (mirror.current && input.current) mirror.current.scrollLeft = input.current.scrollLeft;
  });

  useEffect(() => {
    menu.current?.querySelector('[data-active="true"]')?.scrollIntoView({ block: "nearest" });
  }, [active]);

  // Where the prompt sits under the welcome, kept current so the move below starts from the right place.
  useEffect(() => {
    if (stage !== "welcome") return;
    const measure = () => {
      if (root.current) lastTop.current = root.current.getBoundingClientRect().top;
    };
    measure();
    // and again just before anything that can end the welcome: the page can settle without a scroll (the
    // status line's second sentence wrapping on a phone), and a stale start makes the glide jump
    window.addEventListener("scroll", measure, { passive: true });
    window.addEventListener("resize", measure);
    window.addEventListener("pointerdown", measure, { capture: true, passive: true });
    window.addEventListener("keydown", measure, { capture: true });
    return () => {
      window.removeEventListener("scroll", measure);
      window.removeEventListener("resize", measure);
      window.removeEventListener("pointerdown", measure, { capture: true });
      window.removeEventListener("keydown", measure, { capture: true });
    };
  }, [stage]);

  // From under the welcome to the bottom of the screen: one short glide, not a jump.
  useClientLayoutEffect(() => {
    const el = root.current;
    const before = lastTop.current;
    if (stage !== "session" || !el || before === null) return;
    lastTop.current = null;
    const delta = before - el.getBoundingClientRect().top;
    if (Math.abs(delta) < 4 || prefersReducedMotion()) return;
    el.animate([{ transform: `translateY(${delta}px)` }, { transform: "none" }], {
      duration: 560,
      easing: "cubic-bezier(0.2, 0.7, 0.1, 1)",
    });
  }, [stage]);

  const change = (next: string) => {
    setTooLong(next.length > PROMPT_LIMIT);
    if (next.length > PROMPT_LIMIT) return;
    beforeMenu.current = "";
    setValue(next);
    setDismissed(false);
    setCursor(null);
  };

  const submit = (text: string) => {
    setTooLong(false);
    const trimmed = text.trim();
    beforeMenu.current = "";
    setValue("");
    setCursor(null);
    setDismissed(false);
    if (!trimmed) return;
    // on a phone, get the keyboard out of the way of the answer
    if (!finePointer()) input.current?.blur();
    onRun(trimmed);
  };

  const chosen = menuOpen && active >= 0 ? completion.items[active] : undefined;
  const completedText = (suggestion: Suggestion) => {
    const def = findCommand(suggestion.insert.slice(1).split(" ")[0]);
    const wantsArg = completion.mode === "command" && Boolean(def?.args);
    return wantsArg ? `${suggestion.insert} ` : suggestion.insert;
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    const { key } = event;

    // an input method is still composing: Enter confirms its candidate, arrows and Tab pick among them
    if (event.nativeEvent.isComposing || event.keyCode === 229) return;

    if (key === "l" && event.ctrlKey && !event.metaKey && !event.altKey && isMac()) {
      event.preventDefault();
      submit("/clear");
      return;
    }
    if (event.metaKey || event.ctrlKey || event.altKey) return;

    if (key === "Enter") {
      event.preventDefault();
      submit(chosen ? chosen.insert : value);
      return;
    }

    if (key === "Tab" && !event.shiftKey) {
      const target = menuOpen ? chosen : ghost ? completion.items[0] : undefined;
      if (!target || completedText(target) === value) return; // nothing to complete: let Tab move focus as usual
      event.preventDefault();
      change(completedText(target));
      return;
    }

    if (key === "ArrowRight" && ghost && input.current?.selectionStart === value.length) {
      event.preventDefault();
      change(completedText(completion.items[Math.max(0, completion.initial)]));
      return;
    }

    if (key === "ArrowDown" || key === "ArrowUp") {
      const delta = key === "ArrowDown" ? 1 : -1;
      if (menuOpen) {
        event.preventDefault();
        const count = completion.items.length;
        setActive((index) => (index + delta + (index === -1 && delta === -1 ? 1 : 0) + count) % count);
        return;
      }
      if (history.length === 0) return;
      event.preventDefault();
      if (cursor === null) {
        if (delta === 1) return;
        draft.current = value;
        setCursor(history.length - 1);
        setValue(history[history.length - 1]);
      } else {
        const next = cursor + delta;
        if (next >= history.length) {
          setCursor(null);
          setValue(draft.current);
        } else if (next >= 0) {
          setCursor(next);
          setValue(history[next]);
        }
      }
      setDismissed(true);
      return;
    }

    if (key === "Escape") {
      if (menuOpen && value === "/" && beforeMenu.current) change(beforeMenu.current);
      else if (menuOpen) setDismissed(true);
      else if (workshopId) hidePrompt();
      else if (value) change("");
      else input.current?.blur();
      event.preventDefault();
    }
  };

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    submit(chosen?.insert ?? value);
  };

  // What the input says, coloured: the command, its arguments, the ghost.
  const space = value.indexOf(" ");
  const head = value.startsWith("/") ? (space === -1 ? value : value.slice(0, space)) : "";
  const known = head ? Boolean(findCommand(head.slice(1))) || (space === -1 && completion.items.length > 0) : false;
  const effort = effortOf(prefs.effort);
  const model = modelOf(prefs.model);
  const words = workshopId ? "Type a command" : idle ? model.placeholder.idle : stage === "welcome" ? model.placeholder.welcome : model.placeholder.session;
  let lastGroup = "";

  const selector = (which: PrefKind) =>
    panel === which && (
      <Selector
        panel={which}
        prefs={prefs}
        onPreviewTheme={onPreviewTheme}
        onOvershoot={() => {
          // pressing on past Slow-cooked: there is no more effort, but there is a broth
          onUnlock("forbidden");
          closePanel();
          onConfigure("theme", "broth");
        }}
        onClose={(restore) => closePanel(restore)}
        onChoose={(id) => {
          closePanel();
          onConfigure(which, id);
        }}
      />
    );

  return (
    <div
      ref={root}
      className={s.composer}
      data-effort={prefs.effort}
      data-voice={prefs.model}
      data-stage={stage}
      data-typing={(value && !menuOpen) || undefined}
      data-tucked={tucked || undefined}
      data-settled={(tucked && settled) || undefined}
    >
      {tucked && (
        <button
          type="button"
          ref={launcher}
          className={s.tuck}
          aria-controls="terminal-prompt"
          aria-expanded={false}
          onClick={showPrompt}
        >
          <svg aria-hidden="true" className={s.promptBowl} viewBox="0 0 32 28" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <path className={s.steam} d="M9 9c2-2-2-3 0-5m5 5c2-3-2-4 0-7" />
            <path d="M18 12 28 2m-6 10 9-6M2 12h26c-1 7-6 12-13 12S3 19 2 12Zm8 14h10" />
            <path className={s.promptGlyph} d="m10 15.5 2.5 2.5-2.5 2.5m5 0h4" />
          </svg>
          <span>{value ? "resume terminal" : "open terminal"}</span>
          <kbd aria-hidden="true">/</kbd>
        </button>
      )}
      <div ref={inner} className={s.inner} id="terminal-prompt" hidden={tucked}>
        <div className={s.dock} data-anchor>
        {/* the theme has no control of its own: its picker hangs off the prompt */}
        {selector("theme")}

        {menuOpen && (
          <div ref={palette} className={s.panel} data-panel="commands" data-flip={room?.flip} style={room ? ({ "--room": `${room.px}px` } as CSSProperties) : undefined}>
            <ul ref={menu} id="command-menu" className={s.menu} role="listbox" aria-label="Commands">
              {completion.items.map((item, index) => {
                const heading = item.group && item.group !== lastGroup ? item.group : "";
                if (item.group) lastGroup = item.group;
                return (
                  <li
                    key={item.insert}
                    id={`sug-${index}`}
                    role="option"
                    aria-selected={index === active}
                    className={s.suggestion}
                    data-active={index === active}
                    data-heading={heading || undefined}
                    onPointerMove={() => setActive(index)}
                    onPointerDown={(event) => event.preventDefault()}
                    onClick={() => submit(item.insert)}
                  >
                    <span className={s.sugLabel}>
                      {item.label}
                      {item.arg && <span className={s.sugArg}> {item.arg}</span>}
                      {item.picker && (
                        <span className={s.sugPick}>
                          {" "}▾<span className="visually-hidden"> (opens a picker)</span>
                        </span>
                      )}
                    </span>
                    <span className={s.sugHint}>{item.hint}</span>
                  </li>
                );
              })}
            </ul>
            <p className={s.panelFoot}>
              <span className={s.keysOnly}>↑↓ select · Tab complete · ↵ run · Esc close</span>
              <span className={s.touchOnly}>Tap a command to run it</span>
            </p>
          </div>
        )}

        <div className={s.surface}>
        <form className={s.form} onSubmit={onSubmit} role="search" aria-label="Ask CrisGPT">
          <span className={s.mark} aria-hidden="true">
            ›
          </span>
          <div className={s.field}>
            <div ref={mirror} className={s.mirror} aria-hidden="true">
              {/* an empty prompt's cursor is drawn by its placeholder, so there is only ever one */}
              <Typed value={value} head={head} known={known} caret={value ? caret : null} ghost={ghost} />
              {!value && (
                // keyed by voice: a new personality's words arrive with a short fade
                <span key={`${model.id}-${idle}`} className={s.placeholder} data-idle={idle || undefined}>
                  <span className={s.fullHint}>{words}</span>
                  <span className={s.shortHint}>{workshopId ? "Type a command" : idle ? model.placeholder.idle : model.placeholder.short}</span>
                </span>
              )}
            </div>
            <label htmlFor="prompt" className="visually-hidden">
              Ask CrisGPT in plain words, or type / for commands
            </label>
            <input
              ref={input}
              id="prompt"
              className={s.input}
              type="text"
              value={value}
              onChange={(event) => change(event.target.value)}
              onPaste={(event) => {
                const el = event.currentTarget;
                const selected = (el.selectionEnd ?? 0) - (el.selectionStart ?? 0);
                if (value.length - selected + event.clipboardData.getData("text").length > PROMPT_LIMIT) {
                  event.preventDefault();
                  setTooLong(true);
                }
              }}
              onKeyDown={onKeyDown}
              onSelect={trackCaret}
              onFocus={trackCaret}
              onBlur={() => setCaret(null)}
              onScroll={() => {
                if (mirror.current && input.current) mirror.current.scrollLeft = input.current.scrollLeft;
              }}
              role="combobox"
              aria-expanded={menuOpen}
              aria-controls={menuOpen ? "command-menu" : undefined}
              aria-autocomplete="list"
              aria-activedescendant={menuOpen && active >= 0 ? `sug-${active}` : undefined}
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
              enterKeyHint="go"
            />
          </div>
          <button type="submit" className={s.send} aria-label="Run" data-ready={value.trim() ? true : undefined}>
            <span className={s.sendLabel}>run</span> ↵
          </button>
          {workshopId && (
            <button type="button" className={s.hidePrompt} onClick={hidePrompt} aria-label="Hide terminal" title="Hide terminal (Esc)" aria-controls="terminal-prompt" aria-expanded>
              <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
                <path d="M3 6l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          )}
        </form>
        {tooLong && <p className={s.limit} role="alert">Input too long. The prompt holds 8,192 characters. Open the tool first for larger inputs.</p>}
        </div>
        </div>

        <div className={s.status} role="region" aria-label="Terminal settings">
          {focus?.state && (
            <button
              type="button"
              className={`${s.pill} ${s.pillFocus}`}
              data-phase={focus.state.phase}
              data-paused={focus.state.status === "paused" || undefined}
              onClick={() => onRun("/focus")}
              aria-label={`${focus.state.phase === "focus" ? "Focus" : "Break"} timer${spokenLeft(focus.left, focus.countdown) ? `: ${spokenLeft(focus.left, focus.countdown)} left` : ""}${focus.state.status === "paused" ? ", paused" : ""}. Open the timer.`}
            >
              <span className={s.focusMark} aria-hidden="true" />
              <span className={s.meterLabel}>{focus.state.status === "paused" ? "paused" : focus.state.phase === "focus" ? "focus" : "break"}</span>
              {shortClock(focus.left, focus.countdown) && <> {shortClock(focus.left, focus.countdown)}</>}
            </button>
          )}
          <span className={s.anchor} data-anchor>
            <button
              type="button"
              className={`${s.pill} ${s.pillModel}`}
              aria-haspopup="listbox"
              aria-expanded={panel === "model"}
              // keep focus in the open picker, so this click closes it (Safari never focuses a clicked button: the picker would close on blur, then this click open it again)
              onMouseDown={(event) => panel === "model" && event.preventDefault()}
              onClick={(event) => togglePanel("model", event.currentTarget)}
            >
              <span className="visually-hidden">Personality: </span>
              {/* keyed by personality: a new one arrives with its own small reaction */}
              <span key={model.id} className={s.pillVoice} data-voice={model.id}>
                {model.label}
              </span>
            </button>
            {selector("model")}
          </span>
          <span className={s.anchor} data-anchor>
            <button
              type="button"
              className={`${s.pill} ${s.pillEffort}`}
              aria-haspopup="listbox"
              aria-expanded={panel === "effort"}
              onMouseDown={(event) => panel === "effort" && event.preventDefault()}
              onClick={(event) => togglePanel("effort", event.currentTarget)}
            >
              <span className="visually-hidden">Noodle effort: </span>
              {/* keyed by effort: a new one bobs once and lets off its own steam */}
              <span key={effort.id} className={s.pillBowl} data-heat={effort.id} aria-hidden="true">
                {effort.bowl.trim()}
                <span className={s.wisps}>
                  <span>~</span>
                  <span>~</span>
                  <span>~</span>
                </span>
              </span>{" "}
              {effort.label}
            </button>
            {selector("effort")}
          </span>
          {/* the room between the controls: a preference said once and let go (the live region in
              Terminal reads it out), else the session's noodles. It never pushes anything onto a new line. */}
          <span className={s.meters}>
            {shown ? (
              <span key={shown.id} className={s.notice} data-kind={shown.kind} aria-hidden="true">
                {shown.text}
              </span>
            ) : (
              !focus?.state &&
              stage === "session" &&
              noodles > 0 && (
                <span className={s.meter} title="Words read this session. Fictional, nutritionally.">
                  {noodles} {noodles === 1 ? "noodle" : "noodles"}
                </span>
              )
            )}
          </span>
          <button
            type="button"
            className={`${s.pill} ${s.pillMenu}`}
            aria-label="Browse commands" aria-expanded={menuOpen} aria-controls={menuOpen ? "command-menu" : undefined}
            onClick={() => {
              setPanel(null);
              if (menuOpen && value === "/") change(beforeMenu.current);
              else if (menuOpen) setDismissed(true);
              else {
                setDismissed(false);
                if (value !== "/") beforeMenu.current = value;
                setValue("/");
                if (finePointer()) input.current?.focus({ preventScroll: true });
              }
            }}
          >
            <kbd>/</kbd> <span className={s.meterLabel}>commands</span>
          </button>
        </div>
        {below && <div className={s.below}>{below}</div>}
      </div>
    </div>
  );
});

export default Composer;
