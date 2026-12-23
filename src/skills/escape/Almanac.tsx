import { DATASET, datedHolidays, holidaysIn, isDayOff, TYPE_LABEL, yearInfo, type Holiday } from "../holidays/data";
import type { LocalDay } from "../holidays/local";
import { dateOf, fromDay, MONTH_NAMES, monthOf, shortDate, toDay, weekday, WEEKDAYS } from "../lib/days";
import { Tray } from "./Tray";
import s from "./escape.module.css";

/**
 * The holidays themselves, as proclaimed: the perspective `/holidays` opens.
 * The same calendar the planner reads, listed month by month, each holiday
 * with its kind, where it falls, and the proclamation it comes from.
 */

function kind(h: Holiday): string {
  if (h.local) return `local ${TYPE_LABEL[h.type]}`;
  if (h.status === "pending") return "date to be proclaimed";
  if (h.status === "tentative") return `expected ${TYPE_LABEL[h.type]}, not proclaimed yet`;
  return TYPE_LABEL[h.type];
}

/** When each past year's proclamation was signed, on one line from January to December of the year before. */
function Signings() {
  const signed = Object.entries(DATASET.years).map(([y, info]) => ({ year: Number(y), date: info.signed }));
  if (!signed.length) return null;
  const W = 300;
  const x = (iso: string) => {
    const [y, m, d] = iso.split("-").map(Number);
    const start = Date.UTC(y, 0, 1);
    return 4 + ((Date.UTC(y, m - 1, d) - start) / (Date.UTC(y + 1, 0, 1) - start)) * (W - 8);
  };
  return (
    <svg className={s.signings} viewBox={`0 0 ${W} 30`} aria-hidden="true">
      <line className={s.signAxis} x1="4" x2={W - 4} y1="14" y2="14" />
      <rect className={s.signHalf} x={W / 2} y="10" width={W / 2 - 4} height="8" />
      {["Jan", "Jul", "Dec"].map((m, i) => (
        <text key={m} x={[4, W / 2, W - 4][i]} y="27" textAnchor={["start", "middle", "end"][i] as "start"}>
          {m}
        </text>
      ))}
      {signed.map((p, i) => (
        <g key={p.year}>
          <circle className={s.signMark} cx={x(p.date)} cy="14" r="2.6" />
          <text x={x(p.date) + (i % 2 ? 3 : -3)} y="7" textAnchor={i % 2 ? "start" : "end"}>
            for {p.year}
          </text>
        </g>
      ))}
    </svg>
  );
}

const NOT_COUNTED: Record<string, string> = {
  "special-working": "local special working day: you work",
  "government-only": "local suspension, government offices only: not counted",
  "class-suspension": "local suspension, classes only: not counted",
};

/** A workplace's local days for the year: the ones that count, and the ones recorded but never counted. */
export interface AlmanacLocal {
  place: string;
  holidays: Holiday[];
  notCounted: LocalDay[];
  verified: string;
}

export function Almanac({
  year,
  today,
  depth,
  local,
  since,
}: {
  year: number;
  today: number | null;
  depth: number;
  local?: AlmanacLocal;
  /** Leave out the months before this day's. The counts stay the whole year's. */
  since?: number;
}) {
  const info = yearInfo(year);
  const extra: Holiday[] = [
    ...(local?.holidays ?? []),
    ...(local?.notCounted ?? []).map(({ entry, day }) => ({
      date: fromDay(day),
      name: entry.name,
      type: "special-working" as const,
      status: "confirmed" as const,
      source: entry.authority,
      url: entry.url,
      local: local!.place,
      note: NOT_COUNTED[entry.kind],
    })),
  ];
  const all = [...holidaysIn(year), ...extra];
  if (!info && all.length === 0) {
    return (
      <>
        <Signings />
        <p className={s.footnote}>No holidays have been proclaimed for {year} yet. I'd rather show nothing than guess; the proclamation usually comes out in the second half of the year before.</p>
      </>
    );
  }
  const dated = datedHolidays(all);
  const pending = all.filter((h) => !h.date);
  const months = new Map<number, typeof dated>();
  for (const h of dated) if (since === undefined || h.day >= since) months.set(monthOf(h.day), [...(months.get(monthOf(h.day)) ?? []), h]);
  // a local day on a national holiday is still one day off
  const off = dated.filter(isDayOff).filter((h, i, list) => list.findIndex((x) => x.day === h.day) === i);
  const localOff = off.filter((h) => h.local).length;
  const onRest = off.filter((h) => weekday(h.day) === 0 || weekday(h.day) === 6);

  return (
    <section className={s.almanac} aria-label={`Holidays in ${year}`}>
      <p className={s.almanacSum}>
        <span className={s.almanacCount}>{off.length}</span> days off in {year}
        {localOff > 0 && (
          <span className={s.dim}>
            {" "}
            · {localOff} local to {local!.place}
          </span>
        )}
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
                <dd key={`${h.date}-${h.name}`} data-past={(today !== null && h.day < today) || undefined} data-type={h.type} data-status={h.status} data-local={h.local ? "" : undefined}>
                  <span className={s.almanacDate}>
                    {WEEKDAYS[weekday(h.day)]} {String(dateOf(h.day)).padStart(2, " ")}
                  </span>
                  <span className={s.almanacName}>{h.name}</span>
                  <span className={s.almanacKind}>
                    {h.local && h.type === "special-working" && h.note ? h.note : kind(h)}
                    {weekend && isDayOff(h) && ", on a weekend"}
                    {(h.local || depth >= 2) && h.source !== info?.proclamation && (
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
          , signed {shortDate(toDay(info.signed), true)}. Checked {shortDate(toDay(info.verified), true)}.
          {local ? ` Plus ${local.place}'s local days, each from its own statute or proclamation, checked ${shortDate(toDay(local.verified), true)}.` : " National holidays only: name your workplace in the plan to add its local days."}
          {depth >= 2 ? ` Dataset ${DATASET.version}.` : ""}
        </p>
      )}
    </section>
  );
}
