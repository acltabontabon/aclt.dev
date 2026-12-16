import { useId, useRef, type KeyboardEvent, type ReactNode } from "react";
import { PRESETS, type Preset } from "./leave";
import p from "./play.module.css";

/**
 * "How committed are you to being unavailable?": one small segmented choice
 * that decides how much sick and emergency leave the optimizer may place.
 * The line under it says what that means in credits, from the plan itself.
 * Adjusting a kind by hand makes it Custom, which keeps every number as it
 * was until the visitor changes one.
 */
export function Presets({ value, onChange, summary }: { value: Preset; onChange: (preset: Preset) => void; summary: ReactNode }) {
  const id = useId();
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const onKeyDown = (event: KeyboardEvent, index: number) => {
    if (event.altKey || event.metaKey || event.ctrlKey) return;
    const delta = event.key === "ArrowRight" || event.key === "ArrowDown" ? 1 : event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 0;
    if (!delta) return;
    event.preventDefault();
    const next = (index + delta + PRESETS.length) % PRESETS.length;
    onChange(PRESETS[next].id);
    refs.current[next]?.focus();
  };
  const current = PRESETS.find((x) => x.id === value)!;
  return (
    <div className={p.presets}>
      <p className={p.question} id={id}>
        How committed are you to being unavailable?
      </p>
      <div className={p.seg} role="radiogroup" aria-labelledby={id}>
        {PRESETS.map((preset, index) => (
          <button
            key={preset.id}
            ref={(el) => {
              refs.current[index] = el;
            }}
            type="button"
            role="radio"
            aria-checked={preset.id === value}
            tabIndex={preset.id === value ? 0 : -1}
            className={p.segItem}
            onClick={() => onChange(preset.id)}
            onKeyDown={(event) => onKeyDown(event, index)}
          >
            {preset.name}
            {preset.id === "strategic" && <span className={p.tag}>recommended</span>}
          </button>
        ))}
      </div>
      <p className={p.presetLine}>
        <span className={p.quote}>“{current.line}”</span> <span>{summary}</span>
      </p>
    </div>
  );
}
