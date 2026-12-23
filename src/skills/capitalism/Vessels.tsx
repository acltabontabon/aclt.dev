import { peso } from "./money";
import { useId } from "react";
import { balance, funnel, jar } from "./vessel-core";
import c from "./capitalism.module.css";

/**
 * The tax verdict as a balance: what was withheld on the left, what the year
 * owes on the right, each pan piled as high as its amount. The heavier side
 * drops, so a refund leans to what you already paid and a shortfall to what's
 * still owed.
 */
export function Balance({ withheld, due }: { withheld: number; due: number }) {
  const { tilt, left, right } = balance(withheld, due);
  const arm = 62;
  const rad = (tilt * Math.PI) / 180;
  const lx = 90 - Math.cos(rad) * arm;
  const ly = 30 + Math.sin(rad) * arm;
  const rx = 90 + Math.cos(rad) * arm;
  const ry = 30 - Math.sin(rad) * arm;
  const pan = (x: number, y: number, fill: number, cls: string, label: string, amount: number) => {
    const coins = Math.max(1, Math.round(fill * 9));
    return (
      <g>
        <line className={c.scaleCord} x1={x} y1={y} x2={x - 18} y2={y + 30} />
        <line className={c.scaleCord} x1={x} y1={y} x2={x + 18} y2={y + 30} />
        <path className={c.scalePan} d={`M${x - 22} ${y + 30} Q${x} ${y + 40} ${x + 22} ${y + 30} Z`} />
        {Array.from({ length: coins }, (_, i) => (
          <ellipse key={i} className={cls} cx={x + (i % 2 ? 1.5 : -1.5)} cy={y + 28 - i * 2.6} rx="11" ry="2.4" />
        ))}
        <text x={x} y={y + 52} textAnchor="middle">
          {label}
        </text>
        <text x={x} y={y + 61} textAnchor="middle" className={c.scaleAmount}>
          {peso(amount, { cents: false })}
        </text>
      </g>
    );
  };
  return (
    <svg className={c.scale} viewBox="0 0 180 108" aria-hidden="true">
      <path className={c.scaleStand} d="M90 30 L90 100 M70 100 H110" />
      <line className={c.scaleBeam} x1={lx} y1={ly} x2={rx} y2={ry} />
      <circle className={c.scalePivot} cx="90" cy="30" r="3" />
      {pan(lx, ly, left, c.coinPaid, "withheld", withheld)}
      {pan(rx, ry, right, c.coinOwed, "owed", due)}
    </svg>
  );
}

/**
 * The months past the twelve as a jar the size of what's left of the tax-free
 * allowance: the 13th month poured first, then any later months and bonuses.
 * Whatever rises past the rim spills over the side and is taxed.
 */
export function Jar({ parts, cap, taxed, tax }: { parts: { id: string; label: string; value: number }[]; cap: number; taxed: number; tax: number }) {
  const id = useId().replace(/:/g, "");
  const { layers, overflow } = jar(parts, cap);
  const top = 14;
  const bottom = 104;
  const h = bottom - top;
  const labelOf = (id: string) => parts.find((p) => p.id === id)?.label ?? id;
  const puddle = Math.min(70, 16 + overflow * 46);
  return (
    <svg className={c.jar} viewBox="-72 0 272 120" aria-hidden="true">
      <defs>
        <clipPath id={`${id}-inside`}>
          <path d={`M42 ${top} V${bottom - 6} Q42 ${bottom} 48 ${bottom} H92 Q98 ${bottom} 98 ${bottom - 6} V${top} Z`} />
        </clipPath>
      </defs>
      <g clipPath={`url(#${id}-inside)`}>
        {layers.map((l, i) => (
          <rect key={l.id} className={c.jarLayer} data-n={i} x="40" y={bottom - l.to * h} width="60" height={(l.to - l.from) * h + 0.4} />
        ))}
      </g>
      {overflow > 0 && (
        <>
          <path className={c.jarSpill} d={`M98 ${top} C108 ${top - 6} 110 ${top + 10} 112 ${bottom - 4} L116 ${bottom - 4} C114 ${top + 10} 110 ${top - 10} 96 ${top - 3} Z`} />
          <ellipse className={c.jarSpill} cx={114 + puddle / 2 - 6} cy={bottom + 2} rx={puddle / 2} ry="3.2" />
          <text x={118} y={bottom - 11} className={c.jarTaxed}>
            taxed: {peso(taxed, { cents: false })}
          </text>
          <text x={118} y={bottom - 2} className={c.jarTaxed}>
            −{peso(tax, { cents: false }).slice(1)} tax
          </text>
        </>
      )}
      <path className={c.jarGlass} d={`M38 ${top - 4} H102 M42 ${top - 4} V${bottom - 6} Q42 ${bottom} 48 ${bottom} H92 Q98 ${bottom} 98 ${bottom - 6} V${top - 4}`} />
      <text x="70" y={top - 7} textAnchor="middle">
        tax-free: {peso(cap, { cents: false })}
      </text>
      {layers.map((l) => (
        <text key={l.id} x="34" y={bottom - ((l.from + l.to) / 2) * h + 2.5} textAnchor="end">
          {labelOf(l.id)} {peso(l.value, { cents: false })}
        </text>
      ))}
    </svg>
  );
}

const STAGE = { paper: "on paper", hand: "in hand", market: "at the market" } as const;

/**
 * A raise poured through a funnel: on paper, in hand after deductions, and in
 * what it buys after prices. Each stage is as wide as what's left of it; one
 * that falls below zero turns copper.
 */
export function Funnel({ gross, takeHome, market }: { gross: number; takeHome: number; market: number | null }) {
  const stages = funnel(gross, takeHome, market);
  const W = 150;
  // room for "+₱1,000,000 a month"
  const words = 122;
  const row = 26;
  return (
    <svg className={c.funnel} viewBox={`0 0 ${W + words} ${stages.length * row + 4}`} aria-hidden="true">
      {stages.map((s, i) => {
        const w = Math.max(2, s.width * W);
        const next = stages[i + 1];
        const nw = next ? Math.max(2, next.width * W) : w;
        const x = (W - w) / 2;
        const y = i * row;
        return (
          <g key={s.id} data-down={s.value < 0 || undefined} className={c.stage}>
            <path d={`M${x} ${y} H${x + w} L${(W + nw) / 2} ${y + row - 6} H${(W - nw) / 2} Z`} />
            <text x={W + 8} y={y + 8}>
              {STAGE[s.id]}
            </text>
            <text x={W + 8} y={y + 18} className={c.stageAmount}>
              {peso(s.value, { cents: false, sign: true })} a month
            </text>
          </g>
        );
      })}
    </svg>
  );
}
