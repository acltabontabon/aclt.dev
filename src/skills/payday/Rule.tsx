import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { useLayoutEffectInBrowser } from "../hooks";
import { shortDate, WEEKDAYS, WEEKDAYS_SHORT, weekday } from "../lib/days";
import { nominalDays, WEEKDAY_NAMES, type Rule, type Schedule } from "./schedule";
import { ADJUSTS, adjustLabel, dayLabel, FREQUENCIES, frequencyLabel, hourLabel, hourPhrase, offLabel, WEEK_ORDER, type Frequency } from "./words";
import c from "./payday.module.css";

/**
 * The pay rule as one sentence you can edit where it stands:
 *   "Twice a month, on the 15th and month-end · on a weekend or holiday,
 *    the business day before · counting to the start of payday"
 * Each underlined word opens what it can be. Pointing at a choice with a
 * mouse, or moving to it with the keyboard, previews it on the seascape and
 * the coast; choosing it keeps it. A finger only ever chooses: a preview can
 * move the page, and the tap would land on another day than the one touched.
 */

type Preview = (rule: Rule | null) => void;

/** One editable word and the small panel it opens. */
function Phrase({
  label,
  shown,
  open,
  setOpen,
  onPreview,
  children,
  wide,
}: {
  label: string;
  shown: ReactNode;
  open: boolean;
  setOpen: (open: boolean) => void;
  onPreview: Preview;
  children: (close: () => void) => ReactNode;
  wide?: boolean;
}) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [shift, setShift] = useState(0);

  const close = (refocus = true) => {
    setOpen(false);
    onPreview(null);
    if (refocus) button.current?.focus();
  };

  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      if (!panel.current?.contains(e.target as Node) && !button.current?.contains(e.target as Node)) close(false);
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- close only touches stable refs and setters
  }, [open]);

  // keep the panel on screen, before it is painted: measured without the shift it opened with (the last opening's)
  useLayoutEffectInBrowser(() => {
    const el = panel.current;
    if (!open || !el) return;
    const before = el.style.translate;
    el.style.translate = "0px 0px";
    const r = el.getBoundingClientRect();
    el.style.translate = before;
    const over = r.right - (document.documentElement.clientWidth - 12);
    setShift(over > 0 ? -Math.min(over, r.left - 12) : 0);
  }, [open]);

  // and put focus on the current choice
  useEffect(() => {
    if (!open || !panel.current) return;
    const current = panel.current.querySelector<HTMLElement>("[data-opt][aria-pressed='true'], [data-opt][aria-checked='true']") ?? panel.current.querySelector<HTMLElement>("[data-opt]");
    current?.focus({ preventScroll: true });
    // the whole panel, above the prompt docked at the foot of the screen
    panel.current.scrollIntoView?.({ block: "nearest", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }, [open]);

  /** Arrow keys move between choices, row by row in a grid. */
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Escape") {
      e.preventDefault();
      close();
      return;
    }
    const keys: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 0, ArrowUp: 0 };
    if (e.altKey || e.metaKey || e.ctrlKey || !(e.key in keys) || !panel.current) return;
    const options = [...panel.current.querySelectorAll<HTMLElement>("[data-opt]:not(:disabled)")];
    const at = options.indexOf(document.activeElement as HTMLElement);
    if (at < 0) return;
    e.preventDefault();
    const grid = (document.activeElement as HTMLElement).closest<HTMLElement>("[data-cols]");
    const cols = grid ? Number(grid.dataset.cols) : 1;
    const step = e.key === "ArrowDown" ? cols : e.key === "ArrowUp" ? -cols : keys[e.key];
    const to = Math.min(options.length - 1, Math.max(0, at + step));
    options[to].focus();
  };

  return (
    <span className={c.phrase}>
      <button
        ref={button}
        type="button"
        className={c.word}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => (open ? close() : setOpen(true))}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" && !open) {
            e.preventDefault();
            setOpen(true);
          }
        }}
      >
        {shown}
      </button>
      {open && (
        <div
          ref={panel}
          id={id}
          className={c.panel}
          data-wide={wide || undefined}
          role="dialog"
          aria-label={label}
          onKeyDown={onKey}
          onPointerLeave={() => onPreview(null)}
          style={{ translate: `${shift}px 0` }}
        >
          <p className={c.panelLabel}>{label}</p>
          {children(close)}
        </div>
      )}
    </span>
  );
}

