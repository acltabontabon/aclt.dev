import { memo, type CSSProperties } from "react";
import { BITES, type Dish } from "./menu";
import type { Face, RegularId } from "./types";
import c from "./noodles.module.css";

/**
 * Everyone and everything that moves in the noodle shop, drawn by hand in
 * SVG. Each piece is drawn around its own origin (where it touches the
 * counter or the ground) and placed by the scene. Motion is CSS on top:
 * nothing here keeps time.
 */

export type ChefAct = "rest" | "stir" | "serve" | "wipe" | "doze" | "point";

const SKIN = "#dbab80";
const SKIN_SHADE = "#c08f66";
const INK = "#1d1a1c";

/**
 * A man who used to have opinions about message queues. `face` is the look
 * a line of dialogue asks for; `look` is where his eyes rest while he's
 * talking with someone ("you": the visitor's seat, "guest": the stool on
 * the left).
 */
export const Chef = memo(function Chef({ act, talking, face, look }: { act: ChefAct; talking: boolean; face?: Face | null; look?: "you" | "guest" | null }) {
  return (
    <g className={c.chef} data-act={act} data-talk={talking || undefined} data-face={face ?? undefined} data-look={look ?? undefined}>
      <g className={c.chefLean}>
        {/* the ladle arm, behind the body */}
        <g className={c.armL}>
          <path d="M-46 -76 Q-58 -46 -52 -14" fill="none" stroke="#222c45" strokeWidth="16" strokeLinecap="round" />
          <circle cx="-52" cy="-12" r="7.5" fill={SKIN} />
        </g>
        <g className={c.armR}>
          <path d="M46 -76 Q58 -46 52 -14" fill="none" stroke="#222c45" strokeWidth="16" strokeLinecap="round" />
          <circle cx="52" cy="-12" r="7.5" fill={SKIN} />
          <rect className={c.cloth} x="44" y="-10" width="20" height="9" rx="2" fill="#efe6d2" />
        </g>

        {/* samue jacket */}
        <path d="M-56 6 L-50 -66 Q-44 -92 -16 -96 L16 -96 Q44 -92 50 -66 L56 6 Z" fill="#283350" />
        <path d="M-10 -97 L0 -72 L10 -97 Z" fill="#efe4cb" />
        <path d="M-17 -96 L3 -56 L-3 -50 L-25 -90 Z" fill="#36466f" />
        <path d="M17 -96 L-3 -56 L3 -50 L25 -90 Z" fill="#3d4f7c" />
        {/* apron */}
        <path d="M-31 -50 H31 V8 H-31 Z" fill="#e7d9bc" />
        <path d="M-31 -50 H31 V-44 H-31 Z" fill="#d6c6a4" />
        <path d="M-28 -50 L-20 -84 M28 -50 L20 -84" stroke="#d6c6a4" strokeWidth="3.5" strokeLinecap="round" />
        <text x="0" y="-22" textAnchor="middle" className={c.apronMark}>
          act.
        </text>
        {/* the towel that never leaves his shoulder */}
        <path d="M30 -92 Q40 -90 44 -78 L40 -52 L30 -54 Z" fill="#f1e9d8" />
        <path d="M32 -62 L41 -60" stroke="#c9553a" strokeWidth="2" />

        <rect x="-10" y="-110" width="20" height="18" rx="6" fill={SKIN_SHADE} />

        <g className={c.chefHead}>
          <ellipse cx="-26" cy="-128" rx="4.5" ry="6" fill={SKIN_SHADE} />
          <ellipse cx="26" cy="-128" rx="4.5" ry="6" fill={SKIN_SHADE} />
          <ellipse cx="0" cy="-132" rx="26" ry="27.5" fill={SKIN} />
          {/* a jaw that last saw a razor on a Tuesday */}
          <path d="M-22 -120 Q-16 -104 0 -104 Q16 -104 22 -120 Q14 -109 0 -109 Q-14 -109 -22 -120 Z" fill="#8a6a55" opacity="0.32" />
          {/* hair, and the headband holding the rest of him together */}
          <path d="M-26 -136 Q-29 -166 0 -166 Q29 -166 26 -136 Q14 -150 0 -150 Q-14 -150 -26 -136 Z" fill={INK} />
          <path d="M-26.5 -148 Q0 -158 26.5 -148 L26.5 -138 Q0 -148 -26.5 -138 Z" fill="#f4ecd9" />
          <path d="M-26.5 -139.5 Q0 -149.5 26.5 -139.5" fill="none" stroke="#d9cdb2" strokeWidth="1" />
          <g className={c.bandTails}>
            <circle cx="27" cy="-143" r="3.6" fill="#f4ecd9" />
            <path d="M28 -142 Q38 -136 36 -122 L32 -123 Q33 -134 26 -139 Z" fill="#f4ecd9" />
            <path d="M27 -141 Q31 -132 28 -120 L25 -121 Q27 -131 24 -139 Z" fill="#e6dcc4" />
          </g>

          {/* brows that have read the proposal */}
          <path className={c.browL} d="M-18 -131.5 L-5 -130.5" stroke={INK} strokeWidth="3.4" strokeLinecap="round" />
          <path className={c.browR} d="M18 -131.5 L5 -130.5" stroke={INK} strokeWidth="3.4" strokeLinecap="round" />
          <g className={c.eyes}>
            <g className={c.pupils}>
              <path d="M-13.6 -124 A3 3 0 0 0 -7.6 -124 Z" fill={INK} />
              <path d="M7.6 -124 A3 3 0 0 0 13.6 -124 Z" fill={INK} />
            </g>
            <path d="M-15 -124 H-6 M6 -124 H15" stroke={INK} strokeWidth="1.7" strokeLinecap="round" />
          </g>
          <path className={c.shut} d="M-15 -123 Q-10.5 -120 -6 -123 M6 -123 Q10.5 -120 15 -123" fill="none" stroke={INK} strokeWidth="1.7" strokeLinecap="round" />
          {/* eyelids at half mast, for proposals that mention synergy */}
          <g className={c.lids}>
            <path d="M-15.5 -125 H-5.5 V-122.2 H-15.5 Z M5.5 -125 H15.5 V-122.2 H5.5 Z" fill={SKIN} />
            <path d="M-15 -122.2 H-6 M6 -122.2 H15" stroke={INK} strokeWidth="1.7" strokeLinecap="round" />
          </g>
          {/* glasses */}
          <g fill="rgb(255 255 255 / 7%)" stroke="#2b2320" strokeWidth="1.5">
            <circle cx="-10.5" cy="-123.5" r="8.8" />
            <circle cx="10.5" cy="-123.5" r="8.8" />
          </g>
          <path d="M-1.7 -124 Q0 -126 1.7 -124 M-19.3 -124 L-25 -127 M19.3 -124 L25 -127" fill="none" stroke="#2b2320" strokeWidth="1.5" strokeLinecap="round" />
          <path d="M-15 -128 L-11 -131 M6 -128 L10 -131" stroke="#fff" strokeWidth="1.2" strokeLinecap="round" opacity="0.35" />
          <path d="M-1.5 -116 Q0 -114 2 -116" fill="none" stroke={SKIN_SHADE} strokeWidth="1.6" strokeLinecap="round" />
          <path className={c.mouth} d="M-5.5 -109.5 H5.5" stroke="#6e3f2e" strokeWidth="2" strokeLinecap="round" />
          <path className={c.smile} d="M-6 -110.5 Q0 -106.6 6 -110.5" fill="none" stroke="#6e3f2e" strokeWidth="2" strokeLinecap="round" />
        </g>
        <g className={c.zzz} aria-hidden="true">
          <text x="30" y="-160">z</text>
          <text x="40" y="-174">z</text>
          <text x="52" y="-190">z</text>
        </g>
      </g>
    </g>
  );
});

