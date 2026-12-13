import { rng } from "@/terminal/lib/seed";
import type { ArtId } from "./payload";

/**
 * Greeting artwork: small scenes drawn in ASCII and box characters, one
 * function per scene, returning a frame for a tick. Three layers so a few
 * characters can be coloured (flames, ornaments, confetti) without a span per
 * character. Deterministic for a seed, so the recipient sees what the sender
 * previewed.
 */

export const W = 38;
export const H = 13;

export interface Frame {
  base: string[];
  accent: string[];
  tint: string[];
}

export interface SceneState {
  tick: number;
  seed: number;
  /** The one interaction: candles blown out, gift opened, fireworks launched. */
  touched: boolean;
  /** Ticks since it was touched. */
  since: number;
}

type Layer = string[][];
const blank = (): Layer => Array.from({ length: H }, () => Array(W).fill(" "));

function put(layer: Layer, x: number, y: number, text: string) {
  if (y < 0 || y >= H) return;
  [...text].forEach((ch, i) => {
    const cx = x + i;
    if (cx >= 0 && cx < W && ch !== "\u0000") layer[y][cx] = ch;
  });
}

/** Draws multi-line art centred horizontally, spaces transparent. */
function stamp(layer: Layer, lines: string[], top: number, left?: number) {
  const width = Math.max(...lines.map((l) => l.length));
  const x0 = left ?? Math.floor((W - width) / 2);
  lines.forEach((line, dy) => {
    [...line].forEach((ch, dx) => {
      if (ch !== " ") put(layer, x0 + dx, top + dy, ch);
    });
  });
  return x0;
}

const done = (base: Layer, accent: Layer, tint: Layer): Frame => ({
  base: base.map((r) => r.join("")),
  accent: accent.map((r) => r.join("")),
  tint: tint.map((r) => r.join("")),
});

/** A few twinkling specks, fixed in place by the seed. */
function sparkle(layer: Layer, seed: number, tick: number, count: number, avoid: (x: number, y: number) => boolean = () => false) {
  const r = rng(seed);
  for (let i = 0; i < count; i++) {
    const x = Math.floor(r() * W);
    const y = Math.floor(r() * H);
    const phase = Math.floor(r() * 4);
    if (avoid(x, y)) continue;
    const ch = [".", "+", "*", "."][(tick + phase) % 4];
    put(layer, x, y, ch);
  }
}

function cake(s: SceneState): Frame {
  const base = blank();
  const accent = blank();
  const tint = blank();
  const body = [
    "     |    |    |     ",
    "  .~~~~~~~~~~~~~~~~.  ",
    "  |  ~   ~   ~   ~ |  ",
    "  |~~~~~~~~~~~~~~~~|  ",
    "  |  .   .   .   . |  ",
    "  |________________|  ",
    "'~~~~~~~~~~~~~~~~~~~~~'",
  ];
  const x0 = stamp(base, body, 5);
  const candles = [x0 + 5, x0 + 10, x0 + 15];
  for (const x of candles) {
    if (!s.touched) {
      put(accent, x, 4, ["(", ")", "(", "'"][(s.tick + x) % 4]);
      put(accent, x, 3, s.tick % 3 === 0 ? "." : " ");
    } else if (s.since < 14) {
      // smoke drifting up and away
      const rise = Math.floor(s.since / 2);
      put(base, x + (s.since % 2), 3 - rise, s.since < 10 ? "~" : ".");
      if (s.since < 6) put(base, x, 4, "'");
    }
  }
  if (!s.touched) sparkle(tint, s.seed, s.tick, 9, (_, y) => y >= 3);
  else sparkle(tint, s.seed + 1, s.tick, 16, (_, y) => y >= 4 && y <= 11);
  return done(base, accent, tint);
}

