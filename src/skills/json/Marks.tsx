import { drift, strokes } from "./marks-core";
import j from "./json.module.css";

/** A count in tally strokes, five to a gate. */
export function Strokes({ n }: { n: number }) {
  const { groups, more } = strokes(n);
  const gate = 11;
  return (
    <svg className={j.strokes} viewBox={`0 0 ${Math.max(1, groups.length) * gate} 10`} style={{ width: `${Math.max(1, groups.length) * 0.7}rem` }} aria-hidden="true">
      {groups.map((g, i) => (
        <g key={i}>
          {Array.from({ length: Math.min(4, g) }, (_, k) => (
            <line key={k} x1={i * gate + 1.5 + k * 2} x2={i * gate + 1.5 + k * 2} y1="1" y2="9" />
          ))}
          {g === 5 && <line x1={i * gate} x2={i * gate + 8.5} y1="8" y2="2" />}
        </g>
      ))}
      {more > 0 && <title>{`and ${more} more`}</title>}
    </svg>
  );
}

/**
 * The repair plan as stitches across a fracture: a solid stitch per certain
 * repair, a dashed one per guess, and at the end a closed seam, or the crack
 * left open when nothing safe remains.
 */
export function Stitches({ steps, stuck }: { steps: { guess: boolean }[]; stuck: boolean }) {
  const n = Math.min(steps.length, 24);
  const W = 10 + n * 9 + 16;
  const crack = Array.from({ length: Math.ceil(W / 6) + 1 }, (_, i) => `${i === 0 ? "M" : "L"}${i * 6},${i % 2 ? 6 : 10}`).join("");
  return (
    <svg className={j.stitches} viewBox={`0 0 ${W} 16`} style={{ width: `${W / 10}rem` }} aria-hidden="true">
      <path className={stuck ? j.crackOpen : j.crack} d={crack} />
      {steps.slice(0, n).map((s, i) => (
        <line key={i} className={s.guess ? j.stitchGuess : j.stitch} x1={8 + i * 9} x2={12 + i * 9} y1="2" y2="14" />
      ))}
      {stuck ? (
        <text x={W - 6} y="12" textAnchor="middle" className={j.seamOpen}>
          ?
        </text>
      ) : (
        <circle className={j.healed} cx={W - 6} cy="8" r="3" />
      )}
    </svg>
  );
}

/** A number as written and as JSON.parse reads it, digit for digit, the drift hatched. */
export function Drift({ written, read }: { written: string; read: string }) {
  const { width, from } = drift(written, read);
  const cell = 7;
  const row = (text: string, y: number, label: string) => (
    <g>
      <text x="0" y={y + 6.5} className={j.driftLabel}>
        {label}
      </text>
      {Array.from({ length: width }, (_, i) => (
        <g key={i}>
          <rect className={from !== null && i >= from ? j.driftOff : j.driftCell} x={34 + i * cell} y={y} width={cell - 1} height="9" />
          <text x={34 + i * cell + (cell - 1) / 2} y={y + 6.8} textAnchor="middle">
            {text[i] ?? ""}
          </text>
        </g>
      ))}
    </g>
  );
  return (
    <svg className={j.drift} viewBox={`0 0 ${34 + width * cell} 22`} style={{ width: `${(34 + width * cell) / 7}rem` }} aria-hidden="true">
      {row(written, 0, "written")}
      {row(read, 12, "JSON.parse")}
    </svg>
  );
}
