import { useState } from "react";
import { Word, type WordOption } from "../greet/Word";
import { count, peso } from "./money";
import { ratesOf, workdaysPerYear, type Payslip, type Workweek } from "./pay";
import { clock, shifts, stretch, type Shift } from "./workday";
import type { Year } from "./year";
import { NAMES, partsOf } from "./parts";
import { pickLine, TIME } from "./words";
import { MeetingTable } from "./Margins";
import c from "./capitalism.module.css";

/**
 * What Your Time Is Worth. The working day as a clock face: the minutes from
 * the start of the day go to the deductions in the order a payslip takes
 * them, and the rest is yours. Beside it, the exchange rate between money
 * and time, and one meeting priced in it.
 */

const R = 118;
const CX = 140;
const CY = 140;

function polar(minute: number, r: number): [number, number] {
  const a = ((minute % 720) / 720) * Math.PI * 2 - Math.PI / 2;
  return [CX + Math.cos(a) * r, CY + Math.sin(a) * r];
}

function Dial({ day, start, hours, free }: { day: Shift[]; start: number; hours: number; free: number | null }) {
  const end = start + hours * 60;
  const every = 3;
  const ticks: { m: number; id: string }[] = [];
  for (let m = start; m < end; m += every) {
    const s = day.find((x) => m + every / 2 >= x.from && m + every / 2 < x.to) ?? day[day.length - 1];
    ticks.push({ m: m + every / 2, id: s?.id ?? "kept" });
  }
  const hand = free ?? start;
  const [hx, hy] = polar(hand, R - 26);
  return (
    <svg className={c.dial} viewBox="0 0 280 280" aria-hidden="true">
      {Array.from({ length: 12 }, (_, h) => {
        const [x, y] = polar(h * 60, R + 12);
        return <circle key={h} className={c.dialHour} cx={x} cy={y} r={h % 3 === 0 ? 1.8 : 1} />;
      })}
      {[12, 3, 6, 9].map((h) => {
        const [x, y] = polar((h % 12) * 60, R + 26);
        return (
          <text key={h} className={c.dialNumber} x={x} y={y} textAnchor="middle" dominantBaseline="central">
            {h}
          </text>
        );
      })}
      {ticks.map((t) => {
        const [x0, y0] = polar(t.m, R - 16);
        const [x1, y1] = polar(t.m, R);
        return <line key={t.m} className={c.hair} data-part={t.id} data-look={t.id === "kept" ? "kept" : "taken"} x1={x0} y1={y0} x2={x1} y2={y1} />;
      })}
      {day.slice(1).map((s) => {
        const [x0, y0] = polar(s.from, R - 22);
        const [x1, y1] = polar(s.from, R + 4);
        return <line key={s.id} className={c.dialSeam} x1={x0} y1={y0} x2={x1} y2={y1} />;
      })}
      <line className={c.dialHand} x1={CX} y1={CY} x2={hx} y2={hy} />
      <circle className={c.dialPin} cx={CX} cy={CY} r={2.5} />
    </svg>
  );
}

const MEETING: WordOption<string>[] = ["15", "30", "45", "60", "90", "120"].map((m) => ({ id: m, label: Number(m) < 60 ? `${m}-minute` : Number(m) === 60 ? "one-hour" : `${Number(m) / 60}-hour` }));
const HOW_OFTEN: WordOption<"once" | "weekly" | "daily">[] = [
  { id: "once", label: "once" },
  { id: "weekly", label: "every week" },
  { id: "daily", label: "every working day" },
];
const PEOPLE: WordOption<string>[] = ["1", "2", "4", "6", "8", "12", "20"].map((n) => ({ id: n, label: n === "1" ? "just you" : `${n} people` }));
const STARTS: WordOption<string>[] = [6, 7, 8, 9, 10, 11, 12, 13].map((h) => ({ id: String(h * 60), label: `${h}:00` }));

