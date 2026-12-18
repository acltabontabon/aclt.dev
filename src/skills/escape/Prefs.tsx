import { useEffect, useId, useRef, type KeyboardEvent, type ReactNode } from "react";
import n from "./now.module.css";

/**
 * Leave & preferences: everything the answer is made with, behind one
 * control. A short list of what is set (leave, goal, work week, weather,
 * paydays, occasions), each line saying its current value; one opens at a
 * time, beneath its own line. Nothing here is needed to get an answer.
 */

export interface PrefItem {
  id: string;
  name: string;
  /** What is in use, as a few words. */
  value: ReactNode;
  panel: ReactNode;
}

export function Prefs({ items, open, onOpen, onClose }: { items: PrefItem[]; open: string | null; onOpen: (id: string | null) => void; onClose: () => void }) {
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const heads = useRef(new Map<string, HTMLButtonElement | null>());
  useEffect(() => {
    // opened from somewhere else on the page ("Mon–Fri week: change"): bring its line into view
    if (open) heads.current.get(open)?.scrollIntoView?.({ block: "nearest" });
  }, [open]);
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== "Escape") return;
    event.stopPropagation();
    if (open) {
      onOpen(null);
      heads.current.get(open)?.focus({ preventScroll: true });
    } else onClose();
  };
  return (
    <div ref={root} className={n.prefs} role="region" aria-label="Leave and preferences" onKeyDown={onKeyDown}>
      {items.map((item) => {
        const on = open === item.id;
        return (
          <div key={item.id} className={n.pref} data-open={on || undefined}>
            <button
              ref={(el) => {
                heads.current.set(item.id, el);
              }}
              type="button"
              className={n.prefHead}
              aria-expanded={on}
              aria-controls={on ? `${id}-${item.id}` : undefined}
              onClick={() => onOpen(on ? null : item.id)}
            >
              <span className={n.prefName}>{item.name}</span>
              <span className={n.prefValue}>{item.value}</span>
              <span className={n.chev} aria-hidden="true">
                {on ? "▴" : "▾"}
              </span>
            </button>
            {on && (
              <div id={`${id}-${item.id}`} className={n.prefPanel}>
                {item.panel}
              </div>
            )}
          </div>
        );
      })}
      <button type="button" className={n.link} onClick={onClose}>
        close
      </button>
    </div>
  );
}
