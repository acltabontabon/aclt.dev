import { useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import { insight, leap, plural } from "./words";
import s from "./escape.module.css";

/**
 * The credit instrument: a column per number of leave credits, zero
 * included, as tall as the days away that many credits buy under the chosen
 * strategy. It is the slider and the chart at once: the steps in it are
 * where one more credit unlocks a much longer break, and you feel them by
 * dragging across. The number itself can be typed or nudged. Pointing at a
 * column previews what that budget would buy before anything changes.
 */

export interface Preview {
  days: number;
  spent: number;
  breaks: number;
  longest: number;
}

export function Ruler({
  points,
  budget,
  onChange,
  idle,
  label = "vacation credits",
  maybe = 0,
  describe,
  max: limit = 60,
}: {
  /** Index = credits, from 0. */
  points: readonly { days: number; spent: number }[];
  budget: number;
  onChange: (budget: number) => void;
  /** The strategy spends no credits: the ruler only waits to be touched. */
  idle: boolean;
  label?: string;
  /** What-if days on top of the current column: drawn dotted, never counted. */
  maybe?: number;
  /** What a budget would buy, for the preview. */
  describe?: (k: number) => Preview | undefined;
  /** The most credits that can be typed. */
  max?: number;
}) {
  const top = points.length - 1;
  const most = Math.max(1, ...points.map((p) => p.days), (points[budget]?.days ?? 0) + maybe);
  const [hover, setHover] = useState<number | null>(null);
  const [draft, setDraft] = useState<string | null>(null);
  const dragging = useRef(false);
  const bars = useRef<HTMLDivElement>(null);

  const at = (event: PointerEvent) => {
    const rect = bars.current!.getBoundingClientRect();
    const x = Math.min(Math.max(event.clientX - rect.left, 0), rect.width - 1);
    return Math.floor((x / rect.width) * (top + 1));
  };
  const clamp = (n: number) => Math.min(Math.max(n, 0), limit);
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.altKey || event.metaKey || event.ctrlKey) return;
    const step: Record<string, number> = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 5, PageDown: -5 };
    let next: number;
    if (event.key in step) next = budget + step[event.key];
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = top;
    else return;
    event.preventDefault();
    next = Math.min(Math.max(next, 0), top);
    if (next !== budget || idle) onChange(next);
  };

  const shown = hover ?? budget;
  const preview = describe?.(shown);
  const lines = idle && budget > 0 ? ["This strategy spends nothing. Choose a number to spend some."] : insight(points, budget);
  const jump = idle ? null : leap(points, budget);
  const commit = () => {
    if (draft === null) return;
    const n = Number.parseInt(draft, 10);
    setDraft(null);
    if (Number.isFinite(n) && clamp(n) !== budget) onChange(clamp(n));
  };
  return (
    <div className={s.ruler} data-idle={idle || undefined}>
      <div className={s.rulerHead}>
        <span className={s.stepper}>
          <button type="button" className={s.stepBtn} aria-label="One credit fewer" disabled={budget <= 0} onClick={() => onChange(clamp(budget - 1))}>
            −
          </button>
          <input
            className={s.stepInput}
            inputMode="numeric"
            aria-label={`Leave credits to spend, 0 to ${limit}`}
            value={draft ?? String(budget)}
            size={2}
            onChange={(event) => setDraft(event.target.value.replace(/\D/g, "").slice(0, 2))}
            onBlur={commit}
            onKeyDown={(event) => {
              if (event.key === "Enter") commit();
              else if (event.key === "ArrowUp" || event.key === "ArrowDown") {
                event.preventDefault();
                onChange(clamp(budget + (event.key === "ArrowUp" ? 1 : -1)));
              } else if (event.key === "Escape") setDraft(null);
            }}
          />
          <button type="button" className={s.stepBtn} aria-label="One credit more" disabled={budget >= limit} onClick={() => onChange(clamp(budget + 1))}>
            +
          </button>
          <span className={s.stepLabel}>{label}</span>
        </span>
        {preview && (
          <span className={s.rulerRead} data-preview={hover !== null && hover !== budget ? "" : undefined}>
            {hover !== null && hover !== budget ? `${plural(hover, "credit")}: ` : ""}
            <b>{preview.days}</b> days away · {plural(preview.breaks, "break")} · longest {preview.longest}
          </span>
        )}
      </div>
      <div
        ref={bars}
        className={s.bars}
        role="slider"
        tabIndex={0}
        aria-label="Leave credits"
        aria-valuemin={0}
        aria-valuemax={top}
        aria-valuenow={budget}
        aria-valuetext={idle ? "Not spending credits: free days only" : `${plural(budget, "credit")}: ${points[budget]?.days ?? 0} days away`}
        style={{ "--cols": top + 1 } as CSSProperties}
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
            style={{ left: `${((budget + 0.5) / (top + 1)) * 100}%`, width: `${((jump.to - budget) / (top + 1)) * 100}%`, "--h": points[jump.to].days / most } as CSSProperties}
          >
            <b>+{jump.gain}</b>
          </span>
        )}
        {points.map((p, b) => {
          const state = idle ? "idle" : b === budget ? "on" : b < budget ? "below" : "above";
          const spare = jump !== null && jump.spare > 0 && b > budget - jump.spare && b <= budget;
          return (
            <span key={b} className={s.col} data-state={state} data-hover={hover === b || undefined} data-spare={spare || undefined} data-target={jump?.to === b || undefined} aria-hidden="true">
              <span className={s.colWell}>
                {b === budget && !idle && maybe > 0 && <span className={s.colMaybe} style={{ "--h": maybe / most } as CSSProperties} />}
                <span className={s.colBar} style={{ "--h": p.days / most } as CSSProperties} />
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
