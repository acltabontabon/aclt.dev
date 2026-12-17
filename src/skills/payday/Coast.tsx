import { memo, useState, type CSSProperties, type ReactNode } from "react";
import { Cmd } from "@/terminal/present";
import type { Window } from "../escape/plan";
import { dateOf, MONTHS, monthOf, rangeLabel, shortDate, WEEKDAYS, weekday, yearOf } from "../lib/days";
import { unusual } from "./cycle";
import type { Payday } from "./schedule";
import { movedSentence, shiftLabel } from "./words";
import c from "./payday.module.css";

/**
 * The paydays ahead as a coastline: each payday a mark at its real date, the
 * stretches between them as long as they really are, a payday that moved
 * drawn with a ghost where it should have been. Pointing at anything says
 * what it is underneath; nothing explains itself inline.
 */

type Focus = { kind: "payday"; i: number } | { kind: "gap"; i: number } | { kind: "break"; i: number };

export interface CoastProps {
  /** The payday that started this cycle, then the next, then the ones after. */
  paydays: Payday[];
  today: number;
  typical: number;
  breaks: Window[];
  holidays: { day: number; name: string }[];
  /** Paydays the holiday data can't vouch for yet. */
  unsure: (day: number) => boolean;
}

export const Coast = memo(function Coast({ paydays, today, typical, breaks, holidays, unsure }: CoastProps) {
  const [focus, setFocus] = useState<Focus | null>(null);
  // once someone has pointed at the coast, each new reading fades in; the first one is simply there
  const [pointed, setPointed] = useState(false);
  const first = paydays[0].day;
  const last = paydays[paydays.length - 1].day;
  const from = first - 1;
  const to = last + 2;
  const at = (day: number) => ((day - from) / (to - from)) * 100;
  const pos = (day: number) => ({ "--x": `${at(day)}%` }) as CSSProperties;

  // months that begin inside the view
  const months: number[] = [];
  for (let d = from + 1; d <= to; d++) if (dateOf(d) === 1) months.push(d);

  const gaps = paydays.slice(1).map((p, i) => ({ from: paydays[i].day, to: p.day, length: p.day - paydays[i].day }));

  // focus is kept by position: a new rule can leave fewer long weekends than the one still focused
  const current = focus && (focus.kind === "payday" ? paydays : focus.kind === "gap" ? gaps : breaks)[focus.i] ? focus : null;

  const story = (f: Focus | null): ReactNode => {
    if (f?.kind === "payday") {
      const p = paydays[f.i];
      const after = gaps[f.i];
      return (
        <>
          <span className={c.readWhen}>{shortDate(p.day, true)}</span>
          {f.i <= 1 && <span className={c.dim}>{f.i === 0 ? " · the last payday" : " · the next payday"}</span>}
          <br />
          {movedSentence(p) ?? "On its own date."}
          {unsure(p.day) && " Its year's holidays aren't proclaimed yet, so it may still move."}
          {after && ` Then ${after.length} days to ${shortDate(after.to)}.`}
        </>
      );
    }
    if (f?.kind === "gap") {
      const g = gaps[f.i];
      const odd = unusual(g.length, typical);
      return (
        <>
          <span className={c.readWhen}>{g.length} days</span>
          <span className={c.dim}>
            {" "}
            · {shortDate(g.from)} to {shortDate(g.to)}
          </span>
          <br />
          {odd ? "" : "A usual stretch"}
          {odd ? `${Math.abs(g.length - typical)} days ${odd === "long" ? "longer" : "shorter"} than the usual ${typical}.` : "."}
          {f.i === 0 && today >= g.from && ` You are on day ${Math.min(g.length, today - g.from + 1)}.`}
        </>
      );
    }
    if (f?.kind === "break") {
      const w = breaks[f.i];
      const before = [...paydays].reverse().find((p) => p.day < w.start);
      const gap = before ? w.start - before.day : null;
      return (
        <>
          <span className={c.readWhen}>{rangeLabel(w.start, w.end)}</span>
          <span className={c.dim}> · {[...new Set(w.holidays.map((h) => h.name))].join(", ")}</span>
          <br />
          {w.length} days off without filing leave
          {gap !== null && gap <= 3 ? `, starting ${gap === 1 ? "the day after" : `${gap} days after`} a payday.` : "."}{" "}
          <Cmd to="/escape" className={c.link}>
            plan around it
          </Cmd>
        </>
      );
    }
    // nothing pointed at: the one thing worth knowing
    const next = paydays[1];
    if (next && next.day !== next.nominal) return story({ kind: "payday", i: 1 });
    const moved = paydays.findIndex((p, i) => i > 1 && p.day !== p.nominal);
    const brk = breaks.findIndex((w) => w.start >= today);
    if (brk >= 0 && (moved < 0 || breaks[brk].start < paydays[moved].day)) return story({ kind: "break", i: brk });
    if (moved >= 0) return story({ kind: "payday", i: moved });
    return <>No surprises in sight: every payday here lands on its own date.</>;
  };

  const point = (f: Focus) => {
    setFocus(f);
    setPointed(true);
  };
  const hover = (f: Focus) => ({
    onPointerEnter: () => point(f),
    onFocus: () => point(f),
    onClick: () => point(f),
  });

  return (
    <section className={c.coast} aria-label="The paydays ahead" onPointerLeave={() => setFocus(null)}>
      <div className={c.track}>
        {months.map((d) => (
          <span key={d} className={c.month} style={pos(d)}>
            {MONTHS[monthOf(d) - 1]}
            {monthOf(d) === 1 && <span className={c.dim}> {yearOf(d)}</span>}
          </span>
        ))}
        <span className={c.line} aria-hidden="true" />
        <span className={c.lived} style={{ "--a": `${at(first)}%`, "--b": `${at(Math.min(today, last))}%` } as CSSProperties} aria-hidden="true" />
        <span className={c.today} style={pos(today + 0.5)} aria-hidden="true" />

        {holidays.map((h) => (
          <span key={h.day} className={c.holiday} style={pos(h.day + 0.5)} title={`${shortDate(h.day)} · ${h.name}`} aria-hidden="true" />
        ))}

        {breaks.map((w, i) => (
          <button
            key={w.start}
            type="button"
            className={c.break}
            style={{ "--a": `${at(w.start)}%`, "--b": `${at(w.end + 1)}%` } as CSSProperties}
            aria-pressed={current?.kind === "break" && current.i === i}
            aria-label={`Long weekend, ${rangeLabel(w.start, w.end)}`}
            {...hover({ kind: "break", i })}
          />
        ))}

        {gaps.map((g, i) => {
          const odd = unusual(g.length, typical);
          return (
            <button
              key={g.from}
              type="button"
              className={c.gap}
              data-odd={odd}
              style={{ "--a": `${at(g.from + 0.5)}%`, "--b": `${at(g.to + 0.5)}%` } as CSSProperties}
              aria-pressed={current?.kind === "gap" && current.i === i}
              aria-label={`${g.length} days, ${shortDate(g.from)} to ${shortDate(g.to)}`}
              tabIndex={-1}
              {...hover({ kind: "gap", i })}
            >
              <span aria-hidden="true">{g.length}</span>
            </button>
          );
        })}

        {paydays.map((p, i) => {
          const moved = p.day !== p.nominal;
          return (
            <span key={p.day} className={c.port} data-past={i === 0 || undefined} data-next={i === 1 || undefined} data-moved={moved || undefined}>
              {moved && (
                <span
                  className={c.ghost}
                  style={{ "--a": `${at(Math.min(p.day, p.nominal) + 0.5)}%`, "--b": `${at(Math.max(p.day, p.nominal) + 0.5)}%` } as CSSProperties}
                  data-dir={p.day < p.nominal ? "early" : "late"}
                  aria-hidden="true"
                />
              )}
              <button
                type="button"
                className={c.mark}
                style={pos(p.day + 0.5)}
                aria-pressed={current?.kind === "payday" && current.i === i}
                {...hover({ kind: "payday", i })}
              >
                <span className={c.tick} aria-hidden="true" />
                <span className={c.markDate}>
                  {dateOf(p.day)}
                  {unsure(p.day) && <sup className={c.unsure}>?</sup>}
                </span>
                {" "}<span className={c.markDay}>
                  {WEEKDAYS[weekday(p.day)]}
                </span>
                <span className="visually-hidden">{`, ${MONTHS[monthOf(p.day) - 1]} ${yearOf(p.day)}${moved ? `, moved ${shiftLabel(p)}` : ""}`}</span>
              </button>
            </span>
          );
        })}
      </div>
      <p className={c.readout} aria-live="polite">
        <span key={current ? `${current.kind}${current.i}` : "-"} className={pointed ? c.reading : undefined}>
          {story(current)}
        </span>
      </p>
    </section>
  );
});