function tree(s: SceneState): Frame {
  const base = blank();
  const accent = blank();
  const tint = blank();
  const shape = ["      *      ", "     /.\\     ", "    /...\\    ", "   /.....\\   ", "  /.......\\  ", " /.........\\ ", "/...........\\", "     |||     "];
  const x0 = stamp(base, shape, 3);
  put(accent, x0 + 6, 3, s.tick % 2 ? "*" : "+");
  const r = rng(s.seed);
  for (let row = 2; row <= 6; row++) {
    for (let i = 0; i < row - 1; i++) {
      const x = x0 + 6 - row + 1 + Math.floor(r() * (row * 2 - 1));
      put((s.tick + i + row) % 3 === 0 ? tint : accent, x, 3 + row, (s.tick + i) % 4 === 0 ? "*" : "o");
    }
  }
  // snow, falling and drifting
  const flakes = rng(s.seed + 7);
  for (let i = 0; i < 26; i++) {
    const x0f = Math.floor(flakes() * W);
    const speed = 1 + Math.floor(flakes() * 2);
    const y = (Math.floor(flakes() * H) + Math.floor((s.tick * speed) / 2)) % H;
    const x = (x0f + Math.floor((s.tick + i) / 6)) % W;
    if (base[y][x] === " ") put(base, x, y, flakes() > 0.7 ? "*" : ".");
  }
  put(base, 0, 12, "_".repeat(W));
  return done(base, accent, tint);
}

function fireworks(s: SceneState): Frame {
  const base = blank();
  const accent = blank();
  const tint = blank();
  const r = rng(s.seed);
  const shells = s.touched ? 5 : 3;
  for (let i = 0; i < shells; i++) {
    const cx = 5 + Math.floor(r() * (W - 10));
    const cy = 2 + Math.floor(r() * 5);
    const period = 14 + Math.floor(r() * 6);
    const t = (s.tick + i * 5) % period;
    const layer = i % 2 ? accent : tint;
    if (t < 4) {
      // rising trail
      put(base, cx, H - 2 - Math.floor((t / 4) * (H - 3 - cy)), "|");
    } else if (t < 10) {
      const radius = t - 3;
      const ch = radius < 3 ? "*" : radius < 5 ? "+" : ".";
      for (let a = 0; a < 12; a++) {
        const angle = (a / 12) * Math.PI * 2;
        put(layer, Math.round(cx + Math.cos(angle) * radius * 1.8), Math.round(cy + Math.sin(angle) * radius * 0.9), ch);
      }
    }
  }
  put(base, 0, 12, "_/\\_".repeat(10).slice(0, W));
  return done(base, accent, tint);
}

function flowers(s: SceneState): Frame {
  const base = blank();
  const accent = blank();
  const tint = blank();
  const r = rng(s.seed);
  const heads = ["@", "*", "o", "&", "%"];
  for (let i = 0; i < 7; i++) {
    const x = 3 + i * 5 + Math.floor(r() * 2);
    const height = 4 + Math.floor(r() * 4);
    const sway = (s.tick + i) % 8 < 4 ? 0 : 1;
    for (let y = H - 2; y > H - 2 - height; y--) put(base, x + (y < H - 1 - height / 2 ? sway : 0), y, "|");
    put(base, x - 1, H - 3, "\\");
    put(base, x + 1, H - 4, "/");
    const top = H - 2 - height;
    put(i % 2 ? accent : tint, x - 1 + sway, top, `(${heads[(i + Math.floor(r() * 5)) % heads.length]})`);
  }
  put(base, 0, 12, "~".repeat(W));
  // a bee, if it's a good day
  if (s.touched || s.seed % 3 === 0) put(accent, (s.tick * 2) % (W + 6) - 3, 2 + ((s.tick >> 2) % 2), "-=b");
  return done(base, accent, tint);
}

