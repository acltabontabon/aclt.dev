import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { dateOf, dayOf, daysInMonth, WEEKDAYS } from "../lib/days";
import type { Category } from "./leave";
import { describeDay, markOf, mondayIndex } from "./marks";
import { OccasionGlyph } from "./Occasion";
import type { Occasion } from "./occasions";
import type { DayInfo } from "./plan";
import { SkyMark } from "./Sky";
import type { Sky } from "./skies";
import type { MonthRef } from "./suggest";
import { ORDER } from "./words";
import s from "./escape.module.css";
import n from "./now.module.css";

/**
 * One month on a familiar seven-column calendar, and the whole explanation:
 * a break is a continuous band across the days away; a day that costs leave
 * is a filled tile inside it and says LEAVE; the days that were free anyway
 * say FREE. The break being talked about (suggested, previewed or selected)
 * is the band with the paper plane at its far end. A break that isn't saved
 * yet is dashed and its leave days are hatched and say "LEAVE?", so saved
 * and tentative differ in shape and words, never only in colour. Nothing
 * here moves by itself except the plane, once, when the break changes.
 */

export interface Band {
  start: number;
  end: number;
  /** The working days inside it that cost leave. */
  leave: readonly number[];
  /** Not saved yet: a suggestion or a preview. */
  tentative: boolean;
}

export interface DaySignal {
  sky?: Sky;
  /** A forecast hazard on the day, in plain words. */
  hazard?: string;
}

export function Plane({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 34 30" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M2 14L33 2L19 30L14 18L2 14ZM14 18L33 2M14 18L12 26L17 23" />
    </svg>
  );
}

