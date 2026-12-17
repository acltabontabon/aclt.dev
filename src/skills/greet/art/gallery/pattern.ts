import { rng } from "@/terminal/lib/seed";
import { put, putPx, sculpt } from "../draw";
import { clamp, easeOut, G, hash2, noise, smooth, type World } from "../engine";
import type { Piece } from "./types";

/**
 * The pattern room: geometry, order and things that repeat. A spiral, a
 * mandala, two sets of rings interfering, a kumiko screen, a honeycomb, a
 * tartan, a heartbeat, a maze, Truchet tiles and a radar. Each one is drawn
 * around the name and gives it room: the material fades out a little way
 * off the letters (`room`), and steps back where text sits.
 */

const TAU = Math.PI * 2;
const mod = (a: number, n: number) => ((a % n) + n) % n;

/** How much room the material has at a cell: none on the letters, all of it a little way off, less where text sits. */
const room = (w: World, i: number, near: number, far: number) => smooth(near, far, w.dist[i]) * (1 - w.quiet[i]);

/** The farthest any cell is from (x, y), in pixels, with heights stretched by `sy`. */
const reachFrom = (w: World, x: number, y: number, sy = 1) =>
  Math.hypot(Math.max(x - w.hero.x, w.hero.x + w.hero.w - x), Math.max(y - w.hero.y, w.hero.y + w.hero.h - y) * sy);

// ───────── spiral: a slow whirlpool of dots, out of the name ─────────

const spiral: Piece = {
  name: "Whirlpool",
  touch: "tap to change its mind",
  light: { bg: "#0c0715", ink: "#58476f", a: "#d6a4ff", b: "#8d9dff", c: "#fff0c6" },
  spec: {
    // · ∙ • ˙ ✦
    glyphs: ["·", "∙", "•", "˙", "✦"],
    create(_w, x) {
      const random = rng(x.seed);
      const arms = 3 + Math.floor(random() * 2);
      const pitch = 0.2 + random() * 0.08;
      let turn = random() * TAU;
      let dir = random() < 0.5 ? 1 : -1;
      let flipped = -10;
      return {
        step(w, L, dt, age) {
          const s = w.motion.speed;
          const since = age - flipped;
          // after a tap it slows, stops and turns the other way
          const v = dir * (2 * smooth(0, 0.9, since) - 1);
          turn += v * 0.2 * s * Math.min(dt, 0.1);
          const { cols, rows, cw, ch, center, hash } = w;
          // flattened, like a galaxy seen at a slant
          const sy = clamp(w.hero.w / w.hero.h / 2, 1, 1.8);
          const R = reachFrom(w, center.x, center.y, sy);
          const burst = since < 1.8 ? 1 - since / 1.8 : 0;
          const front = since * 430;
          const flow = age * s * 1.6 * v;
          const density = 0.7 + 0.25 * w.motion.density;
          for (let r = 0; r < rows; r++) {
            const dy = ((r + 0.5) * ch - center.y) * sy;
            for (let c = 0; c < cols; c++) {
              const i = r * cols + c;
              const k = room(w, i, 7, 30);
              if (k < 0.03) continue;
              const dx = (c + 0.5) * cw - center.x;
              const d = Math.hypot(dx, dy) + 1;
              const out = d / R;
              const phi = Math.atan2(dy, dx) + turn - Math.log(d / 24) / pitch;
              const a = (phi * arms) / TAU;
              const arm = Math.floor(a);
              const f = a - arm;
              const off = Math.min(f, 1 - f) * 2;
              const on = 1 - smooth(0, 0.34 + 0.3 * out, off);
              const fade = 1 - smooth(0.62, 1.02, out);
              const h = hash[i];
              if (burst > 0 && on > 0.25) {
                const crest = Math.exp(-(((d - front) / 34) ** 2)) * burst;
                if (crest > 0.2) {
                  put(w, L, c, r, G(crest > 0.6 ? 2 : 1), Math.min(1, 0.4 + crest) * k, 3);
                  continue;
                }
              }
              if (h < on * density) {
                // beads of light flowing along the arms
                const bead = 0.62 + 0.38 * Math.sin(Math.log(d) * 9 - flow + arm);
                const lvl = on * bead;
                const g = h < 0.025 && on > 0.7 ? 4 : lvl > 0.72 ? 2 : lvl > 0.42 ? 1 : 0;
                put(w, L, c, r, G(g), (0.22 + 0.62 * lvl) * fade * k, g === 4 ? 3 : mod(arm, 2) ? 1 : 2);
              } else if (h > 0.9) {
                // the disc between the arms
                put(w, L, c, r, G(h > 0.985 ? 3 : 0), (0.12 + 0.14 * on) * fade * k, 0);
              }
            }
          }
          // the arms run on through the name, as a sheen
          sculpt(w, L, {
            color: (c, r) => {
              const dx = (c + 0.5) * cw - center.x;
              const dy = ((r + 0.5) * ch - center.y) * sy;
              const a = ((Math.atan2(dy, dx) + turn - Math.log((Math.hypot(dx, dy) + 1) / 24) / pitch) * arms) / TAU;
              const f = a - Math.floor(a);
              return Math.min(f, 1 - f) < 0.16 ? 1 : 3;
            },
            alpha: 1,
            odd: x.odd,
          });
        },
        touch(_w, _tx, _ty, age) {
          dir = -dir;
          flipped = age;
        },
      };
    },
  },
};

// ───────── mandala: rings of petals, breathing ─────────

interface Ring {
  r0: number;
  r1: number;
  n: number;
  kind: number;
  spin: number;
  slot: number;
}

