import { STATUSES } from "./http-core";
import e from "./engineering.module.css";

/**
 * A status code in its neighbourhood: 100 to 599 in five class bands, a tick
 * for every code this knows, this one raised. An unknown code hangs off the
 * ruler with an arrow down to the X00 that clients will treat it as.
 */
export function CodeRuler({ code, known }: { code: number; known: boolean }) {
  const W = 300;
  const x = (c: number) => ((c - 100) / 500) * W;
  const base = Math.floor(code / 100) * 100;
  return (
    <svg className={e.codeRuler} viewBox={`-4 0 ${W + 8} 44`} aria-hidden="true">
      {[1, 2, 3, 4, 5].map((d) => (
        <g key={d} data-class={d} className={e.band}>
          <rect x={x(d * 100)} y="22" width={W / 5 - 1} height="8" />
          <text x={x(d * 100) + 2} y="40">
            {d}xx
          </text>
        </g>
      ))}
      {STATUSES.map((s) => (
        <line key={s.code} className={e.codeTick} x1={x(s.code)} x2={x(s.code)} y1="18" y2="22" />
      ))}
      {known ? (
        <g className={e.codeHere}>
          <line x1={x(code)} x2={x(code)} y1="6" y2="30" />
          <text x={x(code)} y="4" textAnchor="middle">
            {code}
          </text>
        </g>
      ) : (
        <g className={e.codeStray}>
          <line x1={x(code)} x2={x(code)} y1="6" y2="18" />
          <path d={`M${x(code)} 10 Q${(x(code) + x(base)) / 2} 2 ${x(base)} 16`} />
          <path d={`M${x(base) - 2} 13 L${x(base)} 17 L${x(base) + 2.5} 13.5`} />
          <text x={x(code)} y="4" textAnchor="middle">
            {code} → {base}
          </text>
        </g>
      )}
    </svg>
  );
}
