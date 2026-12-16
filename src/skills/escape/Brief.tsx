import { useEffect, useState, type KeyboardEvent } from "react";
import { wholeCredits } from "./leave";
import s from "./escape.module.css";

/** The editable vacation balance. Other kinds of leave can change the actual cost. */
export function Days({ value, onChange, max }: { value: number; onChange: (n: number) => void; max: number }) {
  const [draft, setDraft] = useState<string | null>(null);
  const [note, setNote] = useState<string>();
  useEffect(() => setDraft(null), [value]);
  const clamp = (n: number) => Math.min(Math.max(n, 0), max);
  const commit = () => {
    if (draft === null) return;
    setDraft(null);
    if (!draft.trim()) return;
    const read = wholeCredits(draft, max);
    setNote(read.note);
    if (Number.isFinite(Number(draft.trim().replace(",", "."))) && read.value !== value) onChange(read.value);
  };
  const step = (delta: number) => {
    setNote(undefined);
    setDraft(null);
    onChange(clamp(value + delta));
  };
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") commit();
    else if (event.key === "Escape") setDraft(null);
    else if (event.key === "ArrowUp" || event.key === "ArrowDown") {
      event.preventDefault();
      step(event.key === "ArrowUp" ? 1 : -1);
    }
  };
  return (
    <>
      <span className={s.balance}>
        <span className={s.days}>
          <button type="button" className={s.stepBtn} aria-label="One day fewer" disabled={value <= 0} onClick={() => step(-1)}>
            −
          </button>
          <input
            className={s.daysInput}
            inputMode="numeric"
            aria-label="Vacation days you have left"
            value={draft ?? String(value)}
            size={2}
            onFocus={(event) => event.currentTarget.select()}
            onChange={(event) => {
              setNote(undefined);
              setDraft(event.target.value);
            }}
            onBlur={commit}
            onKeyDown={onKeyDown}
          />
          <button type="button" className={s.stepBtn} aria-label="One day more" disabled={value >= max} onClick={() => step(1)}>
            +
          </button>
        </span>
        <span className={s.eqUnit}>vacation {value === 1 ? "day" : "days"} left</span>
      </span>
      {note && <span className={s.balanceNote} role="status">{note}</span>}
    </>
  );
}
