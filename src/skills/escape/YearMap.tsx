import { dayOf, daysInMonth, MONTHS, weekday } from "../lib/days";
import type { DayInfo } from "./plan";
import { monthKey, type MonthRef } from "./suggest";
import n from "./now.module.css";

/**
 * The stretch at a glance: a small calendar of dots per month, a dot per
 * date in its weekday column. Saved leave is a filled square, leave the
 * preview would add is a ring, holidays are brass, rest days are faint.
 * A month is one tap away, and the month has a way back.
 */
export function YearMap({
  months,
  infoOf,
  saved,
  proposed,
  today,
  onOpen,
}: {
  months: readonly MonthRef[];
  infoOf: (day: number) => DayInfo | undefined;
  saved: ReadonlySet<number>;
  proposed: ReadonlySet<number>;
  today: number;
  onOpen: (m: MonthRef) => void;
}) {
  return (
    <div className={n.yearMap} role="group" aria-label="The months, at a glance">
      {months.map((m, i) => {
        const first = dayOf(m.year, m.month, 1);
        const count = daysInMonth(m.year, m.month);
        // Monday first
        const lead = (weekday(first) + 6) % 7;
        let nSaved = 0;
        let nProposed = 0;
        const dots = Array.from({ length: count }, (_, d) => {
          const day = first + d;
          const info = infoOf(day);
          if (saved.has(day)) {
            nSaved++;
            return "saved";
          }
          if (proposed.has(day)) {
            nProposed++;
            return "maybe";
          }
          if (day < today) return "past";
          return info?.kind === "holiday" && info.off ? "holiday" : info?.off ? "off" : "work";
        });
        const facts = [nSaved ? `${nSaved} saved leave day${nSaved === 1 ? "" : "s"}` : "", nProposed ? `${nProposed} suggested` : ""].filter(Boolean).join(", ");
        return (
          <button key={monthKey(m)} type="button" className={n.mini} data-has={nSaved + nProposed > 0 || undefined} aria-label={`Open ${MONTHS[m.month - 1]} ${m.year}${facts ? `: ${facts}` : ""}`} onClick={() => onOpen(m)}>
            <span className={n.miniName}>
              {MONTHS[m.month - 1]}
              {i === 0 || m.month === 1 ? ` ${m.year}` : ""}
            </span>
            <span className={n.miniDots} aria-hidden="true">
              {lead > 0 && <i style={{ gridColumn: `span ${lead}` }} data-tone="none" />}
              {dots.map((tone, d) => (
                <i key={d} data-tone={tone} />
              ))}
            </span>
          </button>
        );
      })}
    </div>
  );
}
