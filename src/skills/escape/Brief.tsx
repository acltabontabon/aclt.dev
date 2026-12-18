import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { MONTHS } from "../lib/days";
import { Count } from "./LeaveList";
import { monthKey, type MonthRef } from "./suggest";
import { plural } from "./words";
import n from "./now.module.css";

/**
 * The question, as one sentence with two phrases you can change: "Find me a
 * break in February 2027 using up to 1 leave day." Each phrase is a button
 * that looks like one (boxed, with a chevron) and opens its control right
 * under the sentence, never in a floating layer that a small screen could
 * clip. The budget is a limit on this search; it never changes a balance.
 */

export type Period = { kind: "month"; m: MonthRef; from?: Period } | { kind: "span"; word: string | null };

export interface SpanChoice {
  word: string;
  label: string;
}

export function Brief({
  period,
  periodLabel,
  months,
  spans,
  marked,
  budget,
  budgetMax,
  balanceNote,
  open,
  onOpen,
  onPeriod,
  onBudget,
  children,
}: {
  period: Period;
  periodLabel: string;
  months: readonly MonthRef[];
  spans: readonly SpanChoice[];
  /** Months with saved leave in them, as keys. */
  marked: ReadonlySet<string>;
  budget: number;
  budgetMax: number;
  balanceNote: string;
  open: "period" | "budget" | null;
  onOpen: (which: "period" | "budget" | null) => void;
  onPeriod: (p: Period) => void;
  onBudget: (n: number) => void;
  children?: ReactNode;
}) {
  const id = useId();
  const periodButton = useRef<HTMLButtonElement>(null);
  const budgetButton = useRef<HTMLButtonElement>(null);
  const [touched, setTouched] = useState(false);
  const close = (which: "period" | "budget") => {
    onOpen(null);
    (which === "period" ? periodButton : budgetButton).current?.focus({ preventScroll: true });
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== "Escape" || !open) return;
    event.stopPropagation();
    close(open);
  };
  const years = [...new Set(months.map((m) => m.year))];
  const month = period.kind === "month";
  return (
    <div className={n.brief} onKeyDown={onKeyDown}>
      <p className={n.ask}>
        {month ? "Find me a break in " : "Plan "}
        <button ref={periodButton} type="button" className={n.phrase} aria-expanded={open === "period"} aria-controls={open === "period" ? `${id}-period` : undefined} aria-label={`When: ${periodLabel}. Change`} onClick={() => onOpen(open === "period" ? null : "period")}>
          {periodLabel}
          <span className={n.chev} aria-hidden="true">
            ▾
          </span>
        </button>{" "}
        using{" "}
        <button ref={budgetButton} type="button" className={n.phrase} aria-expanded={open === "budget"} aria-controls={open === "budget" ? `${id}-budget` : undefined} aria-label={`Budget: up to ${plural(budget, "leave day")}. Change`} onClick={() => onOpen(open === "budget" ? null : "budget")}>
          up to {plural(budget, "leave day")}
          <span className={n.chev} aria-hidden="true">
            ▾
          </span>
        </button>
        .
      </p>
      {open === "period" && (
        <div id={`${id}-period`} className={n.picker} role="group" aria-label="When">
          <p className={n.pickerRow}>
            {spans.map((c) => (
              <button
                key={c.word}
                type="button"
                className={n.choice}
                aria-pressed={period.kind === "span" && (period.word ?? "") === c.word}
                onClick={() => {
                  onPeriod({ kind: "span", word: c.word });
                  close("period");
                }}
              >
                {c.label}
              </button>
            ))}
            <span className={n.dim}>the whole stretch at once, as a preview</span>
          </p>
          {years.map((year) => (
            <div key={year} className={n.pickerYear}>
              <span className={n.pickerLabel}>{year}</span>
              <span className={n.pickerMonths}>
                {months
                  .filter((m) => m.year === year)
                  .map((m) => (
                    <button
                      key={monthKey(m)}
                      type="button"
                      className={n.choice}
                      aria-pressed={period.kind === "month" && monthKey(period.m) === monthKey(m)}
                      aria-label={`${MONTHS[m.month - 1]} ${m.year}${marked.has(monthKey(m)) ? ", has saved leave" : ""}`}
                      data-marked={marked.has(monthKey(m)) || undefined}
                      onClick={() => {
                        onPeriod({ kind: "month", m });
                        close("period");
                      }}
                    >
                      {MONTHS[m.month - 1]}
                    </button>
                  ))}
              </span>
            </div>
          ))}
          <button type="button" className={n.link} onClick={() => close("period")}>
            close
          </button>
        </div>
      )}
      {open === "budget" && (
        <div id={`${id}-budget`} className={n.picker} role="group" aria-label="Budget for this search">
          <p className={n.pickerRow}>
            <span>Use up to</span>
            <Count
              value={budget}
              max={Math.max(budgetMax, budget)}
              label="Leave days this search may use"
              focus={!touched}
              onChange={(v) => {
                setTouched(true);
                onBudget(v);
              }}
            />
            <span>{budget === 1 ? "leave day" : "leave days"}</span>
            <button type="button" className={n.link} onClick={() => close("budget")}>
              done
            </button>
          </p>
          <p className={n.pickerNote}>A limit on this search only. {balanceNote}</p>
        </div>
      )}
      {children}
    </div>
  );
}
