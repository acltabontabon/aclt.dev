import { memo, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { Bowl, Cat, Chef, Guest, Passer, Steam, type CatMood, type ChefAct, type Walker } from "./Cast";
import type { Dish } from "./menu";
import type { Face, RegularId } from "./types";
import c from "./noodles.module.css";

/**
 * The street and the shop, as one drawing. The viewBox frames the shop;
 * the drawing runs far past it on every side, so a wide screen simply sees
 * more street and a tall one more sky and wet pavement.
 *
 * Coordinates: the pavement is y = 690, the counter top y = 548, the shop
 * stands between x = 130 and 670.
 */

export const FRAME = { wide: [0, 96, 800, 724], tall: [68, 40, 664, 800] } as const;

/** A small, repeatable source of variety, so the skyline is the same street every night. */
function seeded(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Building {
  x: number;
  w: number;
  top: number;
  windows: { x: number; y: number; kind: number }[];
  roof: number;
}

function skyline(seed: number, from: number, to: number, low: number, high: number, lit: number): Building[] {
  const rand = seeded(seed);
  const out: Building[] = [];
  let x = from;
  while (x < to) {
    const w = 46 + Math.floor(rand() * 70);
    const top = 690 - (low + rand() * (high - low));
    const windows: Building["windows"] = [];
    for (let wy = top + 14; wy < 660; wy += 19) {
      for (let wx = x + 8; wx < x + w - 10; wx += 13) {
        const roll = rand();
        if (roll < lit) windows.push({ x: wx, y: wy, kind: roll < lit * 0.62 ? 0 : roll < lit * 0.9 ? 1 : 2 });
      }
    }
    out.push({ x, w, top, windows, roof: rand() });
    x += w + Math.floor(rand() * 5);
  }
  return out;
}

const FAR = skyline(11, -1300, 2100, 260, 640, 0.09);
const NEAR = skyline(29, -1300, 2100, 110, 300, 0.15);
const STARS = (() => {
  const rand = seeded(7);
  return Array.from({ length: 90 }, () => ({ x: -900 + rand() * 2600, y: -620 + rand() * 1150, r: 0.5 + rand() * 1.1, k: Math.floor(rand() * 4) }));
})();

const vars = (v: Record<string, string | number>) => v as CSSProperties;

function Skyline({ buildings, className }: { buildings: Building[]; className: string }) {
  return (
    <g className={className}>
      {buildings.map((b) => (
        <g key={b.x}>
          <rect className={c.block} x={b.x} y={b.top} width={b.w} height={700 - b.top} />
          {b.roof > 0.72 && <rect className={c.block} x={b.x + b.w * 0.2} y={b.top - 12} width={b.w * 0.3} height={12} />}
          {b.roof < 0.16 && <path className={c.mast} d={`M${b.x + b.w * 0.6} ${b.top} v-34`} />}
          {b.windows.map((w) => (
            <rect key={`${w.x}-${w.y}`} className={c.pane} data-kind={w.kind} x={w.x} y={w.y} width={5.5} height={8} style={w.kind === 2 ? vars({ "--d": `${23 + ((w.x * 7 + w.y) % 31)}s` }) : undefined} />
          ))}
        </g>
      ))}
    </g>
  );
}

/** Everything behind the shop. Drawn once; only CSS moves it. */
const Backdrop = memo(function Backdrop() {
  return (
    <g aria-hidden="true">
      <defs>
        <linearGradient id="n-sky-rain" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0.35" stopColor="#060a14" />
          <stop offset="0.8" stopColor="#0f1728" />
          <stop offset="1" stopColor="#1a2338" />
        </linearGradient>
        <linearGradient id="n-sky-clear" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0.3" stopColor="#050916" />
          <stop offset="0.78" stopColor="#12204a" />
          <stop offset="1" stopColor="#27386a" />
        </linearGradient>
        <linearGradient id="n-sky-storm" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0.35" stopColor="#04060c" />
          <stop offset="1" stopColor="#0e131f" />
        </linearGradient>
        <linearGradient id="n-sky-dawn" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0.5" stopColor="#1c2547" />
          <stop offset="0.66" stopColor="#5b5682" />
          <stop offset="0.76" stopColor="#c98a86" />
          <stop offset="0.86" stopColor="#f0b487" />
          <stop offset="1" stopColor="#f6c98f" />
        </linearGradient>
        <linearGradient id="n-sky-forbidden" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0.3" stopColor="#07041a" />
          <stop offset="0.75" stopColor="#2a1260" />
          <stop offset="1" stopColor="#5a2a8a" />
        </linearGradient>
        <radialGradient id="n-cloud">
          <stop offset="0" stopColor="#1b2438" stopOpacity="0.95" />
          <stop offset="0.6" stopColor="#161e30" stopOpacity="0.7" />
          <stop offset="1" stopColor="#141b2c" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="n-moonglow">
          <stop offset="0" stopColor="#dfe6c8" stopOpacity="0.28" />
          <stop offset="1" stopColor="#dfe6c8" stopOpacity="0" />
        </radialGradient>
        <mask id="n-crescent">
          <circle cx="652" cy="182" r="30" fill="#fff" />
          <circle cx="665" cy="171" r="27" fill="#000" />
        </mask>
      </defs>

      <g className={c.skies}>
        {(["rain", "clear", "storm", "dawn", "forbidden"] as const).map((sky) => (
          <rect key={sky} data-sky={sky} x={-1400} y={-900} width={3600} height={1600} fill={`url(#n-sky-${sky})`} />
        ))}
      </g>

      <g className={c.stars}>
        {STARS.map((s, i) => (
          <circle key={i} cx={s.x} cy={s.y} r={s.r} data-k={s.k} />
        ))}
      </g>
      <g className={c.aurora}>
        <path d="M-900 240 Q-300 60 200 200 T1200 120 T2100 220 V300 Q1500 220 1200 240 T200 300 T-900 320 Z" fill="#7b5cff" opacity="0.22" />
        <path d="M-900 150 Q-200 20 300 120 T1300 40 T2100 130 V190 Q1500 120 1300 130 T300 200 T-900 230 Z" fill="#3fe0c8" opacity="0.13" />
      </g>

      <g className={c.moon}>
        <circle cx="652" cy="182" r="92" fill="url(#n-moonglow)" />
        <circle cx="652" cy="182" r="30" fill="#e3e6c8" mask="url(#n-crescent)" />
      </g>

      <g className={c.clouds}>
        <g className={c.cloudA}>
          <ellipse cx="560" cy="170" rx="260" ry="62" fill="url(#n-cloud)" />
          <ellipse cx="-180" cy="110" rx="320" ry="70" fill="url(#n-cloud)" />
          <ellipse cx="1300" cy="90" rx="300" ry="66" fill="url(#n-cloud)" />
        </g>
        <g className={c.cloudB}>
          <ellipse cx="240" cy="40" rx="340" ry="74" fill="url(#n-cloud)" />
          <ellipse cx="980" cy="220" rx="280" ry="58" fill="url(#n-cloud)" />
          <ellipse cx="-620" cy="230" rx="300" ry="60" fill="url(#n-cloud)" />
        </g>
      </g>

      <Skyline buildings={FAR} className={c.far} />
      {/* one building that never learned to turn its sign off */}
      <g className={c.neon}>
        <rect x="742" y="356" width="20" height="92" rx="3" />
        <text x="752" y="378">2</text>
        <text x="752" y="404">4</text>
        <text x="752" y="430">H</text>
      </g>
      <circle className={c.beacon} cx="-96" cy="216" r="2.6" />
      <Skyline buildings={NEAR} className={c.near} />
      {/* a car, somewhere it still matters what time it is */}
      <g className={c.car}>
        <rect x="-26" y="671" width="40" height="11" rx="4" fill="#070a12" />
        <path d="M14 677 L70 672 V686 Z" fill="#fff3c2" opacity="0.12" />
        <circle cx="13" cy="677" r="2" fill="#fff8dc" />
        <circle cx="-25" cy="677" r="1.5" fill="#ff5a3c" />
      </g>

      {/* wires, and the pole that holds this part of the night up */}
      <g className={c.wires}>
        <path d="M-1400 150 Q-300 250 908 132" />
        <path d="M-1400 176 Q-300 280 908 150" />
        <path d="M908 132 Q1500 250 2200 150" />
        <path d="M908 150 Q1500 276 2200 178" />
      </g>
      <g className={c.pole}>
        <rect x="902" y="96" width="12" height="596" />
        <rect x="878" y="126" width="60" height="6" />
        <rect x="886" y="146" width="44" height="5" />
        <path d="M908 300 Q870 290 862 318" fill="none" strokeWidth="5" />
        <ellipse cx="860" cy="322" rx="12" ry="5" />
      </g>
      <path className={c.lampCone} d="M850 324 L770 690 L960 690 L872 324 Z" />
    </g>
  );
});

/** The wet street: paving, puddles, and the shop's light lying in it. */
const Street = memo(function Street() {
  return (
    <g aria-hidden="true">
      <defs>
        <linearGradient id="n-road" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#111724" />
          <stop offset="0.25" stopColor="#0a0e17" />
          <stop offset="1" stopColor="#05070c" />
        </linearGradient>
        <linearGradient id="n-spill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffb357" stopOpacity="0.5" />
          <stop offset="0.45" stopColor="#f08a3c" stopOpacity="0.16" />
          <stop offset="1" stopColor="#f08a3c" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="n-streak" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffd08a" stopOpacity="0.55" />
          <stop offset="1" stopColor="#ffb357" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="n-redstreak" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ff6a3c" stopOpacity="0.6" />
          <stop offset="1" stopColor="#ff6a3c" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="n-cool" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#9fd0ff" stopOpacity="0.35" />
          <stop offset="1" stopColor="#9fd0ff" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect className={c.road} x={-1400} y={690} width={3600} height={1400} fill="url(#n-road)" />
      <g className={c.paving}>
        {[704, 728, 764, 818, 900, 1030, 1240].map((y) => (
          <path key={y} d={`M-1400 ${y} H2200`} />
        ))}
      </g>

      <g className={c.spill}>
        <path d="M118 690 H682 L800 1010 H0 Z" fill="url(#n-spill)" />
        {[176, 232, 262, 318, 356, 402, 447, 492, 538, 566, 612].map((x, i) => (
          <rect key={x} className={c.shimmer} data-k={i % 3} x={x} y={692} width={10 + (i % 4) * 7} height={150 + (i % 5) * 44} fill="url(#n-streak)" />
        ))}
      </g>
      <g className={c.lampSpill}>
        <rect className={c.shimmer} data-k="1" x="96" y="692" width="24" height="250" fill="url(#n-redstreak)" />
        <rect className={c.shimmer} data-k="2" x="680" y="692" width="24" height="250" fill="url(#n-redstreak)" />
      </g>
      <rect className={c.shimmer} data-k="0" x="-176" y="692" width="64" height="230" fill="url(#n-cool)" />
      <rect className={c.neonSpill} x="744" y="692" width="16" height="160" />

      <g className={c.puddles}>
        <ellipse cx="34" cy="764" rx="92" ry="11" />
        <ellipse cx="604" cy="818" rx="124" ry="14" />
        <ellipse cx="868" cy="742" rx="86" ry="9" />
        <ellipse cx="-330" cy="790" rx="150" ry="14" />
        <ellipse cx="300" cy="930" rx="190" ry="20" />
        <ellipse cx="1260" cy="800" rx="160" ry="15" />
      </g>
    </g>
  );
});

/** A thing in the scene that can be touched: a real button to a keyboard and a screen reader. */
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
      <rect className={c.ring} x={box[0]} y={box[1]} width={box[2]} height={box[3]} rx="8" />
    </g>
  );
}