export function MonthGrid({
  month,
  today,
  last,
  infoOf,
  saved,
  breaks,
  active,
  guards,
  selection,
  signals,
  occasions,
  paydays,
  restWord,
  label,
  onSelect,
  onPage,
}: {
  month: MonthRef;
  today: number;
  /** Where the calendar stops: nothing past it can be chosen. */
  last: number;
  infoOf: (day: number) => DayInfo | undefined;
  saved: ReadonlyMap<number, Category>;
  /** Saved breaks: runs of days off with saved leave in them. */
  breaks: readonly { start: number; end: number }[];
  active: Band | null;
  guards: ReadonlySet<number>;
  selection: { start: number; end: number } | null;
  signals: ReadonlyMap<number, DaySignal>;
  occasions: ReadonlyMap<number, Occasion>;
  paydays: ReadonlySet<number>;
  restWord: string;
  label: string;
  onSelect: (day: number | null, extend: boolean) => void;
  /** PageUp and PageDown, and arrows that leave the month. */
  onPage: (delta: number, cursor: number) => void;
}) {
  const first = dayOf(month.year, month.month, 1);
  const count = daysInMonth(month.year, month.month);
  const start = first - mondayIndex(first);
  const weeks = Math.ceil((mondayIndex(first) + count) / 7);
  const end = start + weeks * 7 - 1;
  const open = (day: number) => day >= today && day <= last && !!infoOf(day);
  // one tab stop: the selected date, else today, else the first date that can be chosen
  const fallback = selection && selection.start >= start && selection.start <= end ? selection.start : today >= start && today <= end ? today : Math.max(first, today);
  const [cursor, setCursor] = useState<number | null>(null);
  const at = cursor !== null && cursor >= start && cursor <= end ? cursor : fallback;
  const grid = useRef<HTMLDivElement>(null);
  const moved = useRef(false);
  useEffect(() => {
    // the keyboard cursor keeps the focus when it crosses into another month
    if (!moved.current) return;
    moved.current = false;
    grid.current?.querySelector<HTMLElement>(`[data-day="${at}"]`)?.focus({ preventScroll: true });
  }, [at, month.year, month.month]);

  const onKeyDown = (event: KeyboardEvent, day: number) => {
    if (event.altKey || event.metaKey || event.ctrlKey) return;
    const step: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    if (event.key === "Escape") {
      onSelect(null, false);
      return;
    }
    let next: number;
    if (event.key in step) next = day + step[event.key];
    else if (event.key === "PageDown" || event.key === "PageUp") next = day + (event.key === "PageDown" ? 28 : -28);
    else if (event.key === "Home") next = day - mondayIndex(day);
    else if (event.key === "End") next = day - mondayIndex(day) + 6;
    else return;
    event.preventDefault();
    if (next < today || next > last) return;
    moved.current = true;
    setCursor(next);
    const inMonth = next >= first && next < first + count;
    if (!inMonth && (next < start || next > end || event.key.startsWith("Page"))) onPage(next < first ? -1 : 1, next);
    if (event.shiftKey && selection) onSelect(next, true);
  };

  const inBreak = (day: number) => breaks.find((b) => day >= b.start && day <= b.end);
  const rows = [];
  for (let w = 0; w < weeks; w++) {
    const cells = [];
    for (let c = 0; c < 7; c++) {
      const day = start + w * 7 + c;
      const info = infoOf(day);
      const out = day < first || day >= first + count;
      const usable = open(day);
      const kind = saved.get(day);
      const run = inBreak(day);
      const act = active && day >= active.start && day <= active.end ? active : null;
      const band = act ?? run;
      const tentativeLeave = !!act && act.tentative && act.leave.includes(day) && !kind;
      const guarded = guards.has(day) && !!info && !info.off && !kind;
      const holiday = !!info && info.off && info.kind === "holiday";
      const occasion = occasions.get(day);
      const signal = signals.get(day);
      const selected = !!selection && day >= selection.start && day <= selection.end;
      const mark = info ? markOf(info, saved) : "work";
      const caption = kind ? "leave" : tentativeLeave ? "leave?" : guarded ? "avoid" : holiday ? "hol" : band && info?.off ? "free" : paydays.has(day) ? "₱" : "";
      const words = [
        info ? describeDay(info, mark, restWord, kind) : `${dateOf(day)}`,
        kind ? "saved in your plan" : "",
        tentativeLeave ? "leave, not saved yet" : "",
        act && !tentativeLeave && !kind ? `part of ${act.tentative ? "the suggested" : "this"} break` : "",
        !act && run && !kind ? "part of a saved break" : "",
        guarded ? "you're avoiding leave on it" : "",
        occasion ? occasion.name : "",
        signal?.hazard ? `forecast: ${signal.hazard}` : "",
        paydays.has(day) ? "payday" : "",
        day === today ? "today" : "",
        day < today ? "past" : "",
      ]
        .filter(Boolean)
        .join(", ");
      cells.push(
        <button
          key={day}
          type="button"
          role="gridcell"
          className={n.day}
          data-day={day}
          data-out={out || undefined}
          data-off={info?.off || undefined}
          data-holiday={holiday || undefined}
          data-leave={kind ? "saved" : tentativeLeave ? "maybe" : undefined}
          data-kind={kind}
          data-band={band ? (act ? (act.tentative ? "maybe" : "active") : "saved") : undefined}
          // closed only where the break really starts and ends: at the edge of a week the band runs off, and on
          data-l={band && day === band.start ? "" : undefined}
          data-r={band && day === band.end ? "" : undefined}
          data-guard={guarded || undefined}
          data-today={day === today || undefined}
          data-sel={selected || undefined}
          data-hazard={signal?.hazard ? "" : undefined}
          aria-label={words}
          aria-selected={selected}
          aria-disabled={!usable || undefined}
          tabIndex={day === at ? 0 : -1}
          onFocus={() => setCursor(day)}
          onClick={(event) => usable && onSelect(day, event.shiftKey)}
          onKeyDown={(event) => onKeyDown(event, day)}
        >
          {(occasion || signal?.sky) && <span className={n.corner}>{occasion ? <OccasionGlyph glyph={occasion.glyph} className={s.occasionBig} /> : <SkyMark sky={signal!.sky!} />}</span>}
          {signal?.hazard && (
            <span className={n.alert} aria-hidden="true">
              !
            </span>
          )}
          <span className={n.num}>{dateOf(day)}</span>
          <span className={n.cap} aria-hidden="true">
            {caption}
          </span>
          {act && day === act.end && <Plane key={`${act.start}-${act.end}-${act.leave.join()}`} className={n.plane} />}
        </button>,
      );
    }
    rows.push(
      <div key={w} role="row" className={n.week}>
        {cells}
      </div>,
    );
  }

  // what the band and its marks mean, in the grid's own shapes: only what is on screen
  const anySaved = [...saved.keys()].some((d) => d >= start && d <= end);
  const anyMaybe = !!active?.tentative;
  let anyHoliday = false;
  for (let d = start; d <= end; d++) {
    const info = infoOf(d);
    if (info?.off && info.kind === "holiday") anyHoliday = true;
  }
  return (
    <div className={n.month}>
      <div ref={grid} role="grid" aria-label={label} className={n.grid}>
        <div role="row" className={n.weekdays}>
          {ORDER.map((wd) => (
            <span key={wd} role="columnheader" aria-label={["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][wd]}>
              {WEEKDAYS[wd]}
            </span>
          ))}
        </div>
        {rows}
      </div>
      <p className={n.key}>
        {anySaved && (
          <span>
            <i data-k="leave" /> leave you file
          </span>
        )}
        {anyMaybe && (
          <span>
            <i data-k="maybe" /> not saved yet
          </span>
        )}
        {(anySaved || active) && (
          <span>
            <i data-k="free" /> free anyway
          </span>
        )}
        {anyHoliday && (
          <span>
            <i data-k="holiday" /> holiday
          </span>
        )}
      </p>
    </div>
  );
}
