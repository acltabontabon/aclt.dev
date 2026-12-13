import { Fragment, useState, type CSSProperties, type ReactNode } from "react";
import { copyText } from "../hooks";
import { dateOf, MONTHS, monthOf, WEEKDAYS_SHORT, weekday, yearOf } from "../lib/days";
import { runLabel, spanLabel } from "./words";
import { breakdown, type DayInfo, type Window } from "./plan";
import { describeDay, markOf, mondayIndex, runs } from "./marks";
import s from "./escape.module.css";

/**
 * One break, close up. The days are drawn as a strip with a little context
 * either side; inside the break their bars join into one continuous stretch,
 * textured by what each day is, so you can see at a glance which days you pay
 * for (solid) and which were already yours.
 */

const CONTEXT = 2;

function Action({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" className={s.action} onClick={onClick}>
      {children}
    </button>
  );
}

export function CopyAction({ text, children }: { text: string; children: ReactNode }) {
  const [done, setDone] = useState<null | boolean>(null);
  return (
    <Action
      onClick={async () => {
        setDone(await copyText(text));
        window.setTimeout(() => setDone(null), 1600);
      }}
    >
      <span aria-live="polite">{done === null ? children : done ? "copied" : "couldn't copy"}</span>
    </Action>
  );
}

export function Lens({
  w,
  byDay,
  kicker,
  alternative,
  restWord,
  onBack,
  copy,
  onCalendar,
  itinerary,
  footer,
}: {
  w: Window;
  byDay: ReadonlyMap<number, DayInfo>;
  kicker: string;
  /** Explored by pointing at the calendar, not part of the plan. */
  alternative: boolean;
  restWord: string;
  onBack: () => void;
  copy: string;
  onCalendar: () => void;
  itinerary?: ReactNode;
  footer?: ReactNode;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const leave = new Set(w.leave);
  const shown: DayInfo[] = [];
  for (let day = w.start - CONTEXT; day <= w.end + CONTEXT; day++) {
    const info = byDay.get(day);
    if (info) shown.push(info);
  }
  const parts = breakdown(w, shown);
  const hovered = hover === null ? undefined : byDay.get(hover);
  const caption = hovered
    ? describeDay(hovered, markOf(hovered, leave), restWord)
    : parts.names.length > 0
      ? `${parts.names.length === 1 ? parts.names[0] : `${parts.names.slice(0, -1).join(", ")} and ${parts.names[parts.names.length - 1]}`} ${parts.names.length === 1 ? "does" : "do"} most of the work.`
      : parts.leave === 0
        ? "Just a weekend that's longer than it looks."
        : `No holidays here: just ${restWord === "weekend" ? "weekends" : "rest days"} and leave.`;

  let lastMonth = -1;
  return (
    <section className={s.lens} aria-label={`${alternative ? "An alternative" : "The escape"}: ${spanLabel(w.start, w.end)}`}>
      <div className={s.lensHead}>
        <p className={s.lensKicker}>
          <span>{kicker}</span>
          {alternative && (
            <button type="button" className={s.action} onClick={onBack}>
              back to the plan
            </button>
          )}
        </p>
        <h3 className={s.lensRange}>{spanLabel(w.start, w.end)}</h3>
        <p className={s.sum}>
          <span data-part="leave">{parts.leave === 0 ? "no leave" : `${parts.leave} leave`}</span>
          {parts.rest > 0 && (
            <>
              {" + "}
              <span data-part="rest">
                {parts.rest} {restWord === "weekend" ? "weekend" : parts.rest === 1 ? "rest day" : "rest days"}
              </span>
            </>
          )}
          {parts.holidays > 0 && (
            <>
              {" + "}
              <span data-part="holiday">
                {parts.holidays} holiday{parts.holidays === 1 ? "" : "s"}
                {parts.tentative > 0 && "†"}
              </span>
            </>
          )}
          {" = "}
          <span data-part="total">{w.length} days</span>
        </p>
      </div>
      {itinerary}
      <ol className={s.strip} key={`${w.start}-${w.end}`} data-weeks={shown.length > 24 || undefined} style={{ "--n": shown.length } as CSSProperties} onPointerLeave={() => setHover(null)}>
        {shown.map((info, i) => {
          const mark = markOf(info, leave);
          const inside = info.day >= w.start && info.day <= w.end;
          const month = monthOf(info.day);
          const label = month !== lastMonth ? `${MONTHS[month - 1]}${i === 0 || month === 1 ? ` ${yearOf(info.day)}` : ""}` : "";
          lastMonth = month;
          return (
            <li
              key={info.day}
              className={s.cell}
              data-mark={mark}
              data-in={inside || undefined}
              data-edge={info.day === w.start ? "start" : info.day === w.end ? "end" : undefined}
              style={{ "--i": inside ? info.day - w.start : 0, "--wd": mondayIndex(info.day) + 1 } as CSSProperties}
              aria-label={describeDay(info, mark, restWord)}
              onPointerEnter={() => setHover(info.day)}
            >
              <span className={s.cellMonth} aria-hidden="true">
                {label}
              </span>
              <span className={s.cellWd} aria-hidden="true">
                {WEEKDAYS_SHORT[weekday(info.day)]}
              </span>
              <span className={s.cellDate} aria-hidden="true">
                {dateOf(info.day)}
              </span>
              <span className={s.cellBar} aria-hidden="true" />
              <span className={s.cellTag} aria-hidden="true">
                {mark === "leave" ? "file" : mark === "holiday" || mark === "company" ? "off" : mark === "tentative" ? "off?" : ""}
              </span>
            </li>
          );
        })}
      </ol>
      <p className={s.caption}>{caption}</p>
      <div className={s.file}>
        {w.leave.length > 0 ? (
          <p className={s.fileDates}>
            <span className={s.fileLabel}>File leave</span>
            {runs(w.leave).map((run, i) => (
              <Fragment key={run[0]}>
                {i > 0 && <span className={s.and}> and </span>}
                <span className={s.run}>{runLabel(run)}</span>
              </Fragment>
            ))}
          </p>
        ) : (
          <p className={s.fileDates}>
            <span className={s.fileLabel}>Nothing to file.</span> Already yours.
          </p>
        )}
        <p className={s.actions}>
          <CopyAction text={copy}>copy the dates</CopyAction>
          <Action onClick={onCalendar}>add to calendar</Action>
        </p>
      </div>
      {footer}
    </section>
  );
}