export type CatMood = "sleep" | "awake" | "purr" | "stretch" | "gone";

/** The proprietor. Drawn asleep; everything else is a brief interruption. */
export const Cat = memo(function Cat({ mood, sitting, hat = false }: { mood: CatMood; sitting: boolean; hat?: boolean }) {
  const toque = hat && (
    <g className={c.catHat} transform={sitting ? "translate(0 -62)" : "translate(-28 -31) rotate(-8)"}>
      <rect x="-7" y="-4" width="14" height="5" rx="1" fill="#f6f1e6" />
      <path d="M-7 -4 Q-11 -13 -4 -14 Q0 -19 4 -14 Q11 -13 7 -4 Z" fill="#fbf8f1" />
      <path d="M-6 -1.5 H6" stroke="#ddd4c2" strokeWidth="0.8" />
    </g>
  );
  if (sitting) {
    return (
      <g className={c.cat} data-mood={mood} data-pose="sit">
        <path className={c.tail} d="M10 -6 Q30 -4 28 -22 Q27 -30 21 -28" fill="none" stroke="#d58f47" strokeWidth="6.5" strokeLinecap="round" />
        <path d="M-15 0 Q-18 -30 -6 -42 L8 -42 Q19 -28 16 0 Z" fill="#ecd6b0" />
        <path d="M4 -42 Q17 -30 16 -8 Q9 -22 4 -42 Z" fill="#d58f47" />
        <g className={c.catHead}>
          <path d="M-12 -52 L-10 -66 L-2 -58 Z M12 -52 L10 -66 L2 -58 Z" fill="#ecd6b0" />
          <path d="M12 -52 L10 -66 L2 -58 Z" fill="#d58f47" />
          <ellipse cx="0" cy="-50" rx="13.5" ry="11.5" fill="#ecd6b0" />
          <path d="M3 -61 Q14 -58 13 -48 Q8 -54 3 -61 Z" fill="#d58f47" />
          <g className={c.catEyesOpen}>
            <ellipse cx="-5" cy="-50" rx="1.7" ry="2.5" fill={INK} />
            <ellipse cx="5" cy="-50" rx="1.7" ry="2.5" fill={INK} />
          </g>
          <path className={c.catEyesShut} d="M-7.5 -50 Q-5 -48 -2.5 -50 M2.5 -50 Q5 -48 7.5 -50" fill="none" stroke={INK} strokeWidth="1.3" strokeLinecap="round" />
          <path d="M-1.2 -46 H1.2 L0 -44.6 Z" fill="#c9776a" />
          {toque}
        </g>
      </g>
    );
  }
  return (
    <g className={c.cat} data-mood={mood} data-pose="loaf">
      {/* the tail hangs over the edge and keeps its own hours */}
      <path className={c.tail} d="M30 -10 Q44 -8 43 8 Q42 22 34 24" fill="none" stroke="#d58f47" strokeWidth="6.5" strokeLinecap="round" />
      <g className={c.catBody}>
        <ellipse cx="2" cy="-14" rx="35" ry="15" fill="#ecd6b0" />
        <path d="M6 -29 Q32 -30 37 -14 Q28 -22 6 -29 Z" fill="#d58f47" />
        <path d="M-6 -28 Q2 -24 0 -16 Q-6 -20 -6 -28 Z" fill="#d58f47" opacity="0.85" />
        <ellipse cx="-22" cy="-3" rx="8" ry="3.5" fill="#f4e4c6" />
      </g>
      <g className={c.catHead}>
        <path d="M-40 -24 L-41 -39 L-31 -32 Z M-18 -27 L-14 -40 L-25 -33 Z" fill="#ecd6b0" />
        <path d="M-18 -27 L-14 -40 L-25 -33 Z" fill="#d58f47" />
        <ellipse cx="-28" cy="-20" rx="14" ry="12" fill="#ecd6b0" />
        <path d="M-24 -32 Q-13 -28 -14 -18 Q-20 -24 -24 -32 Z" fill="#d58f47" />
        <g className={c.catEyesOpen}>
          <ellipse cx="-33" cy="-21" rx="1.7" ry="2.5" fill={INK} />
          <ellipse cx="-23" cy="-21" rx="1.7" ry="2.5" fill={INK} />
        </g>
        <path className={c.catEyesShut} d="M-36 -20 Q-33 -17.5 -30 -20 M-26 -20 Q-23 -17.5 -20 -20" fill="none" stroke={INK} strokeWidth="1.3" strokeLinecap="round" />
        <path d="M-29.3 -16 H-26.7 L-28 -14.5 Z" fill="#c9776a" />
        <path d="M-40 -15 L-47 -16 M-40 -13 L-46 -11 M-16 -15 L-9 -16 M-16 -13 L-10 -11" stroke="#fff" strokeWidth="0.6" opacity="0.5" />
        {toque}
      </g>
      <g className={c.purr} aria-hidden="true">
        <path d="M-6 -40 q3 -3 6 0 t6 0" />
        <path d="M8 -47 q3 -3 6 0 t6 0" />
      </g>
    </g>
  );
});

