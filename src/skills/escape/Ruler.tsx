import { useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { insight, leap, plural } from "./words";
import s from "./escape.module.css";

/**
 * The credit ruler: a column per number of leave credits, as tall as the
 * days off that many credits buy under the chosen strategy. It is the slider
 * and the chart at once: the steps in it are where one more credit unlocks a
 * much longer break, and you can feel them by dragging across.
 */

export function Ruler({
  points,
  budget,
  onChange,
  idle,
  label = "leave credits",
  maybe = 0,
}: {
  /** Index = credits; index 0 is never drawn. */
  points: readonly { days: number; spent: number }[];
  budget: number;
  onChange: (budget: number) => void;
  /** The strategy spends no credits: the ruler only waits to be touched. */
  idle: boolean;
  label?: string;
  /** What-if days on top of the current column: drawn dotted, never counted. */
  maybe?: number;
}) {
  const max = Math.max(1, ...points.map((p) => p.days), (points[budget]?.days ?? 0) + maybe);
  const top = points.length - 1;
  const [hover, setHover] = useState<number | null>(null);
  const dragging = useRef(false);
  const bars = useRef<HTMLDivElement>(null);

  const at = (event: PointerEvent) => {
    const rect = bars.current!.getBoundingClientRect();
    const x = Math.min(Math.max(event.clientX - rect.left, 0), rect.width - 1);
    return Math.floor((x / rect.width) * top) + 1;
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.altKey || event.metaKey || event.ctrlKey) return;
    const step: Record<string, number> = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 5, PageDown: -5 };
    let next: number;
    if (event.key in step) next = budget + step[event.key];
    else if (event.key === "Home") next = 1;
    else if (event.key === "End") next = top;
    else return;
    event.preventDefault();
    next = Math.min(Math.max(next, 1), top);
    if (next !== budget || idle) onChange(next);
  };

  const shown = hover ?? (idle ? null : budget);
  const lines = idle ? ["Free days cost nothing. Touch a number to spend some."] : insight(points, budget);
  const jump = idle ? null : leap(points, budget);
  return (
    <div className={s.ruler} data-idle={idle || undefined}>
      <p className={s.rulerHead}>
        <span>{label}</span>
        {shown !== null && points[shown] && (
          <span className={s.rulerRead}>
            {hover !== null && hover !== budget ? `${plural(hover, "credit")} would buy ${points[hover].days} days` : `${plural(shown, "credit")} · ${points[shown].days} days`}
          </span>
        )}
      </p>
      <div
        ref={bars}
        className={s.bars}
        role="slider"
        tabIndex={0}
        aria-label="Leave credits"
        aria-valuemin={1}
        aria-valuemax={top}
        aria-valuenow={Math.max(budget, 1)}
        aria-valuetext={idle ? "Not spending credits: free days only" : `${plural(budget, "credit")}: ${points[budget]?.days ?? 0} days of freedom`}
        style={{ "--cols": top } as React.CSSProperties}
        onKeyDown={onKeyDown}
        onPointerDown={(event) => {
          if (event.button !== 0) return;
          dragging.current = true;
          event.currentTarget.setPointerCapture(event.pointerId);
          onChange(at(event));
        }}
        onPointerMove={(event) => {
          const b = at(event);
          if (dragging.current) {
            if (b !== budget) onChange(b);
          } else if (event.pointerType === "mouse") setHover(b);
        }}
        onPointerUp={() => (dragging.current = false)}
        onPointerCancel={() => (dragging.current = false)}
        onPointerLeave={() => setHover(null)}
      >
        {jump?.to != null && (
          <span
            className={s.leap}
            aria-hidden="true"
            style={{ left: `${((budget - 0.5) / top) * 100}%`, width: `${((jump.to - budget) / top) * 100}%`, "--h": points[jump.to].days / max } as React.CSSProperties}
          >
            <b>+{jump.gain} days</b>
          </span>
        )}
        {points.slice(1).map((p, i) => {
          const b = i + 1;
          const state = idle ? "idle" : b === budget ? "on" : b < budget ? "below" : "above";
          const spare = jump !== null && jump.spare > 0 && b > budget - jump.spare && b <= budget;
          return (
            <span key={b} className={s.col} data-state={state} data-hover={hover === b || undefined} data-spare={spare || undefined} data-target={jump?.to === b || undefined} aria-hidden="true">
              <span className={s.colWell}>
                {b === budget && !idle && maybe > 0 && <span className={s.colMaybe} style={{ "--h": maybe / max } as React.CSSProperties} />}
                <span className={s.colBar} style={{ "--h": p.days / max } as React.CSSProperties} />
              </span>
              <span className={s.colNum}>{b}</span>
            </span>
          );
        })}
      </div>
      <p className={s.rulerNote} aria-live="polite">
        {lines.join(" ")}
      </p>
    </div>
  );
}
