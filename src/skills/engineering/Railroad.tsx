import { useMemo, useState } from "react";
import type { Token } from "./regex-core";
import { layout, tree } from "./railroad-core";
import e from "./engineering.module.css";

/**
 * The pattern as a railroad: read left to right, any path along the track is
 * a match. Boxes are literal text, pills are character classes, loops under a
 * box repeat it, a bypass over it makes it optional, branches are
 * alternatives, and dashed frames are groups. Pointing at (or tabbing to) any
 * of them says what it means, in `explain`'s words.
 */
export function Railroad({ tokens }: { tokens: Token[] }) {
  const d = useMemo(() => layout(tree(tokens)), [tokens]);
  const [active, setActive] = useState<number | null>(null);
  const shown = active !== null ? tokens[active] : null;
  const focus = (i: number) => ({
    tabIndex: 0,
    onPointerEnter: () => setActive(i),
    onFocus: () => setActive(i),
    "data-active": active === i || undefined,
  });
  return (
    <div className={e.railroad}>
      <div className={e.track} onPointerLeave={() => setActive(null)}>
        <svg width={d.width} height={d.height} viewBox={`0 0 ${d.width} ${d.height}`} role="img" aria-label={`A railroad diagram of the pattern, ${d.boxes.length} ${d.boxes.length === 1 ? "piece" : "pieces"}.`}>
          {d.frames.map((fr) => (
            <g key={`f${fr.index}`} className={e.railFrame} {...focus(fr.index)}>
              <rect x={fr.x} y={fr.y} width={fr.w} height={fr.h} rx="5" />
              <text x={fr.x + 5} y={fr.y + 9}>
                {fr.label}
              </text>
            </g>
          ))}
          <g className={e.railLines}>
            {d.lines.map((p, i) => (
              <path key={i} d={p} />
            ))}
          </g>
          <g className={e.railLoops}>
            {d.loops.map((p, i) => (
              <path key={i} d={p} />
            ))}
          </g>
          {d.counts.map((c, i) => (
            <text key={i} className={e.railCount} x={c.x} y={c.y} textAnchor="middle">
              {c.text}
            </text>
          ))}
          <circle className={e.railEnd} cx="3" cy={d.rail} r="3" />
          <circle className={e.railEnd} cx={d.width - 3} cy={d.rail} r="3" />
          {d.boxes.map((b) => (
            <g key={`b${b.index}`} className={e.railBox} data-role={b.role} {...focus(b.index)}>
              <rect x={b.x} y={b.y} width={b.w} height={b.h} rx={b.role === "class" || b.role === "any" ? b.h / 2 : b.role === "anchor" ? 0 : 3} />
              <text x={b.x + b.w / 2} y={b.y + b.h / 2 + 3.6} textAnchor="middle" xmlSpace="preserve">
                {b.token}
              </text>
            </g>
          ))}
        </svg>
      </div>
      <p className={e.railSays} aria-live="polite">
        {shown ? (
          // keyed by the piece, so each new meaning fades in rather than overwriting the last one
          <span key={active} className={e.said}>
            <code>{shown.token}</code> {shown.meaning}
          </span>
        ) : (
          <span className={e.idle}>Point at any piece to read it. Every path from ● to ● is a match.</span>
        )}
      </p>
    </div>
  );
}

