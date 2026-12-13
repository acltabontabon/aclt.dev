import type { CSSProperties } from "react";
import { dateOf, monthOf, MONTHS, WEEKDAYS_SHORT, weekday, yearOf } from "../lib/days";
import type { DayInfo, Window } from "./plan";
import c from "./calendar.module.css";

/**
 * Calendars drawn in characters. Each day is a cell: weekday, date and a
 * two-character bar whose texture says what kind of day it is, so the
 * difference survives colour blindness and the Paper theme alike.
 */

export type Mark = "leave" | "holiday" | "tentative" | "rest" | "work" | "blocked" | "special";

const MARK: Record<Mark, { bar: string; label: string }> = {
  leave: { bar: "██", label: "file leave" },
  holiday: { bar: "▓▓", label: "holiday" },
  tentative: { bar: "▒▒", label: "tentative holiday" },
  rest: { bar: "░░", label: "rest day" },
  work: { bar: "··", label: "working day" },
  special: { bar: "·▪", label: "special working day" },
  blocked: { bar: "××", label: "can't take leave" },
};

function markOf(info: DayInfo, leave: ReadonlySet<number>): Mark {
  if (leave.has(info.day)) return "leave";
  if (info.tentative) return "tentative";
  if (info.kind === "holiday" || info.kind === "company-off") return "holiday";
  if (info.kind === "rest") return "rest";
  if (info.blocked) return "blocked";
  if (info.holiday?.type === "special-working") return "special";
  return "work";
}

function describe(info: DayInfo, mark: Mark): string {
  const date = `${["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][weekday(info.day)]} ${dateOf(info.day)} ${MONTHS[monthOf(info.day) - 1]}`;
  const what = info.holiday && mark !== "leave" ? `${MARK[mark].label}: ${info.holiday.name}` : MARK[mark].label;
  return `${date}, ${what}`;
}

/** One break with a couple of days of context either side. */
export function Strip({ days, window, context = 2, animate = true }: { days: readonly DayInfo[]; window: Window; context?: number; animate?: boolean }) {
  const leave = new Set(window.leave);
  const shown = days.filter((d) => d.day >= window.start - context && d.day <= window.end + context);
  let lastMonth = -1;
  return (
    <div className={c.strip} data-animate={animate || undefined} role="list" aria-label="Days around this break">
      {shown.map((info, i) => {
        const mark = markOf(info, leave);
        const inside = info.day >= window.start && info.day <= window.end;
        const month = monthOf(info.day);
        const label = month !== lastMonth ? `${MONTHS[month - 1]}${month === 1 || i === 0 ? ` ${String(yearOf(info.day)).slice(2)}` : ""}` : "";
        lastMonth = month;
        return (
          <span
            key={info.day}
            role="listitem"
            className={c.day}
            data-mark={mark}
            data-inside={inside || undefined}
            style={{ "--i": i } as CSSProperties}
            aria-label={describe(info, mark)}
            title={info.holiday ? info.holiday.name : undefined}
          >
            <span className={c.month} aria-hidden="true">
              {label || " "}
            </span>
            <span className={c.wd} aria-hidden="true">
              {WEEKDAYS_SHORT[weekday(info.day)]}
            </span>
            <span className={c.date} aria-hidden="true">
              {String(dateOf(info.day)).padStart(2, " ")}
            </span>
            <span className={c.cellBar} aria-hidden="true">
              {MARK[mark].bar}
            </span>
          </span>
        );
      })}
    </div>
  );
}

export function Legend({ marks = ["leave", "holiday", "tentative", "rest", "work", "special"] }: { marks?: Mark[] }) {
  return (
    <p className={c.legend} aria-label="Legend">
      {marks.map((mark) => (
        <span key={mark} data-mark={mark}>
          <span className={c.cellBar} aria-hidden="true">
            {MARK[mark].bar}
          </span>{" "}
          {MARK[mark].label}
        </span>
      ))}
    </p>
  );
}

/** A whole year, a row per month, a character per day, with the chosen breaks lit. */
export function YearGrid({ days, chosen, year }: { days: readonly DayInfo[]; chosen: readonly Window[]; year: number }) {
  const leave = new Set(chosen.flatMap((w) => w.leave));
  const inBreak = (day: number) => chosen.some((w) => day >= w.start && day <= w.end);
  const months = Array.from({ length: 12 }, (_, m) => days.filter((d) => yearOf(d.day) === year && monthOf(d.day) === m + 1));
  const glyph: Record<Mark, string> = { leave: "█", holiday: "▓", tentative: "▒", rest: "░", work: "·", special: "▪", blocked: "×" };
  return (
    <div className={c.year} aria-hidden="true">
      {months.map((month, m) => (
        <div key={m} className={c.yearRow}>
          <span className={c.yearLabel}>{MONTHS[m]}</span>
          <span>
            {month.map((info) => {
              const mark = markOf(info, leave);
              return (
                <span key={info.day} data-mark={mark} data-break={inBreak(info.day) || undefined}>
                  {glyph[mark]}
                </span>
              );
            })}
          </span>
        </div>
      ))}
    </div>
  );
}
