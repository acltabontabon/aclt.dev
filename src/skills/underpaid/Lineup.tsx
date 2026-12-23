import { useId } from "react";
import { cash, short, signOf } from "./format";
import { heightOf, lineup, silhouette, stampAge, VIEW, type Suspect } from "./lineup-core";
import u from "./underpaid.module.css";

const NAMES: Record<string, string> = { p10: "10th", p25: "25th", median: "median", p75: "75th", p90: "90th", mean: "average" };

/**
 * The line-up: a height chart marked in money, everyone the source published
 * standing against it as tall as their pay, you among them. Whatever stands
 * above your head is stippled copper: what they're paid that you aren't. A
 * lone figure is drawn as an outline of you, at that figure. The date the
 * figure was observed is stamped on the wall; in the Philippines the same
 * figure in today's prices is a line on it (prices, never pay).
 */
export function Lineup({
  people,
  currency,
  word,
  stamp,
  old,
  today,
  difference,
  label,
}: {
  people: Suspect[];
  currency: string;
  /** "average" or "median", for the outline's placard. */
  word: string;
  stamp: { period: string; years: number };
  old: boolean;
  today: { value: number; label: string } | null;
  /** Salary below the benchmark (positive) or above it (negative). */
  difference: number | null;
  label: string;
}) {
  const id = useId().replace(/:/g, "");
  const view = lineup(people, today ? [today.value] : []);
  if (!view) return null;
  const you = view.figures.find((f) => f.you);
  const main = view.figures.find((f) => f.main);
  const dots = (tone: string) => `url(#${id}-${tone})`;
  const tones = { fg: "var(--fg)", dim: "var(--fg-3)", brass: "var(--brass)", copper: "var(--copper)", sage: "var(--sage)" };
  const right = VIEW.width - VIEW.right;
  /** Room for the amount beside the bracket only when the line-up is short. */
  const roomy = view.figures.length <= 3;
  /** Shoulder to shoulder, a caption has to be as narrow as its owner: the wall already says which currency. */
  const packed = view.figures.length >= 6;
  /** The bracket stands beside whoever is taller: the gap is theirs. */
  const taller = main && you ? (you.value > main.value ? you : main) : null;
  const gapX = taller ? taller.x + (roomy ? 1 : -1) * (view.width / 2 + 4) : 0;
  return (
    <svg className={u.lineup} viewBox={`0 0 ${VIEW.width} ${VIEW.height}`} role="img" aria-label={label}>
      <defs>
        {Object.entries(tones).map(([k, c]) => (
          <pattern key={k} id={`${id}-${k}`} width="2.6" height="2.6" patternUnits="userSpaceOnUse">
            <circle cx="1.3" cy="1.3" r="0.78" style={{ fill: c }} />
          </pattern>
        ))}
        {you && (
          <clipPath id={`${id}-above`}>
            <rect x="0" y="0" width={VIEW.width} height={Math.max(0, you.top)} />
          </clipPath>
        )}
        {you && main && !main.ghost && you.value > main.value && (
          <clipPath id={`${id}-past`}>
            <rect x="0" y="0" width={VIEW.width} height={Math.max(0, main.top)} />
          </clipPath>
        )}
      </defs>

      <g className={u.wall}>
        {view.wall.map((l) => (
          <g key={l.value}>
            <line x1={VIEW.left - 4} x2={right} y1={l.y} y2={l.y} />
            {l.value > 0 && (
              <text x={VIEW.left - 7} y={l.y + 3.5} textAnchor="end">
                {short(l.value, currency)}
              </text>
            )}
          </g>
        ))}
      </g>

      <g className={u.stamp} data-old={old || undefined} transform={`rotate(-5 ${right - 40} 22)`}>
        <rect x={right - 82} y="8" width="80" height="27" rx="2" />
        <text x={right - 42} y="19" textAnchor="middle">
          {stamp.period.toUpperCase()}
        </text>
        <text x={right - 42} y="30" textAnchor="middle">
          {stampAge(stamp.years)} OLD
        </text>
      </g>

      {today && (
        <g className={u.prices}>
          <line x1={VIEW.left} x2={right} y1={heightOf(today.value, view.max)} y2={heightOf(today.value, view.max)} />
          <text x={VIEW.left + 2} y={heightOf(today.value, view.max) - 4}>
            {today.label}
          </text>
        </g>
      )}

      {you && <line className={u.yourLine} x1={VIEW.left - 4} x2={right} y1={you.top} y2={you.top} />}

      {view.figures.map((f) => {
        const s = silhouette(f.x, f.top, view.width);
        const shape = (fill: string, extra?: string) => (
          <g clipPath={extra}>
            <path d={s.body} fill={fill} />
            <circle cx={s.head.cx} cy={s.head.cy} r={s.head.r} fill={fill} />
          </g>
        );
        const higher = you && !f.you && f.value > you.value;
        return (
          <g key={f.id} className={u.suspect} data-you={f.you || undefined} data-main={f.main || undefined}>
            {f.ghost ? (
              <g className={u.empty}>
                <path d={s.body} />
                <circle cx={s.head.cx} cy={s.head.cy} r={s.head.r} />
              </g>
            ) : (
              shape(dots(f.you ? "fg" : f.main ? "brass" : "dim"))
            )}
            {higher && shape(dots("copper"), `url(#${id}-above)`)}
            {f.you && main && !main.ghost && you!.value > main.value && shape(dots("sage"), `url(#${id}-past)`)}
            <text x={f.x} y={VIEW.floor + 13} textAnchor="middle" className={u.plate}>
              {f.you ? "you" : f.ghost ? `you, at the ${word}` : packed && f.id === "mean" ? "avg." : NAMES[f.id] ?? f.id}
            </text>
            <text x={f.x} y={VIEW.floor + 26} textAnchor="middle" className={u.amount}>
              {packed ? short(f.value, currency).replace(signOf(currency), "") : short(f.value, currency)}
            </text>
          </g>
        );
      })}

      {you && main && difference !== null && Math.abs(you.top - main.top) >= 8 && (
        <g className={u.gapMark} data-tone={difference > 0 ? -1 : 1}>
          <line x1={gapX} x2={gapX} y1={Math.min(you.top, main.top)} y2={Math.max(you.top, main.top)} />
          <line x1={gapX - 3} x2={gapX + 3} y1={main.top} y2={main.top} />
          <line x1={gapX - 3} x2={gapX + 3} y1={you.top} y2={you.top} />
          {roomy && (
            <text x={gapX + 4} y={(you.top + main.top) / 2 + 3}>
              {difference > 0 ? "+" : "−"}
              {cash(Math.abs(difference), currency)}
            </text>
          )}
        </g>
      )}

      <line className={u.floor} x1={VIEW.left - 4} x2={right} y1={VIEW.floor} y2={VIEW.floor} />
    </svg>
  );

}
