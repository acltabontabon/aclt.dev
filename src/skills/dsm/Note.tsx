import { useEffect, useRef, useState, type ReactNode } from "react";
import { shortDate } from "../lib/days";
import { Word, type WordOption } from "../greet/Word";
import { choices, marks, segments, type Entry, type Line, type State } from "./journal";
import { happened, said } from "./words";
import s from "./journal.module.css";

export function Words({ text, query, onTicket }: { text: string; query?: string; onTicket?: (ticket: string) => void }) {
  return <>{segments(text, query).map((part, i) =>
    part.kind === "ticket" ? onTicket
      ? <button key={i} type="button" className={s.ticket} onClick={() => onTicket(part.text)} title={`Find ${part.text}`}>{part.text}</button>
      : <span key={i} className={s.ticket}>{part.text}</span>
    : part.kind === "match" ? <mark key={i}>{part.text}</mark>
    : part.text)}</>;
}

/** The state glyph, which is also where the state is changed. */
export function StateMark({ state, onChoose, onPreview }: {
  state: State;
  onChoose: (state: State) => void;
  onPreview?: (state: State | null) => void;
}) {
  const options: WordOption<State>[] = choices(state).map(id => ({ id, label: said[id], motif: marks[id] }));
  return <span className={s.mark}>
    <Word value={state} label={`${said[state]}. Change it`} shown={<span aria-hidden="true">{marks[state]}</span>}
      options={options} onChoose={next => { if (next !== state) onChoose(next); }} onPreview={onPreview} />
  </span>;
}

export function Note({ line, today, hot, fresh, onHot, onState, onPreview, onEdit, onDelete, query, onTicket }: {
  line: Line;
  today: number;
  hot?: boolean;
  fresh?: boolean;
  onHot?: (id: string | null) => void;
  onState: (entry: Entry, state: State) => void;
  onPreview?: (id: string, state: State | null) => void;
  onEdit: (entry: Entry, text: string) => Promise<boolean>;
  onDelete: (entry: Entry) => void;
  query?: string;
  onTicket?: (ticket: string) => void;
}) {
  const { entry, moment, state, text, since, then, later } = line;
  const [editing, setEditing] = useState(false);
  // leaving the rewrite (saved, cancelled, Escape) puts the cursor back on "edit", not on the page itself
  const editButton = useRef<HTMLButtonElement>(null);
  const returning = useRef(false);
  useEffect(() => {
    if (editing || !returning.current) return;
    returning.current = false;
    editButton.current?.focus({ preventScroll: true });
  }, [editing]);
  const done = () => {
    returning.current = true;
    setEditing(false);
  };
  // touch has no hover: a tap on the words shows what can be done to them
  const [open, setOpen] = useState(false);
  const notes: ReactNode[] = [];
  if (since !== undefined) notes.push(<span key="since">from {shortDate(since)}</span>);
  if (then) notes.push(<span key="then">{happened[then.state]} {then.time}</span>);
  if (later) notes.push(<span key="later">→ {happened[later.state]} {later.day === today ? "today" : shortDate(later.day)}</span>);
  const quick = state === "next" ? "done" : state === "blocked" ? "resolved" : null;
  return (
    <li className={s.note} data-state={state} data-hot={hot || undefined} data-fresh={fresh || undefined} data-open={open || undefined}
      onPointerEnter={() => onHot?.(entry.id)} onPointerLeave={() => onHot?.(null)}
      onFocus={() => onHot?.(entry.id)} onBlur={() => onHot?.(null)}>
      <time className={s.time} dateTime={moment.time}>{moment.time}</time>
      <StateMark state={state} onChoose={next => onState(entry, next)} onPreview={p => onPreview?.(entry.id, p)} />
      <div className={s.body} onClick={e => {
        if (editing || (e.target as HTMLElement).closest("button, a, textarea")) return;
        if (window.matchMedia("(hover: none)").matches) setOpen(!open);
      }}>
        {editing
          ? <Rewrite text={text} onDone={done} onSave={value => onEdit(entry, value)} onDelete={() => onDelete(entry)} />
          : <p className={s.text}><Words text={text} query={query} onTicket={onTicket} /></p>}
        {notes.length > 0 && !editing && <p className={s.meta}>{notes}</p>}
      </div>
      {!editing && <span className={s.acts}>
        {quick && <button type="button" onClick={() => onState(entry, quick)}>{quick}</button>}
        <button ref={editButton} type="button" onClick={() => setEditing(true)} aria-label={`Edit “${text.slice(0, 40)}”`}>edit</button>
      </span>}
    </li>
  );
}

/** Rewording an entry where it stands. Deleting it is here too, behind one more question. */
function Rewrite({ text, onSave, onDone, onDelete }: {
  text: string;
  onSave: (text: string) => Promise<boolean>;
  onDone: () => void;
  onDelete: () => void;
}) {
  const [value, setValue] = useState(text);
  const [deleting, setDeleting] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const el = field.current!;
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
  }, []);
  const apply = async () => {
    if (!value.trim()) return;
    if (value.trim() === text || await onSave(value)) onDone();
  };
  return <div className={s.rewrite}>
    <Grow>
      <textarea ref={field} rows={1} value={value} aria-label="Edit entry" spellCheck={false} autoComplete="off"
        onChange={e => setValue(e.target.value)}
        onKeyDown={e => {
          if (e.nativeEvent.isComposing || e.keyCode === 229) return;
          if (e.key === "Escape") { e.preventDefault(); onDone(); }
          if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void apply(); }
        }} />
      <span aria-hidden="true">{value + " "}</span>
    </Grow>
    <p className={s.tools}>
      {deleting ? <>
        <span>Delete it, with its whole history?</span>
        <button type="button" className={s.danger} onClick={onDelete}>delete</button>
        <button type="button" onClick={() => setDeleting(false)}>keep it</button>
      </> : <>
        <button type="button" className={s.primary} disabled={!value.trim()} onClick={apply}>save <kbd>↵</kbd></button>
        <button type="button" onClick={onDone}>cancel <kbd>esc</kbd></button>
        <button type="button" className={s.quietDanger} onClick={() => setDeleting(true)}>delete…</button>
      </>}
    </p>
  </div>;
}

/** A textarea that grows with what's in it: the span beside it is an invisible copy that sets the height. */
export function Grow({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={`${s.grow} ${className ?? ""}`}>{children}</div>;
}
