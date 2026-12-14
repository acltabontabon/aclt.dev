import { useRef, type CSSProperties, type KeyboardEvent } from "react";
import { monthAxis, weekShape, type Weeks } from "./calendar";
import type { Choice, Strategy } from "./plan";
import s from "./escape.module.css";

/**
 * The strategies as small multiples: each one a line with the shape of the
 * year it would give you (one glyph per week, as tall as the days off in it)
 * and what it adds up to. Comparing them is looking down a column; choosing
 * one is pointing at it.
 */

export interface ShapeOption {
  id: Strategy;
  label: string;
  objective: string;
  choice: Choice;
}

export function Shapes({ options, value, onChange, weeks }: { options: readonly ShapeOption[]; value: Strategy; onChange: (value: Strategy) => void; weeks: Weeks }) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const onKeyDown = (event: KeyboardEvent, index: number) => {
    if (event.altKey || event.metaKey || event.ctrlKey) return;
    const delta = event.key === "ArrowDown" || event.key === "ArrowRight" ? 1 : event.key === "ArrowUp" || event.key === "ArrowLeft" ? -1 : 0;
    if (!delta) return;
    event.preventDefault();
    const next = (index + delta + options.length) % options.length;
    onChange(options[next].id);
    refs.current[next]?.focus();
  };
  return (
    <div className={s.shapes}>
      <div role="radiogroup" aria-label="How to spend them">
        {options.map((option, index) => {
          const { choice } = option;
          const on = option.id === value;
          const result =
            choice.chosen.length === 0
              ? "nothing fits"
              : `${choice.totalDays} days · ${choice.leaveUsed === 0 ? "free" : `${choice.leaveUsed} leave`}`;
          return (
            <button
              key={option.id}
              ref={(el) => {
                refs.current[index] = el;
              }}
              type="button"
              role="radio"
              aria-checked={on}
              tabIndex={on ? 0 : -1}
              className={s.shape}
              title={option.objective}
              onClick={() => onChange(option.id)}
              onKeyDown={(event) => onKeyDown(event, index)}
            >
              <span className={s.shapeMark} aria-hidden="true">
                {on ? "▌" : " "}
              </span>
              <span className={s.shapeLabel}>{option.label}</span>
              <span className={s.shapeLine} aria-hidden="true">
                {weekShape(choice.chosen, weeks).map((n, i) => (
                  <i key={i} style={{ "--h": n / 7 } as CSSProperties} />
                ))}
              </span>
              <span className={s.shapeResult}>
                {result}
                {choice.chosen.length > 1 && <span className={s.shapeCount}> · {choice.chosen.length} breaks</span>}
              </span>
            </button>
          );
        })}
      </div>
      <p className={s.shapeAxis} aria-hidden="true">
        <span />
        <span />
        <span className={s.shapeLine}>
          {monthAxis(weeks).map((m, i) => (
            <i key={i}>{m}</i>
          ))}
        </span>
        <span />
      </p>
    </div>
  );
}
