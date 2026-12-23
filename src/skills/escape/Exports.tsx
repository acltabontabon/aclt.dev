import { useRef, useState, type KeyboardEvent } from "react";
import { download } from "../hooks";
import { icsFor, icsName, requestText, TITLE_STYLES, type TitleStyle } from "./export";
import { CopyAction } from "./CopyAction";
import type { LeaveDay } from "./optimize";
import type { Window } from "./plan";
import s from "./escape.module.css";
import p from "./play.module.css";

/**
 * Two things leave the page: the dates as words (ready for a leave request)
 * and the dates as a calendar file. First what (the dates chosen on the
 * calendar, this break, or the whole plan), then what to do with it. The
 * calendar can hold just the days to file or the whole time away, titled
 * "Out of Office" unless asked otherwise. Never a joke, a break name or
 * anything medical; planned leave is marked tentative until someone
 * approves it.
 */
export function Exports({
  one,
  oneLeave,
  all,
  allLeave,
  selected,
  backOf,
}: {
  /** The break in view, or none. */
  one?: Window;
  oneLeave: readonly LeaveDay[];
  all: readonly Window[];
  allLeave: readonly LeaveDay[];
  /** A range chosen on the calendar: its breaks and leave can be exported on their own. */
  selected?: { start: number; end: number };
  backOf: (w: Window) => number | undefined;
}) {
  const [scope, setScope] = useState<"selected" | "one" | "all">("one");
  const [events, setEvents] = useState<"leave" | "breaks">("leave");
  const [titles, setTitles] = useState<TitleStyle>("ooo");
  const [options, setOptions] = useState(false);
  const refs = useRef(new Map<string, HTMLButtonElement | null>());
  const pickedBreaks = selected ? all.filter((w) => w.end >= selected.start && w.start <= selected.end) : [];
  const current = scope === "selected" && pickedBreaks.length > 0 ? "selected" : scope === "one" && one ? "one" : "all";
  const breaks = current === "selected" ? pickedBreaks : current === "one" ? [one!] : all;
  const leave = current === "selected" ? allLeave.filter((l) => breaks.some((w) => l.day >= w.start && l.day <= w.end)) : current === "one" ? oneLeave : allLeave;
  // a break with nothing to file can only be exported as time away
  const kind = leave.length === 0 ? "breaks" : events;
  if (breaks.length === 0) return null;
  const scopes: ["selected" | "one" | "all", string, boolean][] = [
    ["selected", "chosen dates", pickedBreaks.length > 0],
    ["one", "this break", !!one],
    ["all", "the whole plan", all.length > 0],
  ];
  const shown = scopes.filter(([, , on]) => on).map(([id]) => id);
  // a radio group: one tab stop, the arrow keys move the choice, as the other choices on the page do
  const onKeyDown = (event: KeyboardEvent, index: number) => {
    if (event.altKey || event.metaKey || event.ctrlKey) return;
    const delta = event.key === "ArrowRight" || event.key === "ArrowDown" ? 1 : event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 0;
    if (!delta) return;
    event.preventDefault();
    const next = shown[(index + delta + shown.length) % shown.length];
    setScope(next);
    refs.current.get(next)?.focus();
  };
  return (
    <div className={s.exports}>
      <div className={p.exportRow}>
        <span className={p.seg} role="radiogroup" aria-label="What to export">
          {scopes
            .filter(([, , shown]) => shown)
            .map(([id, label], index) => (
              <button
                key={id}
                ref={(el) => {
                  refs.current.set(id, el);
                }}
                type="button"
                role="radio"
                className={p.segItem}
                aria-checked={current === id}
                tabIndex={current === id ? 0 : -1}
                onClick={() => setScope(id)}
                onKeyDown={(event) => onKeyDown(event, index)}
              >
                {label}
              </button>
            ))}
        </span>
        <span className={p.exportActions}>
          <CopyAction text={requestText(breaks, leave, backOf)} className={p.secondary}>
            Copy dates
          </CopyAction>
          <button type="button" className={p.primarySmall} onClick={() => download(icsName(kind, breaks), icsFor(kind, breaks, leave, titles, Date.now()), "text/calendar;charset=utf-8")}>
            Add to calendar <span className={p.dim}>.ics</span>
          </button>
          <button type="button" className={p.disclosure} aria-expanded={options} onClick={() => setOptions(!options)}>
            options <span aria-hidden="true">⌄</span>
          </button>
        </span>
      </div>
      {options && (
        <p className={s.actions} data-options>
          <span className={s.dim}>Events for</span>
          <span className={s.scope} role="group" aria-label="Calendar events for">
            <button type="button" className={s.rangeChoice} aria-pressed={kind === "leave"} disabled={leave.length === 0} onClick={() => setEvents("leave")}>
              the days to file
            </button>
            <button type="button" className={s.rangeChoice} aria-pressed={kind === "breaks"} onClick={() => setEvents("breaks")}>
              the whole time away
            </button>
          </span>
          <span className={s.dim}>titled</span>
          <span className={s.scope} role="group" aria-label="Event titles">
            {TITLE_STYLES.map((t) => (
              <button key={t.id} type="button" className={s.rangeChoice} aria-pressed={titles === t.id} onClick={() => setTitles(t.id)}>
                {t.id === "kind" ? (kind === "breaks" ? "Away" : "by kind of leave") : t.label}
              </button>
            ))}
          </span>
          {titles === "kind" && kind === "leave" && <span className={s.dim}>Titles will say which kind of leave each day is.</span>}
        </p>
      )}
    </div>
  );
}
