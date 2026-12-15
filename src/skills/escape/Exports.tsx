import { useState } from "react";
import { download } from "../hooks";
import { icsFor, icsName, requestText, TITLE_STYLES, type TitleStyle } from "./export";
import { CopyAction } from "./Lens";
import type { LeaveDay } from "./optimize";
import type { Window } from "./plan";
import s from "./escape.module.css";

/**
 * Two things leave the page: the dates as words (ready for a leave request)
 * and the dates as a calendar file. For this break or the whole plan; the
 * calendar can hold just the days to file or the whole time away, titled
 * however discreetly you like. Never a joke, a break name, a what-if or
 * anything medical; planned leave is marked tentative until someone
 * approves it.
 */
export function Exports({
  one,
  oneLeave,
  all,
  allLeave,
  backOf,
}: {
  /** The break in view, or none. */
  one?: Window;
  oneLeave: readonly LeaveDay[];
  all: readonly Window[];
  allLeave: readonly LeaveDay[];
  backOf: (w: Window) => number | undefined;
}) {
  const [scope, setScope] = useState<"one" | "all">("one");
  const [events, setEvents] = useState<"leave" | "breaks">("leave");
  const [titles, setTitles] = useState<TitleStyle>("kind");
  const [options, setOptions] = useState(false);
  const whole = scope === "all" || !one;
  const breaks = whole ? all : [one!];
  const leave = whole ? allLeave : oneLeave;
  // a break with nothing to file can only be exported as time away
  const kind = leave.length === 0 ? "breaks" : events;
  if (breaks.length === 0) return null;
  return (
    <div className={s.exports}>
      <p className={s.actions}>
        {one && all.length > 1 && (
          <span className={s.scope} role="group" aria-label="What to export">
            <button type="button" className={s.rangeChoice} aria-pressed={!whole} onClick={() => setScope("one")}>
              this break
            </button>
            <button type="button" className={s.rangeChoice} aria-pressed={whole} onClick={() => setScope("all")}>
              the whole plan
            </button>
          </span>
        )}
        <CopyAction text={requestText(breaks, leave, backOf)}>copy dates</CopyAction>
        <button type="button" className={s.action} onClick={() => download(icsName(kind, breaks), icsFor(kind, breaks, leave, titles, Date.now()), "text/calendar;charset=utf-8")}>
          add to calendar
        </button>
        <button type="button" className={s.quietAction} aria-expanded={options} onClick={() => setOptions(!options)}>
          calendar options
        </button>
      </p>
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
        </p>
      )}
    </div>
  );
}
