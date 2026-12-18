import { useState, type CSSProperties } from "react";
import { dayOf, fromDay, MONTHS, monthOf, toDay, yearOf } from "../lib/days";
import { bradford, CYCLE_MAX, CYCLE_MIN, weekendHuggers, type Cycle, type Episode, type Part } from "./ailments";
import { plural, shortDay, shortSpan } from "./words";
import m from "./medical.module.css";

/**
 * The fabricated medical history: a patient chart for the plan's sick days.
 * A figure with a numbered mark where each complaint hurts, the complaints
 * in order, the year as one line with a cross per absence (and, with a
 * tracked cycle, its predicted first days), and HR's own arithmetic. Made
 * up, and it says so.
 */

/** Where each part is on the figure (viewBox 0 0 90 176). */
const SPOT: Record<Part, [number, number]> = {
  head: [45, 9],
  eyes: [49, 16],
  nose: [45, 20],
  mouth: [45, 24.5],
  throat: [45, 34],
  neck: [53, 31],
  chest: [45, 50],
  stomach: [45, 66],
  belly: [45, 80],
  back: [57, 60],
  ankle: [38, 166],
  whole: [72, 96],
};

function Figure({ episodes, lit, onLight }: { episodes: Episode[]; lit: number | null; onLight: (n: number | null) => void }) {
  // a second complaint in the same place steps aside a little
  const seen = new Map<Part, number>();
  return (
    <svg className={m.figure} viewBox="0 0 90 176" aria-hidden="true">
      <g className={m.body}>
        <circle cx="45" cy="17" r="11" />
        <path d="M45 28V33" />
        <path d="M30 38Q45 33 60 38L62 92Q45 98 28 92Z" />
        <path d="M30 39Q22 60 20 86M60 39Q68 60 70 86" />
        <path d="M34 95L37 166M56 95L53 166" />
        <path d="M37 166L31 169M53 166L59 169" />
      </g>
      {episodes.map((e, n) => {
        const part = e.ailment.part;
        const k = seen.get(part) ?? 0;
        seen.set(part, k + 1);
        const [x, y] = SPOT[part];
        const cx = x + (k % 2 === 1 ? 7 : k > 0 ? -7 : 0) * Math.ceil(k / 2);
        return (
          <g
            key={n}
            className={m.mark}
            data-lit={lit === n || undefined}
            data-cycle={e.ailment.cycle || undefined}
            style={{ "--i": n } as CSSProperties}
            onPointerEnter={() => onLight(n)}
            onPointerLeave={() => onLight(null)}
          >
            {part === "whole" && <circle cx="45" cy="88" r="44" className={m.halo} />}
            <circle cx={cx} cy={y} r="4.4" />
            <text x={cx} y={y + 1.9}>
              {n + 1}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

/** The plan's stretch as one line: a cross per absence, a small dot per predicted cycle. */
function Strip({ episodes, starts, from, to, lit }: { episodes: Episode[]; starts: number[]; from: number; to: number; lit: number | null }) {
  const span = Math.max(1, to - from + 1);
  const at = (day: number) => `${((Math.min(to, Math.max(from, day)) - from) / span) * 100}%`;
  const ticks: { day: number; name: string }[] = [];
  for (let y = yearOf(from), mo = monthOf(from); ; ) {
    const d = dayOf(y, mo, 1);
    if (d > to) break;
    if (d >= from) ticks.push({ day: d, name: MONTHS[mo - 1] });
    mo = mo === 12 ? 1 : mo + 1;
    if (mo === 1) y += 1;
  }
  return (
    <div className={m.strip} aria-hidden="true">
      {ticks.map((t) => (
        <span key={t.day} className={m.tick} style={{ left: at(t.day) }}>
          <span>{t.name}</span>
        </span>
      ))}
      {starts
        .filter((d) => d >= from && d <= to)
        .map((d) => (
          <span key={`c${d}`} className={m.moon} style={{ left: at(d) }} />
        ))}
      {episodes.map((e, n) => (
        <span key={n} className={m.cross} data-lit={lit === n || undefined} data-cycle={e.ailment.cycle || undefined} style={{ left: at(e.days[0]), "--i": n } as CSSProperties}>
          +
        </span>
      ))}
    </div>
  );
}

const ORD = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th")}`;

function CycleLine({ cycle, starts, today, onCycle }: { cycle: Cycle | null; starts: number[]; today: number; onCycle: (c: Cycle | null) => void }) {
  const [open, setOpen] = useState(false);
  const [start, setStart] = useState(cycle?.start ?? fromDay(today));
  const [length, setLength] = useState(cycle?.length ?? 28);
  if (!open && !cycle)
    return (
      <p className={m.cycleLine}>
        <button type="button" className={m.link} onClick={() => setOpen(true)}>
          + track a cycle
        </button>{" "}
        <span className={m.dim}>so a dysmenorrhea lands where biology would put it, once a cycle, never every week.</span>
      </p>
    );
  if (!open && cycle) {
    const next = starts.find((d) => d >= today);
    return (
      <p className={m.cycleLine}>
        <span className={m.moonKey} aria-hidden="true" /> Every {cycle.length} days
        {next !== undefined && <>, next about {shortDay(next, today)}</>}.{" "}
        <button type="button" className={m.link} onClick={() => setOpen(true)}>
          change
        </button>{" "}
        <button type="button" className={m.link} onClick={() => onCycle(null)}>
          forget it
        </button>
      </p>
    );
  }
  const valid = /^\d{4}-\d\d-\d\d$/.test(start) && toDay(start) <= today && length >= CYCLE_MIN && length <= CYCLE_MAX;
  return (
    <form
      className={m.cycleForm}
      onSubmit={(event) => {
        event.preventDefault();
        if (!valid) return;
        onCycle({ start, length });
        setOpen(false);
      }}
    >
      <label>
        last period started <input type="date" value={start} max={fromDay(today)} onChange={(e) => setStart(e.target.value)} required />
      </label>
      <label>
        usually every{" "}
        <input type="number" inputMode="numeric" min={CYCLE_MIN} max={CYCLE_MAX} value={length} onChange={(e) => setLength(Number(e.target.value))} required /> days
      </label>
      <button type="submit" className={m.link} disabled={!valid}>
        keep it
      </button>
      <button type="button" className={m.link} onClick={() => setOpen(false)}>
        cancel
      </button>
      <span className={m.dim}>Stays on this device. Cycles average about 29 days and vary, so this is a guess, like everything else on this chart.</span>
    </form>
  );
}

export function MedicalHistory({
  episodes,
  from,
  to,
  today,
  cycle,
  starts,
  onCycle,
}: {
  episodes: Episode[];
  from: number;
  to: number;
  today: number;
  cycle: Cycle | null;
  starts: number[];
  onCycle: (c: Cycle | null) => void;
}) {
  const [lit, setLit] = useState<number | null>(null);
  const days = episodes.reduce((n, e) => n + e.days.length, 0);
  const score = bradford(episodes);
  const huggers = weekendHuggers(episodes);
  const kinds = new Set(episodes.map((e) => e.ailment.id)).size;
  return (
    <div className={m.chart}>
      <header className={m.head}>
        <p className={m.letterhead}>Clinic of Convenient Ailments · walk-ins never</p>
        <p className={m.title}>Patient chart</p>
        <p className={m.meta}>
          <span>Form MD-404</span>
          <span>Patient: you</span>
          <span>Attending physician: none</span>
          <span>
            {plural(episodes.length, "visit")}, {plural(days, "day")}, {plural(kinds, "complaint")}
          </span>
        </p>
      </header>
      <div className={m.body2}>
        <Figure episodes={episodes} lit={lit} onLight={setLit} />
        <ol className={m.rows}>
          {episodes.map((e, n) => (
            <li key={n} className={m.row} data-lit={lit === n || undefined} onPointerEnter={() => setLit(n)} onPointerLeave={() => setLit(null)}>
              <span className={m.num} data-cycle={e.ailment.cycle || undefined} aria-hidden="true">
                {n + 1}
              </span>
              <span className={m.when}>{shortSpan(e.days[0], e.days[e.days.length - 1], today)}</span>
              <span className={m.what}>
                <b>{e.ailment.name}</b>
                <span className={m.dim}>
                  {" "}
                  · {plural(e.days.length, "day")}
                  {e.nth > 1 && e.since !== undefined && <> · {ORD(e.nth)} time, last {shortDay(e.since, today)}</>}
                  {e.ailment.cycle && <> · day one, predicted</>}
                </span>
              </span>
              <span className={m.note}>{e.ailment.note}</span>
            </li>
          ))}
        </ol>
      </div>
      <Strip episodes={episodes} starts={cycle ? starts : []} from={from} to={to} lit={lit} />
      <p className={m.hr}>
        <span className={m.formula}>
          Bradford Factor <b>{episodes.length}</b>
          <sup>2</sup> × <b>{days}</b> = <b className={m.score} data-high={score >= 50 || undefined}>{score}</b>
        </span>{" "}
        <span className={m.dim}>
          spells² × days, HR's own arithmetic. {score >= 50 ? "Many policies start a conversation around 50." : "Comfortably under where most policies start asking."}
          {huggers > 0 && ` ${huggers} of ${episodes.length} ${huggers === 1 ? "touches" : "touch"} a weekend, the pattern HR squints at.`}
        </span>
      </p>
      <CycleLine cycle={cycle} starts={starts} today={today} onCycle={onCycle} />
      <p className={m.small}>
        Made up, for the satire: no complaint sooner than it would come back, in season, never the same place twice running. Not medical advice. Actually sick? File it and rest.
      </p>
    </div>
  );
}
