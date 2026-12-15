import type { FocusPrefs, Phase } from "./engine";
import { current, round } from "./stones-core";
import f from "./focus.module.css";

/**
 * One round as stepping stones across a stream: a stone per focus session,
 * water for each short rest, a pool for the long one. Stones already crossed
 * are inked, the one underfoot holds the small light.
 */
export function Stones({ prefs, phase, streak }: { prefs: FocusPrefs; phase: Phase | null; streak: number }) {
  const W = 300;
  const pieces = round(prefs);
  const here = phase ? current(phase, streak, prefs.longEvery) : null;
  const done = (kind: string, n: number) => here !== null && (here.kind === "long" ? true : kind === "focus" ? n < here.n || (here.kind !== "focus" && n === here.n) : n < here.n);
  const wave = Array.from({ length: Math.ceil(W / 6) + 1 }, (_, i) => `${i === 0 ? "M" : "L"}${i * 6},${i % 2 ? 19 : 21}`).join("");
  return (
    <svg className={f.stones} viewBox={`0 0 ${W} 34`} aria-hidden="true">
      <path className={f.stream} d={wave} />
      {pieces.map((p) => {
        const x = p.from * W;
        const w = (p.to - p.from) * W;
        const on = here !== null && here.kind === p.kind && here.n === p.n;
        if (p.kind === "focus")
          return (
            <g key={`f${p.n}`}>
              <rect className={f.stone} data-done={done("focus", p.n) || undefined} data-on={on || undefined} x={x + 1} y="12" width={Math.max(2, w - 2)} height="15" rx="7" />
              {on && <circle className={f.lightOnStone} cx={x + w / 2} cy="19.5" r="2" />}
            </g>
          );
        if (p.kind === "long")
          return (
            <g key="long">
              <ellipse className={f.pool} data-on={on || undefined} cx={x + w / 2} cy="20" rx={Math.max(4, w / 2)} ry="9" />
              {on && <circle className={f.lightOnStone} cx={x + w / 2} cy="20" r="2" />}
            </g>
          );
        return on ? <circle key={`s${p.n}`} className={f.lightOnStone} cx={x + w / 2} cy="20" r="2" /> : null;
      })}
      <text x="0" y="8">
        one round · {prefs.longEvery} × {prefs.focus} min
      </text>
      <text x={W} y="8" textAnchor="end">
        then {prefs.long}
      </text>
    </svg>
  );
}
