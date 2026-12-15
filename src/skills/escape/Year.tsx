import { useId, useMemo, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { dateOf, dayOf, daysInMonth, MONTHS } from "../lib/days";
import type { MonthRow } from "./calendar";
import type { DayInfo, Window } from "./plan";
import { CATEGORY, type Category } from "./leave";
import { describeDay, kindLabel, longDate, markOf, mondayIndex, shortName, type Mark } from "./marks";
import { spanLabel } from "./words";
import s from "./escape.module.css";

/**
 * The year as a wall planner: a row per month, every row shifted so the
 * weekdays line up, which turns the weekends into vertical stripes running
 * through the year. Holidays sit in them like knots; the breaks of the plan
 * are lit bands. Working days where a credit buys a lot are drawn heavier,
 * so the opportunities show before anyone asks. Point at any day to see the
 * best break around it; choose it to look at it close up.
 */

const COLUMNS = 37; // a month starting on Sunday, with 31 days, reaches column 37
const WEEK = ["M", "T", "W", "T", "F", "S", "S"];
const HEADER = Array.from({ length: COLUMNS }, (_, i) => WEEK[i % 7]);
/** Weekday of a Monday-first column. */
const weekdayOfColumn = (i: number) => (i + 1) % 7;

type Band = { w: Window; kind: "plan" | "focus" | "preview" };

export function Year({
  byDay,
  rows,
  chosen,
  leaveKinds,
  maybe,
  windowDays,
  picking = false,
  seasons,
  focused,
  explore,
  opportunity,
  today,
  from,
  to,
  onPick,
  restWord,
  workdays,
  names,
  holidaysOnly = false,
  legend,
}: {
  byDay: ReadonlyMap<number, DayInfo>;
  rows: readonly MonthRow[];
  chosen: readonly Window[];
  /** The plan's leave days, by kind. */
  leaveKinds: ReadonlyMap<number, Category>;
  /** What-if days, by kind: dotted, never part of the plan. */
  maybe: ReadonlyMap<number, Category>;
  /** Days a restricted kind (birthday leave) may be used on. */
  windowDays?: ReadonlySet<number>;
  /** Choosing a day marks it as a what-if instead of showing a break. */
  picking?: boolean;
  /** Each month's seasonal suitability for the chosen activity, as a block and a word: "2027-6". */
  seasons?: ReadonlyMap<string, { block: string; level: string; word: string }>;
  focused?: Window;
  explore: (day: number) => Window | undefined;
  opportunity: ReadonlyMap<number, number>;
  today: number;
  /** Breaks may start from `from` to `to`; the rest is drawn quieter. */
  from: number;
  to: number;
  onPick: (day: number) => void;
  restWord: string;
  /** Working weekdays, 0 = Sunday: the other columns are drawn as rest. */
  workdays: readonly number[];
  /** Holiday names beside each month. */
  names: boolean;
  /** The holidays perspective: no breaks, no opportunities. */
  holidaysOnly?: boolean;
  legend?: ReactNode;
}) {
  const id = useId();
  const [hover, setHover] = useState<number | null>(null);
  const [cursor, setCursor] = useState<number | null>(null);
  const [active, setActive] = useState(false);
  const pointed = hover ?? (active ? cursor : null);

  const leave = useMemo(() => (holidaysOnly ? new Map<number, Category>() : leaveKinds), [leaveKinds, holidaysOnly]);
  const inPlan = useMemo(() => {
    const map = new Map<number, Window>();
    if (!holidaysOnly) for (const w of chosen) for (let d = w.start; d <= w.end; d++) map.set(d, w);
    return map;
  }, [chosen, holidaysOnly]);

  const preview = useMemo(() => {
    if (pointed === null || holidaysOnly || picking) return undefined;
    return inPlan.get(pointed) ?? explore(pointed);
  }, [pointed, inPlan, explore, holidaysOnly, picking]);

  const bandOf = (day: number): Band | undefined => {
    if (holidaysOnly) return undefined;
    if (preview && day >= preview.start && day <= preview.end && !inPlan.has(day)) return { w: preview, kind: "preview" };
    const w = inPlan.get(day);
    if (!w) return undefined;
    const lit = (focused && focused.start === w.start) || (preview && preview.start === w.start);
    return { w, kind: lit ? "focus" : "plan" };
  };

  const first = dayOf(rows[0].year, rows[0].month, 1);
  const last = dayOf(rows[rows.length - 1].year, rows[rows.length - 1].month, daysInMonth(rows[rows.length - 1].year, rows[rows.length - 1].month));
  const move = (day: number) => {
    const next = Math.min(Math.max(day, Math.max(first, today)), last);
    setCursor(next);
    document.getElementById(`${id}-${next}`)?.scrollIntoView({ block: "nearest" });
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.altKey || event.metaKey || event.ctrlKey) return;
    const at = cursor ?? Math.max(from, today);
    const step: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 7, ArrowUp: -7 };
    if (event.key in step) {
      event.preventDefault();
      move(at + step[event.key]);
    } else if (event.key === "Home") {
      event.preventDefault();
      move(Math.max(from, today));
    } else if (event.key === "End") {
      event.preventDefault();
      move(to);
    } else if ((event.key === "Enter" || event.key === " ") && cursor !== null) {
      event.preventDefault();
      onPick(cursor);
    }
  };

  const readout = (() => {
    if (pointed === null) return legend;
    const info = byDay.get(pointed);
    if (!info) return longDate(pointed);
    const mark = markOf(info, leave);
    const parts: ReactNode[] = [<b key="d">{longDate(pointed)}</b>, kindLabel(info, mark, restWord, leave.get(pointed))];
    const what = maybe.get(pointed);
    if (what) parts.push(`a what-if ${CATEGORY[what].short} day, not in the plan`);
    if (windowDays?.has(pointed)) parts.push("birthday leave may be used today");
    if (pointed < today) parts.push("already behind you");
    else if (picking) parts.push(info.off ? "already a day off: nothing to mark" : what ? "choose again to unmark it" : "choose it to mark a what-if");
    else if (!holidaysOnly) {
      const inside = inPlan.get(pointed);
      if (inside) parts.push(`part of ${spanLabel(inside.start, inside.end)}, ${inside.length} days`);
      else if (preview)
        parts.push(
          <span key="p" className={s.readPreview}>
            best break here: {spanLabel(preview.start, preview.end)}, {preview.length} days for {preview.leave.length === 0 ? "no leave" : `${preview.leave.length} leave`}
          </span>,
        );
      else if (!info.off) parts.push(info.blocked ? "leave can't be filed" : "no break within your credits reaches this day");
    }
    return parts.map((part, i) => (
      <span key={i}>
        {i > 0 && <span className={s.sep}> · </span>}
        {part}
      </span>
    ));
  })();

  return (
    <div className={s.year}>
      <div
        className={s.planner}
        data-holidays={holidaysOnly || undefined}
        role="grid"
        aria-label={holidaysOnly ? "The year's holidays, a row per month" : "The year, a row per month. Arrow keys move between days; Enter shows the best break around one."}
        aria-activedescendant={active && cursor !== null ? `${id}-${cursor}` : undefined}
        tabIndex={0}
        onKeyDown={onKeyDown}
        onFocus={() => {
          setActive(true);
          if (cursor === null) setCursor(focused?.start ?? Math.max(from, today));
        }}
        onBlur={() => setActive(false)}
        onPointerLeave={() => setHover(null)}
      >
        <div className={s.row} role="row" data-head>
          <span className={s.rowLabel} role="columnheader"><span className="visually-hidden">Month</span></span>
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
            if (info.holiday && info.holiday.type !== "special-working" && (info.off || info.tentative || leave.has(day)))
              holidays.push({ day, name: info.holiday.name, tentative: info.tentative });
            const band = bandOf(day);
            const value = opportunity.get(day) ?? 0;
            const heavy = !holidaysOnly && mark === "work" && day >= today && value >= 4;
            const kind = leave.get(day);
            const what = maybe.get(day);
            const prev = band && day - 1 >= band.w.start && dateOf(day) !== 1;
            const next = band && day + 1 <= band.w.end && n < count - 1;
            cells.push(
              <span
                key={day}
                id={`${id}-${day}`}
                role="gridcell"
                className={s.day}
                data-mark={mark}
                data-kind={kind}
                data-what={what}
                data-window={windowDays?.has(day) || undefined}
                data-heavy={heavy || undefined}
                data-past={day < today || undefined}
                data-out={day < from || day > to || undefined}
                data-band={band?.kind}
                data-l={band && !prev ? "" : undefined}
                data-r={band && !next ? "" : undefined}
                data-cursor={active && cursor === day ? "" : undefined}
                data-c={(offset + n) % 7}
                data-today={day === today || undefined}
                style={band ? ({ "--k": day - band.w.start } as CSSProperties) : undefined}
                aria-label={describeDay(info, mark, restWord, kind) + (what ? `, what-if ${CATEGORY[what].short} day` : "")}
                aria-selected={band?.kind === "focus" || undefined}
                onPointerEnter={(event) => event.pointerType === "mouse" && setHover(day)}
                onClick={() => {
                  setCursor(day);
                  onPick(day);
                }}
              >
                {dateOf(day)}
              </span>,
            );
          }
          for (let c = offset + count; c < COLUMNS; c++) cells.push(<span key={`end${c}`} className={s.pad} data-tail />);
          return (
            <div key={`${year}-${month}`} className={s.row} role="row">
              <span className={s.rowLabel} role="rowheader">
                {MONTHS[month - 1]}
                {(month === 1 || (year === rows[0].year && month === rows[0].month)) && <span className={s.rowYear}> {String(year).slice(2)}</span>}
                {seasons?.get(`${year}-${month}`) && (
                  <span className={s.season} data-level={seasons.get(`${year}-${month}`)!.level} title={seasons.get(`${year}-${month}`)!.word}>
                    <span aria-hidden="true">{seasons.get(`${year}-${month}`)!.block}</span>
                    <span className="visually-hidden">, {seasons.get(`${year}-${month}`)!.word}</span>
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
export function Legend({ marks, heavy, restWord, kinds = [], whatIfs = [], window = false, plan = true }: { marks: ReadonlySet<Mark>; heavy: boolean; restWord: string; kinds?: readonly Category[]; whatIfs?: readonly Category[]; window?: boolean; plan?: boolean }) {
  const leaveItems: [Mark, string, Category?][] =
    kinds.length > 1 || (kinds.length === 1 && kinds[0] !== "vacation") ? kinds.map((k) => ["leave", `file ${CATEGORY[k].name.toLowerCase()}`, k] as [Mark, string, Category]) : [["leave", "file leave"]];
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
      {heavy && (
        <span>
          <span className={s.swatch} data-mark="work" data-heavy="" aria-hidden="true">
            8
          </span>{" "}
          one credit here buys 4+ days
        </span>
      )}
      {whatIfs.map((k) => (
        <span key={`what-${k}`}>
          <span className={s.swatch} data-mark="work" data-what={k} aria-hidden="true">
            8
          </span>{" "}
          what-if {CATEGORY[k].short}
        </span>
      ))}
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
