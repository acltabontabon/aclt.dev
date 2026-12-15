import { useState, type CSSProperties } from "react";
import { niceStep, placeTags } from "./scale";
import { MEASURE_NAME, money, short } from "./format";
import type { Reference } from "./instrument";
import u from "./underpaid.module.css";

/** Two separate label lanes, so a one-cent gap and a perfect match both fit.
 * Tick spacing is linear. The range input lays directly over the same scale. */
export function Gap({
  target,
  salary,
  offer,
  currency,
  onOffer,
}: {
  target: Reference;
  salary: number | null;
  offer: number | null;
  currency: string;
  onOffer: (amount: number) => void;
}) {
  const [held, setHeld] = useState<number | null>(null);
  const {
    value,
    measure,
    record: { values },
  } = target;
  const current = offer ?? salary;
  const high = Math.max(value, values.p90 ?? 0, values.p75 ?? 0, salary ?? 0);
  const unit = niceStep(Math.max(high, offer ?? 0), 6);
  const limit = target.record.per === "year" ? 12e9 : 1e9;
  const max = held ?? Math.min(limit, Math.ceil(Math.max(high * 1.2, offer ?? 0) / unit) * unit);
  const at = (n: number) => (n / max) * 100;
  const tick = niceStep(max, 6);
  const marks = placeTags(
    [...Array.from({ length: Math.ceil(max / tick) }, (_, i) => ({ at: at(i * tick), rank: i === 0 ? 0 : 1, n: i * tick })), { at: 100, rank: 0, n: max }],
    14,
  );
  const low = values.p25 ?? values.p10;
  const upper = values.p75 ?? values.p90;
  const color = current === null || value === current ? "var(--accent)" : current > value ? "var(--sage)" : "var(--terra)";
  const pos = (v: number) => ({ left: at(v) + "%" });
  const label = (v: number) => ({ "--pos": at(v) + "%" }) as CSSProperties;
  const band = (a: number, b: number) => ({ ...pos(Math.min(a, b)), width: at(Math.abs(a - b)) + "%" });
  const step = Math.max(0.01, niceStep(max, 500));
  return (
    <div className={u.ruler} style={{ "--ink": color } as CSSProperties}>
      <div className={u.marketLabel} style={label(value)}>
        {MEASURE_NAME[measure]} <b>{money(value, currency)}</b>
      </div>
      <div className={u.track}>
        <div aria-hidden="true" className={u.engraving}>
          {current !== null && <span className={u.paid} style={{ width: at(Math.min(value, current)) + "%" }} />}
          {current === null && <span className={u.published} style={{ width: at(value) + "%" }} />}
          {current !== null && <span className={u.hatch} style={band(value, current)} />}
        </div>
        {low && upper && <span className={u.range} style={band(low, upper)} />}
        {[values.p10, values.p25, values.p75, values.p90].map((v, i) => v !== undefined && <i key={i} className={u.quantile} style={pos(v)} />)}
        <i className={u.pin} style={pos(value)} />
        {offer !== null && salary !== null && <i className={u.original} style={pos(salary)} />}
        {current !== null && <i className={u.handle} style={pos(current)} />}
        {salary !== null && (
          <input
            type="range"
            min={0}
            max={max}
            value={current ?? 0}
            step="any"
            aria-label={`Try a gross offer in ${currency} per ${target.record.per}`}
            aria-valuetext={money(current!, currency)}
            onPointerDown={() => setHeld(max)}
            onPointerUp={() => setHeld(null)}
            onPointerCancel={() => setHeld(null)}
            onBlur={() => setHeld(null)}
            onKeyDown={(e) => {
              const by = ({ ArrowLeft: -1, ArrowRight: 1, ArrowUp: 1, ArrowDown: -1, PageUp: 10, PageDown: -10 } as Record<string, number>)[e.key];
              if (by) {
                e.preventDefault();
                onOffer(Math.max(0.01, Math.min(limit, max, current! + by * step)));
              }
            }}
            onChange={(e) => onOffer(Math.min(limit, Math.max(0.01, Math.round(e.target.valueAsNumber / step) * step)))}
          />
        )}
      </div>
      {current !== null && (
        <div className={u.yourLabel} style={label(current)}>
          {offer === null ? "You" : "Offer"} <b>{money(current, currency)}</b>
        </div>
      )}
      <div className={u.ticks} aria-hidden="true">
        {marks.map((m, i) => (
          <span key={i} style={{ left: m.at + "%", transform: `translateX(-${m.at}%)` }}>
            {short(m.n, currency)}
          </span>
        ))}
      </div>
      {low && upper && (
        <div className={u.extent}>
          {values.p25 && values.p75 ? "Middle 50%" : "Published interval"} · {money(low, currency)} to {money(upper, currency)}
        </div>
      )}
    </div>
  );
}