function Lantern({ x, onPress, late = false }: { x: number; onPress: () => void; late?: boolean }) {
  return (
    <Hot label="Paper lantern. Change how bright it is." onPress={onPress} box={[x - 26, 310, 52, 96]} className={`${c.lantern} ${late ? c.lanternLate : ""}`}>
      <circle className={c.halo} cx={x} cy={362} r="96" fill="url(#n-halo)" />
      <path d={`M${x} 312 V330`} stroke="#1a1210" strokeWidth="2" />
      <g className={c.lanternSway} style={vars({ transformOrigin: `${x}px 312px` })}>
        <rect x={x - 11} y={328} width="22" height="7" rx="2" fill="#1a1210" />
        <ellipse className={c.paper} cx={x} cy={362} rx="21" ry="28" />
        <g fill="none" stroke="#7a1f12" strokeWidth="0.9" opacity="0.55">
          <path d={`M${x - 19} 350 Q${x} 345 ${x + 19} 350 M${x - 21} 362 Q${x} 357 ${x + 21} 362 M${x - 19} 374 Q${x} 369 ${x + 19} 374`} />
        </g>
        <ellipse className={c.core} cx={x} cy={364} rx="10" ry="15" />
        <rect x={x - 11} y={388} width="22" height="6" rx="2" fill="#1a1210" />
        <path d={`M${x} 394 v12`} stroke="#c9553a" strokeWidth="2.4" />
      </g>
    </Hot>
  );
}

