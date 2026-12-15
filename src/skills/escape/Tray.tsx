import type { Holiday } from "../holidays/data";
import { weekday } from "../lib/days";
import s from "./escape.module.css";

const SLOTS = [1, 2, 3, 4, 5, 6, 0];
const NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/**
 * The year's days off dropped into a weekday tray: a pebble per holiday in
 * the slot of the day it falls on, regular ones solid, special ones open. The
 * weekend slots are hatched, because a holiday there isn't moved, and the
 * ones still to be dated wait above the tray.
 */
export function Tray({ off, pending, rest }: { off: (Holiday & { date: string; day: number })[]; pending: number; rest: number[] }) {
  const slot = 30;
  const pebble = 7.5;
  const tall = Math.max(4, ...SLOTS.map((d) => off.filter((h) => weekday(h.day) === d).length));
  const floor = 16 + tall * pebble + 4;
  return (
    <svg className={s.tray} viewBox={`0 0 ${SLOTS.length * slot} ${floor + 12}`} aria-hidden="true">
      {Array.from({ length: pending }, (_, i) => (
        <circle key={`p${i}`} className={s.pebbleWaiting} cx={8 + i * 9} cy="5" r="3" />
      ))}
      {SLOTS.map((d, i) => {
        const here = off.filter((h) => weekday(h.day) === d);
        const lost = rest.includes(d);
        return (
          <g key={d}>
            <path className={lost ? s.slotLost : s.slot} d={`M${i * slot + 2} 14 V${floor} H${(i + 1) * slot - 2} V14`} />
            {lost && <rect className={s.slotHatch} x={i * slot + 3} y="15" width={slot - 6} height={floor - 16} />}
            {here.map((h, k) => (
              <circle
                key={h.date}
                className={h.type === "regular" ? s.pebble : s.pebbleSpecial}
                cx={i * slot + slot / 2 + (k % 2 ? 2.5 : -2.5)}
                cy={floor - pebble / 2 - 1 - k * (pebble - 1)}
                r={pebble / 2 - 0.4}
              />
            ))}
            <text x={i * slot + slot / 2} y={floor + 9} textAnchor="middle">
              {NAMES[i]}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
