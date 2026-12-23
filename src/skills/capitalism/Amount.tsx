import { useId, useRef, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { useLayoutEffectInBrowser } from "../hooks";
import { MAX_AMOUNT_LENGTH, parseAmount, r2, tidyTyping } from "./money";
import c from "./capitalism.module.css";

/**
 * An amount typed straight into the composition: the numerals are the
 * field, as wide as what's in them, with separators put in as you type and
 * the caret kept where it was. Arrow keys nudge it (Shift for ten times as
 * much, Alt for a tenth), the way an instrument's dial would.
 *
 * `size` is how loud it is: the salary is set large; amounts inside a
 * sentence are set at the sentence's size, underlined.
 */

/** How many characters that matter (digits, the point, a k or m) come before `at`. */
function significantBefore(text: string, at: number): number {
  let n = 0;
  for (let i = 0; i < at && i < text.length; i++) if (/[\d.km]/i.test(text[i])) n++;
  return n;
}

function positionAfter(text: string, n: number): number {
  if (n <= 0) return 0;
  let seen = 0;
  for (let i = 0; i < text.length; i++) if (/[\d.km]/i.test(text[i]) && ++seen === n) return i + 1;
  return text.length;
}

const whole = new Intl.NumberFormat("en-PH", { maximumFractionDigits: 2 });

export function Amount({
  value,
  onChange,
  label,
  placeholder = "0",
  size = "inline",
  step = 1000,
  autoFocus = false,
  describedBy,
  prefix = true,
  parse = parseAmount,
}: {
  value: string;
  onChange: (value: string) => void;
  /** Read aloud; not shown. */
  label: string;
  /** Words ("your pay") rather than an example amount: at this size a number reads as an answer already given. */
  placeholder?: string;
  size?: "hero" | "large" | "inline";
  step?: number;
  autoFocus?: boolean;
  describedBy?: string;
  /** The currency sign before the numerals: ₱ by default, another sign, or none. */
  prefix?: boolean | string;
  parse?: (text: string) => ReturnType<typeof parseAmount>;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const caret = useRef<number | null>(null);
  const parsed = parse(value);
  const invalid = parsed.kind === "invalid";

  useLayoutEffectInBrowser(() => {
    const el = input.current;
    if (el && caret.current !== null && document.activeElement === el) {
      const at = positionAfter(el.value, caret.current);
      el.setSelectionRange(at, at);
    }
    caret.current = null;
  }, [value]);

  const write = (raw: string, at: number | null) => {
    // Only regroup existing separators as digits move. A newly entered
    // decimal comma or a foreign currency must reach the validator intact.
    const separators = (s: string) => s.replace(/[^, ']/g, "");
    const regroup = !invalid && separators(raw) === separators(value) && /^[\d,.km]*$/i.test(raw);
    const tidy = regroup || parse(raw).kind === "ok" ? tidyTyping(raw) : raw;
    // text the tidying leaves alone (or can't read) is already where the browser put the caret
    const n = at === null || tidy === raw ? null : significantBefore(raw, at);
    caret.current = n;
    onChange(tidy);
    if (n !== null && tidy === value) {
      // nothing changes, so no render follows: deleting a separator puts the old text back and sends the caret to the end. Put it back where it was.
      const el = input.current;
      queueMicrotask(() => {
        if (el && document.activeElement === el) {
          const to = positionAfter(el.value, n);
          el.setSelectionRange(to, to);
        }
        caret.current = null;
      });
    }
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
    e.preventDefault();
    const by = e.shiftKey ? step * 10 : e.altKey ? step / 10 : step;
    const current = parsed.kind === "ok" ? parsed.value : 0;
    const next = Math.max(0, r2((e.key === "ArrowUp" ? Math.floor(current / by + 1e-9) + 1 : Math.ceil(current / by - 1e-9) - 1) * by));
    caret.current = null;
    onChange(next === 0 ? "" : whole.format(next));
  };

  const shown = value || placeholder;
  return (
    <span className={c.amount} data-size={size} data-empty={value ? undefined : true} data-invalid={invalid || undefined}>
      {prefix && (
        <span className={c.amountSign} aria-hidden="true">
          {prefix === true ? "₱" : prefix}
        </span>
      )}
      <input
        ref={input}
        id={id}
        className={c.amountInput}
        style={{ "--n": Math.max(1, shown.length) } as CSSProperties}
        type="text"
        inputMode="decimal"
        enterKeyHint="done"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        // amounts never go to a password manager or a form-filler
        data-1p-ignore=""
        data-lpignore="true"
        aria-label={label}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        placeholder={placeholder}
        value={value}
        onPaste={(event) => {
          const raw = event.clipboardData.getData("text").trim();
          const el = event.currentTarget;
          if (!raw) return;
          const start = el.selectionStart ?? 0;
          const end = el.selectionEnd ?? value.length;
          // Let a partial paste of digits behave as typing, including automatic regrouping.
          if ((start || end !== value.length) && /^\d+$/.test(raw) && raw.length + value.length - (end - start) <= MAX_AMOUNT_LENGTH) return;
          event.preventDefault();
          const next = value.slice(0, start) + raw + value.slice(end);
          if (next.length > MAX_AMOUNT_LENGTH) {
            onChange(next.slice(0, MAX_AMOUNT_LENGTH - 1) + "…");
            return;
          }
          const pasted = parse(next);
          onChange(pasted.kind === "ok" ? whole.format(pasted.value) : next);
        }}
        maxLength={MAX_AMOUNT_LENGTH}
        autoFocus={autoFocus}
        onChange={(e) => write(e.target.value, e.target.selectionStart)}
        onKeyDown={onKeyDown}
      />
    </span>
  );
}

/** The reason an amount doesn't read, in plain words, where a screen reader hears it. */
export function AmountError({ value, id }: { value: string; id?: string }): ReactNode {
  const parsed = parseAmount(value);
  return (
    <span id={id} className={c.amountError} aria-live="polite">
      {parsed.kind === "invalid" ? parsed.reason : ""}
    </span>
  );
}
