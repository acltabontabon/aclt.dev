import { useEffect, useRef, useState } from "react";
import type { Summary } from "@/github/footprint";
import { angleOf, clockOf, dateOf, dialFor, monthStarts, ringOf } from "./fingerprint-core";
import type { Dial as Engine, Pointed } from "./dial";
import { count, fullDate } from "./record";
import s from "./about.module.css";

/**
 * fig. 2: a year of public commits as a dial (see fingerprint-core.ts). The
 * dial's frame (months, hours, the count) is SVG in the HTML, there before any
 * script; the commits are dots on a canvas, drawn from a snapshot that is
 * only downloaded once the page is alive.
 */

const DIAL = dialFor(100);

function at(r: number, minute: number) {
  const a = angleOf(minute);
  return { x: DIAL.cx + Math.cos(a) * r, y: DIAL.cy + Math.sin(a) * r };
}

/** An arc of the dial's rim, between two minutes of the day. */
function arc(r: number, from: number, to: number) {
  const a = at(r, from);
  const b = at(r, to);
  const large = to - from > 720 ? 1 : 0;
  return `M ${a.x.toFixed(2)} ${a.y.toFixed(2)} A ${r} ${r} 0 ${large} 1 ${b.x.toFixed(2)} ${b.y.toFixed(2)}`;
}

function Frame({ summary }: { summary: Summary }) {
  const months = monthStarts(summary.since);
  const rim = DIAL.outer + 2.2;
  return (
    <svg className={s.frame} viewBox="0 0 100 100" aria-hidden="true">
      {/* a ring where each month begins, in stipple */}
      {months.map((m) => (
        <circle key={m.day} cx={DIAL.cx} cy={DIAL.cy} r={ringOf(DIAL, m.day)} className={s.month} />
      ))}
      <circle cx={DIAL.cx} cy={DIAL.cy} r={DIAL.inner - 0.6} className={s.edge} />
      <circle cx={DIAL.cx} cy={DIAL.cy} r={DIAL.outer + 0.6} className={s.edge} />
      {/* the hours */}
      {Array.from({ length: 24 }, (_, h) => {
        const major = h % 6 === 0;
        const a = at(rim, h * 60);
        const b = at(rim + (major ? 1.8 : 0.9), h * 60);
        return <line key={h} x1={a.x} y1={a.y} x2={b.x} y2={b.y} className={major ? s.tickMajor : s.tick} />;
      })}
      {[0, 6, 12, 18].map((h) => {
        const p = at(rim + 4.4, h * 60);
        return (
          <text key={h} x={p.x} y={p.y} className={s.hour} textAnchor="middle" dominantBaseline="central">
            {String(h).padStart(2, "0")}
          </text>
        );
      })}
      {/* office hours, weekdays: the part of the day after hours is measured against */}
      <path d={arc(DIAL.outer + 0.6, 9 * 60, 18 * 60)} className={s.office} />
      {/* months, named where the day is quietest */}
      {months
        .filter((_, i) => i % 3 === 1)
        .map((m) => {
          const p = at(ringOf(DIAL, m.day), 14.4 * 60);
          return (
            <text key={m.day} x={p.x} y={p.y} className={s.monthLabel} textAnchor="middle" dominantBaseline="central">
              {m.label}
            </text>
          );
        })}
    </svg>
  );
}

export default function Fingerprint({ summary, held, name }: { summary: Summary; held: string | null; name: (repo: string) => string }) {
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const engine = useRef<Engine | null>(null);
  const [live, setLive] = useState(false);
  const [pointed, setPointed] = useState<Pointed | null>(null);

  useEffect(() => {
    let dead = false;
    (async () => {
      if (!root.current || !canvas.current || typeof ResizeObserver === "undefined" || typeof IntersectionObserver === "undefined") return;
      try {
        const { Dial, loadPoints } = await import("./dial");
        const { points } = await loadPoints();
        if (dead || !root.current || !canvas.current) return;
        engine.current = new Dial(root.current, canvas.current, points, setPointed);
        setLive(true);
      } catch {
        // the frame and the numbers stay: the dots are the part that can go missing
      }
    })();
    return () => {
      dead = true;
      engine.current?.destroy();
      engine.current = null;
    };
  }, []);

  useEffect(() => engine.current?.hold(held), [held, live]);

  const share = summary.commits > 0 ? summary.afterHours / summary.commits : 0;
  return (
    <figure className={s.print}>
      <div
        ref={root}
        className={s.dial}
        role="img"
        aria-label={`A dial of ${count(summary.commits)} public commits over the twelve months to ${dateOf(364, summary.since)}, each placed at the time of day it was written: ${count(summary.afterHours)} on weeknights or weekends.`}
        data-live={live || undefined}
      >
        <Frame summary={summary} />
        <canvas ref={canvas} className={s.dots} aria-hidden="true" />
        <div className={s.hub} aria-hidden="true">
          <b>
            {summary.atLeast ? "≥" : ""}
            {count(summary.commits)}
          </b>
          <span>commits</span>
        </div>
      </div>
      <figcaption className={s.readout} aria-hidden={pointed ? undefined : true}>
        {pointed ? (
          <>
            <span className={s.when}>
              {dateOf(pointed.day, summary.since)} · {clockOf(pointed.minute)}
            </span>
            {pointed.repo ? (
              <span>
                {" "}
                {name(pointed.repo)} · {pointed.commits} {pointed.commits === 1 ? "commit" : "commits"} that day
              </span>
            ) : (
              <span className={s.quiet}> · nothing</span>
            )}
          </>
        ) : (
          <>
            <span className={s.when}>fig. 2</span> After hours: every public commit of the year, at the time of day it was written.{" "}
            {summary.commits >= 30 && (
              <>
                <TimeCard punched={Math.round(share * 100)} />
                <b>{Math.round(share * 100)}%</b> on weeknights or weekends.
              </>
            )}
          </>
        )}
      </figcaption>
      <p className={s.legend} aria-hidden="true">
        <span>
          <i className={s.keyDot} /> a commit
        </span>
        <span>
          <i className={s.keyRelease} /> a release
        </span>
        <span>
          <i className={s.keyOffice} /> weekday office hours
        </span>
        <span>
          centre {fullDate(summary.since)}, edge {fullDate(new Date(Date.parse(summary.since) + 364 * 86_400_000).toISOString())}
        </span>
      </p>
    </figure>
  );
}

/** The after-hours share as a punched time card: a hundred slots, one hole for each percent. */
function TimeCard({ punched }: { punched: number }) {
  return (
    <svg className={s.timecard} viewBox="0 0 42 22" aria-hidden="true">
      <rect className={s.cardEdge} x="0.5" y="0.5" width="41" height="21" rx="1.5" />
      {Array.from({ length: 100 }, (_, i) => (
        <rect key={i} className={i < punched ? s.punched : s.slot} x={2 + (i % 20) * 1.9} y={2 + Math.floor(i / 20) * 3.8} width="1.2" height="2.6" rx="0.4" />
      ))}
    </svg>
  );
}
