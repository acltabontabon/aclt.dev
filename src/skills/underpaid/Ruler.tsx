import { useState, type CSSProperties, type KeyboardEvent } from "react";
import { useWidth } from "./useWidth";
import { cash, pct, short } from "./format";
import type { Reference } from "./instrument";
import { scaleFor, stack, type Tag } from "./ruler-core";
import type { Measure } from "./data";
import u from "./underpaid.module.css";

/**
 * The instrument: one linear scale from zero, marked like a steel rule
 * (round majors, halves, fine marks only where there's room), the published
 * figure as a brass needle, the salary as an ivory one with a grip that can
 * be dragged, and the difference between them hatched. Published percentiles
 * appear as notches only when the source published them; nothing here is a
 * distribution of its own. Labels are kept apart in lanes (ruler-core.ts).
 */

const CH = { label: 7.9, tag: 7, tick: 7.2 };
const QUANTILE: Partial<Record<Measure, string>> = { p10: "P10", p25: "P25", median: "Median", p75: "P75", p90: "P90" };

export function Ruler({
  target,
  name,
  salary,
  offer,
  currency,
  per,
  onOffer,
  onReset,
}: {
  target: Reference;
  /** "industry average", "national median". */
  name: string;
  salary: number | null;
  offer: number | null;
  currency: string;
  per: string;
  onOffer: (amount: number) => void;
  onReset: () => void;
}) {
  const [ref, width] = useWidth();
  const [held, setHeld] = useState<number | null>(null);
  const [dragging, setDragging] = useState(false);
  const [touched, setTouched] = useState(false);
  const { value: bench, measure, record } = target;
  const v = record.values;
  const current = offer ?? salary;
  const top = Math.max(bench, v.p90 ?? 0, v.p75 ?? 0, salary ?? 0, offer ?? 0);
  const scale = scaleFor(top, width, held ?? undefined);
  const { max } = scale;
  const at = (n: number) => Math.min(100, Math.max(0, (n / max) * 100));
  const px = (n: number) => (Math.min(n, max) / max) * width;
  const pos = (n: number) => ({ left: at(n) + "%" });
  const tone = current === null || current === bench ? 0 : current > bench ? 1 : -1;

  // the published figure's label, then the published percentiles beneath it
  const benchText = `${name[0].toUpperCase() + name.slice(1)} ${cash(bench, currency)}`;
  const [benchTag] = stack([{ id: "bench", at: px(bench), width: benchText.length * CH.label, rank: 0 }], width, 1);
  const quantiles = (Object.keys(QUANTILE) as Measure[]).filter((m) => v[m] !== undefined && !(m === measure && v[m] === bench));
  const notes = stack(
    [
      { id: "stem", at: px(bench), width: 6, rank: -1 },
      ...quantiles.map((m): Tag => ({ id: m, at: px(v[m]!), width: QUANTILE[m]!.length * CH.tag + 4, rank: m === "p10" || m === "p90" ? 2 : 1 })),
    ],
    width,
    1,
    8,
  ).filter((t) => t.id !== "stem");

  // the salary below the scale: what you earn, and what you're trying
  const trying = offer !== null && salary !== null && offer !== salary;
  const mine: Tag[] = [];
  const texts: Record<string, string> = {};
  if (current !== null) {
    texts.current = trying
      ? `What if ${cash(offer, currency)} (${offer > salary ? "+" : "−"}${pct(Math.abs(offer - salary) / salary)})`
      : `You ${cash(current, currency)}`;
    if (trying && texts.current.length * CH.label > width) texts.current = `What if ${cash(current, currency)}`;
    mine.push({ id: "current", at: px(current), width: texts.current.length * CH.label, rank: 0 });
  }
  if (trying) {
    texts.now = `Now ${cash(salary, currency)}`;
    mine.push({ id: "now", at: px(salary), width: texts.now.length * CH.label, rank: 1 });
  }
  const lanes = stack(mine, width, 2);
  const rows = Math.max(1, ...lanes.map((l) => l.row + 1));

  const majors = stack(
    scale.ticks
      .filter((t) => t.size === 0)
      .map((t, i, all) => ({ id: String(t.value), at: px(t.value), width: short(t.value, currency).length * CH.tick, rank: i === 0 || i === all.length - 1 ? 0 : 1 })),
    width,
    1,
    14,
  );

  // the difference, written inside its own hatching when it fits
  const gapText = current !== null && current !== bench ? cash(Math.abs(bench - current), currency) : "";
  const gapRoom = current !== null ? Math.abs(px(current) - px(bench)) : 0;
  const step = Math.max(0.01, scale.major / 20);
  const linear = salary !== null && salary >= bench * 5;

  function key(e: KeyboardEvent<HTMLInputElement>) {
    if (current === null) return;
    const by = ({ ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageUp: 10, PageDown: -10 } as Record<string, number>)[e.key];
    if (by) {
      e.preventDefault();
      setTouched(true);
      onOffer(Math.max(step, Math.round((current + by * step * (e.shiftKey ? 10 : 1)) / step) * step));
    } else if (e.key === "Home" || e.key === "Escape") {
      // Home is the real salary here, never the range's own minimum (that would try a salary of nothing)
      if (e.key === "Home") e.preventDefault();
      if (!trying) return;
      e.preventDefault();
      e.stopPropagation();
      onReset();
    } else if (e.key === "End") {
      e.preventDefault();
      onOffer(bench);
    }
  }

  return (
    <div
      ref={ref}
      className={u.ruler}
      data-tone={tone}
      data-dragging={dragging || undefined}
      data-idle={(salary !== null && !touched && !trying) || undefined}
      style={{ "--rows": rows } as CSSProperties}
    >
      <div className={u.over} aria-hidden="true">
        {benchTag && (
          <span className={u.benchTag} style={{ left: benchTag.left }}>
            {benchText}
          </span>
        )}
        {notes.map((t) => (
          <span key={t.id} className={u.noteTag} style={{ left: t.left }}>
            {QUANTILE[t.id as Measure]}
          </span>
        ))}
      </div>
      <div className={u.track}>
        <svg className={u.marks} viewBox="0 0 1000 16" preserveAspectRatio="none" aria-hidden="true">
          {scale.ticks.map((t) => {
            const x = (t.value / max) * 1000;
            return <line key={t.value} x1={x} x2={x} y1={16} y2={16 - [16, 10, 5][t.size]} data-size={t.size} vectorEffect="non-scaling-stroke" />;
          })}
        </svg>
        {current !== null && <span className={u.paid} style={{ width: at(Math.min(current, bench)) + "%" }} aria-hidden="true" />}
        {current !== null && current !== bench && (
          <span className={u.gap} style={{ left: at(Math.min(current, bench)) + "%", width: at(Math.abs(current - bench)) + "%" }} aria-hidden="true">
            {gapRoom > gapText.length * CH.label + 24 && <b>{gapText}</b>}
          </span>
        )}
        {v.p25 !== undefined && v.p75 !== undefined && (
          <span className={u.middle} style={{ left: at(v.p25) + "%", width: at(v.p75 - v.p25) + "%" }} aria-hidden="true" />
        )}
        {quantiles.map((m) => (
          <i key={m} className={u.notch} style={pos(v[m]!)} aria-hidden="true" />
        ))}
        <i className={u.needle} style={pos(bench)} aria-hidden="true" />
        {trying && (
          <>
            <span className={u.travel} data-up={offer! > salary! || undefined} style={{ left: at(Math.min(salary!, offer!)) + "%", width: at(Math.abs(offer! - salary!)) + "%" }} aria-hidden="true" />
            <i className={u.now} style={pos(salary!)} aria-hidden="true" />
          </>
        )}
        {current !== null && (
          <i className={u.handle} style={pos(current)} aria-hidden="true">
            <span className={u.grip}>‹ ›</span>
          </i>
        )}
        {salary !== null && (
          <input
            type="range"
            min={0}
            max={max}
            step="any"
            value={Math.min(current ?? 0, max)}
            aria-label={`Try a gross salary in ${currency} per ${per}. Home returns to your pay, End matches the published figure.`}
            aria-valuetext={`${cash(current ?? 0, currency)} a ${per}`}
            onPointerDown={() => {
              setHeld(max);
              setDragging(true);
              setTouched(true);
            }}
            onPointerUp={() => {
              setHeld(null);
              setDragging(false);
            }}
            onPointerCancel={() => {
              setHeld(null);
              setDragging(false);
            }}
            onBlur={() => {
              setHeld(null);
              setDragging(false);
            }}
            onKeyDown={key}
            onChange={(e) => {
              const n = e.target.valueAsNumber;
              if (!Number.isFinite(n)) return;
              onOffer(Math.max(step, Math.round(n / step) * step));
            }}
          />
        )}
      </div>
      <div className={u.under} aria-hidden="true">
        {lanes.map((t) => (
          <span key={t.id} data-id={t.id} style={{ left: t.left, top: `calc(${t.row} * 1.45em)` }}>
            {texts[t.id]}
          </span>
        ))}
        {current === null && <span className={u.ghost}>Your pay lands here once you type it.</span>}
      </div>
      <div className={u.scaleNumbers} aria-hidden="true">
        {majors.map((t) => (
          <span key={t.id} style={{ left: t.left }}>
            {short(Number(t.id), currency)}
          </span>
        ))}
      </div>
      {linear && <p className={u.scaleNote}>The scale is linear. The distance is real.</p>}
    </div>
  );
}
