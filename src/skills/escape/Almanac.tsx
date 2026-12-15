import { DATASET, datedHolidays, holidaysIn, isDayOff, TYPE_LABEL, yearInfo, type Holiday } from "../holidays/data";
import { dateOf, MONTH_NAMES, monthOf, weekday, WEEKDAYS } from "../lib/days";
import { Tray } from "./Tray";
import s from "./escape.module.css";

/**
 * The holidays themselves, as proclaimed: the perspective `/holidays` opens.
 * The same calendar the planner reads, listed month by month, each holiday
 * with its kind, where it falls, and the proclamation it comes from.
 */

function kind(h: Holiday): string {
  if (h.status === "pending") return "date to be proclaimed";
  if (h.status === "tentative") return `expected ${TYPE_LABEL[h.type]}, not proclaimed yet`;
  return TYPE_LABEL[h.type];
}

export function Almanac({ year, today, depth }: { year: number; today: number | null; depth: number }) {
  const info = yearInfo(year);
  const all = holidaysIn(year);
  if (!info && all.length === 0) {
    return <p className={s.footnote}>No holidays have been proclaimed for {year} yet. I'd rather show nothing than guess; the proclamation usually comes out in the second half of the year before.</p>;
  }
  const dated = datedHolidays(all);
  const pending = all.filter((h) => !h.date);
  const months = new Map<number, typeof dated>();
  for (const h of dated) months.set(monthOf(h.day), [...(months.get(monthOf(h.day)) ?? []), h]);
  const off = dated.filter(isDayOff);
  const onRest = off.filter((h) => weekday(h.day) === 0 || weekday(h.day) === 6);

  return (
    <section className={s.almanac} aria-label={`Holidays in ${year}`}>
      <p className={s.almanacSum}>
        <span className={s.almanacCount}>{off.length}</span> days off in {year}
        {onRest.length > 0 && <span className={s.dim}> · {onRest.length} on a weekend, not moved</span>}
        {pending.length > 0 && <span className={s.dim}> · {pending.length} still to be dated</span>}
      </p>
      <Tray off={off} pending={pending.length} rest={[0, 6]} />
      <p className={s.trayKey}>
        <span data-k="regular">regular</span> <span data-k="special">special non-working</span>
        {pending.length > 0 && <span data-k="pending">to be dated</span>}
      </p>
      <dl className={s.months}>
        {[...months.entries()].map(([month, list]) => (
          <div key={month} className={s.month}>
            <dt>{MONTH_NAMES[month - 1]}</dt>
            {list.map((h) => {
              const weekend = weekday(h.day) === 0 || weekday(h.day) === 6;
              return (
                <dd key={h.date} data-past={(today !== null && h.day < today) || undefined} data-type={h.type} data-status={h.status}>
                  <span className={s.almanacDate}>
                    {WEEKDAYS[weekday(h.day)]} {String(dateOf(h.day)).padStart(2, " ")}
                  </span>
                  <span className={s.almanacName}>{h.name}</span>
                  <span className={s.almanacKind}>
                    {kind(h)}
                    {weekend && isDayOff(h) && ", on a weekend"}
                    {depth >= 2 && h.source !== info?.proclamation && (
                      <>
                        {" · "}
                        {h.url ? (
                          <a href={h.url} target="_blank" rel="noreferrer">
                            {h.source}
                          </a>
                        ) : (
                          h.source
                        )}
                      </>
                    )}
                  </span>
                </dd>
              );
            })}
          </div>
        ))}
        {pending.length > 0 && (
          <div className={s.month}>
            <dt>Not dated yet</dt>
            {pending.map((h) => (
              <dd key={h.name} data-status="pending">
                <span className={s.almanacDate}>· · ·</span>
                <span className={s.almanacName}>{h.name}</span>
                <span className={s.almanacKind}>by separate proclamation; never counted until it's out</span>
              </dd>
            ))}
          </div>
        )}
      </dl>
      {info && (
        <p className={s.footnote}>
          From{" "}
          <a href={info.url} target="_blank" rel="noreferrer">
            {info.proclamation}
          </a>
          , signed {info.signed}. Checked {info.verified}. National holidays only{depth >= 2 ? `; dataset ${DATASET.version}` : ""}.
        </p>
      )}
    </section>
  );
}