const style = (vars: Record<string, string | number>) => vars as CSSProperties;

/** Wisps over anything hot. Soft blobs that rise, widen and thin out, each on its own clock. */
export function Steam({ x, y, width, rgb, count = 5, tall = 1 }: { x: number; y: number; width: number; rgb: string; count?: number; tall?: number }) {
  return (
    <g className={c.steam} transform={`translate(${x} ${y})`} aria-hidden="true">
      {Array.from({ length: count }, (_, i) => {
        const at = count === 1 ? 0 : (i / (count - 1) - 0.5) * width;
        return (
          <ellipse
            key={i}
            className={c.puff}
            cx={at}
            cy={0}
            rx={7 + (i % 3) * 2}
            ry={9 + (i % 2) * 3}
            fill={`rgb(${rgb})`}
            style={style({
              "--d": `${4.6 + ((i * 1.7) % 3.1)}s`,
              "--delay": `${-(i * 1.37) % 5}s`,
              "--sway": `${(i % 2 ? 1 : -1) * (5 + (i % 3) * 3)}px`,
              "--rise": `${-(46 + (i % 3) * 14) * tall}px`,
            })}
          />
        );
      })}
    </g>
  );
}

const WAVES = ["M-30 0 q5 -5 10 0 t10 0 t10 0 t10 0 t10 0 t10 0", "M-26 4 q5 -5 10 0 t10 0 t10 0 t10 0 t10 0", "M-28 -4 q5 -4 10 0 t10 0 t10 0 t10 0 t10 0 t6 0", "M-18 7 q5 -4 10 0 t10 0 t10 0 t8 0", "M-20 -7 q5 -4 10 0 t10 0 t10 0 t10 0"];
const STRAIGHT = ["M-30 -5 H30", "M-32 -2 H32", "M-33 1 H33", "M-32 4 H32", "M-28 7 H28"];

/**
 * The visitor's order. `left` is how many mouthfuls remain; toppings go
 * first, then the noodles sink, then there is a bowl to be proud of.
 */
