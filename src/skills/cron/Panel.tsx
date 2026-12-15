import { fieldMeaning } from "./describe";
import { page, ticks } from "./dials";
import { FIELD_ORDER, SPECS, type Cron, type Field, type FieldName } from "./parse";
import c from "./cron.module.css";

const MONTH = "JFMAMJJASOND".split("");
const DAY = "SMTWTFS".split("");

/**
 * The expression as an instrument panel, one instrument per field, each its
 * own shape: seconds and minutes as clock faces, the hour as a 24-hour dial
 * with the night shaded, the day of the month as a calendar page, months and
 * weekdays as their letters. Whatever the field allows is lit; its words are
 * under it.
 */
export function Panel({ cron }: { cron: Cron }) {
  return (
    <div className={c.panel}>
      {FIELD_ORDER[cron.dialect].map((name) => (
        <figure key={name} className={c.instrument} data-all={cron.fields[name].all || undefined}>
          <Instrument name={name} field={cron.fields[name]} />
          <figcaption>
            <span>{SPECS[name].label}</span>
            <code>{cron.fields[name].source}</code>
            <small>{fieldMeaning(cron.fields[name])}</small>
          </figcaption>
        </figure>
      ))}
    </div>
  );
}

function Instrument({ name, field }: { name: FieldName; field: Field }) {
  const on = new Set(field.values.map((v) => (name === "dow" ? v % 7 : v)));
  const special = field.items.some((i) => !["all", "value", "range", "step"].includes(i.kind));
  if (name === "second" || name === "minute" || name === "hour") {
    const count = name === "hour" ? 24 : 60;
    const t = ticks(count, 40, 36, name === "hour" ? 6 : 5);
    return (
      <svg viewBox="0 0 80 80" aria-hidden="true">
        {name === "hour" && <path className={c.night} d={nightArc()} />}
        <circle className={c.rim} cx="40" cy="40" r="37.5" />
        {t.map((k) => (
          <line key={k.value} className={on.has(k.value) ? c.lit : k.major ? c.major : c.minor} x1={k.x1} y1={k.y1} x2={k.x2} y2={k.y2} />
        ))}
        {(name === "hour" ? [0, 6, 12, 18] : [0, 15, 30, 45]).map((v, i) => (
          <text key={v} x={[40, 70, 40, 10][i]} y={[16, 42.5, 69, 42.5][i]} textAnchor="middle">
            {v}
          </text>
        ))}
        <text className={c.count} x="40" y="44" textAnchor="middle">
          {field.all ? "every" : `${on.size}×`}
        </text>
      </svg>
    );
  }
  if (name === "dom") {
    return (
      <svg viewBox="0 0 80 80" aria-hidden="true">
        <rect className={c.rim} x="2" y="6" width="76" height="70" rx="3" />
        <line className={c.rim} x1="2" x2="78" y1="16" y2="16" />
        {page().map((d) => (
          <g key={d.day}>
            <rect className={on.has(d.day) ? c.litCell : c.cell} x={6 + d.x * 10} y={20 + d.y * 11} width="8.5" height="9" rx="1" />
            <text className={on.has(d.day) ? c.litText : undefined} x={10.25 + d.x * 10} y={26.8 + d.y * 11} textAnchor="middle">
              {d.day}
            </text>
          </g>
        ))}
        {special && (
          <text className={c.count} x="74" y="13.5" textAnchor="end">
            {field.source}
          </text>
        )}
      </svg>
    );
  }
  const letters = name === "month" ? MONTH : DAY;
  const first = name === "month" ? 1 : 0;
  const cols = 4;
  const size = 18;
  return (
    <svg viewBox="0 0 80 80" aria-hidden="true">
      {letters.map((l, i) => {
        const lit = on.has(i + first);
        const x = 3 + (i % cols) * (74 / cols);
        const y = (name === "month" ? 8 : 19) + Math.floor(i / cols) * 22;
        return (
          <g key={i}>
            <rect className={lit ? c.litCell : c.cell} x={x} y={y} width={size - 2} height="18" rx="2" />
            <text className={lit ? c.litText : undefined} x={x + (size - 2) / 2} y={y + 12.5} textAnchor="middle" data-big>
              {l}
            </text>
          </g>
        );
      })}
      {special && (
        <text className={c.count} x="40" y="74" textAnchor="middle">
          {field.source}
        </text>
      )}
    </svg>
  );
}

/** The hours from 18:00 to 06:00 as a shaded half of the 24-hour dial. */
function nightArc(): string {
  return "M40 40 L4 40 A36 36 0 0 1 76 40 Z";
}
