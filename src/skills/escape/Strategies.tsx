import { useRef, type CSSProperties, type KeyboardEvent } from "react";
import { weekShape, type Weeks } from "./calendar";
import { samePlan } from "./tally";
import { headline, type Plan, type StrategyId } from "./optimize";
import { WANTS } from "./words";
import s from "./escape.module.css";

/**
 * What the plan is for, as a row of cards to point at: each one a want in
 * plain words ("the most days off"), what it would give you with these
 * days, in its own unit and set large, and the shape of the year it makes
 * (a tick per week, as tall as the days off in it). Choosing is comparing:
 * nothing has to be opened to see what the others would do. Two wants that
 * land on the very same dates say so instead of pretending to differ.
 */

export interface StrategyOption {
  id: StrategyId;
  name: string;
  label: string;
  objective: string;
  plan: Plan;
  /** Days away the plan adds over the long weekends the calendar gives anyway, per leave day: the same figure as the result's. */
  perCredit: number | null;
}

/** What each want is best at, as a number and its unit. */
function figureOf(option: StrategyOption): [string, string] {
  const { plan } = option;
  if (plan.breaks.length === 0) return ["–", "nothing fits"];
  switch (option.id) {
    case "witness":
      return [String(headline(plan)), "days in one go"];
    case "return":
      return option.perCredit !== null ? [option.perCredit.toFixed(1), "days added per leave day"] : ["–", "nothing fits"];
    case "intermittent":
      return [String(headline(plan)), headline(plan) === 1 ? "month with a break" : "months with a break"];
    case "fourday":
      return [String(plan.weeks.total), plan.weeks.total === 1 ? "short week" : "short weeks"];
    case "government":
      return [String(plan.days), "days, no leave"];
    case "fugitive":
      return [String(plan.fair ?? plan.days), "days in fair weather"];
    default:
      return [String(plan.days), "days away"];
  }
}

/** The order the wants are offered in: the default first, the weather last. */
const ORDER: StrategyId[] = ["annual", "witness", "return", "intermittent", "fourday", "government", "fugitive"];

export function Strategies({ options: given, value, onChange, weeks }: { options: readonly StrategyOption[]; value: StrategyId; onChange: (value: StrategyId) => void; weeks: Weeks }) {
  const options = [...given].sort((a, b) => ORDER.indexOf(a.id) - ORDER.indexOf(b.id));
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
    <div className={s.wants} role="radiogroup" aria-label="What you want from them">
      {options.map((option, index) => {
        const on = option.id === value;
        const twin = options.slice(0, index).find((o) => o.plan.breaks.length > 0 && samePlan(o.plan, option.plan));
        const [n, unit] = figureOf(option);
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
            className={s.want}
            title={`${option.name}: ${option.objective}`}
            onClick={() => onChange(option.id)}
            onKeyDown={(event) => onKeyDown(event, index)}
          >
            <span className={s.wantName}>{WANTS[option.id]}</span>
            <span className={s.wantFigure}>
              <b>{n}</b> {unit}
            </span>
            <span className={s.wantShape} aria-hidden="true">
              {weekShape(option.plan.breaks, weeks).map((h, i) => (
                <i key={i} style={{ "--h": h / 7 } as CSSProperties} />
              ))}
            </span>
            {twin && <span className={s.wantTwin}>same dates as “{WANTS[twin.id]}”</span>}
          </button>
        );
      })}
    </div>
  );
}
