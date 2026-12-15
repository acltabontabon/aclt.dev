import { useState } from "react";
import { copyText, download } from "../hooks";
import { fromDay, isISODate, shortDate, toDay } from "../lib/days";
import Entries, { type Actions } from "./Entries";
import { daysRecorded, labels, periods, recap, search, standup, summary, type Row } from "./journal";
import s from "./journal.module.css";

function Copy({ text, label }: { text: string; label: string }) {
  const [result, setResult] = useState<{ text: string; ok: boolean }>();
  return <>
    <button className={s.primary} disabled={!text} onClick={async () => setResult({ text, ok: await copyText(text) })}>{label} ⧉</button>
    <span role="status">{result?.text === text && (result.ok ? "Copied." : "Copy blocked. Select the text below.")}</span>
    {result?.text === text && !result.ok && <textarea aria-label="Copy manually" readOnly rows={6}
      value={text} onFocus={e => e.target.select()} />}
  </>;
}

export function Standup({ groups }: { groups: ReturnType<typeof standup> | null }) {
  const [excluded, setExcluded] = useState(new Set<string>());
  if (!groups) return null;
  if (!groups.length) return <p className={s.empty}>No standup notes yet. Log a thought or continue a plan in Today.</p>;
  return <div className={s.review}>
    <div className={s.tools}>
      <Copy text={summary(groups, excluded)} label="Copy standup" />
      <span>Uncheck to leave a line out.</span>
    </div>
    {groups.map(({ title, rows }) => <section key={title}>
      <h3 className={s.rule}>{title}</h3>
      {rows.map(({ entry: { id }, moment }) => <label key={id} className={s.check}>
        <input type="checkbox" checked={!excluded.has(id)} onChange={e => {
          const next = new Set(excluded);
          if (e.target.checked) next.delete(id);
          else next.add(id);
          setExcluded(next);
        }} />
        <span className={s.text}>{moment.text}</span>
      </label>)}
    </section>)}
  </div>;
}

export function History({ rows, today, actions }: { rows: Row[]; today: number; actions: Actions }) {
  const [query, setQuery] = useState("");
  const [state, setState] = useState("");
  const [range, setRange] = useState<"all" | "day" | "custom" | keyof ReturnType<typeof periods>>("all");
  const [date, setDate] = useState("");
  const [from, setFrom] = useState(fromDay(today));
  const [to, setTo] = useState(fromDay(today));
  const [limit, setLimit] = useState(60);
  const dates = daysRecorded(rows);
  const index = dates.indexOf(date);
  const presets = periods(today);
  const span = range === "custom" ? [from, to].map(d => isISODate(d) ? toDay(d) : NaN)
    : range === "day" ? [toDay(date), toDay(date)]
    : range === "all" ? [-Infinity, Infinity] : presets[range];
  const valid = span[0] <= span[1];
  const results = search(rows, query, state, span);
  const text = recap(results);
  return <>
    <div className={s.filters}>
      <input type="search" placeholder="Search notes or tickets" aria-label="Search history" value={query}
        onChange={e => setQuery(e.target.value)} spellCheck={false} autoComplete="off" />
      <select aria-label="Filter by type" value={state} onChange={e => setState(e.target.value)}>
        <option value="">All types</option>
        {Object.entries(labels).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
      </select>
      <select aria-label="Recap period" value={range} onChange={e => {
        setRange(e.target.value as typeof range);
        if (!dates.includes(date)) setDate(dates[0]);
      }}>
        <option value="all">All dates</option>
        <option value="day" disabled={!dates.length}>One day</option>
        <option value="week">This week</option>
        <option value="last">Last week</option>
        <option value="month">This month</option>
        <option value="custom">Custom range</option>
      </select>
    </div>
    {range === "custom" && <div className={s.tools}>
      <label>From <input type="date" value={from} onChange={e => setFrom(e.target.value)} /></label>
      <label>To <input type="date" value={to} onChange={e => setTo(e.target.value)} /></label>
    </div>}
    {range === "day" && <div className={s.tools}>
      <button disabled={!dates[index + 1]} onClick={() => setDate(dates[index + 1])}>← Older</button>
      <select aria-label="Recorded day" value={date} onChange={e => setDate(e.target.value)}>
        {!dates.includes(date) && <option value={date}>Select date</option>}
        {dates.map(d => <option key={d} value={d}>{shortDate(toDay(d), true)}</option>)}
      </select>
      <button disabled={index <= 0} onClick={() => setDate(dates[index - 1])}>Newer →</button>
    </div>}
    {results.length ? <>
      <div className={s.tools}>
        <Copy text={text} label="Copy recap" />
        <button onClick={() => download("recap.txt", text)}>Export .txt ↓</button>
      </div>
      <Entries rows={results.slice(0, limit)} today={today} actions={actions} history />
      {results.length > limit && <button className={s.primary} onClick={() => setLimit(limit + 60)}>Show earlier entries ↓</button>}
    </> : <p className={s.empty}>{!valid ? "Choose a valid start and end date." : rows.length ? "No matching entries." : "Nothing to excavate yet."}</p>}
  </>;
}
