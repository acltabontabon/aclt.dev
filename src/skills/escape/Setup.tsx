import { useId, useRef, type KeyboardEvent, type ReactNode } from "react";
import s from "./escape.module.css";

/**
 * Everything the plan was made with, as one row of labelled controls:
 * "planning · the next 12 months", "calendar · Mon–Fri · Philippine
 * holidays", "leave · 15 vacation · 10 sick", "more". Each is a button with a
 * chevron that opens its own panel right under the row, one at a time, and
 * Escape folds it back. A new visitor never has to touch any of it: the plan
 * is already made, and the row says what it was made with.
 */

export interface SetupItem {
  id: string;
  /** What the control is about, set small above it: "calendar", "leave". */
  kicker?: string;
  /** What is in use, as words. */
  label: ReactNode;
  /** For a screen reader: what the word opens ("leave credits: 5 vacation"). */
  name: string;
  panel: ReactNode;
  /** Set apart from the facts: the last, quieter word. */
  quiet?: boolean;
}

export function SetupLine({ items, open, onOpen }: { items: SetupItem[]; open: string | null; onOpen: (id: string | null) => void }) {
  const id = useId();
  const buttons = useRef(new Map<string, HTMLButtonElement | null>());
  const current = items.find((item) => item.id === open);
  const close = (event: KeyboardEvent) => {
    if (event.key !== "Escape" || !current) return;
    event.stopPropagation();
    onOpen(null);
    buttons.current.get(current.id)?.focus();
  };
  return (
    <div className={s.config} onKeyDown={close}>
      <p className={s.configLine}>
        {items.map((item) => (
          <span key={item.id} className={s.configItem} data-quiet={item.quiet || undefined}>
            {item.kicker && (
              <span className={s.configKicker} aria-hidden="true">
                {item.kicker}
              </span>
            )}
            <button
              ref={(el) => {
                buttons.current.set(item.id, el);
              }}
              type="button"
              className={s.configWord}
              data-quiet={item.quiet || undefined}
              aria-expanded={open === item.id}
              aria-controls={open === item.id ? `${id}-${item.id}` : undefined}
              aria-label={item.name}
              onClick={() => onOpen(open === item.id ? null : item.id)}
            >
              <span className={s.configValue}>{item.label}</span>
              <span className={s.chevron} aria-hidden="true">
                ⌄
              </span>
            </button>
          </span>
        ))}
      </p>
      {current && (
        <div id={`${id}-${current.id}`} className={s.configPanel} role="region" aria-label={current.name}>
          {current.panel}
          <button type="button" className={s.configDone} onClick={() => onOpen(null)}>
            done
          </button>
        </div>
      )}
    </div>
  );
}

/** A small, quiet row of choices inside a panel: one pressed at a time. */
export function Choices<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { id: T; label: string }[]; onChange: (id: T) => void }) {
  return (
    <p className={s.choices} role="group" aria-label={label}>
      <span className={s.settingLabel}>{label}</span>
      {options.map((o) => (
        <button key={o.id} type="button" className={s.rangeChoice} aria-pressed={o.id === value} onClick={() => onChange(o.id)}>
          {o.label}
        </button>
      ))}
    </p>
  );
}