const mandala: Piece = {
  name: "Mandala",
  touch: "tap to add a ring",
  light: { bg: "#100711", ink: "#6b4862", a: "#ff93bd", b: "#79dccb", c: "#ffe6a6" },
  spec: {
    // · ∙ • ◦ ○ ◇ ° ✿
    glyphs: ["·", "∙", "•", "◦", "○", "◇", "°", "✿"],
    create(w, x) {
      const random = rng(x.seed);
      const H = w.hero;
      const aspect = clamp(H.w / H.h, 1, 1.6);
      const Ry = Math.min((H.w * 0.5) / aspect, H.h * 0.62);
      const Rx = Ry * aspect;
      const Ravg = (Rx + Ry) / 2;
      const motif = clamp(H.w / 30, 22, 34);
      const folds = (rho: number) => Math.max(8, Math.round((TAU * rho * Ravg) / motif / 4) * 4);
      const count = clamp(Math.round((Rx + Ry) / 2 / 40), 4, 7);
      const inner = 0.1;
      const width = (1 - inner) / count;
      // a petal ring always comes first, then the rest in a seeded order with no kind twice in a row
      const rings: Ring[] = [];
      let last = -1;
      for (let k = 0; k < count; k++) {
        let kind = k === 0 ? 0 : Math.floor(random() * 6);
        if (kind === last) kind = (kind + 1 + Math.floor(random() * 5)) % 6;
        last = kind;
        const r0 = inner + k * width;
        rings.push({ r0, r1: r0 + width, n: folds(r0 + width / 2), kind, spin: (k % 2 ? 1 : -1) * (0.008 + random() * 0.01), slot: k % 2 ? 2 : 1 });
      }
      // rings added by a tap: they bloom out of the centre to where the tap was
      const added: { at: number; to: number; born: number; kind: number }[] = [];
      return {
        step(w, L, _dt, age) {
          const s = w.motion.speed;
          const t = age * s;
          const { cols, rows, cw, ch, center } = w;
          const breath = 1 + 0.035 * Math.sin(t * 0.7);
          for (const ring of added) ring.at = ring.to * easeOut((age - ring.born) / 1.4) + 0.04 * (1 - easeOut((age - ring.born) / 1.4));
          for (let r = 0; r < rows; r++) {
            const dyp = (r + 0.5) * ch - center.y;
            const ny = dyp / Ry;
            for (let c = 0; c < cols; c++) {
              const i = r * cols + c;
              const k = room(w, i, 6, 26);
              if (k < 0.03) continue;
              const dxp = (c + 0.5) * cw - center.x;
              const nx = dxp / Rx;
              const rho = Math.hypot(nx, ny) / breath;
              const theta = Math.atan2(ny, nx);
              const cos = Math.abs(Math.cos(theta));
              const sin = Math.abs(Math.sin(theta));
              // a cell's size across and along the rings, in ρ and in pixels
              const across = 0.5 * (cos * (cw / Rx) + sin * (ch / Ry));
              const along = sin * cw + cos * ch;
              const glow = 0.62 + 0.38 * Math.sin(t * 1.1 - rho * 7);
              let best = -1;
              let alpha = 0;
              let slot = 1;
              if (rho >= inner && rho < 1) {
                const ring = rings[Math.min(count - 1, Math.floor((rho - inner) / width))];
                const hit = motifAt(ring.kind, ring.n, ring.r0, ring.r1, rho, theta, ring.spin * t, across, along, rho * Ravg);
                if (hit >= 0) {
                  best = hit;
                  alpha = (hit === 2 || hit === 7 ? 0.78 : hit === 0 ? 0.42 : 0.6) * glow;
                  slot = hit === 7 || hit === 2 ? 3 : ring.slot;
                }
              } else if (rho >= 1) {
                // beyond the last ring, fine rays
                const n = folds(1);
                const a = ((theta / TAU) * n + rings[0].spin * t * 0.5) % 1;
                const e = Math.abs(((a + 1) % 1) - 0.5) * 2;
                const tolE = (0.55 * along) / ((TAU * rho * Ravg) / n / 2);
                const band = mod(rho - 1, 0.3) / 0.3;
                const circle = Math.min(band, 1 - band) * 0.3 < across * 0.5;
                if (e > 1 - tolE * 0.45 || (circle && w.hash[i] < 0.8)) {
                  best = 0;
                  alpha = 0.3 * (1 - smooth(1, 2.1, rho)) * glow;
                  slot = circle ? 2 : 0;
                }
              }
              for (const ring of added) {
                const half = Math.max(0.035, width * 0.4);
                if (Math.abs(rho - ring.at) > half) continue;
                const n = folds(Math.max(0.2, ring.at));
                const hit = motifAt(ring.kind, n, ring.at - half, ring.at + half, rho, theta, -t * 0.02, across, along, rho * Ravg);
                if (hit < 0) continue;
                const fresh = 1 - smooth(0, 1.8, age - ring.born);
                const a = Math.min(1, 0.7 + 0.3 * fresh);
                if (a >= alpha) {
                  best = hit;
                  alpha = a;
                  slot = fresh > 0.3 ? 3 : 2;
                }
              }
              if (best >= 0) put(w, L, c, r, G(best), alpha * k, slot);
            }
          }
          sculpt(w, L, {
            color: (c, r) => {
              const rho = Math.hypot(((c + 0.5) * cw - center.x) / Rx, ((r + 0.5) * ch - center.y) / Ry);
              return Math.sin(rho * 14 - t * 1.1) > 0.55 ? 1 : 3;
            },
            alpha: 1,
            odd: x.odd,
          });
        },
        touch(w, tx, ty, age) {
          const rho = Math.hypot((tx - w.center.x) / Rx, (ty - w.center.y) / Ry);
          added.push({ at: 0.04, to: clamp(rho, 0.16, 0.95), born: age, kind: [1, 3, 4, 0][added.length % 4] });
          if (added.length > 3) added.shift();
        },
      };
    },
  },
};

/**
 * One ring's motif at a point, as a glyph number (-1 for nothing). `s` runs
 * across the ring, `e` from the middle of a fold (0) to its edge (1).
 */
function motifAt(kind: number, n: number, r0: number, r1: number, rho: number, theta: number, spin: number, across: number, along: number, arcPx: number): number {
  const s = (rho - r0) / (r1 - r0);
  const a = (theta / TAU) * n + spin;
  const f = a - Math.floor(a);
  const e = Math.abs(f - 0.5) * 2;
  const tolS = (1.15 * across) / (r1 - r0);
  const tolE = (0.6 * along) / ((TAU * arcPx) / n / 2);
  switch (kind) {
    case 0: {
      // petals
      const edge = 0.12 + 0.8 * Math.sqrt(Math.max(0, 1 - e * e));
      if (Math.abs(s - edge) < tolS * 0.6) return e < tolE ? 3 : 1;
      if (e < tolE * 0.6 && s > 0.2 && s < edge - tolS) return 0;
      return -1;
    }
    case 1: {
      // beads between two lines of dots
      if (e < tolE * 1.1 && Math.abs(s - 0.5) < tolS * 0.7) return 2;
      if (Math.abs(s - 0.08) < tolS * 0.45 || Math.abs(s - 0.92) < tolS * 0.45) return 0;
      return -1;
    }
    case 2: {
      // zigzag
      if (Math.abs(s - (0.1 + 0.8 * e)) < tolS * 0.6) return e < tolE ? 5 : 1;
      return -1;
    }
    case 3: {
      // a line of dots with diamonds on it
      if (Math.abs(s - 0.5) < tolS * 0.5) return e < tolE ? 5 : 0;
      return -1;
    }
    case 4: {
      // scallops, a seed in each
      if (Math.abs(s - (0.08 + 0.82 * e * e)) < tolS * 0.6) return 1;
      if (e > 1 - tolE && Math.abs(s - 0.62) < tolS * 0.6) return 6;
      return -1;
    }
    default: {
      // spokes with a flower between them
      if (e > 1 - tolE * 0.8) return 0;
      if (e < tolE && Math.abs(s - 0.5) < tolS * 0.7) return 7;
      return -1;
    }
  }
}

// ───────── moiré: two sets of rings, interfering ─────────

const moire: Piece = {
  name: "Interference",
  touch: "tap to move a centre",
  light: { bg: "#07080c", ink: "#4a4f66", a: "#e3e8f2", b: "#9aa6ff", c: "#ff8fb1" },
  spec: {
    // ─ ╲ │ ╱ · + ∙
    glyphs: ["─", "╲", "│", "╱", "·", "+", "∙"],
    create(w, x) {
      const random = rng(x.seed);
      const spread = Math.min(w.hero.w * 0.12, 130);
      const home = [
        { x: w.center.x - spread, y: w.center.y + 10, px: random() * TAU, py: random() * TAU },
        { x: w.center.x + spread, y: w.center.y - 10, px: random() * TAU, py: random() * TAU },
      ];
      const moved = [
        { from: { x: 0, y: 0 }, to: { x: 0, y: 0 }, at: -10 },
        { from: { x: 0, y: 0 }, to: { x: 0, y: 0 }, at: -10 },
      ];
      let next = 1;
      const pos = [
        { x: 0, y: 0 },
        { x: 0, y: 0 },
      ];
      const lambda = clamp(w.hero.w / 30, 22, 36);
      const R = Math.max(w.hero.w, w.hero.h) * 0.62;
      const centreAt = (k: number, age: number, t: number) => {
        const h = home[k];
        const m = moved[k];
        const e = easeOut((age - m.at) / 1.3);
        const bx = m.at < 0 ? h.x : m.from.x + (m.to.x - m.from.x) * e;
        const by = m.at < 0 ? h.y : m.from.y + (m.to.y - m.from.y) * e;
        return { x: bx + Math.sin(t * 0.13 + h.px) * spread * 0.35, y: by + Math.sin(t * 0.09 + h.py) * w.hero.h * 0.08 };
      };
      return {
        step(w, L, _dt, age) {
          const s = w.motion.speed;
          const t = age * s;
          for (let k = 0; k < 2; k++) pos[k] = centreAt(k, age, t);
          const { cols, rows, cw, ch } = w;
          const [p, q] = pos;
          const flow = t * 0.55;
          const flash = 1 - smooth(0, 0.9, age - moved[(next + 1) % 2].at);
          for (let r = 0; r < rows; r++) {
            const y = (r + 0.5) * ch;
            for (let c = 0; c < cols; c++) {
              const i = r * cols + c;
              const k = room(w, i, 5, 30);
              if (k < 0.03) continue;
              const xx = (c + 0.5) * cw;
              const ax = xx - p.x;
              const ay = y - p.y;
              const bx = xx - q.x;
              const by = y - q.y;
              const d1 = Math.hypot(ax, ay);
              const d2 = Math.hypot(bx, by);
              const v1 = Math.cos((TAU * d1) / lambda - flow);
              const v2 = Math.cos((TAU * d2) / lambda - flow);
              // the fringes: where the two sets of rings fall in step
              const m = smooth(-0.3, 0.85, Math.cos((TAU * (d1 - d2)) / lambda));
              const far = 1 - smooth(R * 0.35, R, Math.min(d1, d2));
              const on1 = v1 > 0.72;
              const on2 = v2 > 0.72;
              const a = (0.14 + 0.56 * m) * far * k;
              if (on1 && on2) {
                put(w, L, c, r, G(m > 0.7 ? 5 : 6), Math.min(1, a + 0.12 + 0.4 * flash), m > 0.8 || flash > 0.3 ? 3 : 1);
              } else if (on1 || on2) {
                const [dx, dy] = on1 ? [ax, ay] : [bx, by];
                // the tangent of the ring, in cell units, picks the stroke
                put(w, L, c, r, G(tangentGlyph(dx / cw, dy / ch)), a, on1 ? 1 : 2);
              } else if (m > 0.6 && w.hash[i] < 0.3) {
                put(w, L, c, r, G(4), 0.18 * far * k, 0);
              }
            }
          }
          sculpt(w, L, {
            color: (c, r) => {
              const d1 = Math.hypot((c + 0.5) * cw - p.x, (r + 0.5) * ch - p.y);
              const d2 = Math.hypot((c + 0.5) * cw - q.x, (r + 0.5) * ch - q.y);
              return Math.cos((TAU * (d1 - d2)) / lambda) > 0.2 ? 3 : 1;
            },
            alpha: 1,
            odd: x.odd,
          });
        },
        touch(_w, tx, ty, age) {
          const k = next;
          moved[k] = { from: { ...pos[k] }, to: { x: tx, y: ty }, at: age };
          // the wobble is added on top, so aim the home point to land on the tap
          const t = age * _w.motion.speed;
          moved[k].to.x -= Math.sin(t * 0.13 + home[k].px) * spread * 0.35;
          moved[k].to.y -= Math.sin(t * 0.09 + home[k].py) * _w.hero.h * 0.08;
          moved[k].from.x -= Math.sin(t * 0.13 + home[k].px) * spread * 0.35;
          moved[k].from.y -= Math.sin(t * 0.09 + home[k].py) * _w.hero.h * 0.08;
          next = (next + 1) % 2;
        },
      };
    },
  },
};