export function Time({
  slip,
  takeHome,
  year,
  week,
  dayStart,
  setDayStart,
  seed,
}: {
  slip: Payslip | null;
  takeHome: number;
  year: Year | null;
  week: Workweek;
  dayStart: number;
  setDayStart: (minutes: number) => void;
  seed: number;
}) {
  const [length, setLength] = useState("60");
  const [often, setOften] = useState<"once" | "weekly" | "daily">("once");
  const [people, setPeople] = useState("1");

  const kept = ratesOf(takeHome, week);
  const gross = slip ? ratesOf(slip.gross, week) : null;
  const parts = slip ? partsOf(slip) : [{ id: "kept", value: takeHome }];
  const day = shifts(parts, week.hours, dayStart);
  const mine = day.find((s) => s.id === "kept");
  const free = slip && mine ? mine.from : null;

  // a meeting is priced at the salary your time is sold for, or the take-home when that's all there is
  const hourly = gross?.hour ?? kept.hour;
  const minutes = Number(length);
  const times = often === "once" ? 1 : often === "weekly" ? 52 : workdaysPerYear(week);
  const once = (hourly * minutes) / 60;
  const n = Number(people);
  const perYear = workdaysPerYear(week);
  const withBonus = year && slip && year.monthsWorked === 12 && !year.unpaid ? year.kept / (perYear * week.hours) : null;

  return (
    <div className={c.lens}>
      <div className={c.timeGrid}>
        <figure className={c.dialFigure}>
          <div className={c.dialWrap}>
            <Dial day={day} start={dayStart} hours={week.hours} free={free} />
            <div className={c.dialFace}>
              {free !== null ? (
                <>
                  <span className={c.dialTime}>{clock(free)}</span>
                  <span className={c.dialSays}>you start working for yourself</span>
                </>
              ) : (
                <>
                  <span className={c.dialTime} data-amount>{peso(kept.hour, { cents: false })}</span>
                  <span className={c.dialSays}>an hour, kept</span>
                </>
              )}
            </div>
          </div>
          <figcaption className={c.small}>
            A working day starting at{" "}
            <Word value={String(dayStart)} shown={clock(dayStart)} options={STARTS} label="When the working day starts" onChoose={(m) => setDayStart(Number(m))} columns={2} />, {week.hours} hours,
            no lunch counted.
          </figcaption>
        </figure>

        <div className={c.timeSide}>
          {slip ? (
            <ol className={c.shifts} aria-label="Who the working day is for">
              {day.map((s) => (
                <li key={s.id} data-part={s.id}>
                  <span className={c.shiftWhen}>
                    {clock(s.from)}–{clock(s.to)}
                  </span>
                  <span className={c.shiftWho}>{s.id === "kept" ? "for you" : `for ${NAMES[s.id]}`}</span>
                  <span className={c.shiftLong}>{stretch(s.to - s.from)}</span>
                </li>
              ))}
            </ol>
          ) : (
            <p className={c.say}>With only the take-home, the day can't be split between you and the deductions. Every hour below is what you keep.</p>
          )}

          <div className={c.tableScroll}>
            <table className={c.ladder}>
              <caption className="visually-hidden">What a stretch of working time is worth</caption>
              <thead>
                <tr>
                  <th scope="col" />
                  <th scope="col">kept</th>
                  {gross && <th scope="col">salary</th>}
                </tr>
              </thead>
              <tbody>
                {(
                  [
                    ["a minute", kept.minute, gross?.minute, true],
                    ["an hour", kept.hour, gross?.hour, true],
                    ["a working day", kept.day, gross?.day, false],
                    [`a week (${week.days} days)`, kept.day * week.days, gross ? gross.day * week.days : undefined, false],
                    ["a month", takeHome, slip?.gross, false],
                    ["twelve months", takeHome * 12, slip ? slip.gross * 12 : undefined, false],
                  ] as const
                ).map(([what, k, g, cents]) => (
                  <tr key={what}>
                    <th scope="row">{what}</th>
                    <td>{peso(k, { cents })}</td>
                    {gross && <td>{g === undefined ? "" : peso(g, { cents })}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className={c.small}>
            Regular pay assumes {perYear} working days a year on a {week.days}-day week, before holidays.
            {withBonus !== null && <> Counting {year && year.pay !== 13 ? `all ${year.pay} months` : "the 13th month"}
                {year && year.otherBenefits > 0 ? ", the bonuses" : ""} and the year's own tax, an hour is worth {peso(withBonus)} kept.</>}
          </p>
        </div>
      </div>

      <MeetingTable
        people={n}
        price={peso(once * times * n, { cents: once * times * n < 100 })}
        hours={often !== "once" ? `${count((minutes * times) / 60)} hours a year${n > 1 ? " each" : ""}` : null}
      />
      <p className={c.meeting}>
        One{" "}
        <Word value={length} shown={MEETING.find((m) => m.id === length)!.label} options={MEETING} label="Meeting length" onChoose={setLength} /> meeting,{" "}
        <Word value={often} shown={HOW_OFTEN.find((o) => o.id === often)!.label} options={HOW_OFTEN} label="How often" onChoose={setOften} />, with{" "}
        <Word value={people} shown={PEOPLE.find((p) => p.id === people)!.label} options={PEOPLE} label="People in it" onChoose={setPeople} columns={2} />:{" "}
        <strong className={c.meetingFigure}>{peso(once * times * n, { cents: once * times * n < 100 })}</strong>{" "}
        {often === "once" ? "of working life" : "of working life a year"}
        {n > 1 && <span className={c.dim}> (if everyone is paid like you, which is an assumption)</span>}.{" "}
        <span className={c.dim}>{once * n >= 500 ? "It could have been an email." : pickLine(TIME, seed)}</span>
      </p>
      <p className={c.small}>Priced at {gross ? "your salary's" : "your take-home's"} hourly rate, {peso(hourly)}.</p>
    </div>
  );
}
