import { useMemo, useState } from "react";
import { MONTHS, WEEKDAYS } from "../lib/days";
import { days, span, spanWords, type HistoryEntry } from "./engine";
import { profile } from "./scene";
import f from "./focus.module.css";

/**
 * The record: each day as a low line of hills, one per focus period, where
 * it happened on the day. Not a score: no streaks, no targets, no ratings.
 * Today's line sits under the picture; the week is one click away.
 */

const COL_MS = 5 * 60_000;
const COLS = (24 * 60) / 5;

/** Local midnight of the day `ms` falls on, and a day number for it. */
function localDay(ms: number) {
  const d = new Date(ms);
  return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000);
}
/** Local midnight, `back` days before the day `ms` falls on: by the calendar, so a day with a clock change is still one day. */
function midnight(ms: number, back = 0) {
  const d = new Date(ms);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - back).getTime();
}
const hhmm = (ms: number) => {
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};

/** Many dots as one path: a dot is a tiny circle. */
function dots(points: [number, number][], r: number): string {
  return points.map(([x, y]) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0`).join("");
}

function Line({ marks, dayStart, now, rows, label }: { marks: Parameters<typeof profile>[0]; dayStart: number; now: number | null; rows: number; label: string }) {
  const { height, whole } = useMemo(() => profile(marks, dayStart, COLS, COL_MS), [marks, dayStart]);
  const pitch = 2;
  const W = COLS * pitch;
  const H = rows * pitch + 2;
  const hills: [number, number][] = [];
  const faint: [number, number][] = [];
  const ground: [number, number][] = [];
  for (let c = 0; c < COLS; c++) {
    const x = c * pitch + 1;
    const n = Math.round(height[c] * rows);
    for (let k = 0; k < n; k++) (whole[c] ? hills : faint).push([x, H - 1 - k * pitch - pitch]);
    if (n === 0 && c % 2 === 0) ground.push([x, H - 1]);
  }
  const nowX = now !== null && now >= dayStart && now < dayStart + COLS * COL_MS ? ((now - dayStart) / COL_MS) * pitch : null;
  return (
    <svg className={f.line} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
      <path d={dots(ground, 0.42)} className={f.ground} />
      <path d={dots(faint, 0.5)} className={f.faint} />
      <path d={dots(hills, 0.55)} className={f.hill} />
      {nowX !== null && <rect x={nowX - 0.4} y={0} width={0.8} height={H} className={f.now} />}
      {marks.map((m) => (
        <rect key={m.start} x={((m.start - dayStart) / COL_MS) * pitch} y={0} width={Math.max(2, ((m.end - m.start) / COL_MS) * pitch)} height={H} className={f.hit}>
          <title>{`${hhmm(m.start)}–${hhmm(m.end)} · ${span(m.spentMs)}${m.completed ? "" : ", ended early"}`}</title>
        </rect>
      ))}
    </svg>
  );
}

export function Record({ history, now, openWeek, onForget }: { history: HistoryEntry[]; now: number; openWeek: boolean; onForget: () => void }) {
  const [week, setWeek] = useState(openWeek);
  const [forgetting, setForgetting] = useState(false);
  const today = localDay(now);
  const list = useMemo(() => days(history, today, localDay, 7), [history, today]);
  const day = list[list.length - 1];
  const start = midnight(now);
  const total = list.reduce((sum, d) => sum + d.focusMs, 0);

  return (
    <section className={f.record} aria-label="Time given to focus">
      <p className={f.recordHead}>
        <span>
          {day.focusMs > 0 ? (
            <>
              Today, <span className={f.strong}>{span(day.focusMs)}</span> of attention
              {day.sessions > 0 && (
                <>
                  {" "}
                  across {day.sessions} session{day.sessions === 1 ? "" : "s"}
                </>
              )}
              .
            </>
          ) : (
            "Today's line is still flat."
          )}
        </span>
        <button type="button" className={f.quiet} aria-expanded={week} onClick={() => setWeek(!week)}>
          {week ? "just today" : "the week"}
        </button>
      </p>
      {!week && (
        <div className={f.today}>
          <Line marks={day.marks} dayStart={start} now={now} rows={9} label={`Today's focus periods, ${spanWords(day.focusMs)} in all`} />
          <p className={f.hours} aria-hidden="true">
            <span>00</span>
            <span>06</span>
            <span>12</span>
            <span>18</span>
            <span>24</span>
          </p>
        </div>
      )}
      {week && (
        <div className={f.week}>
          {list.map((d, i) => {
            const dayStart = midnight(now, list.length - 1 - i);
            const date = new Date(dayStart);
            const name = i === list.length - 1 ? "today" : `${WEEKDAYS[date.getDay()]} ${date.getDate()} ${MONTHS[date.getMonth()]}`;
            return (
              <div key={d.day} className={f.weekRow}>
                <span className={f.weekDay}>{name}</span>
                <Line marks={d.marks} dayStart={dayStart} now={i === list.length - 1 ? now : null} rows={5} label={`${name}: ${spanWords(d.focusMs)}`} />
                <span className={f.weekTotal}>{d.focusMs > 0 ? span(d.focusMs) : "·"}</span>
              </div>
            );
          })}
          <p className={f.recordFoot}>
            <span>{total > 0 ? `${span(total)} this week, kept only in this browser.` : "Nothing this week yet, kept only in this browser."}</span>
            {history.length > 0 &&
              (forgetting ? (
                <span>
                  All of it, for good?{" "}
                  <button
                    type="button"
                    className={f.quiet}
                    onClick={() => {
                      setForgetting(false);
                      onForget();
                    }}
                  >
                    forget it
                  </button>{" "}
                  ·{" "}
                  <button type="button" className={f.quiet} onClick={() => setForgetting(false)}>
                    keep it
                  </button>
                </span>
              ) : (
                <button type="button" className={f.quiet} onClick={() => setForgetting(true)}>
                  forget the record
                </button>
              ))}
          </p>
        </div>
      )}
    </section>
  );
}