export const Bowl = memo(function Bowl({ dish, left, bite, served }: { dish: Dish; left: number; bite: number; served: number }) {
  const cup = dish.vessel === "cup";
  const rim = cup ? -62 : -40;
  const reach = cup ? 27 : 44;
  const gone = 1 - left / BITES;
  const sink = gone * (cup ? 16 : 11);
  const has = (t: string, until: number) => dish.toppings.includes(t as never) && left > until;
  const late = (n: number) => (dish.late ? style({ "--late": `${1.2 + n * 1.3}s` }) : undefined);
  const forbidden = dish.id === "forbidden";

  return (
    <g className={c.bowl} data-dish={dish.id} data-late={dish.late || undefined} key={served}>
      {/* the inside of the vessel */}
      <ellipse cx="0" cy={rim} rx={reach + 4} ry={cup ? 6.5 : 12} fill={cup ? "#e9e2d2" : "#d9cfba"} />
      <g style={{ transform: `translateY(${sink}px)`, transition: "transform 0.7s ease" }}>
        {left > 0 && (
          <g className={c.late} style={late(0)}>
            <ellipse cx="0" cy={rim + 1.5} rx={reach - gone * 6} ry={(cup ? 5 : 10) - gone * 2} fill={dish.deep} />
            <ellipse cx="0" cy={rim + 1} rx={reach - 3 - gone * 6} ry={(cup ? 4 : 8.6) - gone * 2} fill={dish.broth} />
            {/* fat on the surface, catching the lamp */}
            {!cup && (
              <g fill="#fff" opacity="0.22">
                <ellipse cx="-24" cy={rim + 4} rx="5" ry="1.6" />
                <ellipse cx="22" cy={rim + 5} rx="6" ry="1.5" />
                <ellipse cx="2" cy={rim + 7} rx="4" ry="1.2" />
              </g>
            )}
            {forbidden && (
              <g className={c.brothStars} fill="#fff">
                <circle cx="-22" cy={rim + 2} r="1" />
                <circle cx="-6" cy={rim + 5} r="0.8" />
                <circle cx="12" cy={rim} r="1.2" />
                <circle cx="26" cy={rim + 4} r="0.8" />
                <circle cx="2" cy={rim - 3} r="0.7" />
              </g>
            )}
          </g>
        )}
        {has("nori", 1) && (
          <g className={c.late} style={late(4)}>
            <path d={`M20 ${rim - 4} L24 ${rim - 36} L42 ${rim - 32} L38 ${rim - 1} Z`} fill="#17251e" />
            <path d={`M25 ${rim - 30} L39 ${rim - 27}`} stroke="#2f4a3a" strokeWidth="1" />
          </g>
        )}
        {has("pillars", 1) && (
          <g fill="#17251e">
            <rect x="-27" y={rim - 34} width="9" height="34" />
            <rect x="-4.5" y={rim - 34} width="9" height="34" />
            <rect x="18" y={rim - 34} width="9" height="34" />
            <rect x="-30" y={rim - 37} width="60" height="4" fill="#22362b" />
          </g>
        )}
        {left > 0 && (
          <g className={`${c.late} ${forbidden ? c.afloat : ""}`} style={late(1)}>
            <ellipse cx="0" cy={rim - 2} rx={cup ? 22 : 33} ry={cup ? 5 : 9} fill={dish.noodle} />
            <g fill="none" stroke="#b58f3e" strokeWidth="1.1" strokeLinecap="round" opacity="0.75" transform={`translate(0 ${rim - 2}) scale(${cup ? 0.62 : 1} ${cup ? 0.6 : 1})`}>
              {(dish.straight ? STRAIGHT : WAVES).map((d) => (
                <path key={d} d={d} />
              ))}
            </g>
          </g>
        )}
        {has("menma", 3) && (
          <g className={c.late} style={late(2)} fill="#b9905a" stroke="#8a6638" strokeWidth="0.6">
            <rect x="-38" y={rim - 6} width="15" height="4" rx="1" transform={`rotate(-14 -30 ${rim - 4})`} />
            <rect x="-36" y={rim - 1} width="15" height="4" rx="1" transform={`rotate(-6 -28 ${rim})`} />
          </g>
        )}
        {has("egg", 2) && (
          <g className={c.late} style={late(3)} transform={`rotate(-12 -17 ${rim - 6})`}>
            <ellipse cx="-17" cy={rim - 6} rx="10.5" ry="7.5" fill="#fbf4e2" />
            <ellipse cx="-17" cy={rim - 5.6} rx="5.4" ry="3.9" fill="#f2a21c" />
            <ellipse cx="-18.5" cy={rim - 6.6} rx="2" ry="1.1" fill="#ffd06a" />
          </g>
        )}
        {has("chashu", 3) && (
          <g className={c.late} style={late(5)}>
            <ellipse cx="16" cy={rim - 4} rx="15" ry="7.5" fill="#ead6bd" />
            <ellipse cx="16" cy={rim - 4} rx="13" ry="6" fill="#c2805e" />
            <path d={`M6 ${rim - 4} q5 -5 10 0 t10 0`} fill="none" stroke="#9c5a40" strokeWidth="1.3" />
            <ellipse cx="13" cy={rim - 6.5} rx="3" ry="1" fill="#fff" opacity="0.25" />
          </g>
        )}
        {has("tower", 1) && (
          <g className={c.tower}>
            <ellipse cx="6" cy={rim - 4} rx="15" ry="7" fill="#c2805e" stroke="#ead6bd" strokeWidth="2" />
            <ellipse cx="4" cy={rim - 13} rx="10.5" ry="7" fill="#fbf4e2" />
            <ellipse cx="4" cy={rim - 13} rx="5" ry="3.4" fill="#f2a21c" />
            <ellipse cx="8" cy={rim - 22} rx="14" ry="6.4" fill="#c2805e" stroke="#ead6bd" strokeWidth="2" />
            <circle cx="6" cy={rim - 31} r="6.5" fill="#fbf7ee" stroke="#e6dcc8" strokeWidth="0.8" />
            <path d={`M3 ${rim - 31} a3 3 0 1 1 3 3`} fill="none" stroke="#e58a9a" strokeWidth="1.4" />
            <ellipse cx="8" cy={rim - 39} rx="10" ry="4.6" fill="#c2805e" stroke="#ead6bd" strokeWidth="1.6" />
            <circle cx="8" cy={rim - 44} r="2.4" fill="#6fae58" />
          </g>
        )}
        {has("naruto", 4) && (
          <g className={c.late} style={late(6)}>
            <circle cx="-1" cy={rim - 9} r="7" fill="#fbf7ee" stroke="#e6dcc8" strokeWidth="0.8" />
            <path d={`M-4 ${rim - 9} a3 3 0 1 1 3 3 a1.6 1.6 0 1 1 0 -3.2`} fill="none" stroke="#e58a9a" strokeWidth="1.4" strokeLinecap="round" />
          </g>
        )}
        {has("chili", 2) && (
          <g fill="#e33a22" stroke="#8a1a0e" strokeWidth="0.5">
            <path d={`M-8 ${rim - 12} q9 -8 18 -2 q-9 -2 -17 5 Z`} />
            <path d={`M-30 ${rim - 2} q6 -9 15 -7 q-8 1 -13 9 Z`} />
            <path d={`M10 ${rim - 15} l3 -4 M-15 ${rim - 9} l-2 -4`} stroke="#4f7a36" strokeWidth="1.4" strokeLinecap="round" />
          </g>
        )}
        {has("corn", 2) && (
          <g fill="#f4c531">
            {[-12, -5, 3, 10, -8, 6].map((x, i) => (
              <rect key={i} x={x} y={rim - 5 + (i % 3) * 2 - (i > 3 ? 3 : 0)} width="3.4" height="3" rx="1" />
            ))}
          </g>
        )}
        {has("scallion", 0) && (
          <g className={c.late} style={late(7)} fill="none" stroke="#6fae58" strokeWidth="1.5">
            {(cup ? [[-9, -2], [8, -4], [0, 1]] : [[-6, 2], [4, 5], [-13, 6], [28, 3], [10, -12], [-28, 3]]).map(([x, y]) => (
              <circle key={`${x}${y}`} cx={x} cy={rim + y - 4} r="1.7" />
            ))}
          </g>
        )}
      </g>

      {/* a mouthful, rising out from behind the rim */}
      <g key={`m${bite}`} className={bite ? c.biting : undefined} transform={`translate(-21 ${rim - 2})`}>
        <g className={c.mouthful} fill="none" stroke={dish.noodle} strokeWidth="2.2" strokeLinecap="round">
          <path d="M-6 0 q-3 8 0 16 t0 16 t-1 14" />
          <path d="M-1 0 q3 8 0 16 t0 16 t1 16" />
          <path d="M4 0 q-3 8 0 16 t0 16 t0 12" />
          <path d="M8 0 q3 8 0 16 t-1 16 t1 10" />
        </g>
      </g>

      {/* the vessel itself, in front of what it holds */}
      {cup ? (
        <g>
          <path d="M-31 -62 A31 6.5 0 0 0 31 -62 L22 0 Q0 4 -22 0 Z" fill="#f5f0e6" />
          <path d="M-29.6 -50 Q0 -43 29.6 -50 L27.6 -36 Q0 -29 -27.6 -36 Z" fill="#c9412b" />
          <text x="0" y="-36.5" textAnchor="middle" className={c.cupLabel}>
            REGRET
          </text>
          <path d="M-24.8 -18 Q0 -12 24.8 -18" fill="none" stroke="#e2b23b" strokeWidth="2.4" />
          <path d="M22 0 L31 -62" stroke="#000" strokeWidth="5" opacity="0.06" />
          {/* the lid, peeled exactly as far as the instructions said */}
          <path d="M-31 -62 Q-40 -74 -30 -84 Q-8 -78 0 -68 Q-16 -62 -31 -62 Z" fill="#dfe3e8" />
          <path d="M-30 -84 Q-8 -78 0 -68" fill="none" stroke="#fff" strokeWidth="1" opacity="0.7" />
        </g>
      ) : (
        <g>
          <path d="M-48 -40 A48 12 0 0 0 48 -40 C46 -14 30 0 18 0 L-18 0 C-30 0 -46 -14 -48 -40 Z" fill={forbidden ? "#1b1830" : "#f0e7d4"} />
          <path d="M-47 -33 A48 12 0 0 0 47 -33 L45.6 -26 A47 12 0 0 1 -45.6 -26 Z" fill={forbidden ? "#7b5cff" : "#2d4b7c"} />
          <path d="M-38 -22 q4 -4 8 0 t8 0 t8 0 t8 0 t8 0 t8 0 t8 0 t8 0 t8 0 t4 0" fill="none" stroke={forbidden ? "#bfaeff" : "#f0e7d4"} strokeWidth="1" opacity="0.7" transform="translate(0 -3)" />
          <path d="M18 0 C30 0 46 -14 48 -40 C44 -16 30 -4 18 -3 Z" fill="#000" opacity="0.12" />
          <rect x="-19" y="-3" width="38" height="5" rx="2" fill={forbidden ? "#12102a" : "#d9cfba"} />
          <path d="M-48 -40 A48 12 0 0 0 48 -40" fill="none" stroke="#fff" strokeWidth="1.4" opacity="0.5" />
        </g>
      )}

      {/* chopsticks: at rest on the rim, or bringing a mouthful up */}
      <g key={bite} className={bite ? c.biting : undefined} style={style({ "--rim": `${rim}px` })}>
        <g className={c.sticks}>
          <path d={`M12 ${rim - 3} L66 ${rim - 23}`} stroke="#7b4a2b" strokeWidth="2.6" strokeLinecap="round" />
          <path d={`M14 ${rim + 1} L68 ${rim - 17}`} stroke="#8a5632" strokeWidth="2.6" strokeLinecap="round" />
          <path d={`M56 ${rim - 19.4} L66 ${rim - 23} M58 ${rim - 13.6} L68 ${rim - 17}`} stroke="#b8402c" strokeWidth="2.8" strokeLinecap="round" />
        </g>
      </g>
    </g>
  );
});

