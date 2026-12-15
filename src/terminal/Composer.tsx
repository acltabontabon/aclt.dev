import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type ReactElement,
  type ReactNode,
} from "react";
import { flushSync } from "react-dom";
import { Art, Bowl } from "./art/Art";
import { KITCHEN } from "./art/kitchen";
import { prefersReducedMotion, useFrames } from "./art/motion";
import { complete, ghostOf, type Suggestion } from "./complete";
import { EFFORTS, effortOf } from "./flavor/efforts";
import { MODELS, modelOf } from "./flavor/models";
import { IDLE_PLACEHOLDER, PLACEHOLDERS, THEMES } from "./flavor/runtime";
import { findCommand } from "./registry";
import { shortClock, spokenLeft } from "@/skills/focus/engine";
import type { FocusClock } from "@/skills/focus/clock";
import type { EffortId, Prefs } from "./types";
import s from "./composer.module.css";

type Panel = "effort" | "model" | "theme" | null;

export interface ComposerHandle {
  focus: () => void;
  open: (panel: Exclude<Panel, null> | "commands") => void;
}

interface ComposerProps {
  prefs: Prefs;
  history: string[];
  attention: number;
  noodles: number;
  onRun: (input: string) => void;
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

const WELCOME_PLACEHOLDER = "What are we cooking today?";
// layout effects only mean something in the browser
const useClientLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

const isMac = () => typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);
const finePointer = () => typeof window !== "undefined" && window.matchMedia("(hover: hover) and (pointer: fine)").matches;

interface Option {
  id: string;
  label: string;
  note: string;
  hidden?: boolean;
}

function optionsFor(panel: Exclude<Panel, null>, prefs: Prefs): Option[] {
  const seen = (id: string) => prefs.unlocked.includes(id);
  if (panel === "effort") {
    return EFFORTS.filter((e) => !e.hidden || seen(e.id)).map((e) => ({ id: e.id, label: e.label, note: e.descriptions[0], hidden: e.hidden }));
  }
  if (panel === "model") {
    return MODELS.filter((m) => !m.hidden || seen(m.id)).map((m) => ({ id: m.id, label: m.label, note: m.tagline, hidden: m.hidden }));
  }
  return THEMES.filter((t) => !t.hidden || seen(t.id)).map((t) => ({ id: t.id, label: t.label, note: t.note, hidden: t.hidden }));
}

const PANEL_TITLE = { effort: "Noodle effort", model: "Model", theme: "Theme" };
const PANEL_NOTE = {
  effort: "How long CrisGPT cooks. More effort shows more of what's there, never anything new.",
  model: "Who answers. A voice and an order, never different facts.",
  theme: "How the terminal looks.",
};

/** The selected effort, drawn: the steam moves while you look at it. */
function KitchenPreview({ effort }: { effort: EffortId }) {
  const frames = KITCHEN[effort];
  const frame = useFrames(frames.length, 520, true);
  return <Art className={s.kitchen} lines={frames[frame] ?? frames[0]} />;
}
const PANEL_VERB = { effort: "cook", model: "switch", theme: "apply" };

