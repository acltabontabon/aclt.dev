import { useId } from "react";
import { cash, short } from "./format";
import { lit, SKY, skyline } from "./skyline-core";
import u from "./underpaid.module.css";

/**
 * The same job across industries or regions as a skyline at night, flooded
 * to the salary: what stands out of the water pays more, lit in copper; what
 * is under it pays less. Without a salary it's just the skyline. Choosing a
 * tower is choosing its row.
 */
export function Skyline<T extends { key: string; name: string; value: number }>({
  rows,
  amount,
  selected,
  currency,
  you,
  choose,
}: {
  rows: T[];
  amount: number | null;
  selected: string | null;
  currency: string;
  /** "you" or "your what-if". */
  you: string;
  choose: (row: T) => void;
}) {
  const id = useId().replace(/:/g, "");
  const view = skyline(rows, amount);
  if (!view) return null;
  const { towers, water } = view;
  const best = towers.reduce((a, b) => (b.value > a.value ? b : a));
  const right = SKY.width - SKY.pad;
  const wave = water === null ? "" : Array.from({ length: Math.ceil(SKY.width / 8) + 1 }, (_, i) => `${i === 0 ? "M" : "L"}${i * 8},${water + (i % 2 ? 1.4 : -1.4)}`).join("");
  return (
    <svg className={u.skyline} viewBox={`0 0 ${SKY.width} ${SKY.height}`} aria-hidden="true">
      <defs>
        <pattern id={`${id}-dots`} width="2.4" height="2.4" patternUnits="userSpaceOnUse">
          <circle cx="1.2" cy="1.2" r="0.62" style={{ fill: "var(--fg-3)" }} />
        </pattern>
        <pattern id={`${id}-hot`} width="2.4" height="2.4" patternUnits="userSpaceOnUse">
          <circle cx="1.2" cy="1.2" r="0.7" style={{ fill: "var(--copper)" }} />
        </pattern>
        <pattern id={`${id}-sea`} width="13" height="5" patternUnits="userSpaceOnUse">
          <line x1="0" x2="5" y1="2.5" y2="2.5" style={{ stroke: "var(--fg-3)" }} strokeWidth="0.6" strokeLinecap="round" />
        </pattern>
        {water !== null && (
          <clipPath id={`${id}-dry`}>
            <rect x="0" y="0" width={SKY.width} height={water} />
          </clipPath>
        )}
      </defs>

      {towers.map((t, i) => {
        const row = rows[i];
        const shape = (fill: string, clip?: string) => (
          <g clipPath={clip}>
            <rect x={t.x} y={t.top + t.crown} width={t.w} height={SKY.ground - t.top - t.crown} fill={fill} />
            {t.crown > 0 && <rect x={t.x + t.w * 0.22} y={t.top} width={t.w * 0.56} height={t.crown + 0.5} fill={fill} />}
          </g>
        );
        const dry = water !== null && t.top < water;
        return (
          <g key={t.key} className={u.tower} data-selected={t.key === selected || undefined} onClick={() => choose(row)}>
            <title>{`${row.name}: ${cash(row.value, currency)}`}</title>
            {shape(`url(#${id}-dots)`)}
            {dry && shape(`url(#${id}-hot)`, `url(#${id}-dry)`)}
            {t.windows.map((w, j) => {
              const on = lit(t.key, j);
              const above = water !== null && w.y < water;
              return <rect key={j} x={w.x - 0.9} y={w.y - 1.3} width="1.8" height="2.6" className={on ? (water === null ? u.on : above ? u.hotWindow : u.drowned) : u.off} />;
            })}
            {t.key === selected && <rect className={u.outline} x={t.x - 1.5} y={t.top - 1.5} width={t.w + 3} height={SKY.ground - t.top + 1.5} />}
          </g>
        );
      })}

      <text className={u.best} x={Math.min(right, Math.max(SKY.pad, best.x + best.w / 2))} y={best.top - 5} textAnchor={best.x < 60 ? "start" : best.x > right - 60 ? "end" : "middle"}>
        {short(best.value, currency)}
      </text>

      {water !== null && (
        <g className={u.sea}>
          <rect x="0" y={water} width={SKY.width} height={SKY.ground - water} fill={`url(#${id}-sea)`} />
          <rect x="0" y={water} width={SKY.width} height={SKY.ground - water} className={u.depth} />
          <path d={wave} />
          <text x={SKY.pad + 2} y={SKY.ground - water > 16 ? water + 11 : water - 5}>
            sea level: {you}, {short(amount!, currency)}
          </text>
        </g>
      )}
      <line className={u.ground} x1="0" x2={SKY.width} y1={SKY.ground} y2={SKY.ground} />
    </svg>
  );
}