export type WalkerKind = "umbrella" | "clear" | "couple" | "child" | "bike" | "cart" | "stray" | "guest";

export interface Walker {
  id: number;
  kind: WalkerKind;
  /** For a guest: which regular is walking in or out. */
  regular?: RegularId;
  /** 1 walks left to right, -1 the other way. */
  dir: 1 | -1;
  from: number;
  to: number;
  seconds: number;
  /** How far down the pavement they walk (y of their feet). */
  lane: number;
  /** Stops in front of the shop for a while. */
  stops?: boolean;
  dry?: boolean;
  tone: number;
}

const COATS = ["#0b0f1a", "#10131f", "#151019", "#0d1414"];
const BROLLIES = ["#1b2132", "#5c1d1d", "#1d3a3a", "#3a2c12"];

function Person({ x = 0, scale = 1, coat, bag }: { x?: number; scale?: number; coat: string; bag?: boolean }) {
  return (
    <g transform={`translate(${x} 0) scale(${scale})`}>
      <g className={c.legs}>
        <path className={c.legA} d="M-4 -56 L-5 0" stroke={coat} strokeWidth="9" strokeLinecap="round" />
        <path className={c.legB} d="M4 -56 L5 0" stroke={coat} strokeWidth="9" strokeLinecap="round" />
      </g>
      <g className={c.bob}>
        <path d="M-15 -48 Q-19 -104 -9 -116 L9 -116 Q19 -104 15 -48 Z" fill={coat} />
        <circle cx="0" cy="-129" r="12.5" fill={coat} />
        {bag && <rect x="10" y="-80" width="14" height="18" rx="2" fill={coat} />}
        {/* the shop's light, catching an edge */}
        <path d="M-12 -112 Q-18 -100 -15 -60" fill="none" stroke="#f2b46a" strokeWidth="1.4" opacity="0.4" />
        <path d="M-10.5 -135 A12.5 12.5 0 0 1 0 -141.5" fill="none" stroke="#f2b46a" strokeWidth="1.4" opacity="0.45" />
      </g>
    </g>
  );
}