/** The stroke along a ring, given the direction to its centre in cell units: 0 ─ 1 ╲ 2 │ 3 ╱. */
function tangentGlyph(rx: number, ry: number): number {
  // the tangent is the radius turned a quarter
  const phi = mod(Math.atan2(rx, -ry), Math.PI);
  return Math.round(phi / (Math.PI / 4)) % 4;
}

// ───────── kumiko: a lattice screen, panes lit from behind ─────────

// a pane is 4 × 4 cells: the frame on its first row and column, a 3 × 3 motif inside
const KUMIKO_GLYPHS = ["━", "┃", "╋", "╲", "╱", "╳", "─", "│", "┼", "✶", "◇", "░", "╭", "╮", "╰", "╯", "◆", "·"];
const K = (s: string) => G(KUMIKO_GLYPHS.indexOf(s));
// motifs by interior position (row-major, 3 × 3), -1 for empty paper
const KUMIKO_MOTIFS: number[][] = [
  // goma: the cross of diagonals
  [K("╲"), -1, K("╱"), -1, K("╳"), -1, K("╱"), -1, K("╲")],
  // asanoha, simplified: eight rays
  [K("╲"), K("│"), K("╱"), K("─"), K("✶"), K("─"), K("╱"), K("│"), K("╲")],
  // hishi: diamonds, which join across panes
  [K("╱"), -1, K("╲"), -1, K("◇"), -1, K("╲"), -1, K("╱")],
  // jūji: a plain cross
  [-1, K("│"), -1, K("─"), K("┼"), K("─"), -1, K("│"), -1],
  // kaku: a square within
  [K("╭"), K("─"), K("╮"), K("│"), K("◆"), K("│"), K("╰"), K("─"), K("╯")],
];

const kumiko: Piece = {
  name: "Kumiko",
  touch: "tap to light a few panes",
  light: { bg: "#0d0906", ink: "#6a5237", a: "#e6cf9f", b: "#ffaa5c", c: "#fff4da" },
  spec: {
    glyphs: KUMIKO_GLYPHS,
    create(_w, x) {
      const random = rng(x.seed);
      const main = Math.floor(random() * KUMIKO_MOTIFS.length);
      const other = (main + 1 + Math.floor(random() * (KUMIKO_MOTIFS.length - 1))) % KUMIKO_MOTIFS.length;
      const layout = Math.floor(random() * 3);
      const seed = Math.floor(random() * 1e6);
      const lit: { tx: number; ty: number; at: number }[] = [];
      let ox = 0;
      let oy = 0;
      const tileOf = (c: number, r: number) => [Math.floor((c - ox) / 4), Math.floor((r - oy) / 4)];
      return {
        step(w, L, _dt, age) {
          const s = w.motion.speed;
          const t = age * s;
          const { cols, rows } = w;
          // the lattice centred on the name
          ox = mod(Math.round(w.center.x / w.cw) - 2, 4);
          oy = mod(Math.round(w.center.y / w.ch) - 2, 4);
          for (let r = 0; r < rows; r++) {
            const lr = mod(r - oy, 4);
            const ty = Math.floor((r - oy) / 4);
            for (let c = 0; c < cols; c++) {
              const i = r * cols + c;
              const k = room(w, i, 9, 40);
              if (k < 0.03) continue;
              const lc = mod(c - ox, 4);
              const tx = Math.floor((c - ox) / 4);
              // the light behind each pane drifts
              const n = noise(tx * 0.33 + t * 0.06, ty * 0.5 - t * 0.025, seed);
              let glow = smooth(0.56, 0.74, n);
              let spark = 0;
              for (const l of lit) {
                const dx = Math.abs(tx - l.tx);
                const dy = Math.abs(ty - l.ty);
                if (!(dx === 0 || dy === 0 || dx === dy) || Math.max(dx, dy) > 3) continue;
                const when = age - l.at - Math.max(dx, dy) * 0.13;
                if (when < 0) continue;
                const v = smooth(0, 0.12, when) * (1 - smooth(1.4, 3.4, when));
                glow = Math.max(glow, v);
                if (when < 1.2) spark = Math.max(spark, v);
              }
              if (lr === 0 || lc === 0) {
                const g = lr === 0 && lc === 0 ? K("╋") : lr === 0 ? K("━") : K("┃");
                put(w, L, c, r, g, (0.26 + 0.24 * glow) * k, 0);
                continue;
              }
              const checker = layout === 0 ? (tx + ty) & 1 : layout === 1 ? +(mod(ty, 3) === 1) : +(mod(tx, 4) === 0);
              const motif = KUMIKO_MOTIFS[checker ? other : main];
              const g = motif[(lr - 1) * 3 + (lc - 1)];
              if (g >= 0) put(w, L, c, r, g, (0.3 + 0.55 * glow) * k, spark > 0.3 ? 3 : glow > 0.4 ? 2 : 1);
              else if (glow > 0.15) put(w, L, c, r, K("░"), (0.1 + 0.16 * glow) * k, spark > 0.3 ? 3 : 2);
            }
          }
          sculpt(w, L, { color: (_c, r) => (r < w.center.y / w.ch - 0.5 ? 3 : 1), alpha: 1, odd: x.odd });
        },
        touch(_w, tx, ty, age) {
          const [a, b] = tileOf(Math.floor(tx / _w.cw), Math.floor(ty / _w.ch));
          lit.push({ tx: a, ty: b, at: age });
          if (lit.length > 4) lit.shift();
        },
      };
    },
  },
};

// ───────── honeycomb: cells filling with light, around the letters ─────────

// ╱ ╲ then the eight levels of honey, ▁ to █
const HONEY_GLYPHS = ["╱", "╲", "▁", "▂", "▃", "▄", "▅", "▆", "▇", "█", "·"];

