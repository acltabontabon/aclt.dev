import { useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { dateOf, MONTHS, monthOf, yearOf } from "../lib/days";
import type { DayInfo, Window } from "./plan";
import { runsOf } from "./tally";
import { plural, runLabel, shortSpan, spanLabel } from "./words";
import s from "./escape.module.css";

/**
 * The plan's year as one ribbon: every day of the range a hairline, taller
 * for what isn't work (rest days, holidays, leave), and each break a lit
 * span you can choose. It is how the close-up of one break stays inside the
 * year: the chosen break is bracketed, arrow keys walk from break to break,
 * and nothing else on the page moves.
 */
export function Ribbon({
  days,
  from,
  to,
  breaks,
  leave,
  selected,
  onSelect,
  onShow,
  onDetails,
  expanded,
  names,
  today,
}: {
  days: readonly DayInfo[];
  from: number;
  to: number;
  breaks: readonly Window[];
  leave: ReadonlySet<number>;
  selected?: number;
  onSelect: (start: number) => void;
  onShow: (day: number) => void;
  onDetails: () => void;
  expanded: boolean;
  names: (w: Window) => string;
  today: number;
}) {
  const current = Math.max(0, breaks.findIndex((w) => w.start === selected));
  const active = breaks[current];
  // stepping to another break eases its dates in; the first one is simply there
  const at = active?.start ?? null;
  const [seen, setSeen] = useState(at);
  const [stepped, setStepped] = useState(false);
  if (seen !== at) {
    setSeen(at);
    setStepped(true);
  }
  const runs = runsOf(active?.leave ?? []);
  const filing = !runs.length ? "no leave needed" : runs.length <= 2
    ? "file " + runs.map(runLabel).join(" & ")
    : plural(active.leave.length, "leave day");
  const stepBy = (delta: number) => onSelect(breaks[(current + delta + breaks.length) % breaks.length].start);
  const span = to - from + 1;
  const refs = useRef(new Map<number, HTMLButtonElement | null>());
  const shown = days.filter((d) => d.day >= from && d.day <= to);
  // the range's first month only gets a label when it has room before the next one
  const months = shown.filter((d) => dateOf(d.day) === 1 || (d.day === from && dateOf(from) <= 12));
  const onKeyDown = (event: KeyboardEvent, i: number) => {
    const step = event.key === "ArrowRight" || event.key === "ArrowDown" ? 1 : event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 0;
    const target = event.key === "Home" ? 0 : event.key === "End" ? breaks.length - 1 : step ? Math.min(Math.max(i + step, 0), breaks.length - 1) : -1;
    if (target < 0 || event.altKey || event.metaKey || event.ctrlKey) return;
    event.preventDefault();
    onSelect(breaks[target].start);
    refs.current.get(breaks[target].start)?.focus();
  };
  const x = (day: number) => `${((day - from) / span) * 100}%`;
  return (
    <>
      <div className={s.ribbon}>
        <svg className={s.ribbonDays} viewBox={`0 0 ${span} 10`} preserveAspectRatio="none" aria-hidden="true">
          {shown.map((d) => {
            const k = leave.has(d.day) ? "leave" : d.kind === "holiday" || d.kind === "company-off" ? "holiday" : d.kind === "rest" ? "rest" : "work";
            const h = k === "leave" ? 10 : k === "holiday" ? 8 : k === "rest" ? 5 : 2;
            // --d: how far into the year, so the year fills in from the left the first time it's drawn
            return <rect key={d.day} x={d.day - from + 0.12} y={10 - h} width={0.76} height={h} data-k={k} style={{ "--d": d.day - from } as CSSProperties} />;
          })}
        </svg>
        <ol className={s.ribbonBreaks} aria-label="Every break in the plan">
          {breaks.map((w, i) => (
            <li key={w.start}>
              <button
                ref={(el) => {
                  refs.current.set(w.start, el);
                }}
                type="button"
                className={s.ribbonBreak}
                data-free={w.leave.length === 0 || undefined}
                aria-current={selected === w.start || undefined}
                tabIndex={selected === undefined ? (i === 0 ? 0 : -1) : selected === w.start ? 0 : -1}
                style={{ left: x(w.start), width: `${((Math.min(w.end, to) - w.start + 1) / span) * 100}%` } as CSSProperties}
                aria-label={`${names(w)}: ${spanLabel(w.start, w.end)}, ${plural(w.length, "day")}, ${w.leave.length === 0 ? "no leave" : plural(w.leave.length, "leave day")}`}
                title={`${names(w)} · ${spanLabel(w.start, w.end)} · ${plural(w.length, "day")}`}
                onClick={() => onSelect(w.start)}
                onKeyDown={(event) => onKeyDown(event, i)}
              />
            </li>
          ))}
        </ol>
        {today >= from && today <= to && <span className={s.ribbonToday} style={{ left: x(today) }} aria-hidden="true" />}
        <p className={s.ribbonMonths} aria-hidden="true">
          {months.map((d) => (
            <span key={d.day} style={{ left: x(d.day) }}>
              {MONTHS[monthOf(d.day) - 1]}
              {(monthOf(d.day) === 1 || d.day === from) && <span className={s.dim}> ’{String(yearOf(d.day)).slice(2)}</span>}
            </span>
          ))}
        </p>
      </div>
      {active && (
        <div className={s.boarding} role="group" aria-label="Explore breaks">
          {breaks.length > 1 && (
            <div className={s.pager}>
              <button type="button" className={s.stepBtn} aria-label="Previous break" onClick={() => stepBy(-1)}>←</button>
              <span>{current + 1} / {breaks.length}</span>
              <button type="button" className={s.stepBtn} aria-label="Next break" onClick={() => stepBy(1)}>→</button>
            </div>
          )}
          <p aria-live="polite" aria-atomic="true" data-stepped={stepped || undefined}>
            <b key={`b${at}`}>{shortSpan(active.start, active.end, today)}</b>
            <span key={`s${at}`}>{plural(active.length, "day")} off · {filing}</span>
          </p>
          <div className={s.breakActions}>
            <button type="button" className={s.action} onClick={() => onShow(active.leave[0] ?? active.start)}>Show dates ↓</button>
            <button type="button" className={s.action} aria-expanded={expanded} onClick={onDetails}>{expanded ? "Hide details" : "Details & export"}</button>
          </div>
        </div>
      )}
    </>
  );
}
