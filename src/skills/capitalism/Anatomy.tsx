import { useState, type CSSProperties, type ReactNode } from "react";
import { useWidth } from "./measure";
import { peso, share } from "./money";
import { callouts, hairlines, labelColumn, spans, unitFor, type Part } from "./hairlines";
import c from "./capitalism.module.css";

/**
 * A cross-section of an amount, drawn like an engraving: one hairline for
 * every so many pesos, each part of the amount taking the stretch it earns.
 * What survives is solid; what was taken is stippled. A dimension line
 * spans the whole; another spans the part that matters; the narrow parts
 * are called out underneath, one row each, their values in one aligned
 * column like a receipt's.
 *
 * Drawn in SVG at the width it's given (measured), so a hairline is a
 * hairline at any size. Pointing at a part, or at its label, brings it
 * forward.
 */

export interface AnatomyPart extends Part {
  /** "Withholding tax" */
  name: string;
  /** Drawn solid (kept), stippled (taken) or faint (an estimate). */
  look: "kept" | "taken" | "ghost";
  /** Shown instead of the amount: a time, a note. */
  value2?: ReactNode;
}

const BAND_TOP = 30;
const ROW = 23;

export function Anatomy({
  parts,
  total,
  focus,
  callout,
  height = 76,
  label,
  unitWord = "line",
}: {
  parts: AnatomyPart[];
  /** The dimension over the whole: "₱45,000.00 gross". */
  total: ReactNode;
  /** The part the second dimension line spans, with its words. */
  focus?: { id: string; label: ReactNode };
  /** The parts called out underneath. */
  callout: string[];
  height?: number;
  /** For a screen reader: the whole picture in a sentence. */
  label: string;
  unitWord?: string;
}) {
  const { ref, width, ch } = useWidth<HTMLDivElement>();
  const [lit, setLit] = useState<string | null>(null);
  const list = spans(parts, width);
  const whole = parts.reduce((s, p) => s + Math.max(0, p.value), 0);
  const unit = unitFor(whole, width, width < 520 ? 3.5 : 4.5);
  const lines = hairlines(list, unit);
  const shown = callouts(list, callout);
  const byId = new Map(parts.map((p) => [p.id, p]));

  // the callout labels: a name, an amount and a share in fixed columns, narrower on a narrow screen
  const narrow = width < 560;
  const nameCh = Math.max(8, ...shown.map((s) => (byId.get(s.id)?.name.length ?? 0) + 1));
  const valueCh = Math.max(12, ...shown.map((s) => peso(byId.get(s.id)!.value).length));
  const labelCh = nameCh + valueCh + 1 + (narrow ? 0 : 7);
  const col = labelColumn(list, callout, width, labelCh * ch + 12);

  // Fall back to an in-flow legend when a leader would cross a label.
  const legend = valueCh > 12 || shown.some((s) => s.anchor + 12 > col);
  const bottom = BAND_TOP + height;
  const focusSpan = focus ? list.find((s) => s.id === focus.id) : undefined;
  const rowsTop = bottom + (focusSpan ? 40 : 18);
  const tall = rowsTop + (legend ? 0 : shown.length * ROW) + 4;

  const at = (x: number) => list.find((s) => x >= s.x0 && x <= s.x1)?.id ?? null;

  return (
    <figure className={c.anatomy} data-lit={lit ?? undefined}>
      <div ref={ref} role="img" aria-label={label} className={c.anatomyField} style={legend ? { paddingTop: tall } : { height: tall }}>
        <svg
          className={c.anatomySvg}
          width={width}
          height={tall}
          viewBox={`0 0 ${width} ${tall}`}
          aria-hidden="true"
          onPointerMove={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            const y = e.clientY - r.top;
            setLit(y >= BAND_TOP - 4 && y <= bottom + 4 ? at(e.clientX - r.left) : null);
          }}
          onPointerLeave={() => setLit(null)}
        >
          {/* the whole, as a dimension line */}
          <g className={c.dimension}>
            <path d={`M0.5 ${BAND_TOP - 22} V${BAND_TOP - 8} M${width - 0.5} ${BAND_TOP - 22} V${BAND_TOP - 8} M0.5 ${BAND_TOP - 15} H${width - 0.5}`} />
          </g>

          {list.map((s) => (
            <path
              key={s.id}
              className={c.hair}
              data-part={s.id}
              data-look={byId.get(s.id)?.look}
              d={lines
                .filter((l) => l.id === s.id)
                .map((l) => `M${l.x.toFixed(2)} ${BAND_TOP} V${bottom}`)
                .join("")}
            />
          ))}

          {/* boundaries between parts, as fine ticks above and below */}
          <g className={c.seams}>
            {list.slice(1).map((s) => (
              <path key={s.id} d={`M${s.x0.toFixed(2)} ${BAND_TOP - 5} V${BAND_TOP - 1} M${s.x0.toFixed(2)} ${bottom + 1} V${bottom + 5}`} />
            ))}
          </g>

          {focusSpan && (
            <g className={c.dimension} data-part={focusSpan.id}>
              <path
                d={`M${focusSpan.x0 + 0.5} ${bottom + 8} V${bottom + 22} M${focusSpan.x1 - 0.5} ${bottom + 8} V${bottom + 22} M${focusSpan.x0 + 0.5} ${bottom + 15} H${focusSpan.x1 - 0.5}`}
              />
            </g>
          )}

          {!legend && shown.map((s) => {
            const y = rowsTop + s.row * ROW + ROW / 2;
            return (
              <g key={s.id} className={c.leader} data-part={s.id}>
                <circle cx={s.anchor} cy={bottom + 3} r={1.6} />
                <path d={`M${s.anchor.toFixed(2)} ${bottom + 5} V${y} H${col - 6}`} />
              </g>
            );
          })}
        </svg>

        <span className={c.dimensionLabel} style={{ left: width / 2, top: BAND_TOP - 15 }}>
          {total}
        </span>
        {focusSpan && focus && (
          <span className={c.dimensionLabel} data-part={focusSpan.id} style={{ left: narrow ? width / 2 : Math.min(width - 16 * ch, Math.max(16 * ch, (focusSpan.x0 + focusSpan.x1) / 2)), top: bottom + 15 }}>
            {focus.label}
          </span>
        )}

        {shown.map((s) => {
          const p = byId.get(s.id)!;
          return (
            <span
              key={s.id}
              className={c.callout}
              data-part={s.id}
              data-list={legend || undefined}
              data-narrow={narrow || undefined}
              style={{ left: col, top: rowsTop + s.row * ROW, "--name": `${nameCh}ch` } as CSSProperties}
              onPointerEnter={() => setLit(s.id)}
              onPointerLeave={() => setLit(null)}
            >
              <span className={c.calloutName}>{p.name}</span>
              <span className={c.calloutValue}>{p.value2 ?? peso(p.value)}</span>
              {!legend && !narrow && <span className={c.calloutShare}>{share(list.find((x) => x.id === s.id)!.share)}</span>}
            </span>
          );
        })}
      </div>
      {!parts.every((p) => p.look === "ghost") && (
        <figcaption className={c.anatomyKey}>
          each {unitWord} ≈ {peso(unit, { cents: false })}
        </figcaption>
      )}
    </figure>
  );
}