const honeycomb: Piece = {
  name: "Honeycomb",
  touch: "tap to fill a few cells",
  light: { bg: "#0d0903", ink: "#6b5222", a: "#ffc04a", b: "#ff8f3a", c: "#fff3c2" },
  spec: {
    glyphs: HONEY_GLYPHS,
    create(_w, x) {
      const random = rng(x.seed);
      const seed = Math.floor(random() * 1e6);
      const taps: { x: number; y: number; at: number }[] = [];
      return {
        step(w, L, _dt, age) {
          const s = w.motion.speed;
          const t = age * s;
          const { cols, rows, cw, ch, dist } = w;
          // the lattice repeats every six columns and two rows:  ╱  ╲▁▁  over  ╲▁▁╱
          const ox = mod(Math.round(w.center.x / cw) - 2, 6);
          const oy = mod(Math.round(w.center.y / ch), 2);
          // the light comes and goes from the name
          const reach = 30 + (Math.min(w.hero.w * 0.1, 90) + 50) * (0.6 + 0.4 * Math.sin(t * 0.22));
          for (let r = 0; r < rows; r++) {
            const rr = r - oy;
            const q = mod(rr, 2);
            for (let c = 0; c < cols; c++) {
              const i = r * cols + c;
              const cc = c - ox;
              const p = mod(cc, 6);
              const block = Math.floor(cc / 6);
              // which hexagon this cell belongs to, and what it is of it
              const right = p >= 4;
              const top = right ? rr - (q === 1 ? 0 : 1) : rr - q;
              const hx = block * 2 + (right ? 1 : 0);
              const centreC = ox + block * 6 + (right ? 5 : 2);
              const centreR = oy + top;
              const inner = right ? (q === 1 ? "fill" : "floor") : p === 1 || p === 2 ? (q === 0 ? "fill" : "floor") : "wall";
              // the hexagon's own distance to the name: the nearer of its two middle cells
              const mc = clamp(centreC, 0, cols - 1);
              const m0 = clamp(centreR, 0, rows - 1) * cols;
              const m1 = clamp(centreR + 1, 0, rows - 1) * cols;
              const hd = Math.min(dist[m0 + mc], dist[m0 + Math.max(0, mc - 1)], dist[m1 + mc], dist[m1 + Math.max(0, mc - 1)]);
              const k = room(w, i, 3, 12);
              if (k < 0.03 || hd < 5) continue;
              const hh = hash2(hx, top, seed);
              // only some cells take honey, the nearer the name the fuller
              let fill = hh > 0.38 ? (1 - smooth(reach * 0.4, reach, hd + hh * 40)) * (0.45 + 0.55 * hh) : 0;
              if (fill > 0) fill = clamp(fill + 0.05 * Math.sin(t * 0.9 + hh * 40));
              let spark = 0;
              const hcx = centreC * cw;
              const hcy = (centreR + 1) * ch;
              for (const tap of taps) {
                const ring = Math.round(Math.hypot(hcx - tap.x, hcy - tap.y) / 28);
                if (ring > 2) continue;
                const when = age - tap.at - ring * 0.12;
                if (when < 0) continue;
                const v = smooth(0, 0.25, when) * (1 - smooth(1.6, 3.6, when));
                fill = Math.max(fill, v * (1 - ring * 0.12));
                if (when < 1.4) spark = Math.max(spark, v);
              }
              const far = smooth(w.hero.w * 0.5, w.hero.w * 0.2, hd);
              if (inner === "wall") {
                const g = (q === 0) === (p === 0) ? 0 : 1;
                put(w, L, c, r, G(g), (0.2 + 0.14 * far + 0.3 * fill) * k, fill > 0.35 ? 1 : 0);
                continue;
              }
              // honey rises in the lower row first, then the upper
              const level = Math.round(fill * 16);
              if (inner === "floor") {
                const lv = Math.max(1, Math.min(8, level));
                put(w, L, c, r, G(1 + lv), lv === 1 ? (0.2 + 0.14 * far + 0.3 * fill) * k : (0.22 + 0.4 * fill) * k, lv === 1 ? (fill > 0.35 ? 1 : 0) : spark > 0.3 ? 3 : 1);
              } else if (level > 8) {
                put(w, L, c, r, G(level - 7), (0.22 + 0.4 * fill) * k, spark > 0.3 || level >= 15 ? 3 : 2);
              } else if (fill > 0.2 && hh > 0.7 && p === (right ? 4 : 1)) {
                put(w, L, c, r, G(10), 0.3 * fill * k, 2);
              }
            }
          }
          sculpt(w, L, { color: (c, r) => (Math.sin(c * 0.09 - r * 0.3 + t * 0.6) > 0.3 ? 3 : 1), alpha: 1, odd: x.odd });
        },
        touch(_w, tx, ty, age) {
          taps.push({ x: tx, y: ty, at: age });
          if (taps.length > 5) taps.shift();
        },
      };
    },
  },
};

// ───────── tartan: a woven sett, slowly sliding ─────────

interface Sett {
  slot: Uint8Array;
  weight: Float32Array;
  period: number;
}

/** A symmetric sett: stripes of colour and width, mirrored, as a lookup per pixel. */
function makeSett(random: () => number): Sett {
  // ground and colour in turn; the last colour is a fine bright line, the overcheck
  const stripes: { slot: number; px: number }[] = [];
  const n = 5 + 2 * Math.floor(random() * 2);
  let colour = random() < 0.5 ? 1 : 2;
  for (let k = 0; k < n; k++) {
    if (k % 2 === 0) stripes.push({ slot: 0, px: (random() < 0.5 ? 10 : 26) + Math.floor(random() * 26) });
    else if (k === n - 2) stripes.push({ slot: 3, px: 3 + Math.floor(random() * 3) });
    else {
      stripes.push({ slot: colour, px: 10 + Math.floor(random() * 24) });
      colour = random() < 0.7 ? 3 - colour : colour;
    }
  }
  const mirrored = [...stripes, ...stripes.slice(1, -1).reverse()];
  const period = mirrored.reduce((sum, s) => sum + s.px, 0);
  const slot = new Uint8Array(period);
  const weight = new Float32Array(period);
  let at = 0;
  for (const s of mirrored) {
    for (let p = 0; p < s.px; p++) {
      slot[at + p] = s.slot;
      weight[at + p] = s.slot === 0 ? 0.13 : s.slot === 3 ? 0.62 : 0.42;
    }
    at += s.px;
  }
  return { slot, weight, period };
}

const tartan: Piece = {
  name: "Tartan",
  touch: "tap to weave a new sett",
  light: { bg: "#08070a", ink: "#4f4a58", a: "#ff6a5c", b: "#5fbf86", c: "#f6d77c" },
  spec: {
    // ╱ · ╳
    glyphs: ["╱", "·", "╳"],
    create(_w, x) {
      const random = rng(x.seed);
      let old = makeSett(random);
      let sett = old;
      let change = { x: 0, y: 0, at: -10 };
      return {
        step(w, L, _dt, age) {
          const s = w.motion.speed;
          const t = age * s;
          const { cols, rows, cw, ch } = w;
          const offX = t * 5;
          const offY = t * 3.2;
          const since = age - change.at;
          const front = since * 520;
          if (front > reachFrom(w, change.x, change.y) + 20) old = sett;
          for (let r = 0; r < rows; r++) {
            const y = (r + 0.5) * ch;
            for (let c = 0; c < cols; c++) {
              const i = r * cols + c;
              const k = room(w, i, 5, 28);
              if (k < 0.03) continue;
              const xx = (c + 0.5) * cw;
              let use = sett;
              if (old !== sett) {
                const d = Math.hypot(xx - change.x, y - change.y);
                if (Math.abs(d - front) < 10) {
                  put(w, L, c, r, G(2), 0.8 * k, 3);
                  continue;
                }
                if (d > front) use = old;
              }
              const wx = Math.floor(mod(xx - offX, use.period));
              const wy = Math.floor(mod(y - offY, use.period));
              // a 2/2 twill: the warp shows on two cells of every four along a diagonal, the weft on the others
              const warp = mod(c + r, 4) < 2;
              const at = warp ? wx : wy;
              const slot = use.slot[at];
              const other = use.slot[warp ? wy : wx];
              let a = use.weight[at];
              // where two stripes cross, the cloth is fuller
              if (slot !== 0 && other !== 0) a += 0.12;
              if (slot === 0) {
                if (w.hash[i] < 0.55) put(w, L, c, r, G(1), a * k, 0);
              } else put(w, L, c, r, G(0), a * k, slot);
            }
          }
          sculpt(w, L, { color: 3, alpha: 1, odd: x.odd });
        },
        touch(_w, tx, ty, age) {
          old = sett;
          sett = makeSett(rng(Math.floor(tx * 131 + ty * 7 + age * 1000)));
          change = { x: tx, y: ty, at: age };
        },
      };
    },
  },
};

