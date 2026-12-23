import type { Picture } from "./insights";
import { peso } from "./money";
import c from "./capitalism.module.css";

const WEEKDAY = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/**
 * A reality's figure as a shape: what was taken is copper, what's yours is
 * left quiet (sage where it's the point). Each kind draws differently, so no
 * two cards look alike. Decorative: the words beside it say the same facts.
 */
const MOST_SACKS = 120;
/** The next round number (1, 2, 5, 10, 20, 50…) at or above `n`. */
const roundUp = (n: number) => {
  const exp = 10 ** Math.floor(Math.log10(n));
  return [1, 2, 5, 10].map((k) => k * exp).find((step) => step >= n) ?? 10 * exp;
};

export function RealityArt({ picture }: { picture: Picture }) {
  switch (picture.type) {
    case "year": {
      // the working year as weeks of weekdays, the first ones worked for the tax
      const weeks = Math.ceil(picture.days / picture.perWeek);
      const cell = 4.6;
      return (
        <svg className={c.art} viewBox={`0 0 ${weeks * cell + 2} ${picture.perWeek * cell + 12}`} aria-hidden="true">
          {Array.from({ length: picture.days }, (_, i) => {
            const fill = Math.max(0, Math.min(1, picture.taken - i));
            const x = Math.floor(i / picture.perWeek) * cell + 1;
            const y = (i % picture.perWeek) * cell;
            return (
              <g key={i}>
                <rect className={c.artFree} x={x} y={y} width={cell - 1.2} height={cell - 1.2} />
                {fill > 0 && <rect className={c.artTaken} x={x} y={y} width={(cell - 1.2) * fill} height={cell - 1.2} />}
              </g>
            );
          })}
          <text x="1" y={picture.perWeek * cell + 9}>
            Jan 1
          </text>
          <text x={weeks * cell + 1} y={picture.perWeek * cell + 9} textAnchor="end">
            Dec 31
          </text>
        </svg>
      );
    }
    case "month": {
      // a month's working days in a row, the first ones' pay gone to deductions
      const n = Math.ceil(picture.of);
      const w = 11;
      return (
        <svg className={c.art} viewBox={`0 0 ${n * w} 30`} aria-hidden="true">
          {Array.from({ length: n }, (_, i) => {
            const size = Math.min(1, picture.of - i);
            const fill = Math.max(0, Math.min(size, picture.taken - i));
            return (
              <g key={i}>
                <rect className={c.artFree} x={i * w} y="0" width={(w - 2) * size} height="18" />
                {fill > 0 && <rect className={c.artTaken} x={i * w} y="0" width={(w - 2) * fill} height="18" />}
              </g>
            );
          })}
          <text x="0" y="28">
            day 1
          </text>
          <text x={n * w - 2} y="28" textAnchor="end">
            day {n}
          </text>
        </svg>
      );
    }
    case "week": {
      // the week's working hours, Monday 9:00 first, used up in order
      const h = 7;
      return (
        <svg className={c.art} viewBox={`0 0 ${30 + picture.perDay * 12} ${picture.days * (h + 3) + 10}`} aria-hidden="true">
          {Array.from({ length: picture.days }, (_, d) => (
            <g key={d}>
              <text x="0" y={d * (h + 3) + h - 1}>
                {WEEKDAY[d]}
              </text>
              {Array.from({ length: picture.perDay }, (_, k) => {
                const fill = Math.max(0, Math.min(1, picture.hours - d * picture.perDay - k));
                return (
                  <g key={k}>
                    <rect className={c.artFree} x={30 + k * 12} y={d * (h + 3)} width="10.5" height={h} />
                    {fill > 0 && <rect className={c.artTaken} x={30 + k * 12} y={d * (h + 3)} width={10.5 * fill} height={h} />}
                  </g>
                );
              })}
            </g>
          ))}
          <text x="30" y={picture.days * (h + 3) + 8}>
            9:00
          </text>
          <text x={30 + picture.perDay * 12 - 1.5} y={picture.days * (h + 3) + 8} textAnchor="end">
            {9 + picture.perDay}:00
          </text>
        </svg>
      );
    }
    case "waking": {
      // the year's waking hours as a ring, the part at work in copper
      const r = 26;
      const around = 2 * Math.PI * r;
      return (
        <svg className={c.art} viewBox="0 0 64 64" data-square aria-hidden="true">
          <circle className={c.artRing} cx="32" cy="32" r={r} />
          <circle
            className={c.artArc}
            cx="32"
            cy="32"
            r={r}
            strokeDasharray={`${around * Math.min(1, picture.share)} ${around}`}
            transform="rotate(-90 32 32)"
          />
          <text x="32" y="29.5" textAnchor="middle" className={c.artBig}>
            {Math.round(picture.share * 100)}%
          </text>
          <text x="32" y="38" textAnchor="middle">
            awake,
          </text>
          <text x="32" y="44.5" textAnchor="middle">
            at work
          </text>
        </svg>
      );
    }
    case "hundred": {
      // ₱100 of raise as a hundred pesos: what reaches you in sage
      return (
        <svg className={c.art} viewBox="0 0 60 70" data-square aria-hidden="true">
          {Array.from({ length: 100 }, (_, i) => (
            <circle key={i} className={i < picture.kept ? c.artKept : c.artTaken} cx={(i % 10) * 6 + 3} cy={Math.floor(i / 10) * 6 + 3} r="2.1" />
          ))}
          <text x="0" y="68">
            ₱{picture.kept} of ₱100
          </text>
        </svg>
      );
    }
    case "stairs": {
      // the withholding brackets as a staircase, you on your step; the dashed line is what tax takes of the whole
      const top = Math.max(...picture.rates, 0.01);
      const w = 200 / picture.rates.length;
      const y = (r: number) => 40 - (r / top) * 34;
      return (
        <svg className={c.art} viewBox="0 0 200 52" aria-hidden="true">
          {picture.rates.map((r, i) => (
            <g key={i}>
              <rect className={i === picture.at ? c.artTaken : c.artFree} x={i * w} y={y(r)} width={w - 2} height={40 - y(r) + 0.5} />
              <text x={i * w + (w - 2) / 2} y="49" textAnchor="middle">
                {Math.round(r * 100)}%
              </text>
            </g>
          ))}
          <line className={c.artLine} x1="0" x2="200" y1={y(picture.effective)} y2={y(picture.effective)} />
          <text x="199" y={y(picture.effective) - 2} textAnchor="end" className={c.artOver}>
            your whole gross: {Math.round(picture.effective * 1000) / 10}%
          </text>
          <text x={picture.at * w + (w - 2) / 2} y={y(picture.rates[picture.at]) - 3} textAnchor="middle" className={c.artYou}>
            you
          </text>
        </svg>
      );
    }
    case "sacks": {
      // 25-kilo sacks, stacked like a delivery: the last one only as full as it is
      // past a delivery's worth, each mark stands for a round number of sacks: a big salary must not
      // become hundreds of thousands of shapes (it froze the page)
      const all = picture.kilos / 25;
      const per = all > MOST_SACKS ? roundUp(all / MOST_SACKS) : 1;
      const sacks = all / per;
      const n = Math.ceil(sacks);
      const rows: number[] = [];
      for (let left = n, width = Math.max(1, Math.ceil((Math.sqrt(8 * n + 1) - 1) / 2)); left > 0; width--) {
        rows.push(Math.min(width, left));
        left -= Math.min(width, left);
        if (width <= 1) width = 2;
      }
      const sw = 9;
      const sh = 6;
      const widest = rows[0];
      let k = 0;
      return (
        <svg className={c.art} viewBox={`0 0 ${widest * sw + 2} ${rows.length * sh + 10}`} data-wide={widest > 6 || undefined} data-square aria-hidden="true">
          {rows.map((count, r) =>
            Array.from({ length: count }, (_, i) => {
              const full = Math.min(1, sacks - k++);
              const x = ((widest - count) * sw) / 2 + i * sw + 1;
              const yy = (rows.length - 1 - r) * sh;
              return <rect key={`${r}-${i}`} className={c.artSack} x={x} y={yy + sh * (1 - full)} width={sw - 1.4} height={(sh - 1.2) * full} rx="1.6" />;
            }),
          )}
          <text x="1" y={rows.length * sh + 8}>
            {per === 1 ? `${n} × 25 kg` : `${Math.ceil(all).toLocaleString("en-US")} × 25 kg, one mark per ${per.toLocaleString("en-US")}`}
          </text>
        </svg>
      );
    }
    case "meetings": {
      // every working hour of the year as a cell, one column a week; the weekly meeting is one line across
      const w = 4;
      const h = 1.1;
      return (
        <svg className={c.art} viewBox={`0 0 ${picture.weeks * w} ${picture.hours * h + 9}`} aria-hidden="true">
          {Array.from({ length: picture.weeks }, (_, x) =>
            Array.from({ length: picture.hours }, (_, y) => (
              <rect key={`${x}-${y}`} className={y === 2 ? c.artTaken : c.artFree} x={x * w} y={y * h} width={w - 0.8} height={h - 0.3} />
            )),
          )}
          <text x="0" y={picture.hours * h + 7}>
            52 weeks × {picture.hours} working hours: one of them, every week
          </text>
        </svg>
      );
    }
    case "versus": {
      const max = Math.max(picture.was, picture.now);
      const bar = (v: number) => (v / max) * 200;
      const behind = picture.now < picture.was;
      return (
        <svg className={c.art} viewBox="0 0 200 44" aria-hidden="true">
          <rect className={c.artFree} x="0" y="0" width={bar(picture.was)} height="12" />
          <text x="0" y="20">
            {picture.wasLabel} · {peso(picture.was, { cents: false })}
          </text>
          <rect className={behind ? c.artTaken : c.artKept} x="0" y="25" width={bar(picture.now)} height="12" />
          <text x="0" y="45">
            {picture.nowLabel} · {peso(picture.now, { cents: false })}
          </text>
        </svg>
      );
    }
  }
}