function Brolly({ x = 0, y = -150, colour, see, wide = 46 }: { x?: number; y?: number; colour: string; see?: boolean; wide?: number }) {
  return (
    <g className={c.bob}>
      <path d={`M${x + 8} ${y} V-92`} stroke="#3a3f4d" strokeWidth="1.8" />
      <path
        d={`M${x - wide + 8} ${y} Q${x + 8} ${y - wide * 0.86} ${x + wide + 8} ${y} Q${x + wide * 0.62 + 8} ${y - 6} ${x + wide * 0.33 + 8} ${y} Q${x + 8} ${y - 6} ${x - wide * 0.33 + 8} ${y} Q${x - wide * 0.62 + 8} ${y - 6} ${x - wide + 8} ${y} Z`}
        fill={see ? "rgb(220 232 255 / 13%)" : colour}
        stroke={see ? "rgb(230 240 255 / 55%)" : "rgb(242 180 106 / 28%)"}
        strokeWidth="1.2"
      />
    </g>
  );
}

/** How each regular looks from behind: what they wear, and the one thing you'd know them by. */
const LOOKS: Record<RegularId, { coat: string; hair: string; legs?: string }> = {
  astronaut: { coat: "#2a2f3a", hair: "#1a1414" },
  senior: { coat: "#3c4048", hair: "#2a2622" },
  junior: { coat: "#c9622c", hair: "#1a1210", legs: "#22304a" },
  pm: { coat: "#26365a", hair: "#2a1a12" },
  maximalist: { coat: "#141418", hair: "#0e0c0c" },
  consultant: { coat: "#2b2b30", hair: "#0f0d0c" },
  mystic: { coat: "#2a1f3a", hair: "#151018" },
  quiet: { coat: "#4a4f45", hair: "#1c1a18" },
  nurse: { coat: "#3f8f88", hair: "#1a1210", legs: "#3f8f88" },
  rider: { coat: "#1f5f3a", hair: "#111" },
  tita: { coat: "#a8465f", hair: "#17100d", legs: "#2a2230" },
};

/**
 * A regular, seen from the street: sitting at the counter with their back
 * to us, or walking in and out. Drawn around their hips (sitting) or their
 * feet (walking).
 */
