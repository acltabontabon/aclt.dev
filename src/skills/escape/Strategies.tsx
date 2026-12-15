import { useRef, type CSSProperties, type KeyboardEvent } from "react";
import { monthAxis, weekShape, type Weeks } from "./calendar";
import { samePlan } from "./tally";
import { headline, type Plan, type StrategyId } from "./optimize";
import { plural } from "./words";
import s from "./escape.module.css";

/**
 * The ways to disappear, each said as what it promises ("Give me the
 * longest uninterrupted vacation") and what it would give you, in its own
 * unit. The shape of the year each one makes (a glyph per week, as tall as
 * the days off in it) is there for comparing, quietly. Two strategies that
 * land on the very same dates say so instead of pretending to differ.
 */

export interface StrategyOption {
  id: StrategyId;
  name: string;
  label: string;
  objective: string;
  plan: Plan;
}

/** What each strategy is best at, said in its own unit. */
function result(option: StrategyOption): string {
  const { plan } = option;
  const spent = plan.credits === 0 ? "no leave" : `${plan.credits} leave`;
  if (plan.breaks.length === 0) return "nothing fits";
  switch (option.id) {
    case "witness":
      return `${headline(plan)} days in one go · ${spent}`;
    case "return":
      return plan.ratio ? `${(plan.ratio.num / plan.ratio.den).toFixed(1)} days a credit · ${plan.days} days · ${spent}` : "nothing fits";
    case "intermittent":
      return `a break in ${headline(plan)} months · ${plan.days} days`;
    case "fourday":
      return `${plural(plan.weeks.total, "short week")}, ${headline(plan)} made · ${spent}`;
    case "government":
      return `${plan.days} days · ${plural(plan.breaks.length, "long weekend")} · free`;
    default:
      return `${plan.days} days · ${plural(plan.breaks.length, "break")} · ${spent}`;
  }
}

export function Strategies({ options, value, onChange, weeks }: { options: readonly StrategyOption[]; value: StrategyId; onChange: (value: StrategyId) => void; weeks: Weeks }) {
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
    <div className={s.strategies}>
      <div role="radiogroup" aria-label="How to spend your leave">
        {options.map((option, index) => {
          const on = option.id === value;
          const twin = options.slice(0, index).find((o) => o.plan.breaks.length > 0 && samePlan(o.plan, option.plan));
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
              className={s.strategy}
              title={option.objective}
              onClick={() => onChange(option.id)}
              onKeyDown={(event) => onKeyDown(event, index)}
            >
              <span className={s.strategyName}>{option.name}</span>
              <span className={s.strategyPromise}>{option.label}</span>
              <span className={s.strategyLine} aria-hidden="true">
                {weekShape(option.plan.breaks, weeks).map((n, i) => (
                  <i key={i} style={{ "--h": n / 7 } as CSSProperties} />
                ))}
              </span>
              <span className={s.strategyResult}>{twin ? `same dates as ${twin.name}` : result(option)}</span>
            </button>
          );
        })}
      </div>
      <p className={s.strategyAxis} aria-hidden="true">
        <span />
        <span className={s.strategyLine}>
          {monthAxis(weeks).map((m, i) => (
            <i key={i}>{m}</i>
          ))}
        </span>
        <span />
      </p>
    </div>
  );
}
