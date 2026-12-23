import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { modeOf, type SkillViewProps } from "../catalog";
import { useNow } from "../hooks";
import { todayLocal } from "../lib/days";
import { Archive } from "./Archive";
import { Briefing, Preview } from "./Briefing";
import { Data } from "./Data";
import { LeftOff } from "./LeftOff";
import { Note } from "./Note";
import { Signature } from "./Signature";
import { Writer } from "./Writer";
import {
  briefing, change, current, leftOff, longDate, lookback, move, noEdits, pages, parse, record, reword, tickets, unword,
  type Edits, type Entry, type Kind, type Line, type State,
} from "./journal";
import {
  askToKeep, loadDraft, loadQuiet, loadRewrites, loadUnsaved, rewriteKey, saveDraft, saveQuiet, saveRewrites, saveUnsaved, type Rewrite,
} from "./local";
import { minuteOf } from "./signature-core";
import { useJournal } from "./useJournal";
import { daily, EMPTY_DAY, NEVER, PLACEHOLDERS, REMARKS, said, type Moment } from "./words";
import s from "./journal.module.css";

const PERSPECTIVES = [
  { id: "today", label: "Today" },
  { id: "standup", label: "Stand-up" },
  { id: "archive", label: "Archive" },
] as const;
type Perspective = typeof PERSPECTIVES[number]["id"];

/**
 * Proof of Employment: one journal, seen three ways. Today is a page with
 * the day's signature at the top and the writing line above the log;
 * the stand-up is that journal already turned into a briefing; the archive
 * is every day before it. Writing never waits for anything else.
 */
