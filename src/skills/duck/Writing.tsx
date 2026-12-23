import { forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { KINDS, PROMPT, type Kind } from "./prompts";
import { cycleKind, inlineCode, MAX_TEXT, piecesOf, type Entry } from "./thinking";
import s from "./duck.module.css";

/**
 * The notebook's parts: a writing surface that grows with what's in it, a
 * written note set as prose and code, and the label in its margin.
 */

/** Layout effects in the browser; nothing to measure while prerendering. */
const useMeasure = typeof window === "undefined" ? useEffect : useLayoutEffect;

export interface SurfaceHandle {
  focus: () => void;
  el: () => HTMLTextAreaElement | null;
}

/** A borderless textarea that is always exactly as tall as its text. */
export const Surface = forwardRef<
  SurfaceHandle,
  {
    id: string;
    value: string;
    onChange: (value: string) => void;
    onSubmit: () => void;
    onEscape?: () => void;
    onFocus?: () => void;
    onBlur?: () => void;
    placeholder?: string;
    describedBy?: string;
    label?: string;
    rows?: number;
    className?: string;
  }
>(function Surface({ id, value, onChange, onSubmit, onEscape, onFocus, onBlur, placeholder, describedBy, label, rows = 2, className }, ref) {
  const area = useRef<HTMLTextAreaElement>(null);
  /** How much of a paste didn't fit. */
  const [over, setOver] = useState(0);
  useImperativeHandle(ref, () => ({ focus: () => area.current?.focus({ preventScroll: true }), el: () => area.current }), []);

  useMeasure(() => {
    const el = area.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      onSubmit();
    } else if (event.key === "Escape" && onEscape) {
      event.preventDefault();
      onEscape();
    }
  };

  return (
    <>
      <textarea
        ref={area}
        id={id}
        className={`${s.surface} ${className ?? ""}`}
        value={value}
        rows={rows}
        placeholder={placeholder}
        aria-label={label}
        aria-describedby={describedBy}
        spellCheck={false}
        autoComplete="off"
        onChange={(event) => {
          setOver(Math.max(0, event.target.value.length - MAX_TEXT));
          onChange(event.target.value.slice(0, MAX_TEXT));
        }}
        onKeyDown={onKeyDown}
        onFocus={onFocus}
        onBlur={onBlur}
      />
      {over > 0 && value && (
        <p className={s.over} role="status">
          One note holds {MAX_TEXT.toLocaleString("en-US")} characters. The last {over.toLocaleString("en-US")} didn't fit.
        </p>
      )}
    </>
  );
});

/** A note's text: paragraphs as written, code set as code. */
export function Written({ text }: { text: string }) {
  return (
    <>
      {piecesOf(text).map((piece, i) =>
        piece.type === "code" ? (
          <pre key={i} className={s.code} data-lang={piece.lang}>
            <code>{piece.text}</code>
          </pre>
        ) : (
          <p key={i} className={s.para}>
            {inlineCode(piece.text).map((part, j) => (part.code ? <code key={j}>{part.text}</code> : part.text))}
          </p>
        ),
      )}
    </>
  );
}

const LABEL: Record<Kind, string> = Object.fromEntries(KINDS.map((k) => [k.id, k.label])) as Record<Kind, string>;

/** One thing written: its label in the margin, the question it answered, the text, editable in place. */
export function Note({
  entry,
  lit,
  onHover,
  onEdit,
  onKind,
  children,
}: {
  entry: Entry;
  lit: boolean;
  onHover: (id: number | null) => void;
  onEdit: (text: string) => void;
  onKind: (kind: Kind) => void;
  children?: ReactNode;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(entry.text);
  const surface = useRef<SurfaceHandle>(null);
  const written = useRef<HTMLDivElement>(null);
  // finishing from the keyboard puts focus back on the note, which is a new element by then
  const back = useRef(false);
  // set once the edit is finished (saved or put back): the field leaving the page can still blur it,
  // and that blur mustn't save what Escape just put back, or save a second time
  const finished = useRef(false);

  useEffect(() => {
    if (editing) surface.current?.focus();
    else if (back.current) {
      back.current = false;
      written.current?.focus();
    }
  }, [editing]);

  const open = () => {
    // selecting text to copy it is not asking to edit it
    if (window.getSelection()?.toString()) return;
    setDraft(entry.text);
    finished.current = false;
    setEditing(true);
  };
  const save = () => {
    if (finished.current) return;
    finished.current = true;
    setEditing(false);
    if (draft !== entry.text) onEdit(draft);
  };
  const next = cycleKind(entry.kind);

  return (
    <article
      id={`duck-note-${entry.id}`}
      className={s.note}
      data-kind={entry.kind}
      data-lit={lit || undefined}
      onPointerEnter={() => onHover(entry.id)}
      onPointerLeave={() => onHover(null)}
      onFocus={() => onHover(entry.id)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node)) onHover(null);
      }}
    >
      <button type="button" className={s.kind} onClick={() => onKind(next)} aria-label={`Labelled “${LABEL[entry.kind]}”. Change to “${LABEL[next]}”`}>
        <span key={entry.kind} className={s.kindWord}>
          {LABEL[entry.kind]}
        </span>
      </button>
      <div className={s.noteBody}>
        {entry.prompt && <p className={s.answered}>{PROMPT[entry.prompt]?.text}</p>}
        {editing ? (
          <Surface
            ref={surface}
            id={`duck-edit-${entry.id}`}
            value={draft}
            onChange={setDraft}
            onSubmit={() => {
              back.current = true;
              save();
            }}
            onEscape={() => {
              back.current = true;
              finished.current = true;
              setEditing(false);
            }}
            onBlur={save}
            label="Edit this note. Empty it to remove it."
            rows={1}
            className={s.editing}
          />
        ) : (
          <div
            ref={written}
            className={s.written}
            role="button"
            tabIndex={0}
            title="Edit"
            onClick={open}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                open();
              }
            }}
          >
            <Written text={entry.text} />
          </div>
        )}
        {children}
      </div>
    </article>
  );
}