// ───────── pulse: a heartbeat, sweeping across ─────────

/** One beat of an ECG, `u` seconds from its R peak, upwards positive. */
function beat(u: number): number {
  if (u < -0.32 || u > 0.48) return 0;
  return (
    0.12 * Math.exp(-(((u + 0.2) / 0.04) ** 2)) -
    0.14 * Math.exp(-(((u + 0.034) / 0.012) ** 2)) +
    Math.exp(-((u / 0.013) ** 2)) -
    0.3 * Math.exp(-(((u - 0.03) / 0.013) ** 2)) +
    0.26 * Math.exp(-(((u - 0.26) / 0.06) ** 2))
  );
}

const pulse: Piece = {
  name: "Heartbeat",
  touch: "tap for an extra beat",
  light: { bg: "#030a07", ink: "#2f5c43", a: "#5dffa0", b: "#c2ffdc", c: "#ff5d6e" },
  spec: {
    // ─ ╱ ╲ │ ● • · +
    glyphs: ["─", "╱", "╲", "│", "●", "•", "·", "+"],
    create(_w, x) {
      const random = rng(x.seed);
      const period = 0.86 + random() * 0.16;
      const offset = random() * period;
      const extra: number[] = [];
      const ys = new Float32Array(9);
      /** The trace at time τ: regular beats, a little uneven, and any extra ones. */
      const trace = (tau: number) => {
        const n = Math.round((tau - offset) / period);
        let v = 0;
        for (let k = n - 1; k <= n + 1; k++) {
          const at = offset + k * period + (hash2(k, 3, x.seed) - 0.5) * 0.06;
          v += beat(tau - at);
        }
        for (const e of extra) v += beat(tau - e);
        return v;
      };
      /** How strongly the name is beating at time τ. */
      const throb = (tau: number) => {
        const n = Math.floor((tau - offset) / period);
        let v = 0;
        for (let k = n - 1; k <= n; k++) {
          const u = tau - (offset + k * period + (hash2(k, 3, x.seed) - 0.5) * 0.06);
          if (u >= 0) v = Math.max(v, Math.exp(-u / 0.2));
        }
        for (const e of extra) if (tau >= e) v = Math.max(v, Math.exp(-(tau - e) / 0.2));
        return v;
      };
      const lastBeat = (tau: number) => {
        const n = Math.floor((tau - offset) / period);
        let at = offset + n * period;
        for (const e of extra) if (e <= tau && e > at) at = e;
        return at;
      };
      return {
        step(w, L, _dt, age) {
          const s = w.motion.speed;
          const t = age * (0.7 + 0.3 * s);
          const { cols, rows, cw, ch, box } = w;
          const W = w.hero.w;
          const speedPx = 150;
          const sweep = W / speedPx;
          const cursor = mod(t * speedPx, W);
          // the trace runs where there's room: under the name, over it, or through it
          const above = box.r0 * ch - w.hero.y;
          const below = w.hero.y + w.hero.h - (box.r1 + 1) * ch;
          const through = Math.max(above, below) < 46;
          const base = through ? w.center.y + ch * 0.5 : below >= above ? (box.r1 + 1) * ch + below * 0.62 : box.r0 * ch - above * 0.22;
          const amp = through ? ch * 3 : clamp(Math.max(above, below) * 0.55, 22, 64);
          // the paper: a faint grid
          for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
              if (mod(r, 2) || mod(c, 5)) continue;
              const i = r * cols + c;
              const k = room(w, i, 4, 20);
              put(w, L, c, r, G(mod(c, 25) || mod(r, 6) ? 6 : 7), 0.14 * k, 0);
            }
          }
          // around the name, a glow on every beat
          const since = t - lastBeat(t);
          const ringAt = 8 + since * 110;
          if (since < 0.8) {
            for (let i = 0; i < w.dist.length; i++) {
              const d = w.dist[i];
              if (d < 6 || Math.abs(d - ringAt) > 7) continue;
              if (w.hash[i] > 0.4) continue;
              put(w, L, i % cols, Math.floor(i / cols), G(6), (1 - since / 0.8) * 0.7 * (1 - w.quiet[i]), 3);
            }
          }
          for (let c = 0; c < cols; c++) {
            const x0 = c * cw;
            const behind = mod(cursor - (x0 + cw / 2), W);
            const aged = behind / sweep / speedPx;
            if (aged > 0.86) continue; // the gap just ahead of the cursor
            const tauC = t - behind / speedPx;
            let lo = Infinity;
            let hi = -Infinity;
            for (let j = 0; j < ys.length; j++) {
              const tau = tauC + ((j / (ys.length - 1) - 0.5) * cw) / speedPx;
              const y = base - trace(tau) * amp;
              ys[j] = y;
              if (y < lo) lo = y;
              if (y > hi) hi = y;
            }
            const rLo = Math.floor(lo / ch);
            const rHi = Math.floor(hi / ch);
            const fade = 1 - aged * 0.9;
            const head = behind < cw * 1.5;
            for (let r = rLo; r <= rHi; r++) {
              if (r < 0 || r >= rows) continue;
              const i = r * cols + c;
              const k = through ? room(w, i, 6, 18) : 1 - w.quiet[i];
              let g = 3;
              if (rLo === rHi) {
                const slope = (ys[ys.length - 1] - ys[0]) / ch;
                g = slope < -0.3 ? 1 : slope > 0.3 ? 2 : 0;
              }
              put(w, L, c, r, G(head ? 4 : g), (head ? 1 : 0.3 + 0.62 * fade) * k, head ? 3 : 1);
            }
          }
          const beatNow = throb(t);
          sculpt(w, L, {
            color: (c, r) => {
              // the beat spreads from the middle of the name
              const v = throb(t - Math.abs((c + 0.5) * cw - w.center.x) / 900 - Math.abs((r + 0.5) * ch - w.center.y) / 900);
              return v > 0.55 ? 3 : v > 0.2 || beatNow > 0.9 ? 1 : 2;
            },
            alpha: 1,
            odd: x.odd,
          });
        },
        touch(w, _tx, _ty, age) {
          extra.push(age * (0.7 + 0.3 * w.motion.speed) + 0.02);
          if (extra.length > 6) extra.shift();
        },
      };
    },
  },
};

// ───────── maze: grown around the name, and solved by a small light ─────────

// arms of a wall junction: up 1, right 2, down 4, left 8
const BOX = [" ", "╵", "╶", "╰", "╷", "│", "╭", "├", "╴", "╯", "─", "┴", "╮", "┤", "┬", "┼"];
const MAZE_GLYPHS = [...BOX.slice(1), "●", "•", "·", "∙"];
const M_HEAD = G(15);
const M_GLOW = G(16);
const M_TRAIL = G(17);
const M_DUST = G(18);