/** A choice in a panel that previews itself when pointed at or focused. */
function Opt({
  on,
  preview,
  choose,
  children,
  hint,
  disabled,
  title,
}: {
  on: boolean;
  preview: () => void;
  choose: () => void;
  children: ReactNode;
  hint?: string;
  disabled?: boolean;
  title?: string;
}) {
  return (
    <button
      type="button"
      data-opt
      className={c.opt}
      aria-pressed={on}
      disabled={disabled}
      title={title}
      onPointerEnter={(e) => !disabled && e.pointerType === "mouse" && preview()}
      onFocus={(e) => !disabled && e.currentTarget.matches(":focus-visible") && preview()}
      onClick={choose}
    >
      <span className={c.optLabel}>{children}</span>
      {hint && <span className={c.optHint}>{hint}</span>}
    </button>
  );
}

/** Day of the month: 1 to 31, and month-end. */
function DayGrid({
  value,
  min = 1,
  max = 31,
  allowLast,
  pick,
  preview,
}: {
  value: number | "last";
  min?: number;
  max?: number;
  allowLast: boolean;
  pick: (d: number | "last") => void;
  preview: (d: number | "last") => void;
}) {
  return (
    <>
      <div className={c.grid} data-cols={7} role="group" aria-label="Day of the month">
        {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
          <Opt
            key={d}
            on={value === d}
            disabled={d < min || d > max}
            preview={() => preview(d)}
            choose={() => pick(d)}
            title={d > 28 ? `The ${dayLabel(d)}, or the last day in shorter months` : undefined}
          >
            {d}
          </Opt>
        ))}
      </div>
      {allowLast && (
        <div className={c.list} data-cols={1}>
          <Opt on={value === "last"} preview={() => preview("last")} choose={() => pick("last")} hint="The 28th, 29th, 30th or 31st, whichever the month has.">
            month-end
          </Opt>
        </div>
      )}
    </>
  );
}

type Key = "frequency" | "first" | "second" | "day" | "weekday" | "anchor" | "off" | "adjust" | "hour";

