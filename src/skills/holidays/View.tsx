import { useBlock } from "@/terminal/context";
import { Cmd, Next, P, Section } from "@/terminal/present";
import type { SkillViewProps } from "../catalog";
import { useMounted } from "../hooks";
import { dateOf, MONTHS, shortDate, todayLocal, weekday, WEEKDAYS, yearOf } from "../lib/days";
import { Note } from "../ui";
import { coveredYears, DATASET, datedHolidays, holidaysIn, isDayOff, TYPE_LABEL, yearInfo, type Holiday } from "./data";
import k from "../skills.module.css";
import c from "../escape/calendar.module.css";

const WAITING = [
  "Days until the government lets you rest:",
  "Time remaining until sanctioned absence:",
  "Countdown to a day nobody can schedule a meeting on:",
];

function Badge({ holiday }: { holiday: Holiday }) {
  return (
    <span className={c.badge} data-type={holiday.type} data-status={holiday.status}>
      {holiday.status === "pending" ? "awaiting proclamation" : holiday.status === "tentative" ? `tentative · ${TYPE_LABEL[holiday.type]}` : TYPE_LABEL[holiday.type]}
    </span>
  );
}

function YearTable({ year, today, depth }: { year: number; today: number | null; depth: number }) {
  const info = yearInfo(year);
  const all = holidaysIn(year);
  const dated = datedHolidays(all);
  const pending = all.filter((h) => !h.date);
  if (!info && all.length === 0) {
    return (
      <Note tone="warn">
        No holidays have been proclaimed for {year} yet. I'd rather show nothing than guess; the proclamation usually comes out in the
        second half of the year before.
      </Note>
    );
  }
  const offCount = dated.filter((h) => isDayOff(h)).length;
  const onWeekend = dated.filter((h) => isDayOff(h) && (weekday(h.day) === 0 || weekday(h.day) === 6));
  return (
    <Section
      label={`${year}`}
      meta={`${offCount} days off · ${dated.filter((h) => h.type === "regular").length} regular${onWeekend.length ? ` · ${onWeekend.length} on a weekend` : ""}`}
    >
      <table className={c.table}>
        <thead>
          <tr>
            <th scope="col">date</th>
            <th scope="col">holiday</th>
            <th scope="col">kind</th>
          </tr>
        </thead>
        <tbody>
          {dated.map((h) => {
            const past = today !== null && h.day < today;
            const weekend = weekday(h.day) === 0 || weekday(h.day) === 6;
            return (
              <tr key={h.date} className={c.holidayRow} data-past={past || undefined}>
                <td className={k.mono}>
                  {WEEKDAYS[weekday(h.day)]} {String(dateOf(h.day)).padStart(2, " ")} {MONTHS[Number(h.date.slice(5, 7)) - 1]}
                </td>
                <td>
                  {h.name}
                  {weekend && isDayOff(h) && depth >= 1 && <span className={k.muted}> · on a weekend, not moved</span>}
                  {h.type === "special-working" && <span className={k.muted}> · a working day</span>}
                  {depth >= 2 && h.source !== info?.proclamation && (
                    <span className={k.muted}>
                      {" "}
                      ·{" "}
                      {h.url ? (
                        <a className={k.accent} href={h.url} target="_blank" rel="noreferrer">
                          {h.source}
                        </a>
                      ) : (
                        h.source
                      )}
                    </span>
                  )}
                </td>
                <td>
                  <Badge holiday={h} />
                </td>
              </tr>
            );
          })}
          {pending.map((h) => (
            <tr key={h.name} className={c.holidayRow}>
              <td className={k.muted}>to be set</td>
              <td>
                {h.name}
                {depth >= 1 && <span className={k.muted}> · {h.note}</span>}
              </td>
              <td>
                <Badge holiday={h} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {info && (
        <P dim>
          From{" "}
          <a className={k.accent} href={info.url} target="_blank" rel="noreferrer">
            {info.proclamation}
          </a>
          , signed {info.signed}. Last checked {info.verified}.{!info.complete && " Some dates are still to be proclaimed."}
        </P>
      )}
    </Section>
  );
}

export default function HolidaysView({ args }: SkillViewProps) {
  const { block, depth } = useBlock();
  const mounted = useMounted();
  const today = mounted ? todayLocal() : null;
  const word = (args[0] ?? "").toLowerCase();
  const years = coveredYears();
  const asked = /^20\d\d$/.test(word) ? Number(word) : undefined;
  const showNext = word === "next" || word === "";

  const upcoming = today === null ? [] : datedHolidays().filter((h) => h.day >= today && isDayOff(h));
  const next = upcoming[0];
  const shownYears = asked !== undefined ? [asked] : today === null ? years : years.filter((y) => y >= yearOf(today));

  return (
    <>
      <div>
        <p className={k.banner}>CALENDAR OF SANCTIONED ABSENCE</p>
        <p className={k.muted}>Philippine national holidays, as proclaimed. Regional and local holidays aren't included.</p>
      </div>

      {showNext && today !== null && (
        <section aria-label="Next holiday">
          {next ? (
            <>
              <p className={k.muted}>{WAITING[block.seed % WAITING.length]}</p>
              <p className={c.countdown}>
                {next.day === today ? "Today." : `${next.day - today} day${next.day - today === 1 ? "" : "s"}`}
              </p>
              <p className={k.big}>
                {next.name} <span className={k.muted}>· {shortDate(next.day, true)}</span>
              </p>
              <p>
                <Badge holiday={next} />
                {(weekday(next.day) === 0 || weekday(next.day) === 6) && <span className={k.muted}> Falls on a weekend. My condolences.</span>}
              </p>
              {depth >= 1 && upcoming.length > 1 && (
                <ul className={k.catalog}>
                  {upcoming.slice(1, depth >= 2 ? 6 : 4).map((h) => (
                    <li key={h.date}>
                      <span className={k.mono}>{shortDate(h.day, true)}</span> · {h.name} <span className={k.muted}>in {h.day - today} days</span>
                    </li>
                  ))}
                </ul>
              )}
            </>
          ) : (
            <Note tone="warn">No more proclaimed holidays in my data. The next proclamation hasn't been added yet.</Note>
          )}
        </section>
      )}

      {(word !== "next" || depth >= 2) && shownYears.map((year) => <YearTable key={year} year={year} today={today} depth={depth} />)}

      {depth >= 1 && (
        <P dim>
          Regular holidays and special non-working days are days off; special working days are not. Your employer may differ, which
          /escape lets you tell it. Dataset version {DATASET.version}.
        </P>
      )}

      <Next>
        <Cmd chip to="/escape">
          turn these into a vacation
        </Cmd>
        <Cmd chip to="/longweekends">
          free long weekends
        </Cmd>
        {years
          .filter((y) => y !== asked)
          .map((y) => (
            <Cmd key={y} chip to={`/holidays ${y}`}>
              {y}
            </Cmd>
          ))}
      </Next>
    </>
  );
}