const maze: Piece = {
  name: "Labyrinth",
  touch: "tap to start somewhere else",
  light: { bg: "#05070f", ink: "#3e4b74", a: "#8ea6ff", b: "#cdd8ff", c: "#ffd36c" },
  spec: {
    glyphs: MAZE_GLYPHS,
    create(_w, x) {
      const random = rng(x.seed);
      let version = -1;
      let nx = 0;
      let ny = 0;
      let ox = 0;
      let oy = 0;
      let blocked = new Uint8Array(0);
      let east = new Uint8Array(0);
      let south = new Uint8Array(0);
      let reveal = new Float32Array(0);
      let comp = new Int32Array(0);
      // per cell: the wall's glyph (or -1), when it appears, and whether it borders the name
      let wallG = new Int16Array(0);
      let wallT = new Float32Array(0);
      let wallB = new Uint8Array(0);
      let path: number[] = [];
      let started = 2.8;
      let arrived = -10;
      let goalPx = { x: 0, y: 0 };

      const open = (i: number, j: number) => i >= 0 && j >= 0 && i < nx && j < ny && !blocked[j * nx + i];
      const linked = (a: number, b: number) => {
        // whether two neighbouring nodes have a passage between them
        const [i, j, i2, j2] = [a % nx, Math.floor(a / nx), b % nx, Math.floor(b / nx)];
        if (j === j2) return east[j * nx + Math.min(i, i2)] === 1;
        return south[Math.min(j, j2) * nx + i] === 1;
      };
      const neighbours = (n: number) => {
        const i = n % nx;
        const j = Math.floor(n / nx);
        const out: number[] = [];
        if (i > 0) out.push(n - 1);
        if (i < nx - 1) out.push(n + 1);
        if (j > 0) out.push(n - nx);
        if (j < ny - 1) out.push(n + nx);
        return out;
      };
      const cellOf = (n: number) => ({ c: ox + (n % nx) * 4 + 2, r: oy + Math.floor(n / nx) * 2 + 1 });

      const build = (w: World) => {
        const { cols, rows, dist } = w;
        nx = Math.max(1, Math.floor((cols - 1) / 4));
        ny = Math.max(1, Math.floor((rows - 1) / 2));
        ox = Math.floor((cols - (nx * 4 + 1)) / 2);
        oy = Math.floor((rows - (ny * 2 + 1)) / 2);
        const N = nx * ny;
        blocked = new Uint8Array(N);
        east = new Uint8Array(N);
        south = new Uint8Array(N);
        reveal = new Float32Array(N).fill(2);
        comp = new Int32Array(N).fill(-1);
        for (let n = 0; n < N; n++) {
          const { c, r } = cellOf(n);
          let near = Infinity;
          for (let dr = -1; dr <= 1; dr++) {
            for (let dc = -2; dc <= 2; dc++) {
              const cc = c + dc;
              const rr = r + dr;
              if (cc >= 0 && rr >= 0 && cc < cols && rr < rows) near = Math.min(near, dist[rr * cols + cc]);
            }
          }
          if (near < 5) blocked[n] = 1;
        }
        // a randomised depth-first walk from every part the name leaves apart, the same walk for the same seed
        const walk = rng(x.seed);
        let count = 0;
        for (let n0 = 0; n0 < N; n0++) {
          if (blocked[n0] || comp[n0] >= 0) continue;
          const order: number[] = [];
          const stack = [n0];
          comp[n0] = count;
          order.push(n0);
          while (stack.length) {
            const n = stack[stack.length - 1];
            const next = neighbours(n).filter((m) => !blocked[m] && comp[m] < 0);
            if (!next.length) {
              stack.pop();
              continue;
            }
            const m = next[Math.floor(walk() * next.length)];
            comp[m] = count;
            if (m === n + 1) east[n] = 1;
            else if (m === n - 1) east[m] = 1;
            else if (m === n + nx) south[n] = 1;
            else south[m] = 1;
            order.push(m);
            stack.push(m);
          }
          order.forEach((m, k) => (reveal[m] = k / Math.max(1, order.length)));
          count++;
        }
        // the walls, as glyphs, from what they join
        const n = cols * rows;
        wallG = new Int16Array(n).fill(-1);
        wallT = new Float32Array(n).fill(2);
        wallB = new Uint8Array(n);
        const wallBetween = (i: number, j: number, i2: number, j2: number) => {
          const a = open(i, j);
          const b = open(i2, j2);
          if (!a && !b) return null;
          if (a && b && linked(j * nx + i, j2 * nx + i2)) return null;
          const t = Math.min(a ? reveal[j * nx + i] : 2, b ? reveal[j2 * nx + i2] : 2);
          return { t, border: (a && !b && i2 >= 0 && j2 >= 0 && i2 < nx && j2 < ny) || (b && !a && i >= 0 && j >= 0 && i < nx && j < ny) };
        };
        const set = (c: number, r: number, g: number, t: number, border: boolean) => {
          if (c < 0 || r < 0 || c >= cols || r >= rows) return;
          const i = r * cols + c;
          wallG[i] = G(g);
          wallT[i] = t;
          wallB[i] = border ? 1 : 0;
        };
        const hWall = (i: number, j: number) => wallBetween(i, j - 1, i, j); // above node (i, j)
        const vWall = (i: number, j: number) => wallBetween(i - 1, j, i, j); // left of node (i, j)
        for (let j = 0; j <= ny; j++) {
          for (let i = 0; i <= nx; i++) {
            const pc = ox + i * 4;
            const pr = oy + j * 2;
            const h = i < nx ? hWall(i, j) : null;
            if (h) for (let d = 1; d <= 3; d++) set(pc + d, pr, 9, h.t, h.border);
            const v = j < ny ? vWall(i, j) : null;
            if (v) set(pc, pr + 1, 4, v.t, v.border);
            // the post where they meet
            const up = j > 0 ? vWall(i, j - 1) : null;
            const left = i > 0 ? hWall(i - 1, j) : null;
            const arms = (up ? 1 : 0) | (h ? 2 : 0) | (v ? 4 : 0) | (left ? 8 : 0);
            if (arms) {
              const parts = [up, h, v, left].filter((p) => p !== null);
              set(pc, pr, arms - 1, Math.min(...parts.map((p) => p.t)), parts.some((p) => p.border));
            }
          }
        }
      };

      /** The way from a node to the name (or as far as it goes), through the passages. */
      const solve = (from: number, w: World) => {
        const N = nx * ny;
        const prev = new Int32Array(N).fill(-2);
        const queue = [from];
        prev[from] = -1;
        let goal = from;
        let goalScore = Infinity;
        let far = from;
        for (let q = 0; q < queue.length; q++) {
          const n = queue[q];
          far = n;
          const touchesName = neighbours(n).some((m) => blocked[m]);
          if (touchesName && w.hasName) {
            const { c, r } = cellOf(n);
            const score = Math.hypot(c * w.cw - w.center.x, r * w.ch - w.center.y);
            if (score < goalScore) {
              goalScore = score;
              goal = n;
            }
          }
          for (const m of neighbours(n)) {
            if (blocked[m] || prev[m] !== -2 || !linked(n, m)) continue;
            prev[m] = n;
            queue.push(m);
          }
        }
        if (goalScore === Infinity) goal = far;
        const out: number[] = [];
        for (let n = goal; n !== -1; n = prev[n]) out.push(n);
        return out.reverse();
      };
      const begin = (w: World, from: number, age: number) => {
        path = solve(from, w);
        started = age;
        arrived = -10;
      };
      const farthest = (w: World) => {
        // a far corner of the biggest part: start there, so the walk is a real one
        const N = nx * ny;
        const size = new Map<number, number>();
        for (let n = 0; n < N; n++) if (comp[n] >= 0) size.set(comp[n], (size.get(comp[n]) ?? 0) + 1);
        let biggest = -1;
        let most = 0;
        for (const [k, v] of size) if (v > most) [biggest, most] = [k, v];
        const nodes = [...Array(N).keys()].filter((n) => comp[n] === biggest);
        if (!nodes.length) return -1;
        const goal = solve(nodes[0], w).at(-1) ?? nodes[0];
        // the node furthest in a straight line from the goal
        const g = cellOf(goal);
        let best = nodes[0];
        let bestD = -1;
        for (const n of nodes) {
          const { c, r } = cellOf(n);
          const d = Math.hypot((c - g.c) * w.cw, (r - g.r) * w.ch) * (0.7 + 0.3 * random());
          if (d > bestD) [best, bestD] = [n, d];
        }
        return best;
      };

      return {
        step(w, L, _dt, age) {
          const s = w.motion.speed;
          if (version !== w.version) {
            version = w.version;
            build(w);
            const from = farthest(w);
            path = from >= 0 ? solve(from, w) : [];
            // the first time, once the maze has grown; after a change, at once
            started = Math.max(age + 0.3, 2.8 / s);
            arrived = -10;
          }
          const { cols, cw, ch } = w;
          const grown = (age * s) / 2.6;
          // where the light is
          const along = Math.max(0, (age - started) * 5.5 * s);
          let head = { x: -1e4, y: -1e4 };
          if (path.length && age >= started) {
            const k = Math.min(path.length - 1, Math.floor(along));
            const f = Math.min(1, along - k);
            const a = cellOf(path[k]);
            const b = cellOf(path[Math.min(path.length - 1, k + 1)]);
            head = { x: (a.c + (b.c - a.c) * f + 0.5) * cw, y: (a.r + (b.r - a.r) * f + 0.5) * ch };
            if (along >= path.length - 1 && arrived < 0) {
              arrived = age;
              goalPx = head;
            }
          }
          for (let i = 0; i < wallG.length; i++) {
            const g = wallG[i];
            if (g < 0 || wallT[i] > grown) continue;
            const c = i % cols;
            const r = Math.floor(i / cols);
            const k = room(w, i, 4, 12);
            if (k < 0.03) continue;
            const fresh = 1 - smooth(0, 0.25, grown - wallT[i]);
            const near = Math.hypot((c + 0.5) * cw - head.x, (r + 0.5) * ch - head.y);
            const lit = 1 - smooth(10, 56, near);
            const border = wallB[i] === 1;
            put(w, L, c, r, g, ((border ? 0.62 : 0.4) + 0.4 * lit + 0.4 * fresh) * k, fresh > 0.5 ? 3 : border ? 2 : 1);
          }
          // the trail behind the light, and the light
          if (path.length && age >= started) {
            const upto = Math.min(path.length - 1, Math.floor(along));
            for (let k = Math.max(0, upto - 14); k <= upto; k++) {
              const a = cellOf(path[k]);
              const b = cellOf(path[Math.min(path.length - 1, k + 1)]);
              const fade = 1 - (along - k) / 15;
              const steps = Math.abs(b.c - a.c) + Math.abs(b.r - a.r);
              for (let q = 0; q < Math.max(1, steps) && (k < upto || q / Math.max(1, steps) <= along - k); q++) {
                const c = a.c + Math.sign(b.c - a.c) * q;
                const r = a.r + Math.sign(b.r - a.r) * q;
                put(w, L, c, r, q === 0 ? M_DUST : M_TRAIL, 0.75 * fade, 2);
              }
            }
            const done = arrived > 0 && age - arrived > 0;
            if (!done || age - arrived < 1.5) {
              putPx(w, L, head.x, head.y, M_HEAD, 1, 3);
              putPx(w, L, head.x - cw, head.y, M_GLOW, 0.45, 3);
              putPx(w, L, head.x + cw, head.y, M_GLOW, 0.45, 3);
            }
            // a while after arriving, it starts again somewhere new
            if (done && age - arrived > 2.6) {
              const open = [...Array(nx * ny).keys()].filter((n) => !blocked[n]);
              if (open.length) begin(w, open[Math.floor(random() * open.length)], age);
            }
          }
          const gleam = arrived > 0 ? age - arrived : -1;
          sculpt(w, L, {
            color: (c, r) => {
              if (gleam < 0 || gleam > 2.4) return 1;
              const d = Math.hypot((c + 0.5) * cw - goalPx.x, (r + 0.5) * ch - goalPx.y);
              const front = gleam * 420;
              return d < front && d > front - 140 ? 3 : d < front ? 2 : 1;
            },
            alpha: 1,
            odd: x.odd,
          });
        },
        touch(w, tx, ty, age) {
          let best = -1;
          let bestD = Infinity;
          for (let n = 0; n < nx * ny; n++) {
            if (blocked[n]) continue;
            const { c, r } = cellOf(n);
            const d = Math.hypot((c + 0.5) * w.cw - tx, (r + 0.5) * w.ch - ty);
            if (d < bestD) [best, bestD] = [n, d];
          }
          if (best >= 0) begin(w, best, age);
        },
      };
    },
  },
};