export function RuleSentence({
  rule,
  setRule,
  onPreview,
  today,
  nextDay,
  initiallyOpen,
}: {
  rule: Rule;
  setRule: (rule: Rule) => void;
  onPreview: Preview;
  today: number | null;
  /** The next payday by the current rule, to keep a new rule anchored near it. */
  nextDay: number | null;
  initiallyOpen?: boolean;
}) {
  const [open, setOpenKey] = useState<Key | null>(initiallyOpen ? "frequency" : null);
  const s = rule.schedule;
  const phrase = (key: Key) => ({
    open: open === key,
    setOpen: (o: boolean) => setOpenKey(o ? key : null),
    onPreview,
  });
  const withSchedule = (schedule: Schedule): Rule => ({ ...rule, schedule });
  const commit = (next: Rule, close: () => void) => {
    setRule(next);
    close();
  };

  /** A sensible schedule of another kind, kept close to the payday people already expect. */
  const switchTo = (kind: Frequency): Schedule => {
    if (kind === s.kind) return s;
    if (kind === "semi-monthly") return { kind, first: 15, second: "last" };
    if (kind === "monthly") return { kind, day: "last" };
    if (kind === "weekly") return { kind, weekday: nextDay !== null ? weekday(nextDay) : 5 };
    return { kind, anchor: nextDay ?? today ?? 0 };
  };

  // every other week: the next date the countdown is going to, which is what people know. The date on the
  // calendar can already be behind it: a payday moved off a holiday arrives before its own day does
  const biweeklyNext = s.kind === "biweekly" && today !== null ? (nextDay ?? nominalDays(s, today, today + 13)[0]) : null;

  const schedulePart = (() => {
    const freq = (
      <Phrase label="How often" shown={frequencyLabel(s.kind)} {...phrase("frequency")} wide>
        {(close) => (
          <div className={c.list} data-cols={1}>
            {FREQUENCIES.map((f) => (
              <Opt key={f.id} on={s.kind === f.id} hint={f.hint} preview={() => onPreview(withSchedule(switchTo(f.id)))} choose={() => commit(withSchedule(switchTo(f.id)), close)}>
                {f.label}
              </Opt>
            ))}
          </div>
        )}
      </Phrase>
    );
    if (s.kind === "semi-monthly") {
      return (
        <>
          {freq}, on the{" "}
          <Phrase label="First payday of the month" shown={dayLabel(s.first)} {...phrase("first")}>
            {(close) => (
              <DayGrid
                value={s.first}
                max={s.second === "last" ? 30 : s.second - 1}
                allowLast={false}
                preview={(d) => onPreview(withSchedule({ ...s, first: d as number }))}
                pick={(d) => commit(withSchedule({ ...s, first: d as number }), close)}
              />
            )}
          </Phrase>{" "}
          and{" "}
          <Phrase label="Second payday of the month" shown={dayLabel(s.second)} {...phrase("second")}>
            {(close) => (
              <DayGrid
                value={s.second}
                min={s.first + 1}
                allowLast
                preview={(d) => onPreview(withSchedule({ ...s, second: d }))}
                pick={(d) => commit(withSchedule({ ...s, second: d }), close)}
              />
            )}
          </Phrase>
        </>
      );
    }
    if (s.kind === "monthly") {
      return (
        <>
          {freq}, {s.day === "last" ? "at" : "on the"}{" "}
          <Phrase label="Payday of the month" shown={dayLabel(s.day)} {...phrase("day")}>
            {(close) => (
              <DayGrid
                value={s.day}
                allowLast
                preview={(d) => onPreview(withSchedule({ kind: "monthly", day: d }))}
                pick={(d) => commit(withSchedule({ kind: "monthly", day: d }), close)}
              />
            )}
          </Phrase>
        </>
      );
    }
    if (s.kind === "weekly") {
      return (
        <>
          {freq}, on{" "}
          <Phrase label="Payday of the week" shown={`${WEEKDAY_NAMES[s.weekday]}s`} {...phrase("weekday")}>
            {(close) => (
              <div className={c.grid} data-cols={7} role="group" aria-label="Weekday">
                {WEEK_ORDER.map((d) => (
                  <Opt
                    key={d}
                    on={s.weekday === d}
                    preview={() => onPreview(withSchedule({ kind: "weekly", weekday: d }))}
                    choose={() => commit(withSchedule({ kind: "weekly", weekday: d }), close)}
                    title={WEEKDAY_NAMES[d]}
                  >
                    {WEEKDAYS[d]}
                  </Opt>
                ))}
              </div>
            )}
          </Phrase>
        </>
      );
    }
    // every two weeks: pick the next payday from the coming fortnight
    const start = today ?? s.anchor;
    const lead = (weekday(start) + 6) % 7; // Monday-first padding
    const shownDays = Math.max(14, biweeklyNext !== null ? biweeklyNext - start + 1 : 0);
    return (
      <>
        {freq}, next on{" "}
        <Phrase label="Your next payday" shown={biweeklyNext !== null ? shortDate(biweeklyNext) : shortDate(s.anchor)} {...phrase("anchor")}>
          {(close) => (
            <>
              <div className={c.grid} data-cols={7} role="group" aria-label="The next two weeks">
                {WEEK_ORDER.map((d) => (
                  <span key={d} className={c.gridHead} aria-hidden="true">
                    {WEEKDAYS_SHORT[d]}
                  </span>
                ))}
                {Array.from({ length: lead }, (_, i) => (
                  <span key={`pad${i}`} aria-hidden="true" />
                ))}
                {Array.from({ length: shownDays }, (_, i) => start + i).map((d) => (
                  <Opt
                    key={d}
                    on={biweeklyNext === d}
                    title={shortDate(d, true)}
                    preview={() => onPreview(withSchedule({ kind: "biweekly", anchor: d }))}
                    choose={() => commit(withSchedule({ kind: "biweekly", anchor: d }), close)}
                  >
                    {shortDate(d).split(" ")[1]}
                  </Opt>
                ))}
              </div>
              <p className={c.panelHint}>The rest follow every 14 days, before and after it.</p>
            </>
          )}
        </Phrase>
      </>
    );
  })();

  const offPhrase = (
    <Phrase label="Not a business day" shown={offLabel(rule)} {...phrase("off")} wide>
      {() => (
        <>
          <div className={c.grid} data-cols={7} role="group" aria-label="Rest days">
            {WEEK_ORDER.map((d) => {
              const on = rule.restDays.includes(d);
              return (
                <button
                  key={d}
                  type="button"
                  data-opt
                  className={c.opt}
                  aria-pressed={on}
                  title={`${WEEKDAY_NAMES[d]}: ${on ? "a rest day" : "a business day"}`}
                  onClick={() => {
                    const next = on ? rule.restDays.filter((x) => x !== d) : [...rule.restDays, d].sort();
                    if (next.length < 7) setRule({ ...rule, restDays: next });
                  }}
                >
                  <span className={c.optLabel}>{WEEKDAYS[d]}</span>
                </button>
              );
            })}
          </div>
          <div className={c.list} data-cols={1}>
            <button type="button" data-opt className={c.opt} role="switch" aria-checked={rule.holidays} onClick={() => setRule({ ...rule, holidays: !rule.holidays })}>
              <span className={c.optLabel}>
                <span className={c.check} aria-hidden="true">
                  {rule.holidays ? "●" : "○"}
                </span>{" "}
                Philippine holidays
              </span>
              <span className={c.optHint}>Regular holidays and special non-working days, as proclaimed. Special working days stay business days.</span>
            </button>
          </div>
        </>
      )}
    </Phrase>
  );

  const adjustPhrase = (
    <Phrase label="When it lands on one" shown={adjustLabel(rule.adjust)} {...phrase("adjust")} wide>
      {(close) => (
        <div className={c.list} data-cols={1}>
          {ADJUSTS.map((a) => (
            <Opt key={a.id} on={rule.adjust === a.id} hint={a.hint} preview={() => onPreview({ ...rule, adjust: a.id })} choose={() => commit({ ...rule, adjust: a.id }, close)}>
              {a.label}
            </Opt>
          ))}
        </div>
      )}
    </Phrase>
  );

  return (
    <div className={c.rule}>
      <span className={c.clause}>{schedulePart}</span>
      <span className={c.sep} aria-hidden="true">
        {" · "}
      </span>
      <span className={c.clause}>
        {rule.adjust === "none" ? (
          <>
            paid on the {adjustPhrase}, even on a {offPhrase}
          </>
        ) : (
          <>
            on a {offPhrase}, the {adjustPhrase}
          </>
        )}
      </span>
      <span className={c.sep} aria-hidden="true">
        {" · "}
      </span>
      <span className={c.clause}>
        counting to{" "}
        <Phrase label="When the money usually lands" shown={hourPhrase(rule.hour)} {...phrase("hour")}>
          {(close) => (
            <>
              <div className={c.grid} data-cols={6} role="group" aria-label="Hour">
                {Array.from({ length: 24 }, (_, h) => (
                  <Opt key={h} on={rule.hour === h} preview={() => onPreview({ ...rule, hour: h })} choose={() => commit({ ...rule, hour: h }, close)} title={hourLabel(h)}>
                    {String(h).padStart(2, "0")}
                  </Opt>
                ))}
              </div>
              <p className={c.panelHint}>The hour the countdown ends, on your clock. Not sure? 00 is the start of the day.</p>
            </>
          )}
        </Phrase>
      </span>
    </div>
  );
}
