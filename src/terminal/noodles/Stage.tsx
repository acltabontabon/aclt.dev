import { memo, useEffect, useState, type CSSProperties } from "react";
import { PAINTINGS, portrait, type Expression, type ShotId, type Who } from "./art";
import Rain from "./Rain";
import { REGULARS } from "./regulars";
import type { Sky } from "./types";
import v from "./stage.module.css";

/**
 * The shop as a picture: one painted shot at a time, drifting very slowly,
 * crossfading to the next; rain, steam and the lanterns' breathing laid
 * over it; and, when people talk, their portraits, the way a visual novel
 * brings its people on.
 */

export interface OnStage {
  who: Who;
  expression: Expression;
  speaking: boolean;
}

const vars = (values: Record<string, string | number>) => values as CSSProperties;

/** One painting with everything that moves on it. */
const Shot = memo(function Shot({
  id,
  sky,
  wet,
  still,
  active,
}: {
  id: ShotId;
  sky: Sky;
  wet: number;
  still: boolean;
  active: boolean;
}) {
  const painting = PAINTINGS[id];
  const src = painting.by?.[sky] ?? painting.src;
  return (
    <div
      className={v.shot}
      data-active={active || undefined}
      data-place={painting.place}
      style={vars({ "--fx": painting.focus.x, "--fy": painting.focus.y })}
    >
      {/* the painting and what moves on it share one box, so the steam stays over its pot however the screen crops */}
      <div className={v.canvas}>
        <img
          className={v.painting}
          src={src}
          alt={painting.alt}
          decoding="async"
          draggable={false}
          onError={(event) => {
            // a painting that hasn't arrived: the plain room stands in for it
            const room = PAINTINGS.room.src;
            if (!event.currentTarget.src.endsWith(room)) event.currentTarget.src = room;
          }}
        />
        {painting.steam?.map((wisp, i) => (
          <span
            key={i}
            className={v.steam}
            style={vars({ left: `${wisp.x}%`, top: `${wisp.y}%`, width: `${wisp.w}%`, "--i": i })}
            aria-hidden="true"
          />
        ))}
        {painting.glow?.map((light, i) => (
          <span
            key={i}
            className={v.glow}
            style={vars({
              left: `${light.x}%`,
              top: `${light.y}%`,
              width: `${light.r * 2}%`,
              "--tint": light.tint ?? "255 176 96",
              "--i": i,
            })}
            aria-hidden="true"
          />
        ))}
        {painting.rain === "glass" && wet > 0 && (
          <div
            className={v.glass}
            style={
              painting.glass
                ? vars({
                    left: `${painting.glass[0]}%`,
                    top: `${painting.glass[1]}%`,
                    width: `${painting.glass[2]}%`,
                    height: `${painting.glass[3]}%`,
                  })
                : undefined
            }
            aria-hidden="true"
          >
            {Array.from({ length: 14 }, (_, i) => (
              <span
                key={i}
                style={vars({ left: `${(i * 37) % 100}%`, "--d": `${6 + ((i * 1.7) % 6)}s`, "--i": i })}
              />
            ))}
          </div>
        )}
      </div>
      {active && painting.rain === "air" && wet > 0 && (
        <Rain amount={wet} frame={[0, 0, 800, 760]} still={still} />
      )}
    </div>
  );
});

/** Someone on stage: their portrait, a little dimmer when they're listening. */
function Portrait({ person, side, index }: { person: OnStage; side: "left" | "right"; index: number }) {
  const src = portrait(person.who, person.expression);
  if (!src) return null;
  const name = person.who === "chef" ? "the chef" : REGULARS[person.who];
  return (
    <img
      className={v.portrait}
      data-side={side}
      data-speaking={person.speaking || undefined}
      data-small={person.who === "kid" || undefined}
      style={vars({ "--n": index })}
      src={src}
      alt={name}
      decoding="async"
      draggable={false}
    />
  );
}

export default function Stage({
  shot,
  sky,
  wet,
  still,
  cast,
}: {
  shot: ShotId;
  sky: Sky;
  wet: number;
  still: boolean;
  cast: OnStage[];
}) {
  // every painting is fetched as soon as the shop opens, so no shot ever fades in from black
  useEffect(() => {
    for (const painting of Object.values(PAINTINGS)) {
      for (const src of [painting.src, ...Object.values(painting.by ?? {})]) new Image().src = src;
    }
  }, []);

  // the last two shots stay mounted, so one can fade over the other
  const [shown, setShown] = useState<ShotId[]>([shot]);
  useEffect(() => {
    setShown((now) =>
      now[now.length - 1] === shot ? now : [...now.filter((id) => id !== shot).slice(-1), shot],
    );
  }, [shot]);

  // portraits keep the order they came on in: customers on the left, the chef on the right
  // nobody's portrait is shown over the street: they're inside
  const inside = PAINTINGS[shot].place !== "out";
  const customers = inside ? cast.filter((person) => person.who !== "chef") : [];
  const chef = inside ? cast.find((person) => person.who === "chef") : undefined;

  return (
    <div className={v.stage} data-shot={shot}>
      {shown.map((id) => (
        <Shot key={id} id={id} sky={sky} wet={wet} still={still} active={id === shot} />
      ))}
      <div className={v.people}>
        {customers.map((person, i) => (
          <Portrait key={person.who} person={person} side="left" index={i} />
        ))}
        {chef && <Portrait key="chef" person={chef} side="right" index={0} />}
      </div>
    </div>
  );
}