// ───────── truchet: quarter arcs, flipping in waves ─────────

// the arcs are drawn in box drawing, so they join from tile to tile; a dot for a tile mid-turn
const TRUCHET_GLYPHS = ["─", "│", "╭", "╮", "╰", "╯", "·"];
// a tile is 9 × 5 cells (about square), so each edge has a middle cell for an arc to leave by
const TW = 9;
const TH = 5;
const UP = 1;
const RIGHT = 2;
const DOWN = 4;
const LEFT = 8;
const JOIN: Record<number, number> = { [UP | DOWN]: 1, [LEFT | RIGHT]: 0, [DOWN | RIGHT]: 2, [DOWN | LEFT]: 3, [UP | RIGHT]: 4, [UP | LEFT]: 5 };

/**
 * The two Truchet tiles as glyph templates (-1 for nothing), and which arc
 * each cell is on. Orientation 0 has its arcs round the top-left and
 * bottom-right corners, 1 round the other two.
 */
function truchetTiles(): { glyph: Int8Array; arc: Int8Array }[] {
  // one quarter arc round the top-left corner, as a 4-connected run of cells from the top edge to the left
  const run: [number, number][] = [];
  const rx = (TW - 1) / 2 + 0.5;
  const ry = (TH - 1) / 2 + 0.5;
  for (let k = 0; k <= 96; k++) {
    const a = (k / 96) * (Math.PI / 2);
    const c = Math.round(-0.5 + rx * Math.cos(a));
    const r = Math.round(-0.5 + ry * Math.sin(a));
    const last = run[run.length - 1];
    if (last && last[0] === c && last[1] === r) continue;
    // a diagonal step goes round by the cell nearer the curve
    if (last && last[0] !== c && last[1] !== r) {
      const [lc, lr] = last;
      const e = (x: number, y: number) => Math.abs(Math.hypot((x + 0.5) / rx, (y + 0.5) / ry) - 1);
      run.push(e(c, lr) < e(lc, r) ? [c, lr] : [lc, r]);
    }
    run.push([c, r]);
  }
  const tiles = [0, 1].map(() => ({ glyph: new Int8Array(TW * TH).fill(-1), arc: new Int8Array(TW * TH) }));
  const lay = (t: number, arc: number, flipX: boolean, flipY: boolean) => {
    run.forEach(([c, r], n) => {
      let bits = 0;
      const near = (m: number) => {
        const [oc, or] = run[m];
        return oc > c ? RIGHT : oc < c ? LEFT : or > r ? DOWN : UP;
      };
      bits |= n === 0 ? UP : near(n - 1);
      bits |= n === run.length - 1 ? LEFT : near(n + 1);
      if (flipX) bits = (bits & (UP | DOWN)) | (bits & LEFT ? RIGHT : 0) | (bits & RIGHT ? LEFT : 0);
      if (flipY) bits = (bits & (LEFT | RIGHT)) | (bits & UP ? DOWN : 0) | (bits & DOWN ? UP : 0);
      const x = flipX ? TW - 1 - c : c;
      const y = flipY ? TH - 1 - r : r;
      tiles[t].glyph[y * TW + x] = JOIN[bits] ?? -1;
      tiles[t].arc[y * TW + x] = arc;
    });
  };
  lay(0, 0, false, false);
  lay(0, 1, true, true);
  lay(1, 0, true, false);
  lay(1, 1, false, true);
  return tiles;
}

