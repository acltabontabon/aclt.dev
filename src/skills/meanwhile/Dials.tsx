import type { Wall } from "../timezone/zones";
import { arc, at, wedge } from "./dials-core";
import type { Settings } from "./moment";
import c from "./meanwhile.module.css";

type State = "work" | "early" | "late" | "night" | "weekend";

/**
 * The meeting at the moment, as one 24-hour clock per place: night dotted,
 * waking hours a thin ring, working hours a thick one, and the meeting a
 * wedge at that place's own time, coloured by what it asks of them. Round,
 * so whose evening it lands in is plain at a glance.
 */
export function Dials({ names, walls, states, settings }: { names: string[]; walls: Wall[]; states: State[]; settings: Settings }) {
  const C = 30;
  const R = 26;
  return (
    <div className={c.dials} aria-hidden="true">
      {walls.map((w, i) => {
        const hour = w.hour + w.minute / 60;
        const off = settings.weekends && (w.weekday === 0 || w.weekday === 6);
        const hand = at(hour, C, R + 2);
        return (
          <figure key={i} className={c.dial} data-state={states[i]}>
            <svg viewBox="0 -6 60 73">
              <path className={c.dialNight} d={arc(settings.sleep, settings.wake, C, R)} />
              <path className={c.dialAwake} d={arc(settings.wake, settings.sleep, C, R)} />
              {!off && <path className={c.dialWork} d={arc(settings.start, settings.end, C, R)} />}
              <path className={c.dialMeeting} d={wedge(hour, settings.duration / 60, C, R - 3)} />
              <line className={c.dialHand} x1={C} y1={C} x2={hand.x} y2={hand.y} />
              <text x={C} y="0.5" textAnchor="middle">
                0
              </text>
              <text x={C} y="66" textAnchor="middle">
                12
              </text>
            </svg>
            <figcaption>
              <span>{names[i]}</span>
              <b>
                {String(w.hour).padStart(2, "0")}:{String(w.minute).padStart(2, "0")}
              </b>
            </figcaption>
          </figure>
        );
      })}
    </div>
  );
}
