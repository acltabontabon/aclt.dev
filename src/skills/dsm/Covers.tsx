import { weekday } from "../lib/days";
import s from "./journal.module.css";

const LETTER = "SMTWTFS";
/** Days shown before a long gap is folded into a break. */
const RUN = 14;

/**
 * The days the briefing looks back on, as a strip: a ring for each day it
 * covers (presence only, never how much), a dot for the days between, and
 * today's "×" at the end. A long stretch with nothing on record is folded
 * into one break, said in days.
 */
export function Covers({ covered, today }: { covered: number[]; today: number }) {
  const first = covered.length ? covered[0] : today;
  const span = today - first;
  const folded = span > RUN;
  const days = folded ? [...covered, today] : Array.from({ length: span + 1 }, (_, i) => first + i);
  const step = 14;
  const gapAt = folded ? days.length - 1 : -1;
  const width = days.length * step + (folded ? 22 : 0);
  let x = 6;
  return (
    <svg className={s.covers} viewBox={`0 0 ${width} 26`} style={{ maxWidth: `${(width * 2.6) / 16}rem` }} aria-hidden="true">
      <line className={s.coversLine} x1="0" x2={width} y1="11" y2="11" />
      {days.map((day, i) => {
        if (i === gapAt) {
          const at = x;
          x += 22;
          return (
            <g key={`gap${day}`}>
              <text x={at + 5} y="8" textAnchor="middle" className={s.coversGap}>
                ≈
              </text>
              <text x={at + 5} y="24" textAnchor="middle">
                {today - covered[covered.length - 1] - 1}d
              </text>
              {renderDay(day, at + 18)}
            </g>
          );
        }
        const at = x;
        x += step;
        return <g key={day}>{renderDay(day, at)}</g>;
      })}
    </svg>
  );

  function renderDay(day: number, at: number) {
    const isToday = day === today;
    const on = covered.includes(day);
    return (
      <>
        {isToday ? (
          <text x={at} y="14.5" textAnchor="middle" className={s.coversToday}>
            ×
          </text>
        ) : on ? (
          <circle className={s.coversOn} cx={at} cy="11" r="4" />
        ) : (
          <circle className={s.coversOff} cx={at} cy="11" r="0.9" />
        )}
        <text x={at} y="24" textAnchor="middle">
          {LETTER[weekday(day)]}
        </text>
      </>
    );
  }
}
