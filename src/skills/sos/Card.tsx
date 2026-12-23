import { describe } from "./places/places";
import { brief, cardFooter, localLines, nationalLines, type CardLine } from "./pocket";
import x from "./sos.module.css";

/*
 * The wallet card, for print only: credit-card sized (85.6 × 54 mm), black
 * on white, readable without colour. One side nationwide; with a place that
 * has verified numbers of its own, a second side for it. Cut along the
 * dotted line, fold, keep.
 *
 * 911 leads both sides, and every other number is one line, its name cut
 * short before the number ever is: whatever is on the card is all there.
 */

function Lines({ lines }: { lines: CardLine[] }) {
  return (
    <dl className={x.cardLines}>
      {lines.map((l, i) => (
        <div key={`${l.label}-${l.number}`} className={x.cardLine}>
          <dt>{l.label === lines[i - 1]?.label ? "or" : l.label}</dt>
          <dd>
            {l.number}
            {brief(l.note) ? <small> {brief(l.note)}</small> : null}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function Main({ line }: { line: CardLine }) {
  return (
    <p className={x.cardMain}>
      <span className={x.cardBig}>{line.number}</span>
      <span>{line.label}. Free, nationwide.</span>
    </p>
  );
}

export default function Card({ place }: { place: string | undefined }) {
  const [first, ...rest] = nationalLines();
  const local = localLines(place);
  return (
    <div className={x.card} aria-hidden="true">
      <div className={x.cardFace}>
        <p className={x.cardTitle}>Emergency numbers · Philippines</p>
        <Main line={first} />
        <Lines lines={rest} />
        <p className={x.cardFoot}>{cardFooter()}</p>
      </div>
      {local.length > 0 && (
        <div className={x.cardFace}>
          <p className={x.cardTitle}>{describe(place)}</p>
          <Main line={first} />
          <Lines lines={local} />
          <p className={x.cardFoot}>{cardFooter()}</p>
        </div>
      )}
    </div>
  );
}