export default function View({ args }: SkillViewProps) {
  const opening = modeOf(args, ["standup", "stand-up", "archive", "history", "today"]).mode;
  const [view, setView] = useState<Perspective>(
    opening === "standup" || opening === "stand-up" ? "standup" : opening === "archive" || opening === "history" ? "archive" : "today");
  const [week, setWeek] = useState(false);
  const { entries, ready, save, error, refresh } = useJournal();
  const root = useRef<HTMLDivElement>(null);

  // the local date, rechecked after sleep or travel; only rerenders when it changes
  const [today, setToday] = useState(0);
  useEffect(() => {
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
  const ticking = useNow(15000);
  // never behind the last thing written, between ticks
  const latest = useMemo(() => entries.reduce((max, e) => Math.max(max, current(e).at), 0), [entries]);
  const clock = ticking === null ? null : Math.max(ticking, Math.min(latest, Date.now()));
  const time = clock === null ? "--:--" : new Date(clock).toTimeString().slice(0, 5);

  const [draft, setDraftState] = useState("");
  const [chosen, setChosen] = useState<Kind | null>(null);
  const [rewrites, setRewrites] = useState<Record<string, Rewrite>>({});
  const [failed, setFailedState] = useState<Entry[]>([]);
  useEffect(() => {
    const saved = loadDraft();
    setDraftState(saved.text);
    setChosen(saved.chosen);
    setRewrites(loadRewrites());
    setFailedState(loadUnsaved());
  }, []);
  const setFailed = useCallback((next: (list: Entry[]) => Entry[]) => setFailedState(list => {
    const after = next(list);
    saveUnsaved(after);
    return after;
  }), []);
  const setRewrite = useCallback((line: Line, rewrite: Rewrite | null) => setRewrites(all => {
    const after = { ...all };
    const key = rewriteKey(line.entry.id, line.moment.day);
    if (rewrite) after[key] = rewrite;
    else delete after[key];
    saveRewrites(after);
    return after;
  }), []);
  const setDraft = (text: string, selection: Kind | null = chosen) => {
    setDraftState(text);
    setChosen(selection);
    saveDraft(text, selection);
  };
  const [quiet, setQuiet] = useState<Set<string>>(new Set());
  useEffect(() => { if (today) setQuiet(loadQuiet(today)); }, [today]);
  const [brief, setBrief] = useState<{ day: number; edits: Edits }>({ day: 0, edits: noEdits });
  const edits = brief.day === today ? brief.edits : noEdits;
  const [hot, setHot] = useState<string | null>(null);
  const [preview, setPreview] = useState<{ id: string; state: State } | null>(null);
  const [fresh, setFresh] = useState<string>();
  const [remark, setRemark] = useState<{ text: string; key: string }>();
  const remarked = useRef(new Set<string>());
  const [status, setStatus] = useState("");

  useEffect(() => {
    if (!remark) return;
    const timer = window.setTimeout(() => setRemark(undefined), 5200);
    return () => window.clearTimeout(timer);
  }, [remark]);

  const days = useMemo(() => pages(entries), [entries]);
  const todays = useMemo(() => days.get(today) ?? [], [days, today]);
  // midnight turns the page, but not under someone's pen: an entry begun on it stays until its rewrite is done
  const held = useMemo(() => Object.entries(rewrites).flatMap(([key, r]) => {
    const [id, day] = key.split("@");
    return r.on === "today" && Number(day) !== today ? days.get(Number(day))?.filter(l => l.entry.id === id) ?? [] : [];
  }), [rewrites, days, today]);
  const left = useMemo(() => leftOff(entries, today, quiet), [entries, today, quiet]);
  const groups = useMemo(() => briefing(entries, today, quiet), [entries, today, quiet]);
  const covered = useMemo(() => lookback(entries, today), [entries, today]);
  const known = useMemo(() => tickets(entries), [entries]);

  const say = (moment: Moment) => {
    const key = today + moment;
    if (remarked.current.has(key)) return;
    remarked.current.add(key);
    setRemark({ text: daily(REMARKS[moment], today, moment.length), key });
  };

  // a double click or a bounced key never keeps the same words twice
  const last = useRef({ key: "", at: 0 });
  // one change at a time per entry: a second click while the first is saving is ignored
  const busy = useRef(new Set<string>());
  const once = async <T,>(entry: Entry, work: () => Promise<T>) => {
    if (busy.current.has(entry.id)) return undefined;
    busy.current.add(entry.id);
    try {
      return await work();
    } finally {
      busy.current.delete(entry.id);
    }
  };

  const keep = async (items: { kind: Kind; text: string }[]) => {
    const now = Date.now();
    const key = JSON.stringify(items);
    if (key === last.current.key && now - last.current.at < 1000) return;
    last.current = { key, at: now };
    const created = items.map((item, i) => ({ id: crypto.randomUUID(), history: [record(item.kind, item.text, new Date(now + i))] }));
    const first = todays.length === 0;
    const blocker = items.some(i => i.kind === "blocked") && !todays.some(l => l.state === "blocked");
    setDraft("", null);
    if (!(await save({ add: created }))) {
      setFailed(list => [...list, ...created]);
      return;
    }
    askToKeep();
    setFresh(created.at(-1)?.id);
    setStatus(created.length === 1 ? "Kept." : `Kept ${created.length} entries.`);
    if (first) say("first");
    else if (blocker) say("blocked");
  };
  const retry = useCallback(async (entries: Entry[]) => {
    const ids = new Set(entries.map(e => e.id));
    if (await save({ add: entries })) setFailed(list => list.filter(e => !ids.has(e.id)));
  }, [save, setFailed]);
  // what couldn't be saved before a reload is tried once more as soon as the journal opens
  const tried = useRef(false);
  useEffect(() => {
    if (!ready || tried.current) return;
    tried.current = true;
    const have = new Set(entries.map(e => e.id));
    const waiting = loadUnsaved().filter(e => !have.has(e.id));
    setFailed(() => waiting);
    if (waiting.length) void retry(waiting);
  }, [ready, entries, retry, setFailed]);
  const setState = (entry: Entry, state: State) => once(entry, async () => {
    setPreview(null);
    const before = current(entry).state;
    const after = change(entry, state);
    if (after === entry || !(await save({ before: entry, after }))) return;
    setStatus(`Marked ${said[state]}.`);
    if (before === "next" && state === "done" && after.history.length > 1) say("finished");
    if (before === "blocked" && state === "resolved") say("resolved");
  });
  const edit = async (entry: Entry, text: string) => Boolean(await once(entry, () => save({ before: entry, after: reword(entry, text) })));
  const remove = (entry: Entry) => once(entry, async () => {
    if (await save({ before: entry, after: null })) setStatus("Deleted.");
  });
  const carry = (entry: Entry) => once(entry, async () => {
    const after = move(entry, current(entry).state);
    if (after !== entry && await save({ before: entry, after })) setStatus("On today’s page.");
  });
  const later = (entry: Entry) => {
    const next = new Set(quiet).add(entry.id);
    setQuiet(next);
    saveQuiet(today, next);
  };
  const fix = async (id: string, text: string) => {
    const entry = entries.find(e => e.id === id);
    if (!entry || !(await edit(entry, text))) return;
    setBrief({ day: today, edits: unword(edits, id) });
    setStatus("Journal updated.");
  };

  const parsed = parse(draft);
  const kind = parsed.text ? parsed.kind ?? chosen ?? "done" : undefined;
  const openingLine = !todays.length && !failed.length && !draft.trim() && !chosen
    ? (ready && !entries.length ? NEVER : daily(EMPTY_DAY, today)) : null;
  const marks = useMemo(() => todays.map(l => ({
    id: l.entry.id, minute: minuteOf(l.moment.time), state: preview?.id === l.entry.id ? preview.state : l.state,
  })), [todays, preview]);
  const openBrief = useCallback(() => {
    setView("standup");
    root.current?.querySelector<HTMLButtonElement>('[data-id="standup"]')?.focus();
  }, []);
  const actions = { state: setState, edit, remove };

  // a key pressed anywhere on today's page that isn't a control starts writing
  const onKey = (event: KeyboardEvent) => {
    if (view !== "today" || event.metaKey || event.ctrlKey || event.altKey || event.key.length !== 1 || event.key === " ") return;
    if ((event.target as HTMLElement).closest("input, textarea, select, [role=listbox], [contenteditable]")) return;
    root.current?.querySelector<HTMLTextAreaElement>("[data-writing] textarea")?.focus();
  };

  return <div className={s.page} ref={root} data-keys="" data-journal="" data-view={view} onKeyDown={onKey}>
    <header className={s.head}>
      <p className={s.date}>{today ? longDate(today) : "Daily journal"}</p>
      <div className={s.views} role="tablist" aria-label="The journal">
        {PERSPECTIVES.map(p => <button key={p.id} type="button" role="tab" aria-selected={view === p.id}
          tabIndex={view === p.id ? 0 : -1}
          onClick={() => { setWeek(false); setView(p.id); }}
          onKeyDown={e => {
            const i = PERSPECTIVES.findIndex(x => x.id === view);
            const to = e.key === "ArrowRight" ? i + 1 : e.key === "ArrowLeft" ? i - 1 : NaN;
            if (Number.isNaN(to)) return;
            e.preventDefault();
            const next = PERSPECTIVES[(to + PERSPECTIVES.length) % PERSPECTIVES.length].id;
            setWeek(false);
            setView(next);
            (e.currentTarget.parentElement?.querySelector(`[data-id="${next}"]`) as HTMLElement | null)?.focus();
          }} data-id={p.id}>{p.label}</button>)}
      </div>
      <h2 className={s.title}>Proof of Employment<span>.</span></h2>
      <p className={s.tagline}>Jot down the work. Your stand-up writes itself.</p>
      <Signature label="Today’s signature: one stroke for each entry, at the time it was written"
        marks={marks} now={clock === null ? undefined : minuteOf(time)} ghost={view === "today" ? kind : undefined}
        fresh={fresh} hot={hot} onHot={setHot} />
    </header>

    {ready === false && <p role="alert" className={s.warning}>
      The journal can’t be opened in this browser right now (site storage may be off or full), so nothing new can be kept.{" "}
      <button type="button" onClick={refresh}>try again</button>
    </p>}
    {error && <p role="alert" className={s.warning}>{error}</p>}

    <div role="tabpanel" aria-label={PERSPECTIVES.find(p => p.id === view)!.label} className={s.panel}>
      {view === "today" && <div className={s.today}>
        <div className={s.sheet}>
          <Writer draft={draft} setDraft={setDraft} chosen={chosen} time={time}
            ready={Boolean(ready)} known={known} placeholder={daily(PLACEHOLDERS, today)} focus
            onKeep={keep} />
          <p className={s.remark} aria-live="polite">{remark ? <span key={remark.key}>{remark.text}</span> : openingLine}</p>
          {(todays.length > 0 || held.length > 0 || failed.length > 0) && <ol className={s.log} aria-label="Today’s entries">
            {[...todays.slice().reverse(), ...held].map(line => <Note key={line.entry.id} line={line} today={today} page="today"
              rewrite={rewrites[rewriteKey(line.entry.id, line.moment.day)]} onRewrite={setRewrite}
              hot={hot === line.entry.id} fresh={fresh === line.entry.id} onHot={setHot} onState={setState} onEdit={edit} onDelete={remove}
              onPreview={(id, state) => setPreview(state ? { id, state } : null)} />)}
            {failed.map(entry => <li key={entry.id} className={s.note} data-state="unsaved">
              <time className={s.time}>{entry.history[0].time}</time>
              <span className={s.mark} aria-hidden="true">?</span>
              <div className={s.body}>
                <p className={s.text}>{entry.history[0].text}</p>
                <p className={s.meta}><span className={s.danger}>not saved yet</span></p>
              </div>
              <span className={s.acts} data-shown="">
                <button type="button" className={s.primary} disabled={!ready} onClick={() => retry([entry])}>retry</button>
              </span>
            </li>)}
          </ol>}
        </div>
        <div className={s.rail}>
          {ready && <Preview groups={groups} edits={edits} onOpen={openBrief} />}
          <LeftOff {...left} today={today} onState={setState} onCarry={carry} onLater={later} hot={hot} onHot={setHot} />
          {quiet.size > 0 && <button type="button" className={s.shortcut}
            onClick={() => { setQuiet(new Set()); saveQuiet(today, new Set()); }}>Bring back notes set aside today</button>}
          {entries.length > 0 && <button type="button" className={s.shortcut} onClick={() => {
            setWeek(true);
            setView("archive");
            root.current?.querySelector<HTMLButtonElement>('[data-id="archive"]')?.focus();
          }}>This week’s recap →</button>}
        </div>
      </div>}

      {view === "standup" && <Briefing groups={ready ? groups : []} edits={edits} covered={covered} today={today}
        empty={!entries.length} setEdits={e => setBrief({ day: today, edits: e })} onFix={fix} onBack={() => setView("today")} />}

      {view === "archive" && <Archive initialPeriod={week ? "week" : "all"} days={days} today={today} hot={hot} onHot={setHot} actions={actions}
        rewrites={rewrites} onRewrite={setRewrite} />}
    </div>

    <Data entries={entries} ready={Boolean(ready)} save={save} today={today} />
    <p className="visually-hidden" role="status">{status}</p>
  </div>;
}
