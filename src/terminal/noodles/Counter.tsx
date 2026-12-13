import { memo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { Bowl, Cat, Chef, Guest, Steam, type CatMood, type ChefAct } from "./Cast";
import type { Dish } from "./menu";
import type { Face, RegularId } from "./types";
import c from "./noodles.module.css";

/**
 * The other view: sitting at the counter, close up. Your bowl, a cup of
 * tea, the wood under the lamp, the window with the rain on it, the chef
 * working, the cat nearby. The same people as outside (Cast.tsx), drawn
 * bigger. Everything here is optional to touch: stir the broth and it
 * ripples, pour tea and the cup fills, draw on the fogged glass and the
 * condensation slowly takes it back.
 *
 * Coordinates: the front counter's back edge is y = 470; the drawing runs
 * well past the frame on every side, like the street outside.
 */

export const FRAME_IN = { wide: [0, 50, 800, 760], tall: [136, 40, 640, 760] } as const;

const vars = (v: Record<string, string | number>) => v as CSSProperties;

function Hot({ label, onPress, box, children, className }: { label: string; onPress: () => void; box: [number, number, number, number]; children?: ReactNode; className?: string }) {
  const onKey = (event: KeyboardEvent) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onPress();
    }
  };
  return (
    <g className={`${c.hot} ${className ?? ""}`} role="button" tabIndex={0} aria-label={label} onClick={onPress} onKeyDown={onKey}>
      {children}
      <rect className={c.ring} x={box[0]} y={box[1]} width={box[2]} height={box[3]} rx="10" />
    </g>
  );
}

/** Keep following a finger that wanders off the thing it started on. */
function capture(event: PointerEvent<SVGElement>) {
  try {
    event.currentTarget.setPointerCapture(event.pointerId);
  } catch {
    // not every pointer can be captured; following it while it's over the thing is enough
  }
}

/** Where a pointer is, in the drawing's own units. */
function local(event: PointerEvent<SVGElement>): [number, number] {
  const svg = event.currentTarget.ownerSVGElement ?? (event.currentTarget as unknown as SVGSVGElement);
  const matrix = svg.getScreenCTM();
  if (!matrix) return [0, 0];
  const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
  return [point.x, point.y];
}

/** The city through wet glass: soft lights, a car now and then, drops sliding down. */
const CityThroughGlass = memo(function CityThroughGlass() {
  const lights = [
    [180, 250, 9, "#f2b866"],
    [214, 214, 6, "#6ac0e8"],
    [252, 268, 11, "#f08a3c"],
    [300, 226, 7, "#f2d36a"],
    [336, 262, 10, "#e86a9a"],
    [372, 208, 6, "#f2b866"],
    [196, 160, 5, "#9fb8e8"],
    [286, 150, 4, "#f2d36a"],
    [356, 140, 5, "#9fb8e8"],
    [236, 300, 8, "#f2b866"],
    [390, 290, 9, "#6ac0e8"],
  ] as const;
  return (
    <g>
      <rect x="150" y="90" width="250" height="240" fill="url(#in-night)" />
      <g className={c.bokeh}>
        <path d="M150 330 V200 H182 V170 H214 V230 H246 V150 H282 V210 H318 V180 H352 V240 H400 V330 Z" fill="#0b1222" />
        {lights.map(([x, y, r, fill], i) => (
          <circle key={i} className={c.glint} cx={x} cy={y} r={r} fill={fill} style={vars({ "--i": i })} />
        ))}
      </g>
      <rect className={c.headlights} x="60" y="230" width="120" height="70" fill="url(#in-sweep)" />
      <g className={c.runnels} stroke="rgb(220 232 255 / 45%)" strokeWidth="1.2" strokeLinecap="round" fill="none">
        {[172, 205, 238, 262, 296, 331, 358, 384].map((x, i) => (
          <path key={x} d={`M${x} 96 q${i % 2 ? 2 : -2} 20 0 34`} style={vars({ "--i": i, "--d": `${5 + ((i * 1.7) % 4)}s` })} />
        ))}
      </g>
    </g>
  );
});

export interface CounterProps {
  tall: boolean;
  dish: Dish | null;
  left: number;
  bite: number;
  served: number;
  chef: ChefAct;
  talking: boolean;
  face: Face | null;
  look: "you" | "guest" | null;
  cat: { spot: "counter" | "stool" | "street"; mood: CatMood };
  hat: boolean;
  guest: RegularId | null;
  waiting: boolean;
  /** How full the cup is (0 to 1) and how warm (0 cold, 1 just poured). */
  tea: { level: number; warm: number };
  pouring: boolean;
  on: {
    chef: () => void;
    bowl: () => void;
    menu: () => void;
    stir: () => void;
    pour: () => void;
    sip: () => void;
    cat: () => void;
    lamp: () => void;
  };
}

