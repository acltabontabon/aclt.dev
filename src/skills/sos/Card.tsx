import { describe } from "./places/places";
import { cardFooter, localLines, nationalLines, type CardLine } from "./pocket";
import x from "./sos.module.css";

/*
 * The wallet card, for print only: credit-card sized (85.6 × 54 mm), black
 * on white, readable without colour. One side nationwide; with a place that
 * has verified numbers of its own, a second side for it. Cut along the
 * dotted line, fold, keep.
 */

function Lines({ lines }: { lines: CardLine[] }) {
  return (
    <dl className={x.cardLines}>
      {lines.map((l) => (
        <div key={`${l.label}-${l.number}`} className={x.cardLine}>
          <dt>{l.label}</dt>
          <dd>
            {l.number}
            {l.note ? <small> {l.note}</small> : null}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export default function Card({ place }: { place: string | undefined }) {
  const [first, ...rest] = nationalLines();
  const local = localLines(place);
  return (
    <div className={x.card} aria-hidden="true">
      <div className={x.cardFace}>
        <p className={x.cardTitle}>Emergency numbers · Philippines</p>
        <p className={x.cardMain}>
          <span className={x.cardBig}>{first.number}</span>
          <span>{first.label}. Free, nationwide.</span>
        </p>
        <Lines lines={rest} />
        <p className={x.cardFoot}>{cardFooter()}</p>
      </div>
      {local.length > 0 && (
        <div className={x.cardFace}>
          <p className={x.cardTitle}>{describe(place)}</p>
          <Lines lines={local} />
          <p className={x.cardFoot}>Emergency anywhere: 911. {cardFooter()}</p>
        </div>
      )}
    </div>
  );
}
