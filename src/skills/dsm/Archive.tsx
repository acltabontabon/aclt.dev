import { useMemo, useRef, useState, type KeyboardEvent } from "react";
import { download } from "../hooks";
import { fromDay, isISODate, MONTH_NAMES, shortDate, toDay, weekday, WEEKDAYS } from "../lib/days";
import { Word, type WordOption } from "../greet/Word";
import { Copy } from "./Briefing";
import { longDate, matches, periods, recap, type Entry, type Line, type State } from "./journal";
import { rewriteKey, type Rewrite } from "./local";
import { Note } from "./Note";
import { said } from "./words";
import { Signature } from "./Signature";
import { minuteOf } from "./signature-core";
import s from "./journal.module.css";

type Period = "all" | "week" | "last" | "month" | "range";
const PERIODS: WordOption<Period>[] = [
  { id: "all", label: "any time" },
  { id: "week", label: "this week" },
  { id: "last", label: "last week" },
  { id: "month", label: "this month" },
  { id: "range", label: "between two dates" },
];
const KINDS: WordOption<State | "">[] = [
  { id: "", label: "everything" },
  ...(["done", "next", "blocked", "resolved", "dismissed"] as const).map(id => ({ id, label: said[id] })),
];
const WEEKS = 18;
const PAGE = 12;

/**
 * Every working day on record, newest first, each headed by its signature.
 * One search line answers most questions ("PAY-1234", "kafka"); the filters
 * are a sentence, a calendar of recent weeks jumps to a day, and whatever is
 * on screen can be copied as a recap.
 */
export function Archive({ days, today, hot, onHot, actions, rewrites, onRewrite, initialPeriod = "all" }: {
  initialPeriod?: Period;
  days: Map<number, Line[]>;
  today: number;
  hot: string | null;
  onHot: (id: string | null) => void;
  actions: {
    state: (entry: Entry, state: State) => void;
    edit: (entry: Entry, text: string) => Promise<boolean>;
    remove: (entry: Entry) => void;
  };
  rewrites: Record<string, Rewrite>;
  onRewrite: (line: Line, rewrite: Rewrite | null) => void;
}) {
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<State | "">("");
  const [period, setPeriod] = useState<Period>(initialPeriod);
  const [day, setDay] = useState<number>();
  // the range defaults to the last week, worked out when shown: `today` is still 0 on the first render
  const [fromSet, setFrom] = useState("");
  const [toSet, setTo] = useState("");
  const from = fromSet || fromDay(today - 6);
  const to = toSet || fromDay(today);
  const [limit, setLimit] = useState(PAGE);
  // where the last "earlier days" began: those days settle in below the ones already read
  const [grown, setGrown] = useState(Infinity);
  const search = useRef<HTMLInputElement>(null);

  const span: [number, number] = day !== undefined ? [day, day]
    : period === "range" ? [isISODate(from) ? toDay(from) : NaN, isISODate(to) ? toDay(to) : NaN]
    : period === "all" ? [-Infinity, Infinity] : periods(today)[period];
  const valid = span[0] <= span[1];
  const shown = useMemo(() => {
    const out = new Map<number, Line[]>();
    for (const [d, lines] of days) {
      if (d < span[0] || d > span[1]) continue;
      const kept = lines.filter(l => matches(l, query, kind));
      if (kept.length) out.set(d, kept);
    }
    return out;
  }, [days, span[0], span[1], query, kind]); // eslint-disable-line react-hooks/exhaustive-deps -- the span's two ends are its identity
  const order = [...shown.keys()].sort((a, b) => b - a);
  const filtered = Boolean(query.trim()) || kind !== "" || period !== "all" || day !== undefined;
  const text = valid && order.length ? recap(shown, span, today, days) : "";
  const reset = () => {
    setQuery("");
    setKind("");
    setPeriod("all");
    setDay(undefined);
    setLimit(PAGE);
  };

  return <div className={s.archive}>
    <div className={s.find}>
      <input ref={search} type="search" value={query} onChange={e => { setQuery(e.target.value); setLimit(PAGE); }}
        placeholder="Search: a word, a name, PAY-1234" aria-label="Search the journal"
        spellCheck={false} autoComplete="off" enterKeyHint="search" />
      <p className={s.sentence}>
        Showing <Word value={kind} label="Which entries" shown={KINDS.find(k => k.id === kind)!.label} options={KINDS}
          onChoose={v => { setKind(v); setLimit(PAGE); }} />{" "}
        {day !== undefined ? <>from <b>{shortDate(day, true)}</b> <button type="button" className={s.clear} aria-label="Any day" onClick={() => setDay(undefined)}>×</button></>
          : <>from <Word value={period} label="When" shown={PERIODS.find(p => p.id === period)!.label} options={PERIODS}
            onChoose={v => { setPeriod(v); setLimit(PAGE); }} /></>}
        {period === "range" && day === undefined && <span className={s.dates}>
          <input type="date" aria-label="From" value={from} max={to} onChange={e => setFrom(e.target.value)} />
          <span>to</span>
          <input type="date" aria-label="To" value={to} min={from} onChange={e => setTo(e.target.value)} />
        </span>}
        {filtered && <button type="button" className={s.reset} onClick={reset}>clear all</button>}
      </p>
    </div>

    <Calendar days={days} today={today} selected={day} onPick={d => { setDay(d === day ? undefined : d); setLimit(PAGE); }} />

    {order.length > 0 && valid && <div className={s.recap}>
      <Copy text={text} label="Copy as a recap" quiet />
      <button type="button" onClick={() => download(`recap-${fromDay(order[order.length - 1])}-${fromDay(order[0])}.txt`, text)}>save .txt</button>
      <span>{order.length === 1 ? "One day" : `${order.length} days`}, in your own words.</span>
    </div>}

    {!valid ? <p className={s.quiet}>That range ends before it starts.</p>
      : !order.length ? <p className={s.quiet}>{days.size ? (filtered ? "Nothing on record matches that. Either it never happened, or it was never written down." : "") : "Nothing in the archive yet. The first day you write anything lands here."}</p>
      : order.slice(0, limit).map((d, i) => {
        const lines = shown.get(d)!;
        const all = days.get(d)!;
        return <section key={d} className={s.day} aria-label={longDate(d)} data-later={i >= grown || undefined}>
          <header>
            <h3>{d === today ? "Today" : longDate(d)}{d === today && <span>{longDate(d)}</span>}</h3>
            <Signature small label={`The signature of ${longDate(d)}`} hot={hot} onHot={onHot}
              marks={all.map(l => ({ id: l.entry.id, minute: minuteOf(l.moment.time), state: l.state }))} />
          </header>
          <ol className={s.log}>
            {lines.map(line => <Note key={line.entry.id} line={line} today={today} page="archive"
              rewrite={rewrites[rewriteKey(line.entry.id, line.moment.day)]} onRewrite={onRewrite} hot={hot === line.entry.id} onHot={onHot}
              onState={actions.state} onEdit={actions.edit} onDelete={actions.remove} query={query}
              onTicket={t => { setQuery(t); setLimit(PAGE); search.current?.focus(); }} />)}
          </ol>
        </section>;
      })}
    {order.length > limit && <button type="button" className={s.more} onClick={() => { setGrown(limit); setLimit(limit + PAGE); }}>
      Earlier days ↓
    </button>}
  </div>;
}

