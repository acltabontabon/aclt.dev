import { useState, type MouseEvent } from "react";
import { shortDate } from "../lib/days";
import { current, relative, type Entry, type State } from "./journal";
import { StateMark, Words } from "./Note";
import s from "./journal.module.css";

/**
 * What was still open when the last day on record ended: in the margin of
 * today's page, never copied onto it. Each can be finished, picked up again
 * today (which writes it on today's page and leaves the original where it
 * was), or set aside until tomorrow.
 */
export function LeftOff({ recent, earlier, day, today, onState, onCarry, onLater, hot, onHot }: {
  recent: Entry[];
  earlier: Entry[];
  day?: number;
  today: number;
  onState: (entry: Entry, state: State) => void;
  onCarry: (entry: Entry) => void;
  onLater: (entry: Entry) => void;
  hot: string | null;
  onHot: (id: string | null) => void;
}) {
  const [older, setOlder] = useState(false);
  if (!recent.length && !earlier.length) return null;
  // each of these takes its row off the list: a keyboard goes on to the next one, or back to the writing line
  const act = (event: MouseEvent<HTMLButtonElement>, work: () => void) => {
    const row = event.currentTarget.closest("li");
    const next = (row?.nextElementSibling ?? row?.previousElementSibling)?.querySelector<HTMLElement>("[data-first]");
    const line = event.currentTarget.closest("[data-journal]")?.querySelector<HTMLElement>("[data-writing] textarea");
    work();
    if (event.detail === 0) (next ?? line)?.focus({ preventScroll: true });
  };
  const item = (entry: Entry) => {
    const m = current(entry);
    const state = m.state;
    return <li key={entry.id} data-state={state} data-hot={hot === entry.id || undefined}
      onPointerEnter={() => onHot(entry.id)} onPointerLeave={() => onHot(null)}>
      <StateMark state={state} onChoose={next => onState(entry, next)} />
      <div>
        <p className={s.text}><Words text={m.text} /></p>
        <p className={s.meta}>
          <span>{state === "blocked" ? "blocked since" : "from"} {shortDate(entry.history.find(h => h.state === state)?.day ?? m.day)}</span>
          <span className={s.choose}>
          {state === "next"
            ? <button type="button" data-first="" onClick={e => act(e, () => onState(entry, "done"))}>done</button>
            : <button type="button" data-first="" onClick={e => act(e, () => onState(entry, "resolved"))}>resolved</button>}
          <button type="button" onClick={e => act(e, () => onCarry(entry))}>{state === "next" ? "on it today" : "still blocked"}</button>
          <button type="button" onClick={e => act(e, () => onLater(entry))}>not today</button>
          </span>
        </p>
      </div>
    </li>;
  };
  return <aside className={s.margin} aria-label="Where you left off">
    <h3>Where you left off{day !== undefined && <span>{relative(day, today)}{today - day > 1 && today - day < 7 ? `, ${shortDate(day)}` : ""}</span>}</h3>
    {recent.length > 0 && <ul className={s.left}>{recent.map(item)}</ul>}
    {earlier.length > 0 && <>
      <button type="button" className={s.older} aria-expanded={older} onClick={() => setOlder(!older)}>
        {older ? "Hide the older ones" : recent.length ? "Older, still open" : "Older notes, still open"} <span aria-hidden="true">{older ? "↑" : "↓"}</span>
      </button>
      {older && <ul className={s.left}>{earlier.map(item)}</ul>}
    </>}
  </aside>;
}
