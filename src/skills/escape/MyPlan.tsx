import type { ReactNode } from "react";
import { dateOf, MONTHS, monthOf, shortDate } from "../lib/days";
import type { Conflict } from "./around";
import { CATEGORY, type Category } from "./leave";
import type { Window } from "./plan";
import { fullSpan } from "./suggest";
import { runsOf } from "./tally";
import { plural } from "./words";
import n from "./now.module.css";

/**
 * My plan: what is saved, as something to file. Per break the exact dates
 * that need leave, the kind, the days off in a row (which is never the same
 * number as the leave days, so they are said apart) and the day back at
 * work; then what each balance has left, the dates being avoided, and the
 * exports. No jokes here: this is the part that goes to HR.
 */

const WHY: Record<Conflict["why"], (kind: string) => string> = {
  off: () => "it's a day off now, so it needs no leave",
  outside: () => "past where the calendar is known",
  blocked: () => "your employer's exceptions block leave on it",
  window: (kind) => `${kind} can't be used on it`,
  balance: (kind) => `not enough ${kind} for it`,
};

/** "Fri 12, Mon 15 Feb" and "Thu 30 Jan – Mon 3 Feb" for a run of several. */
function fileWords(days: readonly number[]): string {
  return runsOf(days)
    .map(([a, b]) => (a === b ? shortDate(a) : b - a === 1 ? `${shortDate(a)}, ${shortDate(b)}` : monthOf(a) === monthOf(b) ? `${shortDate(a).replace(` ${MONTHS[monthOf(a) - 1]}`, "")} – ${shortDate(b)}` : `${shortDate(a)} – ${shortDate(b)}`))
    .join(", ");
}

export function MyPlan({
  breaks,
  kindOf,
  backOf,
  left,
  underway,
  passed = 0,
  unkept,
  guards,
  conflicts,
  selected,
  onOpen,
  onAllow,
  onClear,
  history,
  exports,
  extras,
}: {
  /** Saved breaks, soonest first. */
  breaks: readonly Window[];
  kindOf: (day: number) => Category | undefined;
  backOf: (w: Window) => number | undefined;
  /** What each kind has left once the plan is taken out, in words. */
  left: string[];
  /** A trip that has already begun, and the day back: on, not missing from the plan. */
  underway?: { start: number; end: number; back?: number };
  /** Saved dates that have come and gone: spent, not missing. */
  passed?: number;
  /** This browser isn't keeping what is saved here: the plan has to leave the page another way. */
  unkept?: boolean;
  guards: readonly number[];
  conflicts: readonly Conflict[];
  selected?: number;
  onOpen: (w: Window) => void;
  onAllow: (day: number) => void;
  onClear: (days: readonly number[]) => void;
  history: ReactNode;
  exports: ReactNode;
  extras: ReactNode;
}) {
  const leave = breaks.reduce((sum, b) => sum + b.leave.length, 0);
  const off = breaks.reduce((sum, b) => sum + b.length, 0);
  return (
    <section className={n.plan} aria-label="My plan">
      <div className={n.planHead}>
        <h3 className={n.sectionTitle}>My plan</h3>
        {history}
      </div>
      {unkept && (
        <p className={n.warning} role="alert">
          This browser isn't letting the page keep anything, so this plan is gone once you leave. Copy the dates or add them to your calendar first.
        </p>
      )}
      {underway && (
        <p className={n.planSum}>
          <b>On now:</b> {fullSpan(underway.start, underway.end)}.{underway.back !== undefined ? ` Back ${shortDate(underway.back)}.` : ""}
        </p>
      )}
      {breaks.length === 0 ? (
        <p className={n.planEmpty}>{underway ? "Nothing else saved yet." : passed > 0 ? "Every date you saved has passed, and its leave is counted as taken." : "Nothing saved yet."} Dates you add land here, ready to file.</p>
      ) : (
        <>
          <p className={n.planSum}>
            <b>{plural(leave, "leave day")}</b> to file <span aria-hidden="true">→</span> <b>{plural(off, "day")} off</b> across {plural(breaks.length, "break")}.
          </p>
          <ol className={n.trips}>
            {breaks.map((b) => {
              const kinds = [...new Set(b.leave.map((d) => kindOf(d)).filter((k): k is Category => !!k))];
              const back = backOf(b);
              return (
                <li key={b.start} className={n.trip} data-on={selected === b.start || undefined}>
                  <button type="button" className={n.tripOpen} aria-label={`Show ${fullSpan(b.start, b.end)} on the calendar`} onClick={() => onOpen(b)}>
                    <span className={n.tripDates}>{fullSpan(b.start, b.end)}</span>
                    <span className={n.tripLength}>
                      {plural(b.length, "day")} off in a row
                    </span>
                  </button>
                  <span className={n.tripFile}>
                    File <b>{fileWords(b.leave)}</b>
                    <span className={n.dim}>
                      {" "}
                      · {plural(b.leave.length, "leave day")}, {kinds.map((k) => CATEGORY[k].name.toLowerCase()).join(" and ")}
                    </span>
                  </span>
                  {back !== undefined && <span className={n.tripBack}>Back {shortDate(back)}</span>}
                </li>
              );
            })}
          </ol>
        </>
      )}
      {left.length > 0 && (
        <p className={n.planLeft}>
          <span className={n.dim}>Left after this plan:</span> {left.join(" · ")}
        </p>
      )}
      {conflicts.length > 0 && (
        <div className={n.conflicts} role="status">
          <p>{plural(conflicts.length, "saved date doesn't", "saved dates don't")} count any more:</p>
          <ul>
            {conflicts.map((c) => (
              <li key={c.day}>
                {shortDate(c.day, true)} ({CATEGORY[c.category].short}): {WHY[c.why](CATEGORY[c.category].name.toLowerCase())}.
              </li>
            ))}
          </ul>
          <button type="button" className={n.quiet} onClick={() => onClear(conflicts.map((c) => c.day))}>
            Take {conflicts.length === 1 ? "it" : "them"} out of the plan
          </button>
        </div>
      )}
      {guards.length > 0 && (
        <p className={n.avoiding}>
          <span className={n.dim}>Avoiding:</span>{" "}
          {guards.map((d) => (
            <span key={d} className={n.avoided}>
              {dateOf(d)} {MONTHS[monthOf(d) - 1]}{" "}
              <button type="button" className={n.link} aria-label={`Allow leave on ${shortDate(d, true)} again`} onClick={() => onAllow(d)}>
                allow
              </button>
            </span>
          ))}
        </p>
      )}
      {exports}
      {extras}
    </section>
  );
}