export interface SceneProps {
  tall: boolean;
  dish: Dish | null;
  left: number;
  bite: number;
  served: number;
  big: boolean;
  chef: ChefAct;
  talking: boolean;
  cat: { spot: "counter" | "stool" | "street"; mood: CatMood };
  /** Small things lying around right now: "duck", "note", "review", "candle", "boat", "thief". */
  things: ReadonlySet<string>;
  walkers: Walker[];
  paused: number | null;
  /** Goes up each time the bell is rung. */
  rung: number;
  /** The look on the chef's face for the line being said, and where he's looking. */
  face: Face | null;
  look: "you" | "guest" | null;
  /** A regular sitting at the counter. */
  guest: RegularId | null;
  /** A conversation was left hanging and can be picked back up by talking to him. */
  waiting: boolean;
  /** A warm cup of tea beside the bowl. */
  tea: boolean;
  on: {
    chef: () => void;
    stool: () => void;
    boat: () => void;
    notice: () => void;
    treat: () => void;
    bowl: () => void;
    cat: () => void;
    bell: () => void;
    lantern: () => void;
    menu: () => void;
    sky: () => void;
    note: () => void;
    duck: () => void;
    sign: () => void;
    radio: () => void;
  };
}

const NOREN = ["ら", "ー", "め", "ん"];

