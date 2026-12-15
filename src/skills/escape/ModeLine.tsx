import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import type { ModelId } from "@/terminal/types";
import { reducedMotion } from "../hooks";
import { MODES, type Mode } from "./leave";
import { BOSS_SEQUENCE, MODE_LINES, voice } from "./flavor";
import s from "./escape.module.css";

/**
 * Which benefits the plan may spend: three modes, one line each. HR's Final
 * Boss arrives with a few lines of terminal theatre the first time it is
 * chosen in a block: fast, skipped by any key or tap, and not at all under
 * reduced motion. Nothing waits on it: the plan is already on the page.
 */
export function ModeLine({ value, onChange, model, seed }: { value: Mode; onChange: (mode: Mode) => void; model: ModelId; seed: number }) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const [sequence, setSequence] = useState<number | null>(null);
  const lines = BOSS_SEQUENCE[model] ?? BOSS_SEQUENCE.crisgpt;

  useEffect(() => {
    if (sequence === null) return;
    if (sequence >= lines.length) {
      const done = window.setTimeout(() => setSequence(null), 900);
      return () => window.clearTimeout(done);
    }
    const next = window.setTimeout(() => setSequence((n) => (n === null ? null : n + 1)), 240);
    const skip = () => setSequence(lines.length);
    window.addEventListener("keydown", skip, { once: true });
    window.addEventListener("pointerdown", skip, { once: true });
    return () => {
      window.clearTimeout(next);
      window.removeEventListener("keydown", skip);
      window.removeEventListener("pointerdown", skip);
    };
  }, [sequence, lines.length]);

  const choose = (mode: Mode) => {
    if (mode === value) return;
    if (mode === "boss" && !reducedMotion()) setSequence(1);
    else setSequence(null);
    onChange(mode);
  };
  const onKeyDown = (event: KeyboardEvent, index: number) => {
    if (event.altKey || event.metaKey || event.ctrlKey) return;
    const delta = event.key === "ArrowRight" || event.key === "ArrowDown" ? 1 : event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 0;
    if (!delta) return;
    event.preventDefault();
    const next = (index + delta + MODES.length) % MODES.length;
    choose(MODES[next].id);
    refs.current[next]?.focus();
  };

  return (
    <div className={s.modes}>
      <div className={s.modeRow}>
        <span className={s.dim}>Planning as</span>
        <span role="radiogroup" aria-label="Planning mode" className={s.modeChoices}>
          {MODES.map((m, i) => (
            <button
              key={m.id}
              ref={(el) => {
                refs.current[i] = el;
              }}
              type="button"
              role="radio"
              aria-checked={m.id === value}
              tabIndex={m.id === value ? 0 : -1}
              className={s.mode}
              data-mode={m.id}
              onClick={() => choose(m.id)}
              onKeyDown={(event) => onKeyDown(event, i)}
            >
              {m.name}
            </button>
          ))}
        </span>
      </div>
      {sequence !== null ? (
        <ol className={s.sequence} aria-hidden="true">
          {lines.slice(0, Math.min(sequence, lines.length)).map((line, i) => (
            <li key={line} data-last={i === Math.min(sequence, lines.length) - 1 || undefined}>
              <span className={s.seqMark}>{i === lines.length - 1 ? "✓" : "›"}</span> {line}
            </li>
          ))}
        </ol>
      ) : (
        <p className={s.modeLine}>
          <span className={s.dim}>{MODES.find((m) => m.id === value)!.plain}.</span> {voice(MODE_LINES[value], model, seed)}
        </p>
      )}
      <p className="visually-hidden" aria-live="polite">
        {`${MODES.find((m) => m.id === value)!.name}: plans with ${MODES.find((m) => m.id === value)!.plain}.`}
      </p>
    </div>
  );
}