const truchet: Piece = {
  name: "Quarter turns",
  touch: "tap to flip a few tiles",
  light: { bg: "#0c0806", ink: "#5f4a40", a: "#ff8a5c", b: "#5fd2c2", c: "#fff0d4" },
  spec: {
    glyphs: TRUCHET_GLYPHS,
    create(w, x) {
      const random = rng(x.seed);
      const seed = Math.floor(random() * 1e6);
      const tiles = truchetTiles();
      const ntx = Math.ceil(w.cols / TW) + 2;
      const nty = Math.ceil(w.rows / TH) + 2;
      const base = new Uint8Array(ntx * nty);
      for (let k = 0; k < base.length; k++) base[k] = random() < 0.5 ? 1 : 0;
      const taps: { tx: number; ty: number; at: number }[] = [];
      const angle = random() * TAU;
      const dirX = Math.cos(angle);
      const dirY = Math.sin(angle);
      const patch = (tx: number, ty: number, tap: { tx: number; ty: number }) => Math.hypot(tx - tap.tx, ty - tap.ty) <= 1.5;
      // a tile's middle on the name's middle
      const ox = mod(Math.round(w.center.x / w.cw - 0.5) - (TW - 1) / 2, TW);
      const oy = mod(Math.round(w.center.y / w.ch - 0.5) - (TH - 1) / 2, TH);
      const tileAt = (c: number, r: number) => [Math.floor((c - ox) / TW) + 1, Math.floor((r - oy) / TH) + 1];
      return {
        step(w, L, _dt, age) {
          const s = w.motion.speed;
          const t = age * s;
          const { cols, rows } = w;
          for (let r = 0; r < rows; r++) {
            const ty = Math.floor((r - oy) / TH) + 1;
            const lr = mod(r - oy, TH);
            for (let c = 0; c < cols; c++) {
              const i = r * cols + c;
              const k = room(w, i, 5, 26);
              if (k < 0.03) continue;
              const tx = Math.floor((c - ox) / TW) + 1;
              const lc = mod(c - ox, TW);
              // a wave of flips crosses the screen, ragged at its front
              const p = t * 0.07 - (tx * dirX + ty * dirY * 1.6) * 0.1 - noise(tx * 0.5, ty * 0.5, seed) * 0.3;
              let o = base[ty * ntx + tx] ^ (Math.floor(p) & 1);
              let turning = mod(p, 1) < 0.05 ? 1 - mod(p, 1) / 0.05 : 0;
              for (const tap of taps) {
                if (!patch(tx, ty, tap)) continue;
                const when = age - tap.at - Math.hypot(tx - tap.tx, ty - tap.ty) * 0.09;
                if (when < 0) continue;
                o ^= 1;
                if (when < 0.5) turning = Math.max(turning, 1 - when / 0.5);
              }
              const tile = tiles[o];
              const g = tile.glyph[lr * TW + lc];
              if (turning > 0.05) {
                // mid-turn: the new arcs bright, the old ones going as dots
                if (g >= 0) put(w, L, c, r, G(g), (0.55 + 0.45 * turning) * k, 3);
                else if (tiles[o ^ 1].glyph[lr * TW + lc] >= 0) put(w, L, c, r, G(6), 0.5 * turning * k, 3);
                continue;
              }
              if (g < 0) continue;
              const tone = noise(tx * 0.3 + t * 0.03, ty * 0.45 + tile.arc[lr * TW + lc] * 0.5, seed + 1);
              put(w, L, c, r, G(g), (0.3 + 0.36 * smooth(0.25, 0.75, tone)) * k, tone > 0.5 ? 1 : 2);
            }
          }
          sculpt(w, L, { color: (c, r) => (noise(c * 0.05 + t * 0.1, r * 0.2, seed + 2) > 0.5 ? 3 : 1), alpha: 1, odd: x.odd });
        },
        touch(w, px, py, age) {
          const [tx, ty] = tileAt(Math.floor(px / w.cw), Math.floor(py / w.ch));
          taps.push({ tx, ty, at: age });
          if (taps.length > 6) {
            // the oldest patch stays flipped
            const old = taps.shift()!;
            for (let b = 0; b < nty; b++) for (let a = 0; a < ntx; a++) if (patch(a, b, old)) base[b * ntx + a] ^= 1;
          }
        },
      };
    },
  },
};

// ───────── radar: a sweep around the name, things showing up ─────────

const radar: Piece = {
  name: "Radar",
  touch: "tap to put something on the radar",
  light: { bg: "#03090a", ink: "#2b5652", a: "#4cf0c4", b: "#a6fff0", c: "#ffc95a" },
  spec: {
    // · ∙ • ◆ ◇ + ○
    glyphs: ["·", "∙", "•", "◆", "◇", "+", "○"],
    create(w, x) {
      const random = rng(x.seed);
      const blips: { x: number; y: number; vx: number; vy: number; born: number }[] = [];
      const want = Math.round(clamp(w.hero.w / 110, 3, 10) * w.motion.density);
      for (let k = 0, tries = 0; k < want && tries < 200; tries++) {
        const bx = w.hero.x + random() * w.hero.w;
        const by = w.hero.y + random() * w.hero.h;
        const c = Math.floor(bx / w.cw);
        const r = Math.floor(by / w.ch);
        if (c < 1 || r < 1 || c >= w.cols - 1 || r >= w.rows - 1 || w.dist[r * w.cols + c] < 34) continue;
        blips.push({ x: bx, y: by, vx: (random() - 0.5) * 3, vy: (random() - 0.5) * 1.5, born: -10 });
        k++;
      }
      const fixed = blips.length;
      const start = random() * TAU;
      return {
        step(w, L, dt, age) {
          const s = w.motion.speed;
          const t = age * s;
          const beam = start + t * 0.9;
          const { cols, rows, cw, ch, center } = w;
          const spacing = clamp(w.hero.w * 0.085, 44, 96);
          const R = reachFrom(w, center.x, center.y);
          // the sweep's afterglow, and the beam
          for (let r = 0; r < rows; r++) {
            const dy = (r + 0.5) * ch - center.y;
            for (let c = 0; c < cols; c++) {
              const i = r * cols + c;
              const k = room(w, i, 6, 26);
              if (k < 0.03) continue;
              const dx = (c + 0.5) * cw - center.x;
              const delta = mod(beam - Math.atan2(dy, dx), TAU);
              const trail = Math.exp(-delta * 2.4);
              if (delta < 0.07) put(w, L, c, r, G(1), 0.85 * k, 2);
              else if (w.hash[i] < trail * 0.72) put(w, L, c, r, G(trail > 0.55 && w.hash[i] < 0.2 ? 1 : 0), (0.1 + 0.55 * trail) * k, 1);
            }
          }
          // range rings, brighter just behind the beam, and their ticks
          for (let d = spacing; d < R; d += spacing) {
            const steps = Math.ceil((TAU * d) / (cw * 0.9));
            for (let n = 0; n < steps; n++) {
              const a = (n / steps) * TAU;
              const px = center.x + Math.cos(a) * d;
              const py = center.y + Math.sin(a) * d;
              const c = Math.floor(px / cw);
              const r = Math.floor(py / ch);
              if (c < 0 || r < 0 || c >= cols || r >= rows) continue;
              const i = r * cols + c;
              const k = room(w, i, 6, 26);
              const trail = Math.exp(-mod(beam - a, TAU) * 2);
              const tick = Math.abs(mod(a + Math.PI / 4, Math.PI / 2) - Math.PI / 4) < 0.5 / steps * TAU;
              put(w, L, c, r, G(tick ? 5 : 0), (0.16 + 0.4 * trail + (tick ? 0.15 : 0)) * k, tick ? 2 : 0);
            }
          }
          // contacts: lit as the beam finds them, fading till it comes round again
          for (const [n, b] of blips.entries()) {
            b.x += b.vx * dt * s;
            b.y += b.vy * dt * s;
            const delta = mod(beam - Math.atan2(b.y - center.y, b.x - center.x), TAU);
            let glow = Math.exp(-delta * 1.3);
            const since = age - b.born;
            if (since < 2.5) glow = Math.max(glow, 1 - since / 2.5);
            const c = Math.floor(b.x / cw);
            const r = Math.floor(b.y / ch);
            if (c < 0 || r < 0 || c >= cols || r >= rows) continue;
            const k = 1 - w.quiet[r * cols + c];
            const g = glow > 0.65 ? 3 : glow > 0.3 ? 4 : glow > 0.12 ? 2 : 0;
            put(w, L, c, r, G(g), (0.25 + 0.75 * glow) * k, glow > 0.65 ? 3 : 2);
            if (glow > 0.5) {
              put(w, L, c - 1, r, G(0), 0.5 * glow * k, 2);
              put(w, L, c + 1, r, G(0), 0.5 * glow * k, 2);
            }
            // a fresh one pings
            if (since < 1) {
              const pr = 8 + since * 70;
              const steps = Math.ceil((TAU * pr) / (cw * 1.1));
              for (let q = 0; q < steps; q++) {
                const a = (q / steps) * TAU;
                putPx(w, L, b.x + Math.cos(a) * pr, b.y + Math.sin(a) * pr, G(n % 2 ? 6 : 0), 0.8 * (1 - since), 3);
              }
            }
          }
          sculpt(w, L, {
            color: (c, r) => {
              const delta = mod(beam - Math.atan2((r + 0.5) * ch - center.y, (c + 0.5) * cw - center.x), TAU);
              return delta < 0.55 ? 3 : delta < 2 ? 2 : 1;
            },
            alpha: 1,
            odd: x.odd,
          });
        },
        touch(_w, tx, ty, age) {
          blips.push({ x: tx, y: ty, vx: 0, vy: 0, born: age });
          if (blips.length > fixed + 6) blips.splice(fixed, 1);
        },
      };
    },
  },
};

export const PATTERN: Record<"spiral" | "mandala" | "moire" | "kumiko" | "honeycomb" | "tartan" | "pulse" | "maze" | "truchet" | "radar", Piece> = {
  spiral,
  mandala,
  moire,
  kumiko,
  honeycomb,
  tartan,
  pulse,
  maze,
  truchet,
  radar,
};

