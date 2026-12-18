import type { CSSProperties } from "react";
import { dayOf, daysInMonth, MONTHS, weekday } from "../lib/days";
import type { DayInfo } from "./plan";
import s from "./escape.module.css";

/**
 * "Just one month": the next twelve as small calendars of dots, a dot per
 * date in its weekday column (working days ink, weekends hollow, holidays
 * amber), so a month with a long weekend in it is visible before it is
 * chosen. One tap plans only that month.
 */
export function Months({
  choices,
  value,
  infoOf,
  onPick,
}: {
  choices: { value: string; year: number; month: number }[];
  value: string | null;
  infoOf: (day: number) => DayInfo | undefined;
  onPick: (value: string) => void;
}) {
  return (
    <div className={s.months} role="group" aria-label="Or plan just one month">
      {choices.map((c, n) => {
        const first = dayOf(c.year, c.month, 1);
        const count = daysInMonth(c.year, c.month);
        // Monday first
        const lead = (weekday(first) + 6) % 7;
        let holidays = 0;
        const dots = Array.from({ length: count }, (_, i) => {
          const info = infoOf(first + i);
          const tone = info?.kind === "holiday" && info.off ? "holiday" : info?.off ? "off" : "work";
          if (tone === "holiday") holidays += 1;
          return tone;
        });
        const name = `${MONTHS[c.month - 1]}${n > 0 && c.month === 1 ? ` ${c.year}` : ""}`;
        return (
          <button
            key={c.value}
            type="button"
            className={s.monthTile}
            aria-pressed={value === c.value}
            aria-label={`Plan only ${MONTHS[c.month - 1]} ${c.year}${holidays ? `: ${holidays} holiday${holidays === 1 ? "" : "s"}` : ""}`}
            style={{ "--n": n } as CSSProperties}
            onClick={() => onPick(c.value)}
          >
            <span className={s.monthName}>{name}</span>
            <span className={s.monthDots} aria-hidden="true">
              {lead > 0 && <i style={{ gridColumn: `span ${lead}` }} data-tone="none" />}
              {dots.map((tone, i) => (
                <i key={i} data-tone={tone} />
              ))}
            </span>
          </button>
        );
      })}
    </div>
  );
}
