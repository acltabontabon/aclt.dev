import s from "./escape.module.css";

/**
 * What one credit buys, as taffy: a single solid day of leave pulled out into
 * the days off it becomes, the last one only as full as the fraction is.
 */
export function Taffy({ ratio, breaks }: { ratio: number; breaks: number }) {
  const tile = 14;
  const gap = 3;
  const tiles = Math.min(12, Math.ceil(ratio));
  const startX = 64;
  const width = startX + tiles * (tile + gap);
  return (
    <svg className={s.taffy} viewBox={`0 0 ${width + 2} 34`} aria-hidden="true">
      <rect className={s.taffyCredit} x="1" y="6" width={tile} height={tile} rx="2" />
      <path className={s.taffyPull} d={`M${1 + tile} 7 C${tile + 20} 11 ${startX - 20} 6 ${startX} 6 V${6 + tile} C${startX - 20} ${tile + 6} ${tile + 20} ${tile + 3} ${1 + tile} ${tile + 5} Z`} />
      {Array.from({ length: tiles }, (_, i) => {
        const fill = Math.max(0, Math.min(1, ratio - i));
        const x = startX + i * (tile + gap);
        return (
          <g key={i}>
            <rect className={s.taffyDay} x={x} y="6" width={tile} height={tile} rx="2" />
            <rect className={s.taffyFill} x={x} y="6" width={tile * fill} height={tile} rx="2" />
          </g>
        );
      })}
      <text x="1" y="31">
        1 credit
      </text>
      <text x={startX} y="31">
        {ratio.toFixed(1)} days{breaks > 1 ? `, across ${breaks} breaks` : ""}
      </text>
    </svg>
  );
}