function hearts(s: SceneState): Frame {
  const base = blank();
  const accent = blank();
  const tint = blank();
  const big = [" .-.   .-. ", "(   '.'   )", " '.     .' ", "   '. .'   ", "     '     "];
  const beat = !s.touched ? s.tick % 8 === 0 : s.since % 4 < 2;
  stamp(beat ? accent : tint, big, 4);
  const r = rng(s.seed);
  const count = s.touched ? 12 : 7;
  for (let i = 0; i < count; i++) {
    const x = Math.floor(r() * (W - 2));
    const speed = 1 + Math.floor(r() * 2);
    const y = H - 1 - ((Math.floor(r() * H) + Math.floor((s.tick * speed) / 3)) % H);
    if (y >= 3 && y <= 9 && x > 11 && x < 27) continue;
    put(i % 3 ? base : accent, x, y, "<3");
  }
  return done(base, accent, tint);
}

function gift(s: SceneState): Frame {
  const base = blank();
  const accent = blank();
  const tint = blank();
  const lift = s.touched ? Math.min(4, s.since) : 0;
  const box = [" |______||______| ", " |      ||      | ", " |      ||      | ", " |      ||      | ", " |______||______| "];
  const lid = ["    \\\\  //    ", " ____\\\\//____ ", "|_____||_____|"];
  stamp(base, box, 7);
  const lidLines = lid.map((l) => l);
  stamp(accent, lidLines, 4 - lift);
  if (s.touched) {
    const r = rng(s.seed + s.since);
    const count = Math.min(30, 6 + s.since * 3);
    for (let i = 0; i < count; i++) {
      const spread = Math.min(1, s.since / 10);
      const x = Math.round(W / 2 + (r() - 0.5) * W * spread * 1.2);
      const y = Math.round(6 - r() * 6 * spread + (s.since > 12 ? (s.since - 12) / 2 : 0));
      put(i % 2 ? tint : accent, x, y, ["*", "+", "o", "~", "."][i % 5]);
    }
  } else {
    sparkle(tint, s.seed, s.tick, 8, (_, y) => y >= 3);
  }
  return done(base, accent, tint);
}

function trophy(s: SceneState): Frame {
  const base = blank();
  const accent = blank();
  const tint = blank();
  const cup = ["  ___________  ", " '._==_==_==_.' ", " .-\\:      /-. ", "| (|:.     |) |", " '-|:.     |-' ", "   \\::.    /   ", "    '::. .'    ", "      ) (      ", "    _.' '._    ", "   `\"\"\"\"\"\"\"`   "];
  stamp(accent, cup, 2);
  sparkle(tint, s.seed, s.tick, s.touched ? 22 : 12, (x, y) => y >= 2 && y <= 11 && x > 10 && x < 28);
  return done(base, accent, tint);
}

function sky(s: SceneState): Frame {
  const base = blank();
  const accent = blank();
  const tint = blank();
  sparkle(tint, s.seed, Math.floor(s.tick / 2), 20, (_, y) => y > 8);
  put(accent, 30, 2, ")");
  put(accent, 30, 1, "_");
  put(accent, 31, 3, "'");
  const hills = "        ___                 __        ";
  const hills2 = "   ____/   \\___      _____/  \\____    ";
  const ground = "__/                \\____/          \\__";
  put(base, 0, 9, hills);
  put(base, 0, 10, hills2);
  put(base, 0, 11, ground);
  // a shooting star, now and then (always, once touched)
  const t = s.touched ? s.since % 20 : (s.tick + (s.seed % 40)) % 60;
  if (t < 8) put(accent, 4 + t * 3, 1 + Math.floor(t / 2), "--*");
  return done(base, accent, tint);
}

export const SCENES: Record<ArtId, (s: SceneState) => Frame> = { cake, tree, fireworks, flowers, hearts, gift, trophy, sky };

export const TOUCH_HINT: Record<ArtId, string> = {
  cake: "blow out the candles",
  tree: "shake the snow",
  fireworks: "launch more",
  flowers: "call the bee",
  hearts: "make it beat",
  gift: "open it",
  trophy: "polish it",
  sky: "wish on a star",
};
