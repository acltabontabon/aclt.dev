import { useEffect, useState, type KeyboardEvent, type ReactNode } from "react";
import type { StrategyId } from "./optimize";
import { SetupLine, type SetupItem } from "./Setup";
import { WANTS } from "./words";
import s from "./escape.module.css";

/**
 * Everything /escape needs to know, in one place, as two questions and one
 * optional line. The first question is the only one that has to be
 * answered, and it already has an answer; the second picks what the plan is
 * for, in plain words; the rest is optional and says so. Nothing else on the
 * page asks for anything.
 */

const ORDER: StrategyId[] = ["annual", "witness", "return", "intermittent", "fourday", "government", "fugitive"];

function Days({ value, onChange, max }: { value: number; onChange: (n: number) => void; max: number }) {
  const [draft, setDraft] = useState<string | null>(null);
  useEffect(() => setDraft(null), [value]);
  const clamp = (n: number) => Math.min(Math.max(n, 0), max);
  const commit = () => {
    if (draft === null) return;
    const n = Number.parseInt(draft, 10);
    setDraft(null);
    if (Number.isFinite(n) && clamp(n) !== value) onChange(clamp(n));
  };
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") commit();
    else if (event.key === "Escape") setDraft(null);
    else if (event.key === "ArrowUp" || event.key === "ArrowDown") {
      event.preventDefault();
      onChange(clamp(value + (event.key === "ArrowUp" ? 1 : -1)));
    }
  };
  return (
    <span className={s.days}>
      <button type="button" className={s.stepBtn} aria-label="One day fewer" disabled={value <= 0} onClick={() => onChange(clamp(value - 1))}>
        −
      </button>
      <input
        className={s.daysInput}
        inputMode="numeric"
        aria-label="Vacation days you have left"
        value={draft ?? String(value)}
        size={2}
        onFocus={(event) => event.currentTarget.select()}
        onChange={(event) => setDraft(event.target.value.replace(/\D/g, "").slice(0, 2))}
        onBlur={commit}
        onKeyDown={onKeyDown}
      />
      <button type="button" className={s.stepBtn} aria-label="One day more" disabled={value >= max} onClick={() => onChange(clamp(value + 1))}>
        +
      </button>
    </span>
  );
}

export function Brief({
  days,
  onDays,
  max,
  want,
  onWant,
  available,
  options,
  open,
  onOpen,
  note,
  compare,
}: {
  days: number;
  onDays: (n: number) => void;
  max: number;
  want: StrategyId;
  onWant: (id: StrategyId) => void;
  /** Strategies that can be chosen right now (the weather one only with a destination). */
  available: readonly StrategyId[];
  /** The optional settings, each a word that opens its own panel. */
  options: SetupItem[];
  open: string | null;
  onOpen: (id: string | null) => void;
  /** A line under the questions: what the other leave does, when there is any. */
  note?: ReactNode;
  /** The way into the side-by-side comparison. */
  compare?: ReactNode;
}) {
  return (
    <section className={s.brief} aria-label="Your situation">
      <div className={s.ask}>
        <p className={s.askQ}>
          <span className={s.askN} aria-hidden="true">
            1
          </span>
          How many vacation days do you have left?
        </p>
        <Days value={days} onChange={onDays} max={max} />
      </div>
      <div className={s.ask}>
        <p className={s.askQ}>
          <span className={s.askN} aria-hidden="true">
            2
          </span>
          What do you want?
        </p>
        <p className={s.wants} role="radiogroup" aria-label="What the plan is for">
          {ORDER.filter((id) => available.includes(id)).map((id) => (
            <button key={id} type="button" role="radio" aria-checked={want === id} className={s.want} onClick={() => onWant(id)}>
              {WANTS[id]}
            </button>
          ))}
          {compare}
        </p>
      </div>
      <div className={s.optional}>
        <span className={s.optLabel}>Optional</span>
        <SetupLine items={options} open={open} onOpen={onOpen} />
      </div>
      {note && <p className={s.briefNote}>{note}</p>}
    </section>
  );
}
