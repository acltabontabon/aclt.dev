import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import w from "./workshop.module.css";

/**
 * Text that is edited where it stands. At rest it is the greeting's own
 * typography; a click (or Enter) turns it into a field in the same type, and
 * leaving the field keeps the change. Escape puts back what was there.
 */
export function Editable({
  value,
  onChange,
  label,
  placeholder,
  multiline = false,
  max,
  className,
  children,
  as: Tag = "div",
}: {
  value: string;
  onChange: (value: string) => void;
  label: string;
  placeholder?: string;
  multiline?: boolean;
  max: number;
  className?: string;
  /** How the text looks at rest, if not just the text. */
  children?: ReactNode;
  as?: "div" | "h2" | "p";
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const field = useRef<HTMLTextAreaElement>(null);
  const before = useRef(value);
  const rest = useRef<HTMLElement | null>(null);
  // leaving the field from the keyboard puts focus back on the text, which is a new element by then
  const back = useRef(false);

  useEffect(() => {
    if (!editing) setDraft(value);
  }, [value, editing]);

  useLayoutEffect(() => {
    const el = field.current;
    if (!el) return;
    el.style.height = "0px";
    el.style.height = `${el.scrollHeight}px`;
  }, [draft, editing]);

  useEffect(() => {
    if (!editing) {
      if (back.current) {
        back.current = false;
        rest.current?.focus();
      }
      return;
    }
    if (!field.current) return;
    const el = field.current;
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
  }, [editing]);

  const begin = () => {
    before.current = value;
    setDraft(value);
    setEditing(true);
  };

  if (editing) {
    return (
      <Tag className={`${className ?? ""} ${w.editing}`}>
        <textarea
          ref={field}
          className={w.field}
          value={draft}
          rows={1}
          maxLength={max}
          aria-label={label}
          placeholder={placeholder}
          spellCheck={false}
          autoComplete="off"
          onChange={(e) => {
            const next = multiline ? e.target.value : e.target.value.replace(/\n/g, " ");
            setDraft(next);
            onChange(next);
          }}
          onBlur={() => setEditing(false)}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.preventDefault();
              onChange(before.current);
              back.current = true;
              setEditing(false);
            } else if (e.key === "Enter" && !e.nativeEvent.isComposing && (!multiline || e.metaKey || e.ctrlKey)) {
              e.preventDefault();
              back.current = true;
              setEditing(false);
            }
          }}
        />
      </Tag>
    );
  }

  return (
    <Tag
      ref={(el: HTMLElement | null) => {
        rest.current = el;
      }}
      className={`${className ?? ""} ${w.editable}`}
      role="button"
      tabIndex={0}
      aria-label={`${label}: ${value || placeholder || ""}. Press Enter to edit.`}
      data-empty={value ? undefined : true}
      onClick={begin}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          begin();
        }
      }}
    >
      {value ? (children ?? value) : <span className={w.placeholder}>{placeholder}</span>}
    </Tag>
  );
}
