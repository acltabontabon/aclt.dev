import { traces, type Meters } from "./friday";
import g from "./games.module.css";

const NAME = { stability: "stability", morale: "morale", confidence: "stakeholders", time: "weekend" } as const;

/**
 * The ending's post-incident graph: every meter after every decision, like
 * the dashboard someone screenshots for the retro. Each decision is a deploy
 * marker; the weekend countdown is dashed and falls toward Monday.
 */
export function Postmortem({ history, at }: { history: Meters[]; at: string[] }) {
  const W = 300;
  const H = 96;
  const left = 4;
  const right = 64;
  const x = (v: number) => left + v * (W - left - right);
  const y = (v: number) => 8 + (1 - v) * (H - 22);
  const lines = traces(history);
  // end labels kept at least a line apart, in the order the traces end
  const ends = lines.map((t) => ({ meter: t.meter, y: y(t.points[t.points.length - 1].y) + 2.5 })).sort((a, b) => a.y - b.y);
  for (let i = 1; i < ends.length; i++) ends[i].y = Math.max(ends[i].y, ends[i - 1].y + 7);
  const labelY = Object.fromEntries(ends.map((e) => [e.meter, e.y]));
  return (
    <figure className={g.postmortem}>
      <figcaption>post-incident review · {history.length - 1} decisions</figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
        {[0, 0.5, 1].map((v) => (
          <line key={v} className={g.grid} x1={left} x2={W - right} y1={y(v)} y2={y(v)} />
        ))}
        {history.slice(1).map((_, i) => {
          const xx = x((i + 1) / Math.max(1, history.length - 1));
          return (
            <g key={i}>
              <line className={g.deployMark} x1={xx} x2={xx} y1={6} y2={H - 14} />
              <text x={xx} y={H - 4} textAnchor="middle">
                {at[i] ?? ""}
              </text>
            </g>
          );
        })}
        {lines.map((t) => {
          const end = t.points[t.points.length - 1];
          return (
            <g key={t.meter} className={g.trace} data-meter={t.meter}>
              <polyline points={t.points.map((p) => `${x(p.x).toFixed(1)},${y(p.y).toFixed(1)}`).join(" ")} />
              <circle cx={x(end.x)} cy={y(end.y)} r="1.8" />
              <text x={x(end.x) + 5} y={labelY[t.meter]}>
                {NAME[t.meter]}
              </text>
            </g>
          );
        })}
      </svg>
    </figure>
  );
}
