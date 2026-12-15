import { useEffect, useState, type KeyboardEvent, type ReactNode } from "react";
import { SetupLine, type SetupItem } from "./Setup";
import s from "./escape.module.css";

/**
 * The only thing /escape asks, as one sentence: "I have [15] vacation days
 * left." The number is the input, set large and already filled in. Under
 * it, everything else the plan assumes, as one quiet line of words that can
 * be changed but never have to be; then what the days are for, as cards
 * that already show what each would give you.
 */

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
  wants,
  assumptions,
  open,
  onOpen,
  note,
}: {
  days: number;
  onDays: (n: number) => void;
  max: number;
  /** The cards: what the days are for. */
  wants: ReactNode;
  /** Everything else the plan assumes, each a word that opens its own panel. */
  assumptions: SetupItem[];
  open: string | null;
  onOpen: (id: string | null) => void;
  /** A line under it all: what the other leave does, when there is any. */
  note?: ReactNode;
}) {
  return (
    <section className={s.brief} aria-label="Your situation">
      <p className={s.pitch}>
        <span>I have</span> <Days value={days} onChange={onDays} max={max} /> <span>vacation {days === 1 ? "day" : "days"} left.</span>
      </p>
      <div className={s.assume}>
        <span className={s.assumeLabel}>assuming</span>
        <SetupLine items={assumptions} open={open} onOpen={onOpen} />
      </div>
      {note && <p className={s.briefNote}>{note}</p>}
      <p className={s.wantsHead}>Spend them on</p>
      {wants}
    </section>
  );
}
