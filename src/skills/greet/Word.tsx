import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { useLayoutEffectInBrowser, useMedia } from "../hooks";
import w from "./workshop.module.css";

/**
 * One word of the sentence that describes the greeting ("birthday", "witty",
 * "English"), which is also the control that changes it. Opening it floats
 * the alternatives beside it; moving through them previews each one on the
 * greeting itself, live, and Escape or clicking away puts things back.
 */

export interface WordOption<T extends string> {
  id: T;
  label: string;
  /** Drawn after the label: a few characters standing for it. */
  motif?: string;
  style?: CSSProperties;
  /** Set on the option, for styling it in its own character. */
  data?: string;
}

export function Word<T extends string>({
  value,
  shown,
  options,
  label,
  onPreview,
  onChoose,
  columns: wide = 1,
  narrow = wide,
  suffix,
}: {
  value: T;
  shown: ReactNode;
  options: WordOption<T>[];
  label: string;
  onPreview?: (id: T | null) => void;
  onChoose: (id: T) => void;
  columns?: number;
  /** Columns on a phone, when its options are too long to stand side by side there. */
  narrow?: number;
  suffix?: ReactNode;
}) {
  const id = useId();
  const columns = useMedia("(max-width: 32rem)") ? narrow : wide;
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [shift, setShift] = useState(0);

  const close = (restore: boolean) => {
    setOpen(false);
    // the next opening is measured where the menu naturally falls, not where it was last pushed to
    setShift(0);
    onPreview?.(null);
    if (restore) button.current?.focus();
  };

  const show = (index: number) => {
    setActive(index);
    onPreview?.(options[index].id);
  };

  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      if (!list.current?.contains(e.target as Node) && !button.current?.contains(e.target as Node)) close(false);
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- close is stable enough for this listener's life
  }, [open]);

  // keep the menu on screen
  useLayoutEffectInBrowser(() => {
    if (!open || !list.current) return;
    setShift(0);
    const r = list.current.getBoundingClientRect();
    // not innerWidth: Android widens that to fit whatever runs off the side, which is this menu
    const over = r.right - (document.documentElement.clientWidth - 12);
    if (r.left < 12) setShift(12 - r.left);
    else if (over > 0) setShift(-Math.min(over, r.left - 12));
    list.current.focus({ preventScroll: true });
  }, [open]);

  useLayoutEffectInBrowser(() => {
    if (!open || !list.current) return;
    const menu = list.current;
    const option = menu.children[active] as HTMLElement;
    if (option.offsetTop < menu.scrollTop) menu.scrollTop = option.offsetTop;
    else if (option.offsetTop + option.offsetHeight > menu.scrollTop + menu.clientHeight) {
      menu.scrollTop = option.offsetTop + option.offsetHeight - menu.clientHeight;
    }
  }, [open, active]);

  const choose = (index: number) => {
    onChoose(options[index].id);
    close(true);
  };

  const onKey = (e: React.KeyboardEvent) => {
    // Alt+Arrow and Cmd+Arrow are the browser's own; only Cmd+Enter (the host's "do it") is let through
    if ((e.altKey || e.metaKey || e.ctrlKey) && e.key !== "Enter") return;
    const n = options.length;
    const move = (to: number) => {
      e.preventDefault();
      show(((to % n) + n) % n);
    };
    if (e.key === "ArrowDown") move(active + columns);
    else if (e.key === "ArrowUp") move(active - columns);
    else if (e.key === "ArrowRight") move(active + 1);
    else if (e.key === "ArrowLeft") move(active - 1);
    else if (e.key === "Home") move(0);
    else if (e.key === "End") move(n - 1);
    else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      choose(active);
    } else if (e.key === "Escape" || e.key === "Tab") {
      if (e.key === "Escape") e.preventDefault();
      close(e.key === "Escape");
    } else if (/^\w$/.test(e.key) && !e.metaKey && !e.ctrlKey && !e.altKey) {
      const from = (active + 1) % n;
      const order = [...options.slice(from), ...options.slice(0, from)];
      const hit = order.find((o) => o.label.toLowerCase().replace(/^(a|an|my)\s/, "").startsWith(e.key.toLowerCase()));
      if (hit) move(options.indexOf(hit));
    }
  };

  return (
    <span className={w.word}>
      <button
        ref={button}
        type="button"
        className={w.wordButton}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`${label}: ${typeof shown === "string" ? shown : value}`}
        onClick={() => {
          if (open) return close(true);
          const at = Math.max(0, options.findIndex((o) => o.id === value));
          setActive(at);
          setOpen(true);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" && !open) {
            e.preventDefault();
            setActive(Math.max(0, options.findIndex((o) => o.id === value)));
            setOpen(true);
          }
        }}
      >
        {shown}
      </button>
      {suffix}
      {open && (
        <div
          ref={list}
          className={w.menu}
          role="listbox"
          tabIndex={-1}
          aria-label={label}
          aria-activedescendant={`${id}-${active}`}
          onKeyDown={onKey}
          onPointerLeave={() => onPreview?.(null)}
          style={{ "--cols": columns, translate: `${shift}px 0` } as CSSProperties}
        >
          {options.map((option, index) => (
            <div
              key={option.id}
              id={`${id}-${index}`}
              role="option"
              aria-selected={option.id === value}
              data-active={index === active || undefined}
              data-kind={option.data}
              className={w.option}
              style={option.style}
              onPointerEnter={() => show(index)}
              onClick={() => choose(index)}
            >
              <span className={w.optionLabel}>{option.label}</span>
              {option.motif && (
                <span className={w.motif} aria-hidden="true">
                  {option.motif}
                </span>
              )}
            </div>
          ))}
        </div>
      )}
    </span>
  );
}
