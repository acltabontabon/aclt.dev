import { useRef, type CSSProperties, type KeyboardEvent } from "react";
import { monthAxis, weekShape, type Weeks } from "./calendar";
import { headline, type Plan, type StrategyId } from "./optimize";
import s from "./escape.module.css";

/**
 * The strategies as small multiples: each one a line with the shape of the
 * year it would give you (one glyph per week, as tall as the days off in it)
 * and what it adds up to. Comparing them is looking down a column; choosing
 * one is pointing at it.
 */

export interface ShapeOption {
  id: StrategyId;
  name: string;
  label: string;
  objective: string;
  plan: Plan;
}

/** What each strategy is best at, said in its own unit. */
function result(option: ShapeOption): { main: string; aside?: string } {
  const { plan } = option;
  const spent = plan.credits === 0 ? "free" : `${plan.credits} leave`;
  if (plan.breaks.length === 0) return { main: "nothing fits" };
  switch (option.id) {
    case "return":
      return { main: plan.ratio ? `${(plan.ratio.num / plan.ratio.den).toFixed(1)} days a credit` : "nothing fits", aside: `${plan.days} days · ${spent}` };
    case "intermittent":
      return { main: `${headline(plan)} months · ${plan.days} days`, aside: spent };
    case "fourday":
      return { main: `${plan.weeks.total} short weeks`, aside: `${headline(plan)} made · ${spent}` };
    default:
      return { main: `${plan.days} days · ${spent}`, aside: plan.breaks.length > 1 ? `${plan.breaks.length} breaks` : undefined };
  }
}

export function Shapes({ options, value, onChange, weeks }: { options: readonly ShapeOption[]; value: StrategyId; onChange: (value: StrategyId) => void; weeks: Weeks }) {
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
          const on = option.id === value;
          const shown = result(option);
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
              <span className={s.shapeLabel}>
                {option.name}
                <span className={s.shapePlain}>{option.label}</span>
              </span>
              <span className={s.shapeLine} aria-hidden="true">
                {weekShape(option.plan.breaks, weeks).map((n, i) => (
                  <i key={i} style={{ "--h": n / 7 } as CSSProperties} />
                ))}
              </span>
              <span className={s.shapeResult}>
                {shown.main}
                {shown.aside && <span className={s.shapeCount}> · {shown.aside}</span>}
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