export default function Scene({ tall, dish, left, bite, served, big, chef, talking, cat, things, walkers, paused, rung, face, look, guest, waiting, tea, on }: SceneProps) {
  const frame = tall ? FRAME.tall : FRAME.wide;
  const catAt = cat.spot === "counter" ? "translate(622 548)" : cat.spot === "stool" ? "translate(530 626)" : "translate(742 690)";

  return (
    <svg className={c.scene} viewBox={frame.join(" ")} preserveAspectRatio="xMidYMid meet" role="group" aria-label="A small noodle shop on a rainy street at night. A chef works behind the counter; a cat sleeps beside him.">
      <defs>
        <radialGradient id="n-halo">
          <stop offset="0" stopColor="#ff9a4a" stopOpacity="0.5" />
          <stop offset="0.35" stopColor="#ff7a3a" stopOpacity="0.16" />
          <stop offset="1" stopColor="#ff7a3a" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="n-room" cx="0.5" cy="0.42" r="0.75">
          <stop offset="0" stopColor="#f6c476" />
          <stop offset="0.45" stopColor="#b97a38" />
          <stop offset="1" stopColor="#4a2d17" />
        </radialGradient>
        <radialGradient id="n-warmth">
          <stop offset="0" stopColor="#ffb86a" stopOpacity="0.34" />
          <stop offset="0.5" stopColor="#ff9a4a" stopOpacity="0.1" />
          <stop offset="1" stopColor="#ff9a4a" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="n-candle">
          <stop offset="0" stopColor="#ffd08a" stopOpacity="0.7" />
          <stop offset="1" stopColor="#ffb357" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="n-haze" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#8ea2c8" stopOpacity="0" />
          <stop offset="0.55" stopColor="#8ea2c8" stopOpacity="0.09" />
          <stop offset="1" stopColor="#8ea2c8" stopOpacity="0" />
        </linearGradient>
        <radialGradient id="n-cosmic">
          <stop offset="0" stopColor="#9d7bff" stopOpacity="0.55" />
          <stop offset="1" stopColor="#7b5cff" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="n-roof" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#333b4d" />
          <stop offset="1" stopColor="#1b202c" />
        </linearGradient>
        <pattern id="n-tiles" width="24" height="15" patternUnits="userSpaceOnUse">
          <path d="M0 15 Q6 4 12 15 Q18 4 24 15" fill="none" stroke="#0e1119" strokeWidth="1.4" opacity="0.8" />
          <path d="M0 15 Q6 4 12 15" fill="none" stroke="#5a6680" strokeWidth="0.6" opacity="0.35" transform="translate(0 -1.4)" />
        </pattern>
        <pattern id="n-slats" width="26" height="130" patternUnits="userSpaceOnUse">
          <rect width="26" height="130" fill="#3b2516" />
          <rect x="1" width="23" height="130" fill="#4a2f1b" />
          <path d="M6 0 V130 M15 0 V130" stroke="#3b2516" strokeWidth="0.8" opacity="0.6" />
        </pattern>
        <linearGradient id="n-steel" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#3a404c" />
          <stop offset="0.35" stopColor="#8a93a3" />
          <stop offset="0.6" stopColor="#59606d" />
          <stop offset="1" stopColor="#2b2f38" />
        </linearGradient>
        <linearGradient id="n-wood" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#b47a3e" />
          <stop offset="1" stopColor="#7a4d26" />
        </linearGradient>
        <linearGradient id="n-noren" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#1b2b50" />
          <stop offset="0.5" stopColor="#27407a" />
          <stop offset="1" stopColor="#1b2b50" />
        </linearGradient>
      </defs>

      <Backdrop />
      {things.has("eggMoon") && (
        // the moon, for a while, looking suspiciously like breakfast
        <g className={c.eggMoon} aria-hidden="true">
          <path d="M622 182 Q620 150 650 152 Q672 146 684 168 Q696 194 676 208 Q652 222 630 208 Q616 198 622 182 Z" fill="#f4f0e2" />
          <circle cx="654" cy="182" r="13" fill="#f2b43a" />
          <circle cx="650" cy="178" r="3.6" fill="#ffe08a" opacity="0.8" />
        </g>
      )}
      {things.has("rival") && (
        // across the street, someone else has opened a noodle shop. It has one lantern and ambition
        <g className={c.rival} aria-hidden="true">
          <circle cx="34" cy="470" r="60" fill="url(#n-halo)" opacity="0.7" />
          <path d="M34 420 V438" stroke="#1a1210" strokeWidth="1.6" />
          <ellipse cx="34" cy="456" rx="13" ry="18" fill="#d9442c" />
          <rect x="-2" y="484" width="72" height="20" rx="2" fill="#1c130d" stroke="#c99a4a" strokeWidth="1" />
          <text x="34" y="498" textAnchor="middle" className={c.propText} fill="#f2b866">
            NOODLES 2.0
          </text>
        </g>
      )}
      {things.has("star") && <path className={c.shooting} data-on d="M0 0 L74 -26" aria-hidden="true" />}
      <Hot label="The sky. Change the weather." onPress={on.sky} box={[590, 120, 124, 124]} className={c.skyHot} />
      {/* a little haze between the city and the shop, so the distance reads as distance */}
      <rect className={c.haze} x="-1400" y="300" width="3600" height="340" fill="url(#n-haze)" aria-hidden="true" />
      <Street />

      {/* ——— a vending machine, glowing at no one ——— */}
      <g aria-hidden="true">
        <rect x="-186" y="536" width="84" height="156" rx="5" fill="#1a2333" />
        <rect className={c.vend} x="-178" y="546" width="68" height="92" rx="3" />
        <g fill="#0d1320" opacity="0.6">
          {[556, 580, 604].map((y) => (
            <rect key={y} x="-174" y={y + 16} width="60" height="2" />
          ))}
        </g>
        {[0, 1, 2].flatMap((row) => [0, 1, 2, 3].map((col) => <rect key={`${row}${col}`} x={-172 + col * 15} y={552 + row * 24} width="9" height="18" rx="2" fill={["#e86a4a", "#f2d36a", "#6ac0e8", "#9fe07a"][(row + col) % 4]} opacity="0.85" />))}
        <rect x="-170" y="652" width="52" height="24" rx="3" fill="#0d1320" />
        <circle className={c.vendDot} cx="-120" cy="644" r="2" />
      </g>

      {/* ——— the shop ——— */}
      <g>
        {/* warmth, leaking out into the rain */}
        <ellipse className={c.warmth} cx="400" cy="480" rx="520" ry="380" fill="url(#n-warmth)" />

        <rect x="150" y="330" width="500" height="222" fill="url(#n-room)" />
        <rect className={c.dark} x="150" y="330" width="500" height="222" />

        {/* back wall: a rail of tools, a shelf of things */}
        <g aria-hidden="true">
          <path d="M170 404 H336" stroke="#2a1a10" strokeWidth="3" />
          <g className={c.hang} style={vars({ transformOrigin: "196px 404px", "--d": "5.3s" })}>
            <path d="M196 404 V440" stroke="#8a93a3" strokeWidth="2" />
            <ellipse cx="196" cy="447" rx="8" ry="7" fill="#6d7584" />
          </g>
          <g className={c.hang} style={vars({ transformOrigin: "222px 404px", "--d": "6.7s" })}>
            <path d="M222 404 V432" stroke="#6b4a2a" strokeWidth="2.4" />
            <path d="M213 432 H231 L227 452 H217 Z" fill="none" stroke="#8a93a3" strokeWidth="1.4" />
            <path d="M215 438 H229 M216 444 H228" stroke="#8a93a3" strokeWidth="0.8" />
          </g>
          <g className={c.hang} style={vars({ transformOrigin: "318px 404px", "--d": "7.9s" })}>
            <path d="M318 404 V446" stroke="#6b4a2a" strokeWidth="2.6" />
            <rect x="313" y="444" width="10" height="14" rx="2" fill="#8a5c30" />
          </g>

          <rect x="462" y="436" width="176" height="6" fill="#3a2414" />
          <path d="M470 442 V452 M630 442 V452" stroke="#3a2414" strokeWidth="3" />
          <g>
            <path d="M474 436 q0 -10 14 -10 q14 0 14 10 Z" fill="#efe6d3" />
            <path d="M476 428 q0 -8 12 -8 q12 0 12 8 Z" fill="#e3d8c0" />
            <path d="M478 421 q0 -7 10 -7 q10 0 10 7 Z" fill="#efe6d3" />
          </g>
          <g>
            <rect x="512" y="404" width="11" height="32" rx="3" fill="#2f5a45" />
            <rect x="515" y="394" width="5" height="12" fill="#2f5a45" />
            <rect x="513" y="414" width="9" height="11" fill="#efe6d3" opacity="0.8" />
            <rect x="527" y="410" width="10" height="26" rx="3" fill="#7a3a1f" />
            <rect x="530" y="402" width="4" height="9" fill="#7a3a1f" />
            <rect x="541" y="400" width="12" height="36" rx="3" fill="#d9c79a" opacity="0.9" />
            <rect x="544.5" y="391" width="5" height="10" fill="#b8a676" />
          </g>
          {/* the beckoning cat, who has been waving at the same spot since it was bought */}
          <g>
            <ellipse cx="582" cy="424" rx="10" ry="12" fill="#f6efe0" />
            <circle cx="582" cy="407" r="9" fill="#f6efe0" />
            <path d="M575 401 L574 394 L580 399 Z M589 401 L590 394 L584 399 Z" fill="#f6efe0" />
            <path d="M575 400 L574.6 396 L578 399 Z M589 400 L589.4 396 L586 399 Z" fill="#d9573f" />
            <circle cx="579" cy="407" r="1" fill="#1d1a1c" />
            <circle cx="585" cy="407" r="1" fill="#1d1a1c" />
            <path d="M576 416 H588" stroke="#d9573f" strokeWidth="2.2" />
            <circle cx="582" cy="419" r="1.8" fill="#e2b23b" />
            <g className={c.beckon} style={vars({ transformOrigin: "591px 414px" })}>
              <rect x="588" y="398" width="6" height="16" rx="3" fill="#f6efe0" />
            </g>
          </g>
          {/* a radio nobody remembers buying */}
          <Hot label="The shop radio. Noodle FM." onPress={on.radio} box={[600, 410, 40, 28]} className={c.radio}>
            <rect x="604" y="416" width="32" height="20" rx="3" fill="#5a2f22" />
            <rect x="607" y="419" width="14" height="14" rx="2" fill="#2a1712" />
            <path d="M609 422 H619 M609 425 H619 M609 428 H619 M609 431 H619" stroke="#8a5a40" strokeWidth="0.8" />
            <circle cx="628" cy="423" r="2.6" fill="#e2b23b" />
            <rect x="624" y="429" width="9" height="3" fill="#e9dcc0" />
            <path d="M632 416 L640 400" stroke="#8a93a3" strokeWidth="1.2" />
            <circle className={c.onAir} cx="624" cy="419.5" r="1.1" />
          </Hot>
        </g>

        {/* bare bulbs */}
        <g aria-hidden="true">
          <path d="M256 330 V392 M560 330 V386" stroke="#1a1210" strokeWidth="1.4" />
          <circle className={c.bulbGlow} cx="256" cy="398" r="34" fill="url(#n-candle)" />
          <circle className={c.bulbGlow} cx="560" cy="392" r="34" fill="url(#n-candle)" />
          <circle className={c.bulb} cx="256" cy="398" r="5" />
          <circle className={c.bulb} cx="560" cy="392" r="5" />
        </g>

        <Hot label={waiting ? "The chef. Pick the conversation back up." : "The chef. Talk to him."} onPress={on.chef} box={[328, 382, 114, 166]} className={c.chefHot}>
          <g transform="translate(385 548)">
            <Chef act={chef} talking={talking} face={face} look={look} />
          </g>
          {waiting && (
            // a conversation left on the counter, for whenever
            <g className={c.waiting} aria-hidden="true">
              <path d="M418 400 h28 a6 6 0 0 1 6 6 v4 a6 6 0 0 1 -6 6 h-20 l-7 6 l1 -6 a6 6 0 0 1 -8 -6 v-4 a6 6 0 0 1 6 -6 Z" fill="#f4ecd9" opacity="0.92" />
              <circle cx="424" cy="408" r="1.9" />
              <circle cx="432" cy="408" r="1.9" />
              <circle cx="440" cy="408" r="1.9" />
            </g>
          )}
        </Hot>

        {/* the pot, which has been going since before anyone asked */}
        <g aria-hidden="true">
          <g className={c.ladle} data-act={chef}>
            <path d="M268 492 V452" stroke="#8a93a3" strokeWidth="3" strokeLinecap="round" />
            <path d="M268 456 V440" stroke="#5a3a22" strokeWidth="5" strokeLinecap="round" />
          </g>
          <rect x="230" y="478" width="76" height="76" fill="url(#n-steel)" />
          <ellipse cx="268" cy="478" rx="38" ry="7.5" fill="#9aa3b3" />
          <ellipse className={c.broth} cx="268" cy="478.5" rx="33.5" ry="5.6" fill="#c69a55" />
          <ellipse className={c.simmer} cx="258" cy="478" rx="6" ry="1.6" fill="#f2d8a0" />
          <ellipse className={c.simmer} data-k="1" cx="280" cy="480" rx="5" ry="1.4" fill="#f2d8a0" />
          <path d="M230 498 q-9 0 -9 6 t9 6 M306 498 q9 0 9 6 t-9 6" fill="none" stroke="#59606d" strokeWidth="3" strokeLinecap="round" />
          <path d="M232 520 H304" stroke="#fff" strokeWidth="0.8" opacity="0.15" />
          <Steam x={268} y={468} width={44} rgb="255 240 214" count={6} tall={1.25} />
        </g>
        {things.has("cloud") && (
          // the broth, briefly, has opinions
          <g className={c.cloud} aria-hidden="true">
            {[
              [268, 440, 34],
              [236, 418, 28],
              [300, 414, 30],
              [262, 392, 36],
              [216, 384, 22],
              [314, 380, 24],
              [280, 356, 28],
            ].map(([x, y, r], i) => (
              <circle key={i} cx={x} cy={y} r={r} fill="#f3ece0" style={vars({ "--i": i })} />
            ))}
          </g>
        )}
        {things.has("rack") && (
          // a cluster, for the noodles. It has more uptime than the cook
          <g className={c.prop} aria-hidden="true">
            <rect x="192" y="462" width="32" height="86" rx="2" fill="#20242c" stroke="#3a404c" strokeWidth="1.4" />
            {[470, 484, 498, 512, 526].map((y, i) => (
              <g key={y}>
                <rect x="196" y={y} width="24" height="10" rx="1" fill="#2c313b" />
                <circle className={c.led} cx="200" cy={y + 5} r="1.4" fill={i % 2 ? "#9fe07a" : "#6ac0e8"} style={vars({ "--i": i })} />
                <circle className={c.led} cx="205" cy={y + 5} r="1.4" fill="#9fe07a" style={vars({ "--i": i + 2 })} />
              </g>
            ))}
            <path d="M224 500 Q240 520 236 548" fill="none" stroke="#1a1e26" strokeWidth="2" />
          </g>
        )}

        <rect className={c.dim} x="150" y="330" width="500" height="222" />

        {/* posts and beam */}
        <g aria-hidden="true">
          <rect x="130" y="322" width="22" height="370" fill="#3b2516" />
          <rect x="648" y="322" width="22" height="370" fill="#3b2516" />
          <rect x="146" y="322" width="6" height="226" fill="#8a5c30" opacity="0.55" />
          <rect x="648" y="322" width="6" height="226" fill="#8a5c30" opacity="0.55" />
          <rect x="118" y="312" width="564" height="20" fill="#2c1b10" />
          <rect x="118" y="328" width="564" height="4" fill="#8a5c30" opacity="0.5" />
        </g>

        {/* counter */}
        <g aria-hidden="true">
          <rect x="130" y="560" width="540" height="132" fill="url(#n-slats)" />
          <rect x="130" y="560" width="540" height="16" fill="#000" opacity="0.32" />
          <rect x="112" y="546" width="576" height="16" rx="3" fill="url(#n-wood)" />
          <rect x="112" y="546" width="576" height="3.5" rx="1.5" fill="#f0c079" opacity="0.7" />
          <rect x="130" y="684" width="540" height="8" fill="#22150c" />
        </g>

        {/* things that live on the counter */}
        <g aria-hidden="true">
          <rect x="158" y="520" width="16" height="27" rx="3" fill="#6b4a2a" />
          <path d="M161 520 L158 498 M166 520 L167 494 M171 520 L175 500" stroke="#c99a5a" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M214 547 V527 Q214 521 219 521 Q224 521 224 527 V547 Z" fill="#3a1d14" />
          <rect x="216.5" y="514" width="5" height="8" fill="#b8402c" />
          <rect x="216" y="532" width="6" height="8" fill="#e9dcc0" opacity="0.8" />
        </g>
        {/* a jar of cat-safe treats, labelled in the owner's hand */}
        <Hot label="A jar of cat treats. Offer the cat one." onPress={on.treat} box={[228, 514, 28, 36]} className={c.jar}>
          <rect x="232" y="522" width="20" height="25" rx="4" fill="rgb(220 232 240 / 35%)" stroke="rgb(240 248 255 / 45%)" strokeWidth="1" />
          <rect x="231" y="518" width="22" height="6" rx="2" fill="#b8402c" />
          <g fill="#c98a4a">
            <circle cx="238" cy="542" r="2.4" />
            <circle cx="244" cy="540" r="2.4" />
            <circle cx="246" cy="544" r="2.2" />
            <circle cx="240" cy="537" r="2" />
          </g>
          <rect x="235" y="528" width="14" height="6" fill="#efe6d0" />
          <text x="242" y="533" textAnchor="middle" className={c.propText} fill="#3a2a20" style={vars({ fontSize: "4.4px" })}>
            CAT
          </text>
        </Hot>
        <Hot label="Service bell. Ring it." onPress={on.bell} box={[178, 518, 32, 32]}>
          <g key={rung} className={c.bell} data-rung={rung || undefined}>
          <g className={c.bellDome}>
            <rect x="182" y="543" width="24" height="4" rx="1.5" fill="#6b4a2a" />
            <path d="M184 543 Q184 529 194 529 Q204 529 204 543 Z" fill="#d9a441" />
            <path d="M188 540 Q188 533 193 532" fill="none" stroke="#fff3c2" strokeWidth="1.4" strokeLinecap="round" opacity="0.8" />
            <circle cx="194" cy="527" r="2.6" fill="#b8862c" />
          </g>
          <g className={c.bellRing} aria-hidden="true">
            <path d="M176 526 q-4 6 0 12 M212 526 q4 6 0 12" />
          </g>
          </g>
        </Hot>

        {/* a sign taped to the counter front, in the owner's own hand */}
        <Hot label="A handwritten sign taped to the counter." onPress={on.sign} box={[316, 584, 88, 50]} className={c.taped}>
          <g transform="rotate(-2.5 360 608)">
            <rect x="322" y="588" width="76" height="42" fill="#efe6d0" />
            <rect x="350" y="584" width="20" height="7" fill="#d9c79a" opacity="0.8" />
            <text x="360" y="603" textAnchor="middle">BAWAL ANG</text>
            <text x="360" y="614" textAnchor="middle">MEETING</text>
            <text x="360" y="625" textAnchor="middle">DITO</text>
          </g>
        </Hot>

        {/* the order */}
        {dish ? (
          <Hot label={left > 0 ? `Your ${dish.name}. Have a bite.` : `An empty bowl. Ask for more noodles.`} onPress={on.bowl} box={[436, big ? 440 : 484, 124, big ? 112 : 68]} className={c.order}>
            {dish.id === "forbidden" && <circle className={c.cosmic} cx="495" cy="500" r="120" fill="url(#n-cosmic)" />}
            <g transform={`translate(495 547) scale(${big ? 1.85 : 1})`}>
              <g className={dish.id === "incident" ? c.tremble : undefined}>
                <Bowl dish={dish} left={left} bite={bite} served={served} />
              </g>
            </g>
            {left > 0 && <Steam x={495} y={big ? 462 : 500} width={big ? 90 : 50} rgb={dish.steam} count={big ? 8 : 5} tall={big ? 1.5 : 1} />}
          </Hot>
        ) : (
          <Hot label="The empty counter in front of you. Order noodles." onPress={on.menu} box={[446, 508, 100, 42]} className={c.place}>
            <rect x="452" y="542" width="86" height="4" rx="2" fill="#000" opacity="0.18" />
            <path d="M470 541 L520 538 M472 544.5 L522 541.5" stroke="#7b4a2b" strokeWidth="2.4" strokeLinecap="round" />
            <rect x="462" y="538" width="10" height="7" rx="2" fill="#efe6d3" />
          </Hot>
        )}
        {things.has("thief") && <path className={c.stolen} d="M0 0 q4 -6 8 0 t8 0 t8 0" />}
        {tea && (
          // a cup of tea, set down beside the bowl without a word
          <g className={c.prop} aria-hidden="true">
            <path d="M414 530 L416 547 Q424 550 432 547 L434 530 Z" fill="#cfd6cf" />
            <ellipse cx="424" cy="530" rx="10" ry="2.6" fill="#b8862c" />
            <Steam x={424} y={524} width={8} rgb="255 248 236" count={2} tall={0.7} />
          </g>
        )}

        {things.has("robot") && (
          // the autonomous noodle agent. It has produced a plan
          <g className={c.prop} aria-hidden="true">
            <path d="M358 498 V490" stroke="#8a93a3" strokeWidth="1.4" />
            <circle className={c.led} cx="358" cy="488" r="2" fill="#f08a3c" />
            <rect x="346" y="498" width="24" height="18" rx="4" fill="#c9ced8" />
            <rect x="350" y="503" width="16" height="7" rx="2" fill="#20242c" />
            <circle className={c.led} cx="354" cy="506.5" r="1.4" fill="#6af0ff" />
            <circle className={c.led} cx="362" cy="506.5" r="1.4" fill="#6af0ff" style={vars({ "--i": 1 })} />
            <rect x="344" y="518" width="28" height="22" rx="3" fill="#aab1bd" />
            <rect x="350" y="523" width="16" height="10" rx="1" fill="#f4ecd6" />
            <path d="M352 526 H364 M352 529 H361" stroke="#8a7a58" strokeWidth="0.8" />
            <rect x="346" y="540" width="8" height="7" rx="1" fill="#6d7584" />
            <rect x="362" y="540" width="8" height="7" rx="1" fill="#6d7584" />
          </g>
        )}
        {things.has("dashboard") && (
          // real-time noodle tracking. The line is going up. Nobody knows what it measures
          <g className={c.prop} aria-hidden="true">
            <path d="M290 547 V530 M282 547 H298" stroke="#3a404c" strokeWidth="2.4" />
            <rect x="258" y="494" width="64" height="38" rx="3" fill="#12161e" stroke="#3a404c" strokeWidth="1.6" />
            <path className={c.chart} d="M264 524 L274 520 L282 522 L292 512 L300 514 L314 500" fill="none" stroke="#9fe07a" strokeWidth="1.6" />
            <text x="264" y="503" className={c.propText} fill="#6ac0e8" style={vars({ fontSize: "5px" })}>
              NOODLES/SEC
            </text>
          </g>
        )}
        {things.has("chefBowl") && (
          // the chef, for once, on the other side of a bowl
          <g className={c.prop} aria-hidden="true">
            <path d="M352 530 A24 7 0 0 0 400 530 C399 542 390 547 384 547 L368 547 C362 547 353 542 352 530 Z" fill="#f0e7d4" />
            <ellipse cx="376" cy="530" rx="23" ry="5.5" fill="#c69a55" />
            <path d="M362 529 q4 -3 8 0 t8 0 t8 0" fill="none" stroke="#e8c870" strokeWidth="1.4" />
            <path d="M388 526 L404 500 M392 527 L407 502" stroke="#7b4a2b" strokeWidth="2" strokeLinecap="round" />
            <Steam x={376} y={518} width={30} rgb="255 240 214" count={3} />
          </g>
        )}
        {things.has("diagram") && (
          // the architecture, unrolled. It continues onto the pavement
          <g className={c.unroll} aria-hidden="true">
            <path d="M150 546 H340 V652 Q330 664 340 676 V690 H150 Z" fill="#e8f0f8" />
            <path d="M150 546 H340" stroke="#c9d4e2" strokeWidth="3" />
            <g fill="none" stroke="#2d4b7c" strokeWidth="1.2">
              <rect x="162" y="560" width="34" height="16" />
              <rect x="218" y="560" width="34" height="16" />
              <rect x="274" y="560" width="34" height="16" />
              <rect x="190" y="600" width="34" height="16" />
              <rect x="246" y="600" width="34" height="16" />
              <rect x="300" y="600" width="28" height="16" />
              <rect x="170" y="640" width="34" height="16" />
              <rect x="226" y="640" width="34" height="16" />
              <rect x="282" y="644" width="34" height="16" />
              <path d="M196 568 H218 M252 568 H274 M179 576 L207 600 M235 576 L207 600 M291 576 L263 600 M291 576 L314 600 M207 616 L187 640 M263 616 L243 640 M263 616 L299 644 M314 616 L299 644 M187 656 Q240 684 299 660" />
            </g>
            <g fill="#c9412b">
              <circle cx="207" cy="600" r="2" />
              <circle cx="263" cy="600" r="2" />
              <circle cx="299" cy="644" r="2" />
            </g>
          </g>
        )}

        {things.has("duck") && (
          <Hot label="A rubber duck. Nobody put it there." onPress={on.duck} box={[556, 524, 30, 26]} className={c.duck}>
            <ellipse cx="571" cy="540" rx="11" ry="7.5" fill="#f4c531" />
            <circle cx="576" cy="530" r="6.5" fill="#f4c531" />
            <path d="M581 530 l7 1.5 l-7 2.5 Z" fill="#e8702a" />
            <circle cx="577.5" cy="528.5" r="1" fill="#1d1a1c" />
            <path d="M562 538 q5 -5 11 0" fill="none" stroke="#d9a821" strokeWidth="1.4" />
          </Hot>
        )}
        {things.has("note") && (
          <Hot label="A handwritten note on the counter. Read it." onPress={on.note} box={[392, 528, 40, 22]} className={c.note}>
            <path d="M396 546 L400 532 L428 534 L426 547 Z" fill="#f4ecd6" />
            <path d="M403 537 L423 538.4 M402.4 541 L419 542.2" stroke="#6b5a48" strokeWidth="0.9" />
          </Hot>
        )}
        {cat.spot === "counter" && cat.mood !== "gone" && (
          <Hot label="The cat. Pet the cat." onPress={on.cat} box={[576, 502, 94, 76]} className={c.catSpot}>
            <g transform={catAt}>
              <Cat mood={cat.mood} sitting={false} hat={things.has("catHat")} />
            </g>
          </Hot>
        )}

        {/* noren: four panels of indigo, never quite still */}
        <g aria-hidden="true">
          {NOREN.map((glyph, i) => (
            <g key={glyph} className={c.noren} style={vars({ transformOrigin: `${207 + i * 114 + 43}px 330px`, "--d": `${5.2 + ((i * 1.9) % 3.4)}s`, "--delay": `${-i * 1.3}s` })}>
              <path d={`M${164 + i * 118} 330 H${164 + i * 118 + 116} V388 Q${164 + i * 118 + 87} 394 ${164 + i * 118 + 58} 388 Q${164 + i * 118 + 29} 383 ${164 + i * 118} 389 Z`} fill="url(#n-noren)" />
              <path d={`M${164 + i * 118 + 4} 334 V384`} stroke="#0f1a33" strokeWidth="1.2" opacity="0.6" />
              <text x={164 + i * 118 + 58} y={373}>
                {glyph}
              </text>
            </g>
          ))}
          <rect x="150" y="326" width="500" height="7" fill="#1a1210" />
        </g>

        {/* roof */}
        <g aria-hidden="true">
          <path d="M152 216 H648 L708 302 H92 Z" fill="url(#n-roof)" />
          <path d="M152 216 H648 L708 302 H92 Z" fill="url(#n-tiles)" />
          <path d="M146 212 H654 L650 222 H150 Z" fill="#12151d" />
          <path d="M86 300 H714 V314 H86 Z" fill="#12151d" />
          <path d="M86 300 H714" stroke="#7a88a6" strokeWidth="1.4" opacity="0.5" />
          <path className={c.rimLight} d="M92 313 H708" />
          {/* the sign */}
          <rect x="246" y="232" width="308" height="52" rx="3" fill="#1c130d" />
          <rect x="250" y="236" width="300" height="44" rx="2" fill="none" stroke="#c99a4a" strokeWidth="1.4" />
          <text className={c.signText} x="400" y="266" textAnchor="middle">
            MIDNIGHT NOODLES
          </text>
          {/* rain off the eave */}
          <g className={c.drips}>
            {[104, 168, 236, 322, 404, 478, 556, 626, 694].map((x, i) => (
              <path key={x} d={`M${x} 316 v9`} style={vars({ "--d": `${1.9 + ((i * 0.73) % 2.2)}s`, "--delay": `${-((i * 1.13) % 3)}s` })} />
            ))}
          </g>
        </g>

        {things.has("review") && (
          <g className={c.review} aria-hidden="true">
            <path d="M560 332 V348 M628 332 V348" stroke="#1a1210" strokeWidth="1.2" />
            <rect x="548" y="348" width="92" height="34" rx="2" fill="#efe6d0" />
            <text x="594" y="361" textAnchor="middle">ARCHITECTURE</text>
            <text x="594" y="370" textAnchor="middle">REVIEW</text>
            <text className={c.rejected} x="594" y="379" textAnchor="middle">
              REJECTED
            </text>
          </g>
        )}

        {things.has("outage") && (
          <g className={c.review} aria-hidden="true">
            <path d="M274 332 V346 M338 332 V346" stroke="#1a1210" strokeWidth="1.2" />
            <g transform="rotate(2 306 361)">
              <rect x="262" y="346" width="88" height="30" rx="2" fill="#f2d36a" />
              <text x="306" y="359" textAnchor="middle">TEMPORARY</text>
              <text className={c.rejected} x="306" y="370" textAnchor="middle">
                OUTAGE
              </text>
            </g>
          </g>
        )}

        {/* when the power goes, the whole front of the shop goes with it */}
        <path className={c.blackout} d="M86 212 H714 V692 H118 V330 H86 Z M92 216 H708" />
        {things.has("candle") && (
          <g aria-hidden="true">
            <circle className={c.candleGlow} cx="412" cy="520" r="150" fill="url(#n-candle)" />
            <rect x="408" y="528" width="8" height="19" rx="1.5" fill="#f1e9d8" />
            <path className={c.flame} d="M412 514 q5 7 0 14 q-5 -7 0 -14 Z" fill="#ffd08a" />
          </g>
        )}

        {/* a noticeboard on the post, for things people needed to say */}
        <Hot label="The noticeboard. Read a notice." onPress={on.notice} box={[52, 424, 76, 78]} className={c.board}>
          <rect x="58" y="430" width="66" height="66" rx="2" fill="#8a6038" stroke="#4a2f1b" strokeWidth="3" />
          <path d="M64 438 L92 436 L93 462 L65 464 Z" fill="#f4ecd6" />
          <path d="M98 440 L118 442 L116 466 L97 464 Z" fill="#f2d36a" />
          <path d="M70 470 L110 468 L111 490 L71 491 Z" fill="#e9f0f6" />
          <g stroke="#6b5a48" strokeWidth="0.9">
            <path d="M69 446 H88 M69 451 H86 M69 456 H82" />
            <path d="M101 450 H113 M101 455 H112" />
            <path d="M76 477 H104 M76 482 H98" />
          </g>
          <circle cx="78" cy="438" r="1.8" fill="#c9412b" />
          <circle cx="108" cy="442" r="1.8" fill="#2d4b7c" />
          <circle cx="90" cy="469" r="1.8" fill="#c9412b" />
        </Hot>
        {things.has("sign") && (
          <g className={c.review} aria-hidden="true">
            <g transform="rotate(-3 717 451)">
              <rect x="676" y="426" width="82" height="50" rx="2" fill="#efe6d0" />
              <text x="717" y="442" textAnchor="middle">MEETINGS</text>
              <text x="717" y="453" textAnchor="middle">PERMANENTLY</text>
              <text className={c.rejected} x="717" y="465" textAnchor="middle">
                DISCONTINUED
              </text>
            </g>
          </g>
        )}
        <Lantern x={108} onPress={on.lantern} />
        <Lantern x={692} onPress={on.lantern} late />

        {/* stools: the one in front of your bowl, and the one beside it, are free */}
        {[270, 400, 530].map((x) => {
          const stool = (
            <g>
              <path d={`M${x - 20} 636 L${x - 25} 690 M${x + 20} 636 L${x + 25} 690`} stroke="#3b2516" strokeWidth="6" strokeLinecap="round" />
              <path d={`M${x - 22} 668 H${x + 22}`} stroke="#3b2516" strokeWidth="4" />
              <rect x={x - 30} y={626} width="60" height="12" rx="5" fill="#8a5c30" />
              <rect x={x - 30} y={626} width="60" height="3.5" rx="2" fill="#f0c079" opacity="0.55" />
            </g>
          );
          return x === 270 ? (
            <g key={x} aria-hidden="true">
              {stool}
            </g>
          ) : (
            <Hot key={x} label="An empty stool. Take a seat at the counter." onPress={on.stool} box={[x - 34, 620, 68, 74]} className={c.stool}>
              {stool}
            </Hot>
          );
        })}
        {guest && (
          // a regular at the counter: their bowl, then their back
          <g aria-hidden="true">
            <g className={c.guestSeat}>
              <path d="M246 534 A24 7 0 0 0 294 534 C293 543 284 547 278 547 L262 547 C256 547 247 543 246 534 Z" fill="#f0e7d4" />
              <path d="M247 538 A23 6 0 0 0 293 538" fill="none" stroke="#2d4b7c" strokeWidth="2.4" />
              <Steam x={270} y={524} width={30} rgb="255 240 214" count={3} />
              {/* drawn a little larger than life, like everyone else at this counter */}
              <g transform="translate(270 630) scale(1.32)">
                <Guest id={guest} seated />
              </g>
            </g>
          </g>
        )}
        {cat.spot === "stool" && cat.mood !== "gone" && (
          <Hot label="The cat, on your stool. Pet the cat." onPress={on.cat} box={[502, 558, 56, 70]} className={c.catSpot}>
            <g transform={catAt}>
              <Cat mood={cat.mood} sitting hat={things.has("catHat")} />
            </g>
          </Hot>
        )}

        {/* the menu board, out on the pavement */}
        <Hot label="The menu board. Order noodles." onPress={on.menu} box={[150, 598, 66, 96]} className={c.board}>
          <path d="M158 690 L166 604 H202 L210 690" fill="none" stroke="#3b2516" strokeWidth="5" strokeLinejoin="round" />
          <rect x="160" y="606" width="48" height="66" rx="2" fill="#1b211c" stroke="#6b4a2a" strokeWidth="3" />
          <g stroke="#e9e2cf" strokeWidth="1.3" strokeLinecap="round" opacity="0.85">
            <path d="M168 618 h22 M168 627 h30 M168 636 h18 M168 645 h27 M168 654 h14" />
          </g>
          <path d="M194 652 q4 -5 8 0 q-4 6 -8 0" fill="none" stroke="#f2b866" strokeWidth="1.2" />
        </Hot>

        {/* plants, a crate, an umbrella somebody will come back for */}
        <g aria-hidden="true">
          <rect x="684" y="662" width="30" height="28" rx="3" fill="#6b3a26" />
          <g className={c.leaves} style={vars({ transformOrigin: "699px 664px" })}>
            <path d="M699 664 Q680 640 686 614 Q700 636 699 664 Z" fill="#2f5a45" />
            <path d="M699 664 Q718 636 712 606 Q698 632 699 664 Z" fill="#3b6f55" />
            <path d="M699 664 Q668 652 664 632 Q690 640 699 664 Z" fill="#274c3a" />
            <path d="M699 664 Q730 654 736 636 Q710 642 699 664 Z" fill="#2f5a45" />
          </g>
          <rect x="60" y="660" width="54" height="30" fill="#4a2f1b" />
          <path d="M60 670 H114 M60 680 H114 M78 660 V690 M96 660 V690" stroke="#2c1b10" strokeWidth="1.4" />
          <path d="M70 660 L66 610" stroke="#1a1210" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M66 612 Q58 640 70 658 Q78 640 66 612 Z" fill="#5c1d1d" />
          <path d="M66 610 q-5 -6 -9 0" fill="none" stroke="#1a1210" strokeWidth="2.4" strokeLinecap="round" />
        </g>
        {/* the banner, for anyone approaching from the east */}
        <g aria-hidden="true">
          <path d="M770 690 V352" stroke="#1a1210" strokeWidth="4" />
          <g className={c.banner} style={vars({ transformOrigin: "770px 360px" })}>
            <path d="M772 360 H812 V560 Q792 566 772 560 Z" fill="#8a2a1f" />
            <path d="M772 360 H812 V372 H772 Z" fill="#6b1f16" />
            {["麺", "処"].map((glyph, i) => (
              <text key={glyph} x="792" y={430 + i * 62}>
                {glyph}
              </text>
            ))}
          </g>
        </g>
        {/* a bicycle that has been "just for a minute" since the summer */}
        <g aria-hidden="true" fill="none" stroke="#111622" strokeWidth="3.4">
          <circle cx="1000" cy="660" r="29" />
          <circle cx="1084" cy="660" r="29" />
          <path d="M1000 660 L1030 612 L1072 612 L1084 660 M1030 612 L1044 660 L1072 612 M1000 660 L1044 660 M1024 602 H1040 M1066 598 L1078 592" strokeLinejoin="round" />
        </g>

        {cat.spot === "street" && cat.mood !== "gone" && (
          <Hot label="The cat, by the plant. Pet the cat." onPress={on.cat} box={[722, 628, 44, 66]} className={c.catSpot}>
            <g transform={catAt}>
              <Cat mood={cat.mood} sitting hat={things.has("catHat")} />
            </g>
          </Hot>
        )}
      </g>

      {things.has("boat") && (
        // a paper boat, with something written inside the fold
        <g className={c.boat}>
          <Hot label="A paper boat drifting through the puddle. Something is written on it." onPress={on.boat} box={[-20, -20, 40, 32]}>
            <path d="M-13 0 H13 L8 7 H-8 Z" fill="#f4ecd6" />
            <path d="M0 0 L0 -13 L9 0 Z" fill="#fff" />
            <path d="M0 0 L0 -10 L-6 0 Z" fill="#e3dac4" />
            <path d="M-8 3 H6" stroke="#6b5a48" strokeWidth="0.7" />
          </Hot>
        </g>
      )}

      {/* the street in front, and whoever is using it */}
      <g>
        {walkers.map((w) => (
          <Passer key={w.id} walker={w} paused={paused === w.id} />
        ))}
      </g>

      {/* the whole picture, tinted by the hour */}
      <rect className={c.wash} x={-1400} y={-900} width={3600} height={3000} />
    </svg>
  );
}
