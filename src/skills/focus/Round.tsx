import type { FocusPrefs, Phase } from "./engine";
import { current, round } from "./stones-core";
import f from "./focus.module.css";

/**
 * One round, drawn the way the view tells time: every focus session is a
 * sun's day (an arc over a horizon, as wide as its minutes), every short
 * rest a dot of dusk between them, and the long rest at the end a moon.
 * Days already lived are inked; the one under way has its sun where the
 * time is; the rest wait as dotted arcs.
 */
export function Round({ prefs, phase, streak, progress }: { prefs: FocusPrefs; phase: Phase | null; streak: number; progress: number }) {
  const W = 300;
  const H = 44;
  const base = 36;
  const pieces = round(prefs);
  const here = phase ? current(phase, streak, prefs.longEvery) : null;
  const lived = (kind: string, n: number) =>
    here !== null && (here.kind === "long" ? true : kind === "focus" ? n < here.n || (here.kind !== "focus" && n === here.n) : n < here.n);
  return (
    <svg className={f.round} viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
      <line className={f.roundHorizon} x1="0" x2={W} y1={base} y2={base} />
      {pieces.map((p) => {
        const x0 = p.from * W;
        const x1 = p.to * W;
        const cx = (x0 + x1) / 2;
        const on = here !== null && here.kind === p.kind && here.n === p.n;
        if (p.kind === "focus") {
          const rx = Math.max(2, (x1 - x0) / 2 - 3);
          const ry = Math.min(26, rx * 0.95);
          const arc = `M${cx - rx} ${base} A${rx} ${ry} 0 0 1 ${cx + rx} ${base}`;
          const t = on ? Math.min(1, Math.max(0, progress)) : 0;
          const sx = cx - rx * Math.cos(Math.PI * t);
          const sy = base - ry * Math.sin(Math.PI * t);
          return (
            <g key={`f${p.n}`}>
              <path className={f.arc} data-state={lived("focus", p.n) ? "lived" : on ? "now" : "ahead"} d={arc} pathLength={1} />
              {on && <path className={f.arcLived} d={arc} pathLength={1} strokeDasharray={`${t} 1`} />}
              {on && <circle className={f.roundSun} cx={sx} cy={sy} r="3.2" />}
            </g>
          );
        }
        if (p.kind === "long") {
          const r = 5.5;
          const cy = base - 14;
          return (
            <g key="long" className={f.roundMoon} data-state={on ? "now" : lived("long", p.n) ? "lived" : "ahead"}>
              <path d={`M${cx + 1.5} ${cy - r} A${r} ${r} 0 1 0 ${cx + 1.5} ${cy + r} A${r * 0.78} ${r * 0.78} 0 1 1 ${cx + 1.5} ${cy - r}Z`} />
            </g>
          );
        }
        return <circle key={`s${p.n}`} className={f.roundRest} data-state={on ? "now" : lived("short", p.n) ? "lived" : "ahead"} cx={cx} cy={base} r={on ? 2.6 : 1.8} />;
      })}
    </svg>
  );
}
