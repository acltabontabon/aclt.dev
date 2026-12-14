import { useId, useState, type ReactNode } from "react";
import { parseAmount } from "./money";
import c from "./capitalism.module.css";

/**
 * The few pieces every part of The Cost of Existing is set with: an amount
 * field, a disclosure, a receipt line. Plain HTML underneath, so they work
 * with a keyboard and a screen reader before anything clever.
 */

export function MoneyField({
  label,
  value,
  onChange,
  hint,
  placeholder = "0",
  size = "normal",
  autoFocus = false,
}: {
  label: ReactNode;
  value: string;
  onChange: (value: string) => void;
  hint?: ReactNode;
  placeholder?: string;
  size?: "normal" | "large";
  autoFocus?: boolean;
}) {
  const id = useId();
  const parsed = parseAmount(value);
  const error = parsed.kind === "invalid" ? parsed.reason : null;
  return (
    <div className={c.money} data-size={size}>
      <label className={c.moneyLabel} htmlFor={id}>
        {label}
      </label>
      <div className={c.moneyBox} data-invalid={error ? true : undefined}>
        <span className={c.peso} aria-hidden="true">
          ₱
        </span>
        <input
          id={id}
          className={c.moneyInput}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          // amounts never go to a password manager or a form-filler
          data-1p-ignore=""
          data-lpignore="true"
          placeholder={placeholder}
          value={value}
          maxLength={20}
          autoFocus={autoFocus}
          aria-invalid={error ? true : undefined}
          aria-describedby={error || hint ? `${id}-hint` : undefined}
          onChange={(event) => onChange(event.target.value)}
        />
      </div>
      {(error || hint) && (
        <span id={`${id}-hint`} className={error ? c.fieldError : c.fieldHint} aria-live={error ? "polite" : undefined}>
          {error ?? hint}
        </span>
      )}
    </div>
  );
}

export function NumberField({ label, value, onChange, hint, unit, max = 366 }: { label: ReactNode; value: string; onChange: (value: string) => void; hint?: ReactNode; unit?: string; max?: number }) {
  const id = useId();
  return (
    <div className={c.money}>
      <label className={c.moneyLabel} htmlFor={id}>
        {label}
      </label>
      <div className={c.moneyBox}>
        <input
          id={id}
          className={c.moneyInput}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          value={value}
          maxLength={String(max).length + 2}
          placeholder="0"
          aria-describedby={hint ? `${id}-hint` : undefined}
          onChange={(event) => onChange(event.target.value)}
        />
        {unit && <span className={c.unitAfter}>{unit}</span>}
      </div>
      {hint && (
        <span id={`${id}-hint`} className={c.fieldHint}>
          {hint}
        </span>
      )}
    </div>
  );
}

/**
 * One deeper look, folded until asked for: a ridiculous name, a plain one,
 * and what's inside in one line, so the fold itself already says something.
 */
export function Fold({ title, plain, summary, children, initiallyOpen = false }: { title: string; plain: string; summary?: ReactNode; children: ReactNode; initiallyOpen?: boolean }) {
  const id = useId();
  const [open, setOpen] = useState(initiallyOpen);
  return (
    <section className={c.fold} data-open={open || undefined}>
      <h3 className={c.foldHead}>
        <button type="button" className={c.foldButton} aria-expanded={open} aria-controls={`${id}-body`} onClick={() => setOpen((o) => !o)}>
          <span className={c.foldMark} aria-hidden="true">
            {open ? "−" : "+"}
          </span>
          <span className={c.foldTitle}>
            {title}
            <span className="visually-hidden">: </span>
          </span>
          <span className={c.foldPlain}>{plain}</span>
          {summary && !open && (
            <span className={c.foldSummary}>
              <span className="visually-hidden">. </span>
              {summary}
            </span>
          )}
        </button>
      </h3>
      <div id={`${id}-body`} className={c.foldBody} hidden={!open}>
        {open && children}
      </div>
    </section>
  );
}

/** A small "adjust" link that unfolds a few fields in place. */
export function Adjust({ label, children, open, onToggle }: { label: string; children: ReactNode; open: boolean; onToggle: () => void }) {
  const id = useId();
  return (
    <div className={c.adjust}>
      <button type="button" className={c.textButton} aria-expanded={open} aria-controls={id} onClick={onToggle}>
        {open ? "− " : "+ "}
        {label}
      </button>
      <div id={id} className={c.adjustBody} hidden={!open}>
        {open && children}
      </div>
    </div>
  );
}

/** A receipt line: words, dotted leader, amount. */
export function Line({ label, value, tone, swatch, strong = false, note }: { label: ReactNode; value: ReactNode; tone?: "minus" | "plus" | "dim"; swatch?: string; strong?: boolean; note?: ReactNode }) {
  return (
    <div className={c.line} data-tone={tone} data-strong={strong || undefined}>
      <dt>
        {swatch && <span className={c.swatch} data-part={swatch} aria-hidden="true" />}
        {label}
        {note && <span className={c.lineNote}> {note}</span>}
      </dt>
      <dd>{value}</dd>
    </div>
  );
}