interface Ripple {
  id: number;
  x: number;
  y: number;
}

interface Smudge {
  id: number;
  d: string;
}

export default function Counter({ tall, dish, left, bite, served, chef, talking, face, look, cat, hat, guest, waiting, tea, pouring, on }: CounterProps) {
  const frame = tall ? FRAME_IN.tall : FRAME_IN.wide;
  const [ripples, setRipples] = useState<Ripple[]>([]);
  const [smudges, setSmudges] = useState<Smudge[]>([]);
  const ids = useRef(0);
  const stirring = useRef<{ x: number; y: number; at: number; moved: number } | null>(null);
  const drawing = useRef<{ id: number; points: string[] } | null>(null);
  const stirred = useRef(false);

  // ——— the broth: touch it and it answers ———

  const ripple = (x: number, y: number) => {
    const id = ++ids.current;
    setRipples((now) => [...now.slice(-10), { id, x, y }]);
    window.setTimeout(() => setRipples((now) => now.filter((r) => r.id !== id)), 2600);
  };

  const brothDown = (event: PointerEvent<SVGElement>) => {
    const [x, y] = local(event);
    stirring.current = { x, y, at: Date.now(), moved: 0 };
    capture(event);
  };

  const brothMove = (event: PointerEvent<SVGElement>) => {
    const now = stirring.current;
    if (!now) return;
    const [x, y] = local(event);
    const step = Math.hypot(x - now.x, y - now.y);
    if (step < 9) return;
    if (now.moved === 0) on.stir();
    now.moved += step;
    now.x = x;
    now.y = y;
    ripple(x, y);
  };

  const brothUp = (event: PointerEvent<SVGElement>) => {
    const now = stirring.current;
    stirring.current = null;
    if (!now) return;
    // a stir is not a bite: the click that follows it is swallowed
    if (now.moved >= 9) stirred.current = true;
    else {
      const [x, y] = local(event);
      ripple(x, y);
    }
  };

  /** The spoon goes once round the bowl. */
  const spoon = () => {
    [
      [300, 560],
      [350, 570],
      [410, 562],
      [380, 552],
      [330, 554],
    ].forEach(([x, y], i) => window.setTimeout(() => ripple(x, y), i * 220));
    on.stir();
  };

  /** A tap (or Enter) on the bowl lifts some noodles. */
  const lift = () => {
    if (stirred.current) {
      stirred.current = false;
      return;
    }
    on.bowl();
  };

  // ——— the window: fogged; a finger clears it, and the fog comes back ———

  const glassDown = (event: PointerEvent<SVGElement>) => {
    const [x, y] = local(event);
    const id = ++ids.current;
    drawing.current = { id, points: [`M${x.toFixed(1)} ${y.toFixed(1)}`] };
    capture(event);
    setSmudges((now) => [...now.slice(-40), { id, d: `M${x.toFixed(1)} ${y.toFixed(1)} l0.1 0` }]);
  };

  const glassMove = (event: PointerEvent<SVGElement>) => {
    const now = drawing.current;
    if (!now) return;
    const [x, y] = local(event);
    now.points.push(`L${x.toFixed(1)} ${y.toFixed(1)}`);
    const d = now.points.join(" ");
    setSmudges((all) => all.map((smudge) => (smudge.id === now.id ? { ...smudge, d } : smudge)));
  };

  const glassUp = () => {
    const now = drawing.current;
    drawing.current = null;
    // the condensation takes it back, slowly
    if (now) window.setTimeout(() => setSmudges((all) => all.filter((smudge) => smudge.id !== now.id)), 46000);
  };

  const catAt = cat.spot === "stool" ? "translate(170 566) scale(1.55)" : "translate(262 476) scale(1.5)";

  return (
    <svg className={c.counterView} viewBox={frame.join(" ")} preserveAspectRatio="xMidYMid meet" role="group" aria-label="Sitting at the counter. Your bowl, a cup of tea, a fogged-up window with rain on it, the chef at work, the cat nearby.">
      <defs>
        <linearGradient id="in-wall" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#3a2414" />
          <stop offset="0.55" stopColor="#6e4420" />
          <stop offset="1" stopColor="#a8682c" />
        </linearGradient>
        <radialGradient id="in-lamp" cx="0.5" cy="0.35" r="0.6">
          <stop offset="0" stopColor="#ffcf86" stopOpacity="0.55" />
          <stop offset="0.5" stopColor="#ff9a4a" stopOpacity="0.16" />
          <stop offset="1" stopColor="#ff9a4a" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="in-night" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#0d1530" />
          <stop offset="1" stopColor="#1b2440" />
        </linearGradient>
        <linearGradient id="in-sweep" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#fff3c2" stopOpacity="0" />
          <stop offset="0.5" stopColor="#fff3c2" stopOpacity="0.35" />
          <stop offset="1" stopColor="#fff3c2" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="in-counter" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#8a5428" />
          <stop offset="0.4" stopColor="#6b3e1c" />
          <stop offset="1" stopColor="#3a2010" />
        </linearGradient>
        <linearGradient id="in-tea" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#b8862c" />
          <stop offset="1" stopColor="#7a5418" />
        </linearGradient>
        <linearGradient id="in-steel" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#3a404c" />
          <stop offset="0.35" stopColor="#8a93a3" />
          <stop offset="0.6" stopColor="#59606d" />
          <stop offset="1" stopColor="#2b2f38" />
        </linearGradient>
        <clipPath id="in-surface">
          <ellipse cx="360" cy="562" rx="104" ry="27" />
        </clipPath>
        <clipPath id="in-glass">
          <rect x="150" y="90" width="250" height="240" />
        </clipPath>
        <mask id="in-fog" maskUnits="userSpaceOnUse" x="150" y="90" width="250" height="240">
          <rect x="150" y="90" width="250" height="240" fill="#fff" />
          <g fill="none" stroke="#000" strokeWidth="15" strokeLinecap="round" strokeLinejoin="round">
            {smudges.map((smudge) => (
              <path key={smudge.id} className={c.smudge} d={smudge.d} />
            ))}
          </g>
        </mask>
        <filter id="in-soft" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="3.5" />
        </filter>
      </defs>

      {/* the back wall, warm */}
      <rect x="-700" y="-300" width="2200" height="790" fill="url(#in-wall)" />
      <g stroke="#2c1a0c" strokeWidth="1.4" opacity="0.35">
        {Array.from({ length: 30 }, (_, i) => (
          <path key={i} d={`M${-560 + i * 70} -300 V470`} />
        ))}
      </g>

      {/* the window, fogged up, the night on the other side of it */}
      <g>
        <rect x="138" y="78" width="274" height="264" rx="3" fill="#2a1a0e" />
        <g clipPath="url(#in-glass)">
          <CityThroughGlass />
          <rect className={c.fog} x="150" y="90" width="250" height="240" mask="url(#in-fog)" />
          {/* drops that have cleared their own little paths */}
          <g fill="rgb(230 240 255 / 55%)">
            {[
              [170, 140],
              [222, 118],
              [268, 186],
              [318, 132],
              [352, 228],
              [384, 170],
              [196, 286],
              [290, 300],
            ].map(([x, y]) => (
              <ellipse key={`${x}${y}`} cx={x} cy={y} rx="1.6" ry="2.4" />
            ))}
          </g>
        </g>
        <path d="M275 90 V330 M150 210 H400" stroke="#2a1a0e" strokeWidth="7" />
        <rect x="134" y="336" width="282" height="10" rx="2" fill="#4a2f1b" />
        <rect
          className={c.glass}
          x="150"
          y="90"
          width="250"
          height="240"
          fill="transparent"
          role="img"
          aria-label="A fogged-up window. Draw on it with a finger or the mouse; the fog comes back slowly."
          onPointerDown={glassDown}
          onPointerMove={glassMove}
          onPointerUp={glassUp}
          onPointerCancel={glassUp}
        />
      </g>

      {/* a shelf, and the beckoning cat, closer than before */}
      <g aria-hidden="true">
        <rect x="610" y="190" width="260" height="8" fill="#2c1b10" />
        <rect x="626" y="150" width="14" height="40" rx="4" fill="#2f5a45" />
        <rect x="646" y="160" width="12" height="30" rx="4" fill="#7a3a1f" />
        <path d="M672 190 q0 -14 20 -14 q20 0 20 14 Z" fill="#efe6d3" />
        <path d="M676 178 q0 -11 16 -11 q16 0 16 11 Z" fill="#e3d8c0" />
        <g transform="translate(752 166) scale(1.6)">
          <ellipse cx="0" cy="8" rx="10" ry="12" fill="#f6efe0" />
          <circle cx="0" cy="-9" r="9" fill="#f6efe0" />
          <path d="M-7 -15 L-8 -22 L-2 -17 Z M7 -15 L8 -22 L2 -17 Z" fill="#f6efe0" />
          <circle cx="-3" cy="-9" r="1" fill="#1d1a1c" />
          <circle cx="3" cy="-9" r="1" fill="#1d1a1c" />
          <path d="M-6 0 H6" stroke="#d9573f" strokeWidth="2.2" />
          <g className={c.beckon} style={vars({ transformOrigin: "9px -2px" })}>
            <rect x="6" y="-18" width="6" height="16" rx="3" fill="#f6efe0" />
          </g>
        </g>
      </g>

      {/* the pot */}
      <g aria-hidden="true">
        <rect x="690" y="372" width="110" height="98" fill="url(#in-steel)" />
        <ellipse cx="745" cy="372" rx="55" ry="10" fill="#9aa3b3" />
        <ellipse className={c.broth} cx="745" cy="373" rx="49" ry="7.5" fill="#c69a55" />
        <Steam x={745} y={360} width={70} rgb="255 240 214" count={6} tall={1.6} />
      </g>

      {/* the chef, at work behind the counter */}
      <Hot label={waiting ? "The chef. Pick the conversation back up." : "The chef. Talk to him."} onPress={on.chef} box={[478, 236, 170, 236]} className={c.chefHot}>
        <g transform="translate(562 492) scale(1.36)">
          <Chef act={chef} talking={talking} face={face} look={look} />
        </g>
        {waiting && (
          <g className={c.waiting} aria-hidden="true">
            <path d="M628 268 h34 a7 7 0 0 1 7 7 v5 a7 7 0 0 1 -7 7 h-24 l-8 7 l1 -7 a7 7 0 0 1 -10 -7 v-5 a7 7 0 0 1 7 -7 Z" fill="#f4ecd9" opacity="0.92" />
            <circle cx="636" cy="278" r="2.3" />
            <circle cx="645" cy="278" r="2.3" />
            <circle cx="654" cy="278" r="2.3" />
          </g>
        )}
      </Hot>

      {/* the lamp over the counter */}
      <Hot label="The lamp over the counter. Change how bright it is." onPress={on.lamp} box={[420, 70, 100, 100]} className={c.pendant}>
        <path d="M470 -300 V112" stroke="#1a1210" strokeWidth="2" />
        <circle className={c.lampGlow} cx="470" cy="150" r="150" fill="url(#in-lamp)" />
        <path d="M444 140 L452 112 H488 L496 140 Z" fill="#2a1a10" />
        <ellipse className={c.lampBulb} cx="470" cy="142" rx="14" ry="5" fill="#ffe4a8" />
      </Hot>

      {/* the counter you're sitting at */}
      <g aria-hidden="true">
        <path d="M-700 470 H1500 V1000 H-700 Z" fill="url(#in-counter)" />
        <path d="M-700 470 H1500" stroke="#d99a58" strokeWidth="3" opacity="0.7" />
        <g stroke="#2c1a0c" strokeWidth="1.2" opacity="0.4" fill="none">
          <path d="M-700 520 Q400 512 1500 520" />
          <path d="M-700 590 Q400 580 1500 592" />
          <path d="M-700 670 Q400 662 1500 674" />
          <path d="M-700 760 Q400 750 1500 762" />
        </g>
        <ellipse className={c.pool} cx="440" cy="600" rx="380" ry="150" fill="url(#in-lamp)" />
      </g>

      {/* the cat: on the counter, or right next to you */}
      {cat.spot !== "street" && cat.mood !== "gone" && (
        <Hot label={cat.spot === "stool" ? "The cat, asleep right next to you. Pet the cat." : "The cat. Pet the cat."} onPress={on.cat} box={cat.spot === "stool" ? [128, 470, 90, 104] : [190, 418, 120, 64]} className={c.catSpot}>
          <g transform={catAt}>
            <Cat mood={cat.mood} sitting={cat.spot === "stool"} hat={hat} />
          </g>
        </Hot>
      )}

      {/* your bowl, or the place where it will be */}
      {dish ? (
        <g>
          <Hot label={left > 0 ? `Your ${dish.name}. Lift some noodles. Drag across it to stir the broth.` : "An empty bowl. Ask for more noodles."} onPress={lift} box={[230, 470, 260, 180]} className={c.order}>
            <g transform="translate(360 650) scale(2.3)" onPointerDown={brothDown} onPointerMove={brothMove} onPointerUp={brothUp} onPointerCancel={() => (stirring.current = null)}>
              <Bowl dish={dish} left={left} bite={bite} served={served} />
            </g>
            <g className={c.ripples} clipPath="url(#in-surface)" aria-hidden="true">
              {ripples.map((r) => (
                <g key={r.id}>
                  <ellipse className={c.rippleShade} cx={r.x} cy={r.y + 1.2} rx="18" ry="5" />
                  <ellipse cx={r.x} cy={r.y} rx="18" ry="5" />
                </g>
              ))}
            </g>
            {left > 0 && <Steam x={360} y={540} width={120} rgb={dish.steam} count={7} tall={2} />}
          </Hot>
          <Hot label="The soup spoon. Stir the broth." onPress={spoon} box={[470, 520, 70, 60]} className={c.renge}>
            <g transform="rotate(-24 500 560)">
              <ellipse cx="482" cy="560" rx="16" ry="9" fill="#f4ecdc" />
              <path d="M494 556 L536 546 L537 551 L496 562 Z" fill="#f4ecdc" />
              <ellipse cx="482" cy="559" rx="10" ry="5" fill="#e6dcc8" />
            </g>
          </Hot>
        </g>
      ) : (
        <Hot label="The empty counter in front of you. Order noodles." onPress={on.menu} box={[260, 560, 200, 80]} className={c.place}>
          <path d="M300 620 L420 610 M302 628 L422 618" stroke="#7b4a2b" strokeWidth="5" strokeLinecap="round" />
          <rect x="280" y="612" width="22" height="14" rx="4" fill="#efe6d3" />
        </Hot>
      )}

      {/* tea: a cup, a pot, and how warm it still is */}
      <Hot label={tea.level > 0.05 ? "Your tea. Have a sip." : "An empty teacup."} onPress={on.sip} box={[540, 560, 74, 92]} className={c.cup}>
        <g style={vars({ "--warm": tea.warm })}>
          <path d="M548 576 L552 640 Q575 650 598 640 L602 576 Z" fill="#cfd6cf" />
          <path d="M548 576 L549.5 600 Q575 607 600.5 600 L602 576 Z" fill="#b9c4ba" opacity="0.6" />
          <ellipse cx="575" cy="576" rx="27" ry="7" fill="#e8ece6" />
          {tea.level > 0.02 && <ellipse className={c.teaTop} cx="575" cy={578 + (1 - tea.level) * 40} rx={23 - (1 - tea.level) * 1.5} ry="5" fill="url(#in-tea)" />}
          <path d="M552 640 Q575 650 598 640" fill="none" stroke="#fff" strokeWidth="1" opacity="0.3" />
          {tea.level > 0.02 && (
            <g className={c.teaSteam}>
              <Steam x={575} y={566} width={22} rgb="255 248 236" count={3} tall={1.2} />
            </g>
          )}
        </g>
      </Hot>
      <Hot label="The teapot. Pour some tea." onPress={on.pour} box={[630, 540, 130, 110]} className={c.teapot}>
        <g className={c.pot} data-pouring={pouring || undefined}>
          <path d="M712 586 Q752 578 756 604 Q752 626 716 624" fill="none" stroke="#2a3a34" strokeWidth="7" strokeLinecap="round" />
          <ellipse cx="690" cy="608" rx="48" ry="38" fill="#3b5249" />
          <ellipse cx="690" cy="600" rx="44" ry="30" fill="#45604f" opacity="0.6" />
          <path d="M646 600 Q628 590 622 572 L630 570 Q638 586 652 592 Z" fill="#3b5249" />
          <ellipse cx="690" cy="572" rx="22" ry="6" fill="#2a3a34" />
          <circle cx="690" cy="565" r="5" fill="#2a3a34" />
          <path d="M660 596 Q690 588 720 596" fill="none" stroke="#fff" strokeWidth="1.2" opacity="0.18" />
        </g>
        {pouring && <path className={c.stream} d="M622 572 Q604 570 590 592" fill="none" stroke="#c99a3c" strokeWidth="3" strokeLinecap="round" />}
      </Hot>

      {/* someone two stools down: a shoulder, a head, their own evening */}
      {guest && (
        <g className={c.guestSeat} aria-hidden="true">
          <g transform="translate(24 860) scale(2.5)">
            <Guest id={guest} seated />
          </g>
        </g>
      )}

      <rect className={c.inWash} x="-700" y="-300" width="2200" height="1300" />
    </svg>
  );
}

