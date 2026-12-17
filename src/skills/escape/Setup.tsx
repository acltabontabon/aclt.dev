import { useId, useRef, type KeyboardEvent, type ReactNode } from "react";
import s from "./escape.module.css";

/** Current plan settings. Only one panel opens at a time, below the controls. */
export interface SetupItem {
  id: string;
  /** What the control is about, set small above it: "calendar", "leave". */
  kicker?: string;
  /** What is in use, as words. */
  label: ReactNode;
  /** For a screen reader: what the word opens ("leave credits: 5 vacation"). */
  name: string;
  panel: ReactNode;
}

export function SetupLine({ items, open, onOpen }: { items: SetupItem[]; open: string | null; onOpen: (id: string | null) => void }) {
  const id = useId();
  const buttons = useRef(new Map<string, HTMLButtonElement | null>());
  const current = items.find((item) => item.id === open);
  const close = (event?: KeyboardEvent) => {
    if (!current || (event && event.key !== "Escape")) return;
    event?.stopPropagation();
    onOpen(null);
    buttons.current.get(current.id)?.focus();
  };
  return (
    <div className={s.config} onKeyDown={close}>
      <p className={s.configLine}>
        {items.map((item) => (
          <span key={item.id} className={s.configItem}>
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
        <div key={current.id} id={`${id}-${current.id}`} className={s.configPanel} role="region" aria-label={current.name}>
          {current.panel}
          <button type="button" className={s.configDone} onClick={() => close()}>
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