export const Guest = memo(function Guest({ id, seated }: { id: RegularId; seated: boolean }) {
  const look = LOOKS[id];
  const hunch = id === "senior" ? 5 : 0;
  const head = -84 + hunch;
  const body = (
    <g>
      {id === "mystic" && <path d="M-20 -4 Q-24 30 -18 46 H18 Q24 30 20 -4 Z" fill={look.coat} />}
      {/* back and shoulders */}
      <path d={`M-16 2 Q-19 -40 -20 ${-58 + hunch} Q-18 ${-68 + hunch} -8 ${-70 + hunch} L8 ${-70 + hunch} Q18 ${-68 + hunch} 20 ${-58 + hunch} Q19 -40 16 2 Z`} fill={look.coat} />
      {id === "senior" && <path d={`M-11 ${-68 + hunch} Q0 ${-58 + hunch} 11 ${-68 + hunch} Q0 ${-62 + hunch} -11 ${-68 + hunch} Z`} fill="#2f333a" />}
      {id === "junior" && (
        <g>
          <rect x="-13" y="-60" width="26" height="40" rx="6" fill="#2e5a7a" />
          <circle cx="-5" cy="-46" r="3" fill="#f2d36a" />
          <circle cx="5" cy="-38" r="2.6" fill="#e86a9a" />
          <rect x="-2" y="-32" width="7" height="4" rx="1" fill="#9fe07a" />
          <path d="M-12 -58 L-16 -66 M12 -58 L16 -66" stroke="#1d3a50" strokeWidth="3" />
        </g>
      )}
      {id === "astronaut" && (
        <g transform="rotate(-38 0 -60)">
          <rect x="-4.5" y="-104" width="9" height="62" rx="3" fill="#c9b48a" />
          <rect x="-5" y="-104" width="10" height="5" rx="2" fill="#8a7a58" />
        </g>
      )}
      {id === "pm" && <path d={`M-6 ${-69 + hunch} Q0 -52 6 ${-69 + hunch}`} fill="none" stroke="#d9573f" strokeWidth="1.6" />}
      {id === "pm" && <rect x="15" y="-44" width="5" height="30" rx="1" fill="#8a93a3" />}
      {id === "consultant" && <path d="M-7 -70 L0 -64 L7 -70 Z" fill="#f1ede4" />}
      {id === "tita" && (
        <g fill="#f6e3ea" opacity="0.75">
          <circle cx="-9" cy="-50" r="2" />
          <circle cx="6" cy="-42" r="2" />
          <circle cx="-3" cy="-26" r="2" />
          <circle cx="10" cy="-18" r="2" />
          <circle cx="-11" cy="-12" r="2" />
        </g>
      )}
      {id === "tita" && <path d="M18 -60 A12 12 0 0 1 34 -72 L22 -56 Z" fill="#e9c680" />}
      {id === "nurse" && <path d="M-6 -70 L0 -62 L6 -70" fill="none" stroke="#2f6f69" strokeWidth="1.4" />}
      {/* neck and head */}
      <rect x="-4.5" y={head + 8} width="9" height="8" fill="#8f6a4e" />
      <circle cx="0" cy={head} r="12" fill={look.hair} />
      {id === "nurse" && <circle cx="0" cy={head - 11} r="5.5" fill={look.hair} />}
      {id === "tita" && [-9, -3, 3, 9, -6, 6, 0].map((x, i) => <circle key={i} cx={x} cy={head - 8 + (i > 3 ? -4 : 0) + (i === 6 ? -6 : 0)} r="5" fill={look.hair} />)}
      {id === "consultant" && <path d={`M-9 ${head - 6} Q0 ${head - 12} 9 ${head - 6}`} fill="none" stroke="#fff" strokeWidth="1" opacity="0.35" />}
      {id === "maximalist" && (
        <g>
          <path d={`M-12 ${head - 1} H12`} stroke="#2b2b34" strokeWidth="4" />
          <circle className={c.led} cx="10" cy={head - 1} r="1.6" fill="#6af0ff" />
          <circle className={c.led} cx="-18" cy="-14" r="2" fill="#6af0ff" />
        </g>
      )}
      {id === "mystic" && (
        <g fill="#1a1222">
          <ellipse cx="0" cy={head - 6} rx="24" ry="5" />
          <path d={`M-12 ${head - 6} Q-12 ${head - 24} 0 ${head - 24} Q12 ${head - 24} 12 ${head - 6} Z`} />
          <path d={`M-12 ${head - 9} H12`} stroke="#7b5cff" strokeWidth="1.6" opacity="0.7" />
        </g>
      )}
      {id === "quiet" && (
        <g fill="#3a3f37">
          <path d={`M-12 ${head - 2} Q-12 ${head - 15} 0 ${head - 15} Q12 ${head - 15} 12 ${head - 2} Z`} />
          <path d={`M-5 ${head - 2} H5`} stroke="#1c1e1a" strokeWidth="2" />
        </g>
      )}
      {id === "rider" && (
        <g>
          <path d={`M-14 ${head + 3} Q-15 ${head - 17} 0 ${head - 17} Q15 ${head - 17} 14 ${head + 3} Z`} fill="#d9a62a" />
          <path d={`M-14 ${head - 3} H14`} stroke="#8a6a18" strokeWidth="1.4" />
        </g>
      )}
      {id === "senior" && <path d={`M-13 ${head + 10} Q0 ${head + 20} 13 ${head + 10}`} fill="none" stroke="#111" strokeWidth="2.6" />}
      {/* the shop's light along the shoulders and the top of the head */}
      <path d={`M-19 ${-56 + hunch} Q-17 ${-67 + hunch} -8 ${-69 + hunch} M8 ${-69 + hunch} Q17 ${-67 + hunch} 19 ${-56 + hunch}`} fill="none" stroke="#f2b46a" strokeWidth="1.3" opacity="0.5" />
      <path d={`M-9 ${head - 8} A12 12 0 0 1 9 ${head - 8}`} fill="none" stroke="#f2b46a" strokeWidth="1.3" opacity="0.45" />
    </g>
  );
  if (seated) {
    return (
      <g className={c.guest} data-who={id}>
        <path d="M-12 2 L-14 22 M12 2 L14 22" stroke={look.legs ?? "#151821"} strokeWidth="7" strokeLinecap="round" />
        {id === "rider" && (
          <g transform="translate(40 0)">
            <rect x="-15" y="30" width="34" height="34" rx="3" fill="#b8402c" />
            <rect x="-15" y="30" width="34" height="6" rx="2" fill="#8a2a1f" />
          </g>
        )}
        <g className={c.guestBody}>{body}</g>
      </g>
    );
  }
  return (
    <g>
      <g className={c.legs}>
        <path className={c.legA} d="M-5 -56 L-6 0" stroke={look.legs ?? "#151821"} strokeWidth="9" strokeLinecap="round" />
        <path className={c.legB} d="M5 -56 L6 0" stroke={look.legs ?? "#151821"} strokeWidth="9" strokeLinecap="round" />
      </g>
      <g className={c.bob} transform="translate(0 -54)">
        {body}
      </g>
    </g>
  );
});

