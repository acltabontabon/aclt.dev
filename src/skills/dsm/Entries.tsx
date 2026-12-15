import { useState } from "react";
import { shortDate } from "../lib/days";
import { byDay, current, kinds, labels, move, type Entry, type Row, type State } from "./journal";
import type { Change } from "./store";
import s from "./journal.module.css";

export interface Actions {
  save: (change: Change) => Promise<boolean>;
  reuse: (text: string) => void;
}
const marks = { done: "✓", next: "○", blocked: "!", resolved: "✓", dismissed: "–" };

function Line({ row, today, history, actions, dated }: {
  row: Row; today: number; history: boolean; actions: Actions; dated: boolean;
}) {
  const { entry, moment, index } = row;
  const { text, state, time, day } = moment;
  const [open, setOpen] = useState(false);
  const [deleting, setDeleting] = useState<Entry>();
  const [edit, setEdit] = useState<{ before: Entry; text: string; state: State }>();
  const active = current(entry) === moment;
  const change = (next: State) => actions.save({ before: entry, after: move(entry, next) });
  const apply = async () => {
    if (!edit?.text.trim()) return;
    const { before } = edit;
    const history = before.history.map((m, i) => i === index ? { ...m, text: edit.text.trim(), state: edit.state } : m);
    if (await actions.save({ before, after: { ...before, history } })) setEdit(undefined);
  };

  return (
    <li className={s.row} data-kind={state}>
      <span className={s.mark} aria-hidden="true">{marks[state]}</span>
      <span className={s.stamp}>{dated || day === today ? time : shortDate(day)}
        {history && <span> · {labels[state]}</span>}
      </span>
      <span className={s.text}>{text}</span>
      {!edit && <div className={s.actions}>
        {active && state === "next" && <>
          {day !== today && <button onClick={() => change("next")}>Continue</button>}
          <button className={s.primary} onClick={() => change("done")}>Done</button>
        </>}
        {active && state === "blocked" && <button className={s.primary} onClick={() => change("resolved")}>Resolve</button>}
        <button aria-label="Entry options" aria-expanded={open} onClick={() => {
          setOpen(!open);
          setDeleting(undefined);
        }}>•••</button>
      </div>}
      {open && !edit && <div className={s.more}>
        {deleting ? <>
          <span>Delete this entry and its entire history?</span>
          <button onClick={() => setDeleting(undefined)}>Cancel</button>
          <button className={s.danger} onClick={() => actions.save({ before: deleting, after: null })}>Confirm delete</button>
        </> : <>
          <button onClick={() => { setEdit({ before: entry, text, state }); setOpen(false); }}>Edit</button>
          <button onClick={() => actions.reuse(text)}>Reuse</button>
          {active && state === "next" && <button onClick={() => change("blocked")}>Mark blocked</button>}
          {active && state === "blocked" && <button onClick={() => change("next")}>Move to Next</button>}
          {active && (state === "next" || state === "blocked") && <button onClick={() => change("dismissed")}>Dismiss</button>}
          {active && state === "resolved" && <button onClick={() => change("blocked")}>Reopen</button>}
          {active && state === "dismissed" && <button onClick={() => change(entry.history[index - 1].state)}>Bring back</button>}
          <button className={s.danger} onClick={() => setDeleting(entry)}>Delete</button>
        </>}
      </div>}
      {edit && <div className={s.more}>
        <textarea autoFocus rows={3} aria-label="Edit entry" value={edit.text} spellCheck={false} autoComplete="off"
          onChange={e => setEdit({ ...edit, text: e.target.value })}
          onKeyDown={e => {
            if (e.nativeEvent.isComposing) return;
            if (e.key === "Escape") setEdit(undefined);
            if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void apply(); }
          }} />
        {entry.history.length === 1 && <select aria-label="Entry type" value={edit.state}
          onChange={e => setEdit({ ...edit, state: e.target.value as State })}>
          {kinds.map(kind => <option key={kind} value={kind}>{labels[kind]}</option>)}
        </select>}
        <button className={s.primary} disabled={!edit.text.trim()} onClick={apply}>Save edit</button>
        <button onClick={() => setEdit(undefined)}>Cancel</button>
      </div>}
    </li>
  );
}

export default function Entries({ title, rows, today, actions, history = false, empty }: {
  title?: string; rows: Row[]; today: number; actions: Actions; history?: boolean; empty?: string;
}) {
  if (!rows.length && !empty) return null;
  const groups = title ? [[title, rows] as const] : Array.from(byDay(rows), ([day, items]) => [shortDate(day, true), items] as const);
  return <>{groups.map(([name, items]) => <section key={name}>
    <h3 className={s.rule}>{name}</h3>
    {items.length ? <ul>{items.map(row => <Line key={row.entry.id + row.index} row={row} today={today} history={history && !title} dated={history} actions={actions} />)}</ul>
      : <p className={s.empty}>{empty}</p>}
  </section>)}</>;
}
