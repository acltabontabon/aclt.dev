import { useEffect, useState, type CSSProperties } from "react";
import { type Reality, type See } from "./insights";
import { RealityArt } from "./RealityArt";
import { LENSES } from "./words";
import c from "./capitalism.module.css";

/**
 * Unsolicited Financial Realities: one at a time (two on a big effort), each
 * readable on its own. The figure and what it is, in plain words; one
 * sentence saying what it means; the joke, apart from the facts; and what it
 * stands on, how it was worked out, and where to see it in full. Previous
 * and next move along the list; the list itself only changes when the
 * numbers do, and whatever was just typed comes to the front.
 */

const BASIS: Record<Reality["basis"], string> = {
  calculated: "from your numbers",
  official: "official data",
};

export function Realities({ list, n, see }: { list: Reality[]; n: number; see: (lens: See) => void }) {
  const [offset, setOffset] = useState(0);
  const ids = list.map((r) => r.id).join(" ");
  // a different set of realities (not merely different numbers) starts from the strongest again
  useEffect(() => setOffset(0), [ids]);
  if (list.length === 0) return null;
  const pages = Math.ceil(list.length / n);
  const start = (offset % pages) * n;
  const shown = list.slice(start, start + n);
  const step = (by: number) => setOffset((o) => (o + by + pages) % pages);
  return (
    <section className={c.realities} aria-label="Unsolicited financial realities">
      <header className={c.realitiesHead}>
        <span className={c.kicker}>Unsolicited financial realities</span>
        <span className={c.realitiesCount}>
          {start + 1}
          {shown.length > 1 ? `–${start + shown.length}` : ""} of {list.length}
        </span>
        {list.length > n && (
          <span className={c.realitiesNav}>
            <button type="button" className={c.inlineLink} onClick={() => step(-1)} aria-label="Previous reality">
              ← previous
            </button>
            <button type="button" className={c.inlineLink} onClick={() => step(1)}>
              another reality →
            </button>
          </span>
        )}
      </header>
      <div className={c.realityRow} aria-live="polite">
        {shown.map((r) => (
          <article key={`${r.id}-${offset}`} className={c.reality} data-kind={r.kind}>
            <p className={c.realityFigure}>
              <span className={c.realityBig} style={{ "--chars": r.figure.length } as CSSProperties}>
                {r.figure}
              </span>
              {r.unit && <span className={c.realityUnit}>{r.unit}</span>}
            </p>
            <div className={c.realityBody}>
              {r.picture && <RealityArt picture={r.picture} />}
              <p className={c.realityText}>{r.text}</p>
              {r.rows && (
                <ul className={c.realityList}>
                  {r.rows.map(([value, what]) => (
                    <li key={what}>
                      <span className={c.realityCount}>{value}</span> {what}
                    </li>
                  ))}
                </ul>
              )}
              {r.quip && <p className={c.realityQuip}>{r.quip}</p>}
              <p className={c.realityBasis} data-basis={r.basis}>
                <span className={c.realityKind}>{BASIS[r.basis]}</span>
                {r.note && <span> · {r.note}</span>}
                {r.see && (
                  <>
                    {" · "}
                    <button type="button" className={c.inlineLink} onClick={() => see(r.see!)}>
                      see it in {LENSES[r.see].tab} →
                    </button>
                  </>
                )}
              </p>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