/** The model, effort and theme pickers: one listbox, three subjects. */
function Selector({
  panel,
  prefs,
  onChoose,
  onClose,
  onUnlock,
  onPreviewTheme,
}: {
  panel: Exclude<Panel, null>;
  prefs: Prefs;
  onChoose: (id: string) => void;
  onClose: () => void;
  onUnlock: (secret: string) => void;
  onPreviewTheme: (theme: string | null) => void;
}) {
  const options = optionsFor(panel, prefs);
  const current = prefs[panel];
  const [active, setActive] = useState(() => Math.max(0, options.findIndex((o) => o.id === current)));
  const overshoot = useRef(0);
  const list = useRef<HTMLUListElement>(null);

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
    setActive((index) => {
      const next = index + delta;
      if (next >= options.length) {
        // Keep pressing down past the hottest setting and something answers.
        if (panel === "effort" && !prefs.unlocked.includes("forbidden") && ++overshoot.current >= 3) onUnlock("forbidden");
        return options.length - 1;
      }
      overshoot.current = 0;
      return Math.max(0, next);
    });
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
    <div className={s.panel} data-panel={panel}>
      <div className={s.panelHead}>
        <span id="selector-title" className={s.panelTitle}>
          {PANEL_TITLE[panel]}
        </span>
        <span className={s.panelNote}>{PANEL_NOTE[panel]}</span>
      </div>
      <div className={s.panelBody}>
      <ul
        ref={list}
        className={s.options}
        role="listbox"
        tabIndex={0}
        aria-labelledby="selector-title"
        aria-activedescendant={`opt-${options[active]?.id}`}
        onKeyDown={onKeyDown}
        onBlur={(event) => {
          if (!event.currentTarget.parentElement?.contains(event.relatedTarget as Node | null)) onClose();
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
              data-theme-swatch={panel === "theme" ? option.id : undefined}
              onPointerMove={() => setActive(index)}
              onClick={() => onChoose(option.id)}
            >
              {effort && <Bowl className={s.optionBowl} steam={effort.steam} bowl={effort.bowl} active={index === active} />}
              {panel === "theme" && <span className={s.swatch} aria-hidden="true" />}
              <span className={s.optionText}>
                <span className={s.optionLabel}>{option.label}</span>
                <span className={s.optionNote}>{option.note}</span>
              </span>
              <span className={s.check} aria-hidden="true">
                {option.id === current ? "✓" : ""}
              </span>
            </li>
          );
        })}
      </ul>
      {panel === "effort" && options[active] && (
        <div className={s.preview} data-effort={options[active].id} aria-hidden="true">
          <KitchenPreview effort={options[active].id as EffortId} />
          <p className={s.previewText}>{effortOf(options[active].id as EffortId).descriptions[1] ?? ""}</p>
        </div>
      )}
      {panel === "model" && options[active] && (
        <div className={s.preview} aria-hidden="true">
          <p className={s.previewQuote}>“{modelOf(options[active].id as Prefs["model"]).asides.general[0] ?? options[active].note}”</p>
          <p className={s.previewText}>a typical aside</p>
        </div>
      )}
      </div>
      <p className={s.panelFoot}>
        <span className={s.keysOnly}>↑↓ to select · Enter to {PANEL_VERB[panel]} · Esc to cancel</span>
        <span className={s.touchOnly}>Tap to {PANEL_VERB[panel]}</span>
      </p>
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
  { prefs, history, attention, noodles, onRun, onUnlock, onPreviewTheme, focus, stage, below, workshopId, settled = false },
  ref,
) {
  // collapsed until the visitor asks for the prompt; a new workshop collapses it again
  const [expandedFor, setExpandedFor] = useState<string>();
  const launcher = useRef<HTMLButtonElement>(null);
  const tucked = Boolean(workshopId && expandedFor !== workshopId);
  const root = useRef<HTMLDivElement>(null);
  const lastTop = useRef<number | null>(null);
  const [value, setValue] = useState("");
  const [panel, setPanel] = useState<Panel>(null);
  const [dismissed, setDismissed] = useState(false);
  const [active, setActive] = useState(0);
  const [cursor, setCursor] = useState<number | null>(null); // position in history, null = not browsing
  // where the drawn cursor sits; null while the input doesn't have focus
  const [caret, setCaret] = useState<number | null>(null);
  const [placeholder, setPlaceholder] = useState(PLACEHOLDERS[0]);
  const draft = useRef("");
  const beforeMenu = useRef("");
  const input = useRef<HTMLInputElement>(null);
  const mirror = useRef<HTMLDivElement>(null);
  const menu = useRef<HTMLUListElement>(null);

  const completion = useMemo(() => complete(value, prefs), [value, prefs]);
  const menuOpen = !panel && !dismissed && value.startsWith("/") && completion.items.length > 0;
  const ghost = panel || dismissed ? "" : ghostOf(value, completion);

  useEffect(() => {
    setActive(completion.initial);
  }, [completion]);

  // One placeholder per visit, chosen after the page is live; a long silence gets its own.
  useEffect(() => {
    const chosen = PLACEHOLDERS[Math.floor(Math.random() * PLACEHOLDERS.length)];
    setPlaceholder(chosen);
    let timer = 0;
    const restart = () => {
      window.clearTimeout(timer);
      setPlaceholder((current) => (current === IDLE_PLACEHOLDER ? chosen : current));
      timer = window.setTimeout(() => setPlaceholder(IDLE_PLACEHOLDER), 120_000);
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
    if (tucked) flushSync(() => setExpandedFor(workshopId));
    input.current?.focus({ preventScroll: true });
  };
  const hidePrompt = () => {
    setPanel(null);
    setDismissed(true);
    flushSync(() => setExpandedFor(undefined));
    launcher.current?.focus({ preventScroll: true });
  };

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
        setPanel(which);
      }
    },
  }));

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
    window.addEventListener("scroll", measure, { passive: true });
    window.addEventListener("resize", measure);
    return () => {
      window.removeEventListener("scroll", measure);
      window.removeEventListener("resize", measure);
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
    beforeMenu.current = "";
    setValue(next);
    setDismissed(false);
    setCursor(null);
  };

  const submit = (text: string) => {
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
  let lastGroup = "";

  return (
    <div ref={root} className={s.composer} data-effort={prefs.effort} data-stage={stage} data-tucked={tucked || undefined} data-settled={(tucked && settled) || undefined}>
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
      <div className={s.inner} id="terminal-prompt" hidden={tucked}>
        <div className={s.dock}>
        {panel && (
          <Selector
            panel={panel}
            prefs={prefs}
            onUnlock={onUnlock}
            onPreviewTheme={onPreviewTheme}
            onClose={() => {
              setPanel(null);
              if (finePointer()) input.current?.focus({ preventScroll: true });
            }}
            onChoose={(id) => {
              setPanel(null);
              if (finePointer()) input.current?.focus({ preventScroll: true });
              onRun(`/${panel} ${id}`);
            }}
          />
        )}

        {menuOpen && (
          <div className={s.panel} data-panel="commands">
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
                    </span>
                    <span className={s.sugHint}>{item.hint}</span>
                  </li>
                );
              })}
            </ul>
            <p className={s.panelFoot}>
              <span className={s.keysOnly}>↑↓ to select · Tab to complete · Enter to run · Esc to dismiss</span>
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
                <span className={s.placeholder} data-idle={placeholder === IDLE_PLACEHOLDER || undefined}>
                  <span className={s.fullHint}>
                    {workshopId ? "Type a command" : stage === "welcome" && placeholder !== IDLE_PLACEHOLDER ? WELCOME_PLACEHOLDER : placeholder}
                  </span>
                  <span className={s.shortHint}>{stage === "welcome" ? "What’s cooking?" : "Type a command"}</span>
                </span>
              )}
            </div>
            <label htmlFor="prompt" className="visually-hidden">
              Ask CrisGPT a question or type a command
            </label>
            <input
              ref={input}
              id="prompt"
              className={s.input}
              type="text"
              value={value}
              onChange={(event) => change(event.target.value)}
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
          <button
            type="button"
            className={s.pill}
            aria-haspopup="listbox"
            aria-expanded={panel === "model"}
            onClick={() => setPanel(panel === "model" ? null : "model")}
          >
            <span className="visually-hidden">Model: </span>
            {model.label}
          </button>
          <button
            type="button"
            className={`${s.pill} ${s.pillEffort}`}
            aria-haspopup="listbox"
            aria-expanded={panel === "effort"}
            onClick={() => setPanel(panel === "effort" ? null : "effort")}
          >
            <span className="visually-hidden">Noodle effort: </span>
            {/* keyed by effort: a new one bobs once and lets off a puff */}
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
          <span className={s.meters} role="group" aria-label={`Fictional metrics: attention span ${attention}%, ${noodles} noodles consumed`}>
            {/* a focus session has the stage: the jokes step aside */}
            {!focus?.state && (
              <>
                <span className={s.meter} title="Attention span: how full this session's context window is. Fictional.">
                  attention {attention}%{attention >= 100 && <span className={s.meterFull}> · go outside</span>}
                </span>
                <span className={s.meter} title="Words read this session. Also fictional, nutritionally.">
                  {noodles} noodles
                </span>
              </>
            )}
          </span>
          <button
            type="button"
            className={`${s.pill} ${s.pillMenu}`}
            aria-label="/ commands" aria-expanded={menuOpen} aria-controls={menuOpen ? "command-menu" : undefined}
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
        {below}
      </div>
    </div>
  );
});

export default Composer;
