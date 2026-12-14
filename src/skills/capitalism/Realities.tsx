import { useEffect, useState } from "react";
import { window as shownOf, type Reality } from "./insights";
import c from "./capitalism.module.css";

/**
 * Unsolicited Financial Realities: one or two at a time, set three ways (a
 * big figure, a date, a short list of equivalents), each saying what it
 * stands on. "Another reality" moves along the list; the list itself only
 * changes when the numbers do.
 */

const BASIS: Record<Reality["basis"], string> = {
  calculated: "from your numbers",
  official: "official data",
  illustrative: "illustrative price",
};

export function Realities({ list, n }: { list: Reality[]; n: number }) {
  const [offset, setOffset] = useState(0);
  const ids = list.map((r) => r.id).join(" ");
  // a different set of realities (not merely different numbers) starts from the strongest again
  useEffect(() => setOffset(0), [ids]);
  if (list.length === 0) return null;
  const shown = shownOf(list, offset, n);
  return (
    <section className={c.realities} aria-label="Unsolicited financial realities">
      <header className={c.realitiesHead}>
        <span className={c.kicker}>Unsolicited financial realities</span>
        {list.length > n && (
          <button type="button" className={c.textButton} onClick={() => setOffset((o) => (o + n) % list.length)}>
            another reality →
          </button>
        )}
      </header>
      <div className={c.realityRow} aria-live="polite">
        {shown.map((r) => (
          <article key={`${r.id}-${offset}`} className={c.reality} data-kind={r.kind}>
            {r.figure && (
              <p className={c.realityFigure}>
                <span className={c.realityBig}>{r.figure}</span>
                {r.unit && <span className={c.realityUnit}>{r.unit}</span>}
              </p>
            )}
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
            <p className={c.realityBasis} data-basis={r.basis}>
              {BASIS[r.basis]}
              {r.note && <span>: {r.note}</span>}
            </p>
          </article>
        ))}
      </div>
    </section>
  );
}
