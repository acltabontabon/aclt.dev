import { memo, useEffect, useMemo, useState } from "react";
import { copyText } from "../hooks";
import { shortDate } from "../lib/days";
import { arrange, briefText, reorder, unword, type Edits, type Group } from "./journal";
import { Grow } from "./Note";
import { BRIEF_EMPTY, BRIEF_QUIET } from "./words";
import { Covers } from "./Covers";
import s from "./journal.module.css";

/**
 * The morning briefing, already assembled from the journal and set large
 * enough to read from during the meeting. Lines can be left out, moved and
 * reworded here without touching the journal; copying gives plain text.
 */
export function Briefing({ groups, edits, setEdits, covered, today, empty, onFix, onBack }: {
  groups: Group[];
  edits: Edits;
  setEdits: (edits: Edits) => void;
  /** The earlier days it looks back on. */
  covered: number[];
  today: number;
  /** Nothing in the journal at all. */
  empty: boolean;
  onFix: (id: string, text: string) => void;
  onBack: () => void;
}) {
  const shaped = arrange(groups, edits);
  const text = briefText(shaped);
  const changed = edits.off.length > 0 || Object.keys(edits.order).length > 0 || Object.keys(edits.words).length > 0;
  const span = covered.length
    ? <>Covers {covered.map((day, i) => <span key={day}>{i ? (i === covered.length - 1 ? " and " : ", ") : ""}<b>{shortDate(day, true)}</b></span>)}{covered.length ? " and today." : ""}
      {today - covered[covered.length - 1] > 4 && <span className="visually-hidden"> The last day on record was {today - covered[covered.length - 1]} days ago.</span>}</>
    : <>Covers <b>today</b>. There’s nothing earlier on record.</>;

  if (!groups.length) return <div className={s.brief}>
    {!empty && <Covers covered={covered} today={today} />}
    <p className={s.cover}>{empty ? BRIEF_EMPTY : <>{span} {BRIEF_QUIET}</>}</p>
    <p className={s.sendTools}><button type="button" onClick={onBack}>← back to the journal</button></p>
  </div>;

  return <div className={s.brief}>
    <div className={s.send}>
      <Copy text={text} label="Copy the update" />
      <p>Tap a dash to skip a line or edit its wording here. Your journal stays intact.</p>
      <p className={s.sendTools}>
        {changed && <button type="button" onClick={() => setEdits({ off: [], order: {}, words: {} })}>undo changes</button>}
        <button type="button" onClick={onBack}>← back to the journal</button>
      </p>
    </div>
    <Covers covered={covered} today={today} />
    <p className={s.cover}>{span}</p>
    {shaped.map(group => <section key={group.key} className={s.group}>
      <h3>{group.title}{group.note && !/\d/.test(group.title) && <span>{group.note}</span>}</h3>
      <ol>
        {group.lines.map((line, i) => {
          const edited = line.text !== line.original;
          return <li key={line.id} data-off={line.off || undefined}>
            <button type="button" className={s.include} aria-pressed={!line.off}
              aria-label={line.off ? "Left out. Put it back" : "In the update. Leave it out"}
              onClick={() => setEdits({ ...edits, off: line.off ? edits.off.filter(id => id !== line.id) : [...edits.off, line.id] })}>
              <span aria-hidden="true">{line.off ? "·" : "–"}</span>
            </button>
            <div className={s.say}>
              <Grow>
                <textarea rows={1} value={edits.words[line.id] ?? line.text} aria-label="Wording for the update" spellCheck={false}
                  onChange={e => setEdits({ ...edits, words: { ...edits.words, [line.id]: e.target.value } })}
                  onBlur={e => {
                    if (!e.target.value.trim()) setEdits(unword(edits, line.id));
                  }}
                  onKeyDown={e => {
                    if (e.nativeEvent.isComposing) return;
                    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); e.currentTarget.blur(); }
                    if (e.key === "Escape") e.currentTarget.blur();
                    if (e.altKey && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
                      e.preventDefault();
                      setEdits(reorder(edits, group, line.id, e.key === "ArrowUp" ? -1 : 1));
                    }
                  }} />
                <span aria-hidden="true">{(edits.words[line.id] ?? line.text) + " "}</span>
              </Grow>
              {edited && <p className={s.meta}>
                <span>reworded for the update</span>
                <button type="button" onClick={() => setEdits(unword(edits, line.id))}>↺ original</button>
                <button type="button" onClick={() => onFix(line.id, line.text)}>also fix the journal</button>
              </p>}
            </div>
            {group.lines.length > 1 && <span className={s.order}>
              <button type="button" disabled={i === 0} aria-label="Move up" onClick={() => setEdits(reorder(edits, group, line.id, -1))}>↑</button>
              <button type="button" disabled={i === group.lines.length - 1} aria-label="Move down" onClick={() => setEdits(reorder(edits, group, line.id, 1))}>↓</button>
            </span>}
          </li>;
        })}
      </ol>
    </section>)}
  </div>;
}

export function Copy({ text, label, quiet = false }: { text: string; label: string; quiet?: boolean }) {
  const [result, setResult] = useState<{ text: string; ok: boolean }>();
  const shown = result?.text === text ? result : undefined;
  useEffect(() => {
    if (!result?.ok) return;
    const timer = window.setTimeout(() => setResult(undefined), 2400);
    return () => window.clearTimeout(timer);
  }, [result]);
  return <>
    <button type="button" className={quiet ? undefined : s.copy} disabled={!text}
      onClick={async () => setResult({ text, ok: await copyText(text) })}>
      {shown?.ok ? "Copied." : label}
    </button>
    <span role="status" className="visually-hidden">{shown && (shown.ok ? "Copied." : "Copying was blocked. The text is below to select.")}</span>
    {shown && !shown.ok && <textarea className={s.manual} aria-label="Copy manually" readOnly rows={6}
      value={text} onFocus={e => e.target.select()} />}
  </>;
}

/** The preview and the clipboard always use the same edits as the full briefing. */
export const Preview = memo(function Preview({ groups, edits, onOpen }: {
  groups: Group[];
  edits: Edits;
  onOpen: () => void;
}) {
  const shaped = useMemo(() => arrange(groups, edits), [groups, edits]);
  const text = briefText(shaped);
  return <aside className={s.preview} aria-label="Stand-up preview">
    <h3>Your stand-up <span>{groups.length ? "live preview" : "auto-draft"}</span></h3>
    {text ? <>
      <dl>
        {shaped.map(group => {
          const kept = group.lines.filter(line => !line.off);
          if (!kept.length) return null;
          return <div key={group.key} data-state={group.key === "today" ? "next" : group.key}>
            <dt>{group.title}</dt>
            {kept.map(line => <dd key={line.id}>{line.text}</dd>)}
          </div>;
        })}
      </dl>
      <div className={s.previewTools}>
        <Copy text={text} label="Copy stand-up" />
        <button type="button" onClick={onOpen}>Review & edit →</button>
      </div>
    </> : groups.length ? <button type="button" onClick={onOpen}>All lines hidden. Review →</button>
      : <p>Log a line and your update appears here. Tomorrow, today’s wins come back as “Yesterday”. Even if your brain doesn’t.</p>}
  </aside>;
});
