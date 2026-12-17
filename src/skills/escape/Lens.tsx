import { Fragment, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { copyText } from "../hooks";
import { dateOf, MONTHS, monthOf, shortDate, WEEKDAYS_SHORT, weekday, yearOf } from "../lib/days";
import { CATEGORIES, CATEGORY, type Category } from "./leave";
import { leaveRuns } from "./export";
import { runLabel, spanLabel } from "./words";
import { breakdown, type DayInfo, type Window } from "./plan";
import { backLabel, distance, headline, longSpan } from "./tally";
import { describeDay, markOf, mondayIndex } from "./marks";
import s from "./escape.module.css";

/**
 * One break, close up. The days are drawn as a strip with a little context
 * either side; inside the break their bars join into one continuous stretch,
 * textured by what each day is, so you can see at a glance which days you pay
 * for (solid, in the colour of the kind of leave) and which were already
 * yours. What-if days are dotted outlines, never solid.
 */

const CONTEXT = 2;

function Action({ onClick, children, className }: { onClick: () => void; children: ReactNode; className?: string }) {
  return (
    <button type="button" className={className ?? s.action} onClick={onClick}>
      {children}
    </button>
  );
}

export function CopyAction({ text, children, className }: { text: string; children: ReactNode; className?: string }) {
  const [done, setDone] = useState<null | boolean>(null);
  // one timer: a second copy keeps its word for the whole time, and nothing fires after the button is gone
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  return (
    <Action
      className={className}
      onClick={async () => {
        setDone(await copyText(text));
        window.clearTimeout(timer.current);
        timer.current = window.setTimeout(() => setDone(null), 1600);
      }}
    >
      <span aria-live="polite">{done === null ? children : <span className={s.done}>{done ? "copied" : "couldn't copy"}</span>}</span>
    </Action>
  );
}

const NONE: ReadonlyMap<number, Category> = new Map();

const kindWord = (category: Category, n: number) => `${n} ${CATEGORY[category].short}`;

export function Lens({
  w,
  byDay,
  kicker,
  alternative,
  restWord,
  onBack,
  categoryOf,
  maybe: maybeDays,
  back,
  backNote,
  paydays,
  sky,
  itinerary,
  discover,
  today,
  annotation,
  actions,
  footer,
}: {
  w: Window;
  byDay: ReadonlyMap<number, DayInfo>;
  kicker: ReactNode;
  /** Explored by pointing at the calendar, not part of the plan. */
  alternative: boolean;
  restWord: string;
  onBack: () => void;
  categoryOf: (day: number) => Category | undefined;
  /** Hypothetical days near the break, by kind: drawn dotted, never counted. */
  maybe?: ReadonlyMap<number, Category>;
  /** The day back at work. */
  back?: { day: number; known: boolean };
  /** How the way back goes: "1 working day, then a day off". */
  backNote?: string;
  /** Paydays near the break: marked under their day. */
  paydays?: ReadonlySet<number>;
  /** The weather under each day: a glyph, its judgement, and what kind of evidence it is. */
  sky?: ReadonlyMap<number, { glyph: string; level: string; horizon: string; label: string }>;
  itinerary?: ReactNode;
  /** The discoveries: next, longest, best return, one credit. */
  discover?: ReactNode;
  today: number;
  /** The birthday's moment, the weather: things about this break. */
  annotation?: ReactNode;
  actions: ReactNode;
  footer?: ReactNode;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const leave = new Set(w.leave);
  const shown: DayInfo[] = [];
  for (let day = w.start - CONTEXT; day <= w.end + CONTEXT; day++) {
    const info = byDay.get(day);
    if (info) shown.push(info);
  }
  const parts = breakdown(w, shown, categoryOf);
  const hovered = hover === null ? undefined : byDay.get(hover);
  const maybe = maybeDays ?? NONE;
  const caption = hovered
    ? maybe.has(hovered.day)
      ? `${describeDay(hovered, markOf(hovered, leave), restWord)}: a what-if ${CATEGORY[maybe.get(hovered.day)!].short} day, not in the plan`
      : describeDay(hovered, markOf(hovered, leave), restWord, categoryOf(hovered.day))
    : parts.names.length > 0
      ? `${parts.names.length === 1 ? parts.names[0] : `${parts.names.slice(0, -1).join(", ")} and ${parts.names[parts.names.length - 1]}`} ${parts.names.length === 1 ? "does" : "do"} most of the work.`
      : parts.leave === 0
        ? "Just a weekend that's longer than it looks."
        : `No holidays here: just ${restWord === "weekend" ? "weekends" : "rest days"} and leave.`;
  const kinds = CATEGORIES.filter((c) => (parts.byCategory[c] ?? 0) > 0).map((c) => [c, parts.byCategory[c]!] as [Category, number]);
  const runs = leaveRuns(w.leave.map((day) => ({ day, category: categoryOf(day) ?? "vacation" })));
  const byKind = [...new Set(runs.map((r) => r.category))];
  const line = headline(w);

  let lastMonth = -1;
  return (
    <section className={s.lens} aria-label={`${alternative ? "An alternative" : "The escape"}: ${spanLabel(w.start, w.end)}`}>
      {discover}
      {itinerary}
      <div className={s.lensHead}>
        <p className={s.lensKicker}>
          <span>{kicker}</span>
          {alternative && (
            <button type="button" className={s.action} onClick={onBack}>
              back to the plan
            </button>
          )}
        </p>
        <h2 className={s.headline}>
          <span data-part={w.leave.length > 0 ? "file" : "free"}>{line[0]}</span> <span>{line[1]}</span>
        </h2>
        <p className={s.lensRange}>
          {longSpan(w.start, w.end)}
          <span className={s.when}> · {distance(today, w)}</span>
        </p>
        <p className={s.sum}>
          {kinds.length === 0 && <span data-part="leave">no leave</span>}
          {kinds.map(([category, n], i) => (
            <Fragment key={category}>
              {i > 0 && " + "}
              <span data-part="leave" data-kind={category}>
                {kindWord(category, n)}
              </span>
            </Fragment>
          ))}
          {parts.rest > 0 && (
            <>
              {" + "}
              <span data-part="rest">
                {parts.rest} {restWord === "weekend" ? (parts.rest === 1 ? "weekend day" : "weekend days") : parts.rest === 1 ? "rest day" : "rest days"}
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
          <span data-part="total">{w.length === 1 ? "1 day" : `${w.length} days`}</span>
          {w.begun < w.start && (
            <span className={s.dim}>
              {" "}
              ({w.begun <= today ? "under way since" : "begins"} {shortDate(w.begun)}; counted from {w.start === today ? "today" : `${shortDate(w.start)}, where this plan starts`})
            </span>
          )}
        </p>
        {back && (
          <p className={s.backLine}>
            Back to civilization on <span className={s.back}>{backLabel(back.day, w.end)}</span>.{backNote && <span className={s.dim}> {backNote.charAt(0).toUpperCase() + backNote.slice(1)}.</span>}
            {!back.known && <span className={s.dim}> Unless {yearOf(back.day)}'s proclamation makes it a holiday.</span>}
          </p>
        )}
      </div>
      <ol className={s.strip} key={`${w.start}-${w.end}`} data-weeks={shown.length > 16 || undefined} style={{ "--n": shown.length } as CSSProperties} onPointerLeave={() => setHover(null)}>
        {shown.map((info, i) => {
          const mark = markOf(info, leave);
          const inside = info.day >= w.start && info.day <= w.end;
          const month = monthOf(info.day);
          const label = month !== lastMonth ? `${MONTHS[month - 1]}${i === 0 || month === 1 ? ` ${yearOf(info.day)}` : ""}` : "";
          lastMonth = month;
          const what = maybe.get(info.day);
          const category = mark === "leave" ? categoryOf(info.day) : undefined;
          return (
            <li
              key={info.day}
              className={s.cell}
              data-mark={mark}
              data-kind={category}
              data-what={what}
              data-in={inside || undefined}
              data-top={i < 7 - mondayIndex(shown[0].day) || undefined}
              data-edge={info.day === w.start ? "start" : info.day === w.end ? "end" : undefined}
              style={{ "--i": inside ? info.day - w.start : 0, "--wd": mondayIndex(info.day) + 1 } as CSSProperties}
              aria-label={describeDay(info, mark, restWord, category) + (what ? `, what-if ${CATEGORY[what].short} day` : "") + (paydays?.has(info.day) ? ", payday" : "") + (sky?.has(info.day) ? `, ${sky.get(info.day)!.label}` : "")}
              data-pay={paydays?.has(info.day) || undefined}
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
              {paydays?.has(info.day) && (
                <span className={s.cellPay} aria-hidden="true">
                  ₱
                </span>
              )}
              <span className={s.cellTag} aria-hidden="true">
                {what ? "if" : mark === "leave" ? "file" : mark === "holiday" || mark === "company" ? "off" : mark === "tentative" ? "off?" : ""}
              </span>
              {sky && (
                <span className={s.cellSky} data-level={sky.get(info.day)?.level} data-horizon={sky.get(info.day)?.horizon} aria-hidden="true">
                  {sky.get(info.day)?.glyph ?? ""}
                </span>
              )}
            </li>
          );
        })}
      </ol>
      <p className={s.caption}>{caption}</p>
      {annotation}
      <div className={s.file}>
        <div className={s.fileDates}>
          {byKind.length > 0 ? (
            byKind.map((category) => (
              <p key={category} className={s.fileLine}>
                <span className={s.fileLabel}>File {CATEGORY[category].name.toLowerCase()}</span>
                {runs
                  .filter((r) => r.category === category)
                  .map((run, i) => (
                    <Fragment key={run.start}>
                      {i > 0 && <span className={s.and}> and </span>}
                      <span className={s.run} data-kind={category}>
                        {runLabel([run.start, run.end])}
                      </span>
                    </Fragment>
                  ))}
              </p>
            ))
          ) : null}
        </div>
        <div className={s.actions}>{actions}</div>
      </div>
      {footer}
    </section>
  );
}
