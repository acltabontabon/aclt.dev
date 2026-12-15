import { useEffect, useMemo, useRef, useState } from "react";
import { shortDate, todayLocal } from "../lib/days";
import { Modes } from "../ui";
import Capture from "./Capture";
import Data from "./Data";
import Entries from "./Entries";
import { byDay, journal, standup, tickets, timeline, type Kind } from "./journal";
import { History, Standup } from "./Review";
import { useJournal } from "./useJournal";
import s from "./journal.module.css";

const modes = [
  { value: "today", label: "Today" },
  { value: "standup", label: "Standup" },
  { value: "history", label: "History" },
] as const;

// A pen resting on the last stroke. The line draws in when the page opens.
function Signature() {
  return <svg className={s.ink} viewBox="0 0 210 96" fill="none" stroke="currentColor" aria-hidden="true">
    <path opacity=".32" strokeDasharray="1 4" d="M4 82H204M4 60H204M4 38H204" />
    <path className={s.stroke} strokeWidth="1.6" strokeLinecap="round" pathLength="1"
      d="M5 75Q63 48 72 22C80 -2 42 21 37 63C35 90 71 44 71 52S55 76 80 60S71 80 98 63Q120 51 138 65" />
    <g transform="translate(138 65) rotate(47)" strokeWidth="1.5" strokeLinejoin="round">
      <path fill="var(--bg)" d="M0 0L-10 -21L-7 -31H7L10 -21Z" />
      <path d="M0 0V-15M-9 -27H9M-8 -24H8" />
      <circle cy="-17" r="2" fill="currentColor" />
      <path fill="var(--bg)" d="M-8 -31L-10 -72Q0 -79 10 -72L8 -31Z" />
      <path d="M-9 -37H9M-9 -40H9M-10 -68H10M-5 -66V-44M-2 -66V-44" />
    </g>
  </svg>;
}

export default function View() {
  const [mode, setMode] = useState<typeof modes[number]["value"]>("today");
  const [draft, update] = useState<{ kind: Kind; text: string }>({ kind: "done", text: "" });
  const root = useRef<HTMLDivElement>(null);
  const { entries, ready, save, error, refresh } = useJournal();
  const [today, setToday] = useState(0);
  useEffect(() => {
    // Recheck the local date after sleep or travel. Only rerender when it changes.
    const check = () => setToday(todayLocal());
    check();
    const timer = window.setInterval(check, 15000);
    document.addEventListener("visibilitychange", check);
    window.addEventListener("focus", check);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("focus", check);
    };
  }, []);
  useEffect(() => setToday(todayLocal()), [entries]);
  const rows = useMemo(() => timeline(entries), [entries]);
  const references = useMemo(() => tickets(entries), [entries]);
  const day = useMemo(() => journal(rows, today), [rows, today]);
  const actions = {
    save,
    reuse: (text: string) => {
      update({ ...draft, text: [draft.text, text].filter(Boolean).join("\n") });
      setMode("today");
      requestAnimationFrame(() => root.current?.querySelector("textarea")?.focus());
    },
  };
  const common = { today, actions };
  return <div className={s.page} ref={root} data-keys="">
    <header className={s.header}>
      <span className={s.date}>{today ? shortDate(today, true) : "Daily journal"}</span>
      <p className={s.title} aria-hidden="true">Proof of Employment<span>.</span></p>
      <p>Doing the work was only half the job. Now remember it.</p>
      <Signature />
    </header>
    {ready === false && <p role="alert" className={s.warning}>
      Journal unavailable. Check site storage permissions. New notes can’t be saved. <button onClick={refresh}>Retry</button>
    </p>}
    {error && <p role="alert" className={s.warning}>{error}</p>}
    <Modes label="Journal" options={modes} value={mode} onChange={setMode}>
      <div hidden={mode !== "today"}>
        <Capture active={mode === "today"} draft={draft} update={update} tickets={references} save={save} ready={!!ready} />
      </div>
      {mode === "today" && ready && <>
        <Entries {...common} title="What happened" rows={day.done} empty="The record is open." />
        <Entries {...common} title="What’s next" rows={day.next} empty={day.carry.length ? undefined : "No plans on file."} />
        <Entries {...common} title="Still open · carry forward?" rows={day.carry} />
        <Entries {...common} title="In the way" rows={day.blocked} empty={day.resolved.length ? undefined : "Suspiciously functional."} />
        <Entries {...common} title="Resolved" rows={day.resolved} />
        {Array.from(byDay(day.past), ([date, items]) =>
          <Entries key={date} {...common} rows={items} history
            title={(date < day.previous ? "Last recorded" : "Previously") + " · " + shortDate(date, true)} />)}
        {!day.past.length && Number.isFinite(day.last) && <p className={s.empty}>
          Last recorded · {shortDate(day.last, true)} · No completed work recorded.
        </p>}
      </>}
      <Standup key={today} groups={mode === "standup" ? standup(day) : null} />
      {mode === "history" && <History {...common} rows={rows} />}
    </Modes>
    <Data entries={entries} rows={rows} ready={!!ready} save={save} />
  </div>;
}