/** The last few months as weeks of dots: a ring where something was written. Presence, never amount. */
function Calendar({ days, today, selected, onPick }: {
  days: Map<number, Line[]>;
  today: number;
  selected?: number;
  onPick: (day: number) => void;
}) {
  const monday = today - (weekday(today) + 6) % 7;
  const start = monday - (WEEKS - 1) * 7;
  const active = [...days.keys()].filter(d => d >= start && d <= today).sort((a, b) => a - b);
  const focusDay = selected ?? active[active.length - 1];
  const grid = useRef<HTMLDivElement>(null);
  const move = (event: KeyboardEvent, d: number) => {
    const i = active.indexOf(d);
    const to = event.key === "ArrowLeft" || event.key === "ArrowUp" ? active[i - 1]
      : event.key === "ArrowRight" || event.key === "ArrowDown" ? active[i + 1]
      : event.key === "Home" ? active[0] : event.key === "End" ? active[active.length - 1] : undefined;
    if (to === undefined) return;
    event.preventDefault();
    grid.current?.querySelector<HTMLButtonElement>(`[data-day="${to}"]`)?.focus();
  };
  const months: { col: number; name: string }[] = [];
  for (let w = 0; w < WEEKS; w++) {
    const d = start + w * 7;
    const [, m, date] = fromDay(d).split("-").map(Number);
    if (w === 0 || date <= 7) months.push({ col: w, name: MONTH_NAMES[m - 1].slice(0, 3) });
  }
  return <div className={s.calendar} ref={grid} role="group" aria-label="Recent weeks. Days with entries can be opened">
    <div className={s.months} aria-hidden="true">
      {months.map(m => <span key={m.col} style={{ gridColumn: m.col + 1 }}>{m.name}</span>)}
    </div>
    <div className={s.weeks}>
      {Array.from({ length: WEEKS * 7 }, (_, i) => {
        const d = start + Math.floor(i / 7) * 7 + (i % 7);
        const kept = days.has(d);
        const future = d > today;
        const weekend = i % 7 >= 5;
        const name = `${WEEKDAYS[weekday(d)]} ${shortDate(d, true).slice(4)}`;
        return kept && !future
          ? <button key={d} type="button" data-day={d} className={s.dot} data-kept="" data-weekend={weekend || undefined}
            data-today={d === today || undefined} aria-pressed={selected === d}
            tabIndex={d === focusDay ? 0 : -1} title={name} aria-label={name}
            onClick={() => onPick(d)} onKeyDown={e => move(e, d)} />
          : <span key={d} className={s.dot} data-future={future || undefined} data-weekend={weekend || undefined}
            data-today={d === today || undefined} />;
      })}
    </div>
  </div>;
}
