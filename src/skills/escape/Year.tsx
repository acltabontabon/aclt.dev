import { OccasionGlyph } from "./Occasion";
import type { Occasion } from "./occasions";
import { SkyMark } from "./Sky";
import type { Sky } from "./skies";
import { Fragment, useEffect, useId, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { dateOf, dayOf, daysInMonth, MONTHS, monthOf, yearOf } from "../lib/days";
import type { MonthRow } from "./calendar";
import type { DayInfo, Window } from "./plan";
import { CATEGORY, type Category } from "./leave";
import { describeDay, markOf, mondayIndex, shortName, type Mark } from "./marks";
import { reducedMotion } from "../hooks";
import s from "./escape.module.css";

/**
 * The year as a wall planner, and the place the plan is edited: a row per
 * month, every row shifted so the weekdays line up, which turns the weekends
 * into vertical stripes running through the year. Holidays sit in them like
 * knots; the breaks of the plan are lit bands; dates fixed by hand carry a
 * ring. Pointing at a date previews what it would do (the band it would make,
 * drawn in brass, and a line of facts under the calendar); choosing it opens
 * the inspector right under its month. Dragging across dates, or Shift with
 * a click or the arrow keys, chooses a range.
 *
 * One tab stop for the whole year: arrow keys move, Enter chooses, Shift
 * with an arrow stretches a range, Escape lets go.
 */

const COLUMNS = 37; // a month starting on Sunday, with 31 days, reaches column 37
const WEEK = ["M", "T", "W", "T", "F", "S", "S"];
const HEADER = Array.from({ length: COLUMNS }, (_, i) => WEEK[i % 7]);
/** Weekday of a Monday-first column. */
const weekdayOfColumn = (i: number) => (i + 1) % 7;

type Band = { start: number; end: number; kind: "plan" | "focus" | "preview" };

export interface Selection {
  start: number;
  end: number;
  /** Where the selection began: the inspector opens under its month. */
  anchor: number;
  /** Jump here from a break, forecast or insight outside the grid. */
  reveal?: boolean;
}

export interface Peek {
  /** The run the date would make or belongs to, drawn as a preview band. */
  band?: { start: number; end: number };
  /** One line about it, for the readout. */
  text: ReactNode;
  /** Dates a change would turn into leave, and dates it would give back: drawn while it is looked at. */
  add?: readonly number[];
  release?: readonly number[];
}

/**
 * What the weather marks on a date, permanently: only what deserves it. A
 * hazard in the forecast, and the few suggested dates (`great`: excellent
 * weather in the next three days). Ordinary weather waits for a pointer.
 */
export interface Signal {
  hazard?: string;
  /** The forecast, drawn in the corner: rain, a storm, heat, wind. */
  sky?: Sky;
  chance?: "good" | "great";
  /** For the date's accessible name: what the suggestion is. */
  label?: string;
}

export function Year({
  stretch,
  byDay,
  rows,
  chosen,
  leaveKinds,
  windowDays,
  seasons,
  focused,
  peek,
  opportunities,
  pins,
  guards,
  today,
  from,
  to,
  selection,
  onSelect,
  restWord,
  workdays,
  names,
  holidaysOnly = false,
  inspector,
  legend,
  label,
  signals,
  occasions,
  pending,
  fresh,
}: {
  /** The stretch shown, quietly, at the right of the year's controls. */
  stretch?: string;
  byDay: ReadonlyMap<number, DayInfo>;
  rows: readonly MonthRow[];
  chosen: readonly Window[];
  /** The plan's leave days, by kind. */
  leaveKinds: ReadonlyMap<number, Category>;
  /** Days a restricted kind (birthday leave) may be used on. */
  windowDays?: ReadonlySet<number>;
  /** Each month's seasonal suitability for the chosen activity, as a block and a word: "2027-6". */
  seasons?: ReadonlyMap<string, { block: string; level: string; word: string }>;
  focused?: Window;
  /** What pointing at a date shows: cheap, called as the pointer moves. */
  peek?: (day: number) => Peek | undefined;
  /** The year's best deals, drawn with a brass ring and dot, taken or not. */
  opportunities?: ReadonlyMap<number, unknown>;
  /** Leave fixed by hand. */
  pins?: ReadonlySet<number>;
  /** Working days kept free of leave. */
  guards?: ReadonlySet<number>;
  today: number;
  /** Breaks may start from `from` to `to`; the rest is drawn quieter. */
  from: number;
  to: number;
  selection?: Selection | null;
  onSelect?: (selection: Selection | null) => void;
  restWord: string;
  /** Working weekdays, 0 = Sunday: the other columns are drawn as rest. */
  workdays: readonly number[];
  /** Holiday names beside each month. */
  names: boolean;
  /** The holidays perspective: no breaks, no editing. */
  holidaysOnly?: boolean;
  /** Shown under the month of the selection. */
  inspector?: ReactNode;
  legend?: ReactNode;
  label?: string;
  /** Weather hazards and suggested dates. */
  signals?: ReadonlyMap<number, Signal>;
  /** Days people celebrate that nobody proclaims (occasions.ts), drawn in a corner. */
  occasions?: ReadonlyMap<number, Occasion>;
  /** The change being looked at in the inspector (a suggestion), drawn until it is accepted or let go. */
  pending?: Pick<Peek, "band" | "add" | "release">;
  /** Dates just taken: a brief acknowledgement, once. */
  fresh?: ReadonlySet<number>;
}) {
  const id = useId();
  const grid = useRef<HTMLDivElement>(null);
  const editor = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<number | null>(null);
  const [cursor, setCursor] = useState<number | null>(null);
  const [active, setActive] = useState(false);
  const quiet = useRef(false);
  // the drag lives in a ref for the event handlers (pointer events can outrun a render) and in state for drawing
  const [drag, setDragState] = useState<{ anchor: number; at: number } | null>(null);
  const dragRef = useRef<{ anchor: number; at: number } | null>(null);
  const setDrag = (next: { anchor: number; at: number } | null) => {
    dragRef.current = next;
    setDragState(next);
  };
  const selectRef = useRef(onSelect);
  selectRef.current = onSelect;
  const pointer = useRef("");
  const pointed = drag ? null : (hover ?? (active ? cursor : null));
  const editable = !holidaysOnly && !!onSelect;

  const leave = useMemo(() => (holidaysOnly ? new Map<number, Category>() : leaveKinds), [leaveKinds, holidaysOnly]);
  const inPlan = useMemo(() => {
    const map = new Map<number, Window>();
    if (!holidaysOnly) for (const w of chosen) for (let d = w.start; d <= w.end; d++) map.set(d, w);
    return map;
  }, [chosen, holidaysOnly]);

  const looked = useMemo(() => (pointed === null || holidaysOnly || !peek ? undefined : peek(pointed)), [pointed, holidaysOnly, peek]);
  // what the pointer is on wins; otherwise the suggestion open in the inspector stays drawn
  const shown = looked?.band || looked?.add ? looked : pending;
  const preview = shown?.band;
  const adding = useMemo(() => new Set(shown?.add ?? []), [shown]);
  const releasing = useMemo(() => new Set(shown?.release ?? []), [shown]);

  // a drag stretches the selection as it goes; letting go anywhere ends it
  const live: Selection | null | undefined = drag ? { start: Math.min(drag.anchor, drag.at), end: Math.max(drag.anchor, drag.at), anchor: drag.anchor } : selection;
  const endDrag = () => {
    const d = dragRef.current;
    if (!d) return;
    setDrag(null);
    selectRef.current?.({ start: Math.min(d.anchor, d.at), end: Math.max(d.anchor, d.at), anchor: d.anchor });
  };
  useEffect(() => {
    window.addEventListener("pointerup", endDrag);
    window.addEventListener("pointercancel", endDrag);
    return () => {
      window.removeEventListener("pointerup", endDrag);
      window.removeEventListener("pointercancel", endDrag);
    };
    // endDrag only reads refs
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const bandOf = (day: number): Band | undefined => {
    if (holidaysOnly) return undefined;
    const w = inPlan.get(day);
    if (preview && day >= preview.start && day <= preview.end && (!w || w.start > preview.start || w.end < preview.end)) return { start: preview.start, end: preview.end, kind: "preview" };
    if (!w) return undefined;
    const lit = (focused && focused.start === w.start) || (preview && preview.start <= w.start && preview.end >= w.end);
    return { start: w.start, end: w.end, kind: lit ? "focus" : "plan" };
  };

  const first = dayOf(rows[0].year, rows[0].month, 1);
  const last = dayOf(rows[rows.length - 1].year, rows[rows.length - 1].month, daysInMonth(rows[rows.length - 1].year, rows[rows.length - 1].month));
  const clamp = (day: number) => Math.min(Math.max(day, first), last);
  const home = today >= from && today <= to ? today : from;
  const jump = (day: number) => {
    grid.current?.focus({ preventScroll: true });
    setHover(null);
    setCursor(day);
    document.getElementById(`${id}-${day}`)?.scrollIntoView({ block: "start", behavior: reducedMotion() ? "auto" : "smooth" });
  };
  // A repeat jump to the same date must work even when its editor is already mounted.
  useEffect(() => {
    if (!selection?.reveal || !editor.current) return;
    grid.current?.focus({ preventScroll: true });
    setCursor(selection.anchor);
    setHover(null);
    editor.current.scrollIntoView({ block: "start", behavior: reducedMotion() ? "auto" : "smooth" });
  }, [selection]);

  const move = (day: number, stretch: boolean) => {
    const next = clamp(day);
    setCursor(next);
    if (stretch && editable) {
      const anchor = selection?.anchor ?? cursor ?? next;
      onSelect!({ start: Math.min(anchor, next), end: Math.max(anchor, next), anchor });
    }
    document.getElementById(`${id}-${next}`)?.scrollIntoView({ block: "nearest" });
  };
  const choose = (day: number, stretch = false) => {
    setCursor(day);
    if (!editable) return;
    if (stretch && selection) onSelect!({ start: Math.min(selection.anchor, day), end: Math.max(selection.anchor, day), anchor: selection.anchor });
    else if (selection && selection.start === day && selection.end === day) onSelect!(null);
    else onSelect!({ start: day, end: day, anchor: day });
  };
  const onKeyDown = (event: KeyboardEvent) => {
    // keys typed inside the inspector are the inspector's
    if (event.target !== event.currentTarget || event.altKey || event.metaKey || event.ctrlKey) return;
    if (!active) setActive(true);
    const at = cursor ?? home;
    const step: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 7, ArrowUp: -7 };
    if (event.key in step) {
      event.preventDefault();
      move(at + step[event.key], event.shiftKey);
    } else if (event.key === "Home") {
      event.preventDefault();
      move(home, event.shiftKey);
    } else if (event.key === "End") {
      event.preventDefault();
      move(to, event.shiftKey);
    } else if (event.key === "PageDown" || event.key === "PageUp") {
      event.preventDefault();
      const y = yearOf(at);
      const m = monthOf(at) + (event.key === "PageDown" ? 1 : -1);
      const target = m > 12 ? dayOf(y + 1, 1, 1) : m < 1 ? dayOf(y - 1, 12, 1) : dayOf(y, m, 1);
      move(target + Math.min(dateOf(at), daysInMonth(yearOf(target), monthOf(target))) - 1, event.shiftKey);
    } else if ((event.key === "Enter" || event.key === " ") && cursor !== null) {
      event.preventDefault();
      choose(cursor, event.shiftKey);
    } else if (event.key === "Escape" && selection) {
      event.preventDefault();
      onSelect?.(null);
    }
  };

  const readout = (() => {
    if (pointed === null) return holidaysOnly ? legend : null;
    const info = byDay.get(pointed);
    const parts: ReactNode[] = [<b key="d">{info ? describeDay(info, markOf(info, leave), restWord, leave.get(pointed)) : dateOf(pointed)}</b>];
    if (windowDays?.has(pointed)) parts.push("birthday leave may be used on it");
    if (pins?.has(pointed)) parts.push("fixed by you");
    else if (guards?.has(pointed)) parts.push("kept free of leave, by you");
    if (looked) parts.push(<span key="p">{looked.text}</span>);
    return parts.map((part, i) => (
      <span key={i}>
        {i > 0 && <span className={s.sep}> · </span>}
        {part}
      </span>
    ));
  })();

  // the inspector stays under the month it opened for while a new range is dragged: nothing moves under the pointer
  const anchorKey = selection ? `${yearOf(selection.anchor)}-${monthOf(selection.anchor)}` : null;

  return (
    <div className={s.year}>
      {editable && (
        <div className={s.yearNav}>
          {rows.length > 1 && (
            <select
              className={s.jump}
              aria-label="Jump to month"
              value=""
              onChange={(event) => {
                if (event.target.value) jump(Number(event.target.value));
              }}
            >
              <option value="" disabled>Jump to month</option>
              {rows.map(({ year, month }) => {
                const firstDay = dayOf(year, month, 1);
                return <option key={firstDay} value={Math.max(firstDay, from)}>{MONTHS[month - 1]} {year}</option>;
              })}
            </select>
          )}
          <details className={s.key}>
            <summary>Calendar key</summary>
            {legend}
          </details>
          {stretch && <span className={s.yearRange}>{stretch}</span>}
        </div>
      )}
      <div
        ref={grid}
        className={s.planner}
        data-holidays={holidaysOnly || undefined}
        data-editable={editable || undefined}
        data-dragging={drag ? "" : undefined}
        role="grid"
        aria-label={label ?? (holidaysOnly ? "The year's holidays, a row per month" : "The year, a row per month. Arrow keys move between days, Enter chooses one, Shift with an arrow chooses a range.")}
        aria-activedescendant={active && cursor !== null ? `${id}-${cursor}` : undefined}
        tabIndex={0}
        onKeyDown={onKeyDown}
        onFocus={(event) => {
          if (event.target !== event.currentTarget || quiet.current) return;
          setActive(true);
          if (cursor === null || cursor < first || cursor > last) setCursor(selection?.anchor ?? focused?.start ?? home);
        }}
        onBlur={(event) => {
          if (event.target === event.currentTarget) setActive(false);
        }}
        onPointerLeave={() => setHover(null)}
      >
        <div className={s.row} role="row" data-head>
          <span className={s.rowLabel} role="columnheader">
            <span className="visually-hidden">Month</span>
          </span>
          {HEADER.map((letter, i) => (
            <span key={i} className={s.head} data-rest={!workdays.includes(weekdayOfColumn(i)) || undefined} role="columnheader" aria-hidden="true">
              {letter}
            </span>
          ))}
        </div>
        {rows.map(({ year, month }) => {
          const start = dayOf(year, month, 1);
          const count = daysInMonth(year, month);
          const offset = mondayIndex(start);
          const holidays: { day: number; name: string; tentative: boolean }[] = [];
          const cells: ReactNode[] = [];
          for (let c = 0; c < offset; c++) cells.push(<span key={`pad${c}`} className={s.pad} />);
          for (let n = 0; n < count; n++) {
            const day = start + n;
            const info = byDay.get(day);
            if (!info) {
              cells.push(<span key={day} className={s.pad} />);
              continue;
            }
            const mark: Mark = markOf(info, leave);
            if (info.holiday && info.holiday.type !== "special-working" && (info.off || info.tentative || leave.has(day))) holidays.push({ day, name: info.holiday.name, tentative: info.tentative });
            const band = bandOf(day);
            const kind = leave.get(day);
            const prev = band && day - 1 >= band.start && dateOf(day) !== 1;
            const next = band && day + 1 <= band.end && n < count - 1;
            const inSel = !!live && day >= live.start && day <= live.end;
            const signal = holidaysOnly ? undefined : signals?.get(day);
            const occasion = holidaysOnly ? undefined : occasions?.get(day);
            // a suggestion outranks the best-deal dot on the same date: one mark per cell
            const opportunity = !holidaysOnly && !signal?.chance && (mark === "work" || mark === "leave") && day >= today && !!opportunities?.has(day);
            cells.push(
              <span
                key={day}
                id={`${id}-${day}`}
                role="gridcell"
                className={s.day}
                data-mark={mark}
                data-kind={kind}
                data-window={windowDays?.has(day) || undefined}
                data-heavy={opportunity || undefined}
                data-pin={(!holidaysOnly && pins?.has(day)) || undefined}
                data-guard={(!holidaysOnly && guards?.has(day) && !info.off) || undefined}
                data-past={day < today || undefined}
                data-out={day < from || day > to || undefined}
                data-band={band?.kind}
                data-l={band && !prev ? "" : undefined}
                data-r={band && !next ? "" : undefined}
                data-sel={inSel || undefined}
                data-sl={inSel && (day === live!.start || dateOf(day) === 1) ? "" : undefined}
                data-sr={inSel && (day === live!.end || n === count - 1) ? "" : undefined}
                data-cursor={active && cursor === day ? "" : undefined}
                data-c={(offset + n) % 7}
                data-today={day === today || undefined}
                data-chance={signal?.chance}
                data-hazard={signal?.hazard ? "" : undefined}
                data-add={adding.has(day) || undefined}
                data-release={releasing.has(day) || undefined}
                data-fresh={fresh?.has(day) || undefined}
                style={band ? ({ "--k": day - band.start } as CSSProperties) : undefined}
                aria-label={
                  describeDay(info, mark, restWord, kind) +
                  (pins?.has(day) ? ", fixed by you" : guards?.has(day) ? ", kept free of leave" : "") +
                  (signal?.hazard ? `, forecast: ${signal.hazard}` : signal?.sky === "rain" ? ", rain in the forecast" : "") +
                  (signal?.label ? `, suggested: ${signal.label}` : "") +
                  (occasion ? `, ${occasion.name}` : "")
                }
                aria-selected={editable ? inSel : band?.kind === "focus" || undefined}
                onPointerEnter={(event) => {
                  if (event.pointerType === "mouse") setHover(day);
                  const d = dragRef.current;
                  if (d && d.at !== day) setDrag({ ...d, at: day });
                }}
                onPointerLeave={(event) => {
                  // straight onto the next date: its own enter takes over, without a render of the whole year in between
                  const to = event.relatedTarget;
                  if (!(to instanceof Element && to.closest(`[id^="${id}-"]`))) setHover(null);
                }}
                onPointerDown={(event) => {
                  pointer.current = event.pointerType;
                  if (!editable || event.pointerType !== "mouse" || event.button !== 0 || event.shiftKey) return;
                  event.preventDefault();
                  // the press doesn't focus (that would start a text selection drag), so take it quietly: the arrow keys carry on from here, and the cursor ring waits for a key
                  quiet.current = true;
                  grid.current?.focus({ preventScroll: true });
                  quiet.current = false;
                  setCursor(day);
                  setDrag({ anchor: day, at: day });
                }}
                onClick={(event) => {
                  // a mouse press is a drag (of one day, if it didn't move); this is touch, a pen, the keyboard or Shift
                  if (pointer.current === "mouse" && editable && !event.shiftKey) {
                    pointer.current = "";
                    return;
                  }
                  pointer.current = "";
                  choose(day, event.shiftKey);
                }}
              >
                {dateOf(day)}
                {signal?.sky ? <SkyMark sky={signal.sky} /> : signal?.chance === "great" ? <SkyMark sky="sun" /> : null}
                {occasion && <OccasionGlyph glyph={occasion.glyph} />}
              </span>,
            );
          }
          for (let c = offset + count; c < COLUMNS; c++) cells.push(<span key={`end${c}`} className={s.pad} data-tail />);
          const key = `${year}-${month}`;
          return (
            <Fragment key={key}>
              <div className={s.row} role="row">
                <span className={s.rowLabel} role="rowheader">
                  {MONTHS[month - 1]}
                  <span className={s.rowYear} data-first={month === 1 || start === first || undefined}> {year}</span>
                  {seasons?.get(key) && (
                    <span className={s.season} data-level={seasons.get(key)!.level} title={seasons.get(key)!.word}>
                      <span aria-hidden="true">{seasons.get(key)!.block}</span>
                      <span className="visually-hidden">, {seasons.get(key)!.word}</span>
                    </span>
                  )}
                </span>
                {WEEK.map((letter, i) => (
                  <span key={`w${i}`} className={s.mini} data-rest={!workdays.includes(weekdayOfColumn(i)) || undefined} aria-hidden="true">
                    {letter}
                  </span>
                ))}
                {cells}
                {names && holidays.length > 0 && (
                  <span className={s.names} aria-hidden="true">
                    {holidays.map((h, i) => (
                      <span key={h.day} title={h.name}>
                        {i > 0 && <span className={s.sep}> · </span>}
                        <span className={s.nameDay}>{dateOf(h.day)}</span>&nbsp;{shortName(h.name)}
                        {h.tentative && "?"}
                      </span>
                    ))}
                  </span>
                )}
              </div>
              {inspector && anchorKey === key && (
                <div ref={editor} className={s.inspectRow} role="row" data-stale={drag ? "" : undefined} onPointerEnter={() => setHover(null)}>
                  <div role="gridcell" aria-colspan={COLUMNS + 1} className={s.inspectCell}>
                    {inspector}
                  </div>
                </div>
              )}
            </Fragment>
          );
        })}
      </div>
      <p className={s.readout} aria-live={active ? "polite" : "off"}>
        {readout}
      </p>
    </div>
  );
}

/** The key: a sample day of each kind actually on screen, drawn the way the calendar draws it. */
export function Legend({
  marks,
  heavy,
  restWord,
  kinds = [],
  window = false,
  plan = true,
  pinned = false,
  guarded = false,
  chance = false,
  hazard = false,
  rain = false,
  occasions = false,
}: {
  marks: ReadonlySet<Mark>;
  heavy: boolean;
  restWord: string;
  kinds?: readonly Category[];
  window?: boolean;
  plan?: boolean;
  pinned?: boolean;
  guarded?: boolean;
  /** Suggested dates are on screen. */
  chance?: boolean;
  /** A forecast hazard is on screen. */
  hazard?: boolean;
  /** Rain is drawn on a date. */
  rain?: boolean;
  /** Occasions are drawn. */
  occasions?: boolean;
}) {
  const leaveItems: [Mark, string, Category?][] =
    kinds.length > 1 || (kinds.length === 1 && kinds[0] !== "vacation") ? kinds.map((k) => ["leave", CATEGORY[k].name.toLowerCase(), k] as [Mark, string, Category]) : [["leave", "file leave"]];
  const items: [Mark, string, Category?][] = [
    ...leaveItems,
    ["holiday", "holiday"],
    ["local", "local holiday"],
    ["tentative", "not proclaimed yet"],
    ["company", "company day off"],
    ["rest", restWord],
    ["work", "working day"],
    ["special", "special working day"],
    ["blocked", "no leave allowed"],
  ];
  return (
    <span className={s.legend}>
      {plan && (
        <span>
          <span className={s.swatch} data-mark="rest" data-band="plan" data-l="" data-r="" aria-hidden="true">
            8
          </span>{" "}
          a break in the plan
        </span>
      )}
      {items
        .filter(([mark]) => marks.has(mark))
        .map(([mark, label, kind]) => (
          <span key={`${mark}${kind ?? ""}`}>
            <span className={s.swatch} data-mark={mark} data-kind={kind} aria-hidden="true">
              8
            </span>{" "}
            {label}
          </span>
        ))}
      {pinned && (
        <span>
          <span className={s.swatch} data-mark="leave" data-pin="" aria-hidden="true">
            8
          </span>{" "}
          fixed by you
        </span>
      )}
      {guarded && (
        <span>
          <span className={s.swatch} data-mark="work" data-guard="" aria-hidden="true">
            8
          </span>{" "}
          kept free
        </span>
      )}
      {heavy && (
        <span>
          <span className={s.swatch} data-mark="work" data-heavy="" aria-hidden="true">
            8
          </span>{" "}
          one of the year's best deals
        </span>
      )}
      {chance && (
        <span>
          <span className={s.swatch} data-mark="work" data-chance="good" aria-hidden="true">
            8
          </span>{" "}
          suggested by the forecast
        </span>
      )}
      {occasions && (
        <span>
          <span className={s.swatch} data-mark="work" aria-hidden="true">
            8<OccasionGlyph glyph="heart" />
          </span>{" "}
          an occasion: tap it
        </span>
      )}
      {rain && (
        <span>
          <span className={s.swatch} data-mark="work" aria-hidden="true">
            8<SkyMark sky="rain" />
          </span>{" "}
          rain in the forecast
        </span>
      )}
      {hazard && (
        <span>
          <span className={s.swatch} data-mark="work" data-hazard="" aria-hidden="true">
            8<SkyMark sky="storm" />
          </span>{" "}
          severe weather forecast
        </span>
      )}
      {window && (
        <span>
          <span className={s.swatch} data-mark="work" data-window="" aria-hidden="true">
            8
          </span>{" "}
          birthday leave allowed
        </span>
      )}
    </span>
  );
}