/** Someone with somewhere to be. A silhouette, an umbrella, and then they are gone. */
export const Passer = memo(function Passer({ walker, paused }: { walker: Walker; paused: boolean }) {
  const coat = COATS[walker.tone % COATS.length];
  const brolly = BROLLIES[walker.tone % BROLLIES.length];
  const vars = style({ "--from": `${walker.from}px`, "--to": `${walker.to}px`, "--secs": `${walker.seconds}s`, "--lane": `${walker.lane}px` });
  const face = walker.dir === 1 ? undefined : "scale(-1 1)";
  let figure;
  switch (walker.kind) {
    case "bike":
      figure = (
        <g>
          <g fill="none" stroke="#0b0f1a" strokeWidth="3">
            <circle className={c.wheel} cx="-34" cy="-22" r="22" strokeDasharray="6 4" />
            <circle className={c.wheel} cx="36" cy="-22" r="22" strokeDasharray="6 4" />
            <path d="M-34 -22 L-8 -62 L26 -62 L36 -22 M-8 -62 L2 -22 L26 -62 M-34 -22 L2 -22 M22 -72 L30 -74" strokeLinejoin="round" />
          </g>
          <path d="M-14 -64 Q-18 -106 4 -112 L16 -84 L24 -72 L16 -68 L4 -86 L-2 -62 Z" fill="#0b0f1a" />
          <circle cx="8" cy="-124" r="11.5" fill="#0b0f1a" />
          <circle cx="40" cy="-58" r="3" fill="#fff3c2" />
          <path d="M42 -58 L130 -34 L130 -10 Z" fill="#fff3c2" opacity="0.07" />
        </g>
      );
      break;
    case "cart":
      figure = (
        <g transform="scale(0.55)">
          <rect x="-36" y="-64" width="72" height="44" rx="3" fill="#3a2518" />
          <path d="M-44 -66 L44 -66 L34 -84 L-34 -84 Z" fill="#6b2a22" />
          <rect x="-30" y="-58" width="60" height="18" fill="#f2b866" opacity="0.85" />
          <circle className={c.wheel} cx="-22" cy="-12" r="12" fill="none" stroke="#0b0f1a" strokeWidth="4" strokeDasharray="5 4" />
          <circle className={c.wheel} cx="22" cy="-12" r="12" fill="none" stroke="#0b0f1a" strokeWidth="4" strokeDasharray="5 4" />
          <circle cx="40" cy="-76" r="6" fill="#f08a3c" />
        </g>
      );
      break;
    case "stray":
      figure = (
        <g transform="scale(0.8)">
          <path d="M-22 -8 Q-24 -24 -6 -24 L14 -24 Q26 -24 24 -8 Z" fill="#0b0f1a" />
          <circle cx="24" cy="-28" r="9" fill="#0b0f1a" />
          <path d="M18 -34 L18 -44 L24 -37 Z M30 -34 L31 -44 L25 -37 Z" fill="#0b0f1a" />
          <path className={c.tail} d="M-22 -18 Q-36 -22 -34 -40" fill="none" stroke="#0b0f1a" strokeWidth="5" strokeLinecap="round" />
          <g className={c.legs}>
            <path className={c.legA} d="M-14 -10 V0 M14 -10 V0" stroke="#0b0f1a" strokeWidth="5" strokeLinecap="round" />
            <path className={c.legB} d="M-6 -10 V0 M20 -10 V0" stroke="#0b0f1a" strokeWidth="5" strokeLinecap="round" />
          </g>
          <circle cx="27" cy="-29" r="1.2" fill="#d8e36a" />
        </g>
      );
      break;
    case "guest":
      figure = (
        <g transform="scale(1.2)">
          <Guest id={walker.regular ?? "quiet"} seated={false} />
        </g>
      );
      break;
    case "couple":
      figure = (
        <g>
          <Person x={-13} coat={coat} />
          <Person x={13} scale={0.93} coat={COATS[(walker.tone + 1) % COATS.length]} />
          {!walker.dry && <Brolly x={-6} y={-152} colour={brolly} wide={54} />}
        </g>
      );
      break;
    case "child":
      figure = (
        <g>
          <Person coat={coat} bag />
          {!walker.dry && <Brolly colour={brolly} />}
          <g transform="translate(34 0) scale(0.56)">
            <g className={c.legs}>
              <path className={c.legA} d="M-4 -50 L-5 0" stroke="#c99a1e" strokeWidth="10" strokeLinecap="round" />
              <path className={c.legB} d="M4 -50 L5 0" stroke="#c99a1e" strokeWidth="10" strokeLinecap="round" />
            </g>
            <g className={c.bob}>
              <path d="M-19 -40 Q-21 -100 -10 -112 L10 -112 Q21 -100 19 -40 Z" fill="#e0ad22" />
              <path d="M-15 -122 Q0 -148 15 -122 L15 -108 L-15 -108 Z" fill="#e0ad22" />
            </g>
          </g>
        </g>
      );
      break;
    default:
      figure = (
        <g>
          <Person coat={coat} bag={walker.tone % 3 === 0} />
          {!walker.dry && <Brolly colour={brolly} see={walker.kind === "clear"} />}
        </g>
      );
  }
  return (
    <g className={c.walker} data-kind={walker.kind} data-stops={walker.stops || undefined} data-paused={paused || undefined} style={vars}>
      <g transform={face}>{figure}</g>
    </g>
  );
});
