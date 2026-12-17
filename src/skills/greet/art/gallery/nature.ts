import { rng } from "@/terminal/lib/seed";
import { oriented, put, putPx, sculpt, spaced, tops } from "../draw";
import { clamp, G, hash2, noise, smooth, type World } from "../engine";
import type { Piece } from "./types";

/**
 * The gallery's natural world: blossom, leaves, fireflies, vines, bamboo,
 * koi, butterflies, dandelion seeds, surf and mountain ridges. Each is one
 * idea, kept clear of the name (which is always the brightest thing), and
 * each answers a tap its own way.
 */

const TAU = Math.PI * 2;

/** How much material a cell may show: none on the name, less right beside it, little under text. */
function room(w: World, i: number, near = 2.2): number {
  return smooth(w.cw * 0.4, w.cw * near, w.dist[i]) * (1 - w.quiet[i]);
}

/** The cell under a point, or -1 off the grid. */
function indexAt(w: World, x: number, y: number): number {
  const c = Math.floor(x / w.cw);
  const r = Math.floor(y / w.ch);
  return c < 0 || r < 0 || c >= w.cols || r >= w.rows ? -1 : r * w.cols + c;
}

/** Distance to the name at a point, and the way out (the distance field's gradient). One shared result, no allocation. */
const probe = { d: 1e9, gx: 0, gy: 0 };
function sense(w: World, x: number, y: number) {
  const c = Math.floor(x / w.cw);
  const r = Math.floor(y / w.ch);
  if (c < 1 || r < 1 || c >= w.cols - 1 || r >= w.rows - 1) {
    probe.d = 1e9;
    probe.gx = 0;
    probe.gy = 0;
    return probe;
  }
  const D = w.dist;
  const i = r * w.cols + c;
  const gx = (D[i + 1] - D[i - 1]) / (2 * w.cw);
  const gy = (D[i + w.cols] - D[i - w.cols]) / (2 * w.ch);
  const m = Math.hypot(gx, gy) || 1;
  probe.d = D[i];
  probe.gx = gx / m;
  probe.gy = gy / m;
  return probe;
}

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

// ───────── sakura: a blossoming branch, petals falling and gathering on the letters ─────────

const sakura: Piece = {
  name: "Hanami",
  touch: "tap for a gust of wind",
  light: { bg: "#0e080b", ink: "#6e4c5a", a: "#ffa9c2", b: "#fde4ec", c: "#ffd59c" },
  spec: {
    // 0–3 the branch, 4–5 blossoms, 6–12 petals tumbling and resting, 13 the gust
    glyphs: ["─", "╲", "│", "╱", "✿", "❀", "·", "∙", "'", "`", "˙", ".", "•", "~", "°"],
    create(w, x) {
      const random = rng(x.seed);
      const H = w.hero;
      const { cols, cw, ch } = w;
      const side = random() < 0.5 ? 1 : -1;
      const drift = side * 9;
      // the branch, reaching in from a top corner
      const limb = new Map<number, { g: number; a: number }>();
      const blossoms: { x: number; y: number; g: number; col: number; ph: number }[] = [];
      const flower = (px: number, py: number) => {
        blossoms.push({ x: px, y: py, g: G(random() < 0.55 ? 4 : 5), col: random() < 0.6 ? 1 : 2, ph: random() * TAU });
      };
      const grow = (px: number, py: number, angle: number, length: number, weight: number, depth: number) => {
        let a = angle;
        const bow = (random() - 0.5) * 0.5;
        const step = cw * 0.55;
        for (let d = 0; d < length; d += step) {
          // a gentle bow, a little kink now and then
          a += (angle + bow * Math.sin((d / length) * Math.PI) - a) * 0.12 + (random() - 0.5) * 0.16;
          px += Math.cos(a) * step;
          py += Math.sin(a) * step;
          const i = indexAt(w, px, py);
          if (i >= 0 && weight > (limb.get(i)?.a ?? 0)) limb.set(i, { g: G(oriented(a)), a: weight });
          if (depth < 2 && d > length * 0.15 && random() < 0.07) {
            const turn = (random() < 0.5 ? -1 : 1) * (0.45 + random() * 0.55);
            grow(px, py, a + turn, length * (0.25 + random() * 0.3), weight * 0.78, depth + 1);
          }
          if (depth > 0 && random() < 0.16) flower(px + (random() - 0.5) * cw * 2, py + (random() - 0.3) * ch * 1.2);
        }
        flower(px, py);
        if (random() < 0.7) flower(px + cw * (random() < 0.5 ? -1.2 : 1.2), py + ch * 0.6);
      };
      const tilt = 0.26 + random() * 0.12;
      grow(side > 0 ? H.x - 6 : H.x + H.w + 6, H.y + H.h * (0.04 + random() * 0.1), side > 0 ? tilt : Math.PI - tilt, H.w * (0.22 + random() * 0.1) + 70, 0.6, 0);
      const limbCells = Int32Array.from(limb.keys());
      const limbG = Int16Array.from(limb.values(), (v) => v.g);
      const limbA = Float32Array.from(limb.values(), (v) => v.a);

      interface Petal { x: number; y: number; vx: number; vy: number; fall: number; spin: number; rate: number; sway: number; big: boolean; col: number }
      const respawn = (p: Petal, anywhere: boolean) => {
        if (!anywhere && blossoms.length && random() < 0.45) {
          const b = blossoms[Math.floor(random() * blossoms.length)];
          p.x = b.x;
          p.y = b.y + ch * 0.5;
        } else {
          p.x = H.x - 30 + random() * (H.w + 60);
          p.y = anywhere ? H.y + random() * H.h : H.y - 8 - random() * 40;
        }
        p.vx = drift;
        p.vy = p.fall;
      };
      const petals: Petal[] = [];
      const count = Math.round(clamp(w.w / 8, 26, 140) * w.motion.density);
      for (let k = 0; k < count; k++) {
        const p: Petal = { x: 0, y: 0, vx: 0, vy: 0, fall: 13 + random() * 15, spin: random() * 4, rate: 1.5 + random() * 3, sway: random() * TAU, big: random() < 0.3, col: random() < 0.65 ? 1 : 2 };
        respawn(p, true);
        petals.push(p);
      }
      const BIG = [G(12), G(14), G(8), G(9)];
      const SMALL = [G(7), G(10), G(6), G(8)];
      const REST = (v: number) => G(v < 1 ? 11 : v < 1.8 ? 7 : v < 2.6 ? 12 : 4);
      // what has already gathered on the letters and on the ground
      const caps = new Float32Array(w.cols * w.rows);
      for (const t of tops(w)) if (t.r > 0 && random() < 0.55) caps[(t.r - 1) * cols + t.c] = random() * 2.6;
      const ground = new Float32Array(w.cols);
      for (let c = 0; c < cols; c++) ground[c] = random() < 0.4 ? random() * 2 : 0;
      let gust = { x: 0, y: 0, start: -10 };
      let cursor = 0;
      return {
        step(w, L, dt, age) {
          const s = w.motion.speed;
          const t = age * s;
          const { cols, rows } = w;
          for (let k = 0; k < limbCells.length; k++) {
            const i = limbCells[k];
            put(w, L, i % cols, (i / cols) | 0, limbG[k], limbA[k] * room(w, i, 1.6), 0);
          }
          for (const b of blossoms) {
            const i = indexAt(w, b.x, b.y);
            if (i >= 0) put(w, L, i % cols, (i / cols) | 0, b.g, (0.72 + 0.22 * Math.sin(t * 1.1 + b.ph)) * room(w, i, 1.6), b.col);
          }
          sculpt(w, L, { color: (c, r) => (Math.sin(c * 0.13 + r * 0.6 - t * 0.9) > 0.55 ? 2 : 1), alpha: 1, odd: x.odd });
          // petals resting on the tops of the letters, and on the ground
          for (let i = 0; i < caps.length - cols; i++) {
            if (caps[i] < 0.3) continue;
            if (w.cell[i + cols] < 0.45) {
              caps[i] = 0;
              continue;
            }
            caps[i] -= dt * s * 0.01;
            put(w, L, i % cols, (i / cols) | 0, REST(caps[i]), 0.88 * (1 - w.quiet[i]), w.hash[i] < 0.5 ? 1 : 2);
          }
          for (let c = 0; c < cols; c++) {
            if (ground[c] < 0.3) continue;
            const i = (rows - 1) * cols + c;
            put(w, L, c, rows - 1, REST(ground[c]), 0.62 * room(w, i, 1.2), w.hash[i] < 0.55 ? 1 : 2);
          }
          const k = 1 - Math.exp(-0.9 * dt * s);
          for (const p of petals) {
            p.vx += (drift - p.vx) * k;
            p.vy += (p.fall - p.vy) * k;
            const flutter = Math.sin(t * 1.6 + p.sway);
            p.x += (p.vx + flutter * 12) * dt * s;
            p.y += p.vy * (p.vy > 0 ? 0.6 + 0.4 * Math.abs(flutter) : 1) * dt * s;
            p.spin += p.rate * dt * s;
            if (p.x < H.x - 40) p.x += H.w + 80;
            else if (p.x > H.x + H.w + 40) p.x -= H.w + 80;
            if (p.y > H.y + H.h + 6) {
              respawn(p, false);
              continue;
            }
            const i = indexAt(w, p.x, p.y);
            if (i >= 0) {
              const r = (i / cols) | 0;
              if (p.vy > 0 && w.hasName && r > 0 && w.cell[i] >= 0.45 && w.pcell[i] > 0.4 && w.cell[i - cols] < 0.45 && random() < 0.6) {
                caps[i - cols] = Math.min(3, caps[i - cols] + 0.3 + random() * 0.3);
                respawn(p, false);
                continue;
              }
              if (r === rows - 1 && random() < 0.08) {
                ground[i % cols] = Math.min(2.8, ground[i % cols] + 0.35);
                respawn(p, false);
                continue;
              }
            }
            const f = Math.floor(p.spin) & 3;
            putPx(w, L, p.x, p.y, (p.big ? BIG : SMALL)[f], (p.big ? 0.9 : 0.62) * (i >= 0 ? 1 - w.quiet[i] : 1), p.col);
          }
          // the gust itself, for a moment
          const since = age - gust.start;
          if (since < 1.2) {
            for (let n = 0; n < 10; n++) {
              const dir = n % 2 ? 1 : -1;
              const y = gust.y + (n - 4.5) * ch * 0.7 + Math.sin(n * 1.7) * 6;
              const x0 = gust.x + dir * (since * 330 * (0.6 + 0.4 * hash2(n, 3, 7)) + 10);
              for (let j = 0; j < 3; j++) putPx(w, L, x0 - dir * j * cw, y, G(13), (1 - since / 1.2) * 0.5 * (1 - j / 3), 2);
            }
          }
        },
        touch(w, tx, ty, age) {
          gust = { x: tx, y: ty, start: age };
          for (const p of petals) {
            const dx = p.x - tx;
            const dy = p.y - ty;
            const f = Math.exp(-(dx * dx + dy * dy) / (2 * 170 * 170));
            p.vx += (dx >= 0 ? 1 : -1) * 190 * f;
            p.vy -= 60 * f;
          }
          // whatever had settled nearby lifts off (a share of the petals; the rest keep falling)
          let budget = Math.floor(petals.length * 0.35);
          const lift = (px: number, py: number) => {
            if (budget-- <= 0) return;
            const p = petals[cursor++ % petals.length];
            p.x = px;
            p.y = py;
            p.vx = (px >= tx ? 1 : -1) * (120 + random() * 160);
            p.vy = -40 - random() * 50;
          };
          const { cols, rows } = w;
          for (let i = 0; i < caps.length; i++) {
            if (caps[i] < 0.3) continue;
            const px = ((i % cols) + 0.5) * w.cw;
            if (Math.abs(px - tx) > 260) continue;
            for (let n = 0; n < Math.ceil(caps[i]); n++) lift(px, (((i / cols) | 0) + 0.5) * w.ch);
            caps[i] = 0;
          }
          for (let c = 0; c < cols; c++) {
            const px = (c + 0.5) * w.cw;
            if (ground[c] < 0.3 || Math.abs(px - tx) > 200) continue;
            for (let n = 0; n < Math.ceil(ground[c]); n++) lift(px, (rows - 0.5) * w.ch);
            ground[c] = 0;
          }
        },
      };
    },
  },
};

// ───────── leaves: autumn leaves turning on the way down, piling at the foot of the name ─────────

const leaves: Piece = {
  name: "Turning leaves",
  touch: "tap to kick the pile",
  light: { bg: "#0f0a06", ink: "#6d5438", a: "#ee8a3c", b: "#e6c15a", c: "#e5553c" },
  spec: {
    // 0–3 a leaf turning over, 4–6 small leaves and crumbs, 7 the wind
    glyphs: ["◆", "╱", "◇", "╲", "•", "∙", "·", "~"],
    create(w, x) {
      const random = rng(x.seed);
      const H = w.hero;
      const { cw, ch } = w;
      // the pile: a drift under the name, deepest in the middle
      let version = -1;
      let gr = w.rows - 1;
      let pc0 = 0;
      let pc1 = -1;
      const cap = new Float32Array(w.cols);
      const pile = new Float32Array(w.cols);
      const layout = (fill: boolean) => {
        version = w.version;
        const b = w.hasName ? w.box : { c0: Math.floor(w.cols * 0.3), c1: Math.floor(w.cols * 0.7), r0: 0, r1: Math.floor(w.rows * 0.6) };
        gr = Math.min(w.rows - 1, b.r1 + 3);
        const reach = Math.max(4, Math.round((b.c1 - b.c0) * 0.08));
        pc0 = Math.max(0, b.c0 - reach - 2);
        pc1 = Math.min(w.cols - 1, b.c1 + reach + 2);
        const deep = Math.max(1, gr - b.r1);
        for (let c = 0; c < w.cols; c++) {
          if (c < pc0 || c > pc1) {
            cap[c] = 0;
            pile[c] = 0;
            continue;
          }
          const edge = smooth(pc0 - 1, b.c0 + 2, c) * (1 - smooth(b.c1 - 2, pc1 + 1, c));
          cap[c] = Math.min(deep, (0.5 + 2.6 * edge) * (0.8 + 0.4 * noise(c * 0.3, 2, 7)));
          pile[c] = fill ? cap[c] * (0.5 + 0.3 * random()) : Math.min(pile[c], cap[c]);
        }
      };
      layout(true);
      const slump = (c: number) => {
        for (const n of [c - 1, c + 1]) {
          if (n < pc0 || n > pc1) continue;
          if (pile[c] - pile[n] > 1.1 && pile[n] < cap[n]) {
            pile[c] -= 0.2;
            pile[n] += 0.2;
          }
        }
      };
      interface Leaf { x: number; y: number; ph: number; freq: number; amp: number; fall: number; ex: number; ey: number; col: number; big: boolean }
      const drop = (f: Leaf, anywhere: boolean) => {
        f.x = H.x + random() * H.w;
        f.y = anywhere ? H.y + random() * H.h : H.y - 10 - random() * 50;
        f.ex = 0;
        f.ey = 0;
      };
      const flock: Leaf[] = [];
      const count = Math.round(clamp(w.w / 20, 12, 60) * w.motion.density);
      for (let k = 0; k < count; k++) {
        const r = random();
        const f: Leaf = { x: 0, y: 0, ph: random() * 20, freq: 1.2 + random(), amp: 18 + random() * 18, fall: 22 + random() * 18, ex: 0, ey: 0, col: r < 0.5 ? 1 : r < 0.85 ? 2 : 3, big: random() < 0.6 };
        drop(f, true);
        flock.push(f);
      }
      const BIG = [G(0), G(1), G(2), G(3)];
      const SMALL = [G(4), G(1), G(5), G(3)];
      let cursor = 0;
      let gust = { x: 0, y: 0, start: -10 };
      return {
        step(w, L, dt, age) {
          const s = w.motion.speed;
          const t = age * s;
          const { cols } = w;
          if (version !== w.version) layout(false);
          const wind = (noise(t * 0.15, 3, 9) - 0.45) * 22;
          for (let c = pc0; c <= pc1; c++) {
            const hgt = pile[c];
            if (hgt < 0.15) continue;
            const n = Math.ceil(hgt);
            for (let k = 0; k < n; k++) {
              const r = gr - k;
              if (r < 0) break;
              const i = r * cols + c;
              const top = k === n - 1;
              const h1 = hash2(c, r, 31);
              let g = top && hgt - k < 0.45 ? G(h1 < 0.5 ? 5 : 6) : h1 < 0.38 ? G(0) : h1 < 0.62 ? G(2) : h1 < 0.82 ? G(4) : G(h1 > 0.91 ? 3 : 1);
              if (top && hash2(c, Math.floor(t * 1.5), 33) < 0.08) g = G(h1 < 0.5 ? 1 : 3);
              const h2 = hash2(c, r, 37);
              put(w, L, c, r, g, (top ? 0.62 : 0.32 + 0.12 * (n - 1 - k)) * (0.75 + 0.35 * hash2(c, r, 41)) * room(w, i, 1.4), h2 < 0.45 ? 1 : h2 < 0.8 ? 2 : 3);
            }
          }
          sculpt(w, L, { color: (c, r) => { const v = Math.sin(c * 0.07 + r * 0.4 + t * 0.3); return v > 0.85 ? 3 : v > 0.15 ? 1 : 2; }, alpha: 1, odd: x.odd });
          const k = Math.exp(-1.5 * dt * s);
          for (const f of flock) {
            f.ph += f.freq * dt * s;
            const swing = Math.cos(f.ph);
            f.x += (wind + swing * f.amp + f.ex) * dt * s;
            f.y += (f.fall * (0.45 + 0.55 * Math.abs(swing)) + f.ey) * dt * s;
            f.ex *= k;
            f.ey *= k;
            if (f.y > H.y + H.h + 8 || f.x < H.x - 50 || f.x > H.x + H.w + 50) {
              drop(f, false);
              continue;
            }
            const c = Math.floor(f.x / cw);
            if (c >= pc0 && c <= pc1 && f.ey > -20 && f.y >= (gr + 1 - pile[c]) * ch) {
              pile[c] = Math.min(cap[c], pile[c] + 0.2);
              slump(c);
              drop(f, false);
              continue;
            }
            const frame = Math.floor(f.ph / (Math.PI / 2)) & 3;
            const i = indexAt(w, f.x, f.y);
            putPx(w, L, f.x, f.y, (f.big ? BIG : SMALL)[frame], (f.big ? 0.92 : 0.7) * (i >= 0 ? 1 - w.quiet[i] : 1), f.col);
          }
          const since = age - gust.start;
          if (since < 0.9) {
            for (let n = 0; n < 8; n++) {
              const a = (n / 8) * TAU + 0.3;
              const d = 14 + since * 180;
              putPx(w, L, gust.x + Math.cos(a) * d, gust.y + Math.sin(a) * d * 0.6, G(7), (1 - since / 0.9) * 0.55, 2);
            }
          }
        },
        touch(w, tx, ty, age) {
          gust = { x: tx, y: ty, start: age };
          const tc = Math.floor(tx / w.cw);
          for (let c = Math.max(pc0, tc - 7); c <= Math.min(pc1, tc + 7); c++) {
            const take = Math.min(pile[c], 1.3 * (1 - Math.abs(c - tc) / 8));
            if (take <= 0) continue;
            pile[c] -= take;
            for (let n = 0; n < Math.ceil(take * 1.6); n++) {
              const f = flock[cursor++ % flock.length];
              f.x = (c + 0.5) * w.cw;
              f.y = (gr + 0.5 - pile[c]) * w.ch;
              f.ex = (c - tc) * 22 + (random() - 0.5) * 70;
              f.ey = -(150 + random() * 170);
            }
          }
          for (const f of flock) {
            const dx = f.x - tx;
            const dy = f.y - ty;
            const d = Math.hypot(dx, dy) || 1;
            if (d > 160) continue;
            const push = 150 * (1 - d / 160);
            f.ex += (dx / d) * push;
            f.ey += (dy / d) * push - 40 * (1 - d / 160);
          }
        },
      };
    },
  },
};

// ───────── fireflies: dusk, grass, and small lights that wander and blink ─────────

const fireflies: Piece = {
  name: "Summer dusk",
  touch: "tap to call them over",
  light: { bg: "#05090a", ink: "#3b5450", a: "#d4f46a", b: "#86c7a0", c: "#fff1a8" },
  spec: {
    // 0–3 a firefly, dim to bright, 4–8 the grass, 9 a star
    glyphs: ["·", "∙", "•", "●", "│", "╱", "╲", "'", ",", "˙"],
    create(w, x) {
      const random = rng(x.seed);
      const H = w.hero;
      interface Fly { x: number; y: number; vx: number; vy: number; h: number; speed: number; ph: number; per: number; ring: number }
      const count = Math.round(clamp(w.w / 16, 14, 70) * w.motion.density);
      const flies: Fly[] = Array.from({ length: count }, (_, k) => ({
        x: H.x + random() * H.w,
        y: H.y + H.h * (0.08 + random() * 0.84),
        vx: 0,
        vy: 0,
        h: random() * TAU,
        speed: 9 + random() * 13,
        ph: random(),
        per: 2.6 + random() * 3.2,
        ring: 16 + (k % 5) * 11 + random() * 8,
      }));
      // the light they leave on the name, per cell, fading
      const light = new Float32Array(w.cols * w.rows);
      const grass = new Uint8Array(w.cols);
      for (let c = 0; c < w.cols; c++) grass[c] = random() < 0.3 ? 0 : 1 + Math.floor(noise(c * 0.15, 3, 5) * 3.4 * (0.5 + 0.5 * random()));
      let call = { x: 0, y: 0, start: -100 };
      const flash = new Float32Array(count * 3);
      return {
        step(w, L, dt, age) {
          const s = w.motion.speed;
          const t = age * s;
          const { cols, rows, ch } = w;
          // a few stars, and the grass along the bottom, swaying
          for (let i = 0; i < cols * Math.floor(rows * 0.45); i++) {
            if (w.hash[i] < 0.988) continue;
            put(w, L, i % cols, (i / cols) | 0, G(9), (0.2 + 0.14 * Math.sin(t * 0.8 + i)) * room(w, i), 0);
          }
          for (let c = 0; c < cols; c++) {
            const sway = Math.sin(t * 0.7 + c * 0.23 + w.hash[c] * 3);
            for (let k = 0; k < grass[c]; k++) {
              const r = rows - 1 - k;
              const i = r * cols + c;
              const tip = k === grass[c] - 1;
              const g = tip ? G(w.hash[i] < 0.5 ? 7 : 8) : k > 0 && Math.abs(sway) > 0.6 ? G(sway > 0 ? 5 : 6) : G(4);
              put(w, L, c, r, g, (tip ? 0.28 : 0.34) * room(w, i, 1.4), w.hash[i] < 0.3 ? 2 : 0);
            }
          }
          for (let i = 0; i < light.length; i++) if (light[i] > 0) light[i] *= Math.exp(-5 * dt);
          const calling = clamp(1 - (age - call.start - 5) / 2) * clamp((age - call.start) * 4);
          let lit = 0;
          for (const [k, f] of flies.entries()) {
            f.h += (noise(t * 0.25, k * 7.3, 21) - 0.5) * 3.4 * dt * s;
            let tx = Math.cos(f.h) * f.speed;
            let ty = Math.sin(f.h) * f.speed * 0.7;
            // stay in the picture, and off the letters
            if (f.x < H.x + 8) tx += 25;
            if (f.x > H.x + H.w - 8) tx -= 25;
            if (f.y < H.y + 8) ty += 20;
            if (f.y > H.y + H.h - 8) ty -= 20;
            const near = sense(w, f.x, f.y);
            if (near.d < ch * 1.6) {
              const push = 40 * (1 - near.d / (ch * 1.6));
              tx += near.gx * push;
              ty += near.gy * push - (near.d === 0 ? 20 : 0);
            }
            if (calling > 0) {
              const dx = call.x - f.x;
              const dy = call.y - f.y;
              const d = Math.hypot(dx, dy) || 1;
              if (d < 460) {
                // circle the place that was touched
                const a = Math.atan2(dy, dx) + (k % 2 ? 1.2 : -1.2) * smooth(f.ring * 1.4, f.ring * 0.6, d);
                const pull = calling * clamp((d - f.ring * 0.5) / 30, -1, 1) * 120;
                tx = tx * (1 - calling) + Math.cos(a) * pull;
                ty = ty * (1 - calling) + Math.sin(a) * pull;
              }
            }
            const ease = clamp((2.2 + 2.5 * calling) * dt * s);
            f.vx += (tx - f.vx) * ease;
            f.vy += (ty - f.vy) * ease;
            f.x += f.vx * dt * s;
            f.y += f.vy * dt * s;
            f.ph += (dt * s) / f.per;
            if (f.ph >= 1) f.ph -= Math.floor(f.ph);
            const glow = f.ph < 0.2 ? Math.sin((f.ph / 0.2) * Math.PI) : 0;
            const i = indexAt(w, f.x, f.y);
            if (i < 0) continue;
            const c = i % cols;
            const r = (i / cols) | 0;
            const q = 1 - w.quiet[i];
            if (glow > 0.3) {
              flash[lit++] = c;
              flash[lit++] = r;
              flash[lit++] = glow;
            }
            put(w, L, c, r, G(glow > 0.6 ? 3 : glow > 0.3 ? 2 : glow > 0.05 ? 1 : 0), (0.22 + 0.78 * glow) * q, glow > 0.6 ? 3 : glow > 0.05 ? 1 : 0);
            if (glow > 0.3) {
              const a = 0.32 * glow * q;
              put(w, L, c - 1, r, G(0), a, 1);
              put(w, L, c + 1, r, G(0), a, 1);
              put(w, L, c, r - 1, G(9), a * 0.8, 1);
            }
          }
          // the light falls on the letters nearby
          for (let n = 0; n < lit; n += 3) {
            const c = flash[n];
            const r = flash[n + 1];
            const g = flash[n + 2];
            for (let dr = -2; dr <= 2; dr++) {
              for (let dc = -5; dc <= 5; dc++) {
                const cc = c + dc;
                const rr = r + dr;
                if (cc < 0 || rr < 0 || cc >= cols || rr >= rows) continue;
                const v = g * (1 - (dc * dc) / 30 - (dr * dr) / 6);
                const i = rr * cols + cc;
                if (v > light[i]) light[i] = v;
              }
            }
          }
          sculpt(w, L, { color: (_c, _r, i) => (light[i] > 0.45 ? 3 : light[i] > 0.12 ? 1 : 2), alpha: 1, odd: x.odd });
        },
        touch(_w, tx, ty, age) {
          call = { x: tx, y: ty, start: age };
          // and they answer together, a wave of light from where it was touched
          for (const f of flies) {
            const d = Math.hypot(f.x - tx, f.y - ty);
            f.ph = 1 - clamp(d / (420 * f.per), 0, 0.85);
            f.h = Math.atan2(ty - f.y, tx - f.x);
          }
        },
      };
    },
  },
};

// ───────── vines: growing along the letters' edges, leaves unfolding, buds opening ─────────

const vines: Piece = {
  name: "Overgrown",
  touch: "tap to coax a tendril out",
  light: { bg: "#060b07", ink: "#3d5a45", a: "#7fcf8a", b: "#f3eedb", c: "#ffcd62" },
  spec: {
    // 0–3 the vine, 4–5 leaves, 6–8 a bud opening, 9 a growing tip, 10 a speck, 11 a sparkle, 12–15 the vine turning a corner
    glyphs: ["─", "╲", "│", "╱", "◆", "◇", "°", "✿", "❀", "•", "·", "✦", "╭", "╮", "╰", "╯"],
    create(w, x) {
      const random = rng(x.seed);
      const STEP = 0.07;
      let version = -1;
      // per cell: when the vine reaches it, and which way it runs
      let born = new Float32Array(w.cols * w.rows).fill(Infinity);
      const dirG = new Int16Array(w.cols * w.rows);
      let cells: number[] = [];
      interface Extra { i: number; leaf: boolean; at: number; open: number; flash: number }
      let extras: Extra[] = [];
      const layout = (base: number, age: number) => {
        version = w.version;
        const { cols, rows, cell, box } = w;
        const old = born;
        born = new Float32Array(cols * rows).fill(Infinity);
        cells = [];
        extras = [];
        if (!w.hasName) return;
        const N = cols * rows;
        // any cell the name's dots touch is the name's
        const isName = (i: number) => cell[i] > 0.06;
        // the open air around the name: reachable from outside without crossing a letter, so counters stay clear
        const c0 = Math.max(2, box.c0 - 2);
        const c1 = Math.min(cols - 3, box.c1 + 2);
        const r0 = Math.max(2, box.r0 - 2);
        const r1 = Math.min(rows - 3, box.r1 + 2);
        const air = new Uint8Array(N);
        const queue = new Int32Array(N);
        let head = 0;
        let tail = 0;
        const reach = (j: number) => {
          if (!air[j] && !isName(j)) {
            air[j] = 1;
            queue[tail++] = j;
          }
        };
        for (let c = c0; c <= c1; c++) {
          reach(r0 * cols + c);
          reach(r1 * cols + c);
        }
        for (let r = r0; r <= r1; r++) {
          reach(r * cols + c0);
          reach(r * cols + c1);
        }
        while (head < tail) {
          const i = queue[head++];
          const c = i % cols;
          const r = (i / cols) | 0;
          if (c > c0) reach(i - 1);
          if (c < c1) reach(i + 1);
          if (r > r0) reach(i - cols);
          if (r < r1) reach(i + cols);
        }
        // the vine runs along the letters' outer edges, never down a slot too narrow for it
        const ring = new Uint8Array(N);
        const edge: number[] = [];
        for (let r = r0; r <= r1; r++) {
          for (let c = c0; c <= c1; c++) {
            const i = r * cols + c;
            if (!air[i]) continue;
            const left = isName(i - 1) || isName(i - 2);
            const right = isName(i + 1) || isName(i + 2);
            const up = isName(i - cols);
            const down = isName(i + cols);
            if (!(isName(i - 1) || isName(i + 1) || up || down)) continue;
            if ((left && right) || (up && down)) continue;
            ring[i] = 1;
            edge.push(i);
          }
        }
        // it grows from where the strokes meet the ground, both ways round
        const depth = new Int32Array(N).fill(-1);
        const rootOf = new Int32Array(N);
        const delay: number[] = [];
        const span: number[] = [];
        head = 0;
        tail = 0;
        const root = (i: number) => {
          depth[i] = 0;
          rootOf[i] = delay.length;
          dirG[i] = G(2);
          delay.push(base + 0.2 + random() * 1.4);
          span.push(12 + random() * 22);
          queue[tail++] = i;
        };
        const flood = () => {
          while (head < tail) {
            const i = queue[head++];
            const c = i % cols;
            const r = (i / cols) | 0;
            for (let dr = -1; dr <= 1; dr++) {
              for (let dc = -1; dc <= 1; dc++) {
                const j = (r + dr) * cols + c + dc;
                if ((!dr && !dc) || !ring[j] || depth[j] >= 0) continue;
                depth[j] = depth[i] + 1;
                rootOf[j] = rootOf[i];
                dirG[j] = G(oriented(Math.atan2(dr * w.ch, dc * w.cw)));
                queue[tail++] = j;
              }
            }
          }
        };
        let last = -100;
        for (const i of edge) {
          if (!isName(i - cols)) continue;
          // the foot of each stroke, and every so often along a long one
          const c = i % cols;
          if ((!(ring[i - 1] && isName(i - 1 - cols)) || c - last > 9 + hash2(c, 5, 47) * 8) && random() < 0.85) {
            root(i);
            last = c;
          }
        }
        flood();
        for (let k = edge.length - 1; k >= 0; k--) {
          if (depth[edge[k]] >= 0) continue;
          root(edge[k]);
          flood();
        }
        // a few of them come up from the ground
        let stems = 0;
        let lastStem = -100;
        for (const i of edge) {
          if (depth[i] !== 0) continue;
          const sc = i % cols;
          const sr = (i / cols) | 0;
          if (sr < box.r1 || rows - 1 - sr > 8 || sc - lastStem < 12 || stems >= 4 || random() > 0.4) continue;
          stems++;
          lastStem = sc;
          const k = rootOf[i];
          for (let r = rows - 1; r > sr; r--) {
            const j = r * cols + sc;
            const at = delay[k] + (rows - 1 - r) * STEP;
            born[j] = old[j] <= age ? Math.min(old[j], at) : at;
            dirG[j] = G(2);
            cells.push(j);
          }
          delay[k] += (rows - 1 - sr) * STEP;
        }
        // the vine's own shape: straight where it runs along an edge, curving round corners
        for (const i of edge) {
          const l = ring[i - 1];
          const r = ring[i + 1];
          const u = ring[i - cols];
          const d = ring[i + cols];
          if ((l && r) || ((l || r) && !u && !d)) dirG[i] = G(0);
          else if ((u && d) || ((u || d) && !l && !r)) dirG[i] = G(2);
          else if (l + r + u + d === 2) dirG[i] = G(r && d ? 12 : l && d ? 13 : r && u ? 14 : l && u ? 15 : dirG[i] - G(0));
        }
        for (const i of edge) {
          const k = rootOf[i];
          if (depth[i] < 0 || depth[i] > span[k]) continue;
          const at = delay[k] + depth[i] * STEP;
          born[i] = old[i] <= age ? Math.min(old[i], at) : at;
          cells.push(i);
          const h = hash2(i % cols, (i / cols) | 0, 41);
          if (h > 0.24 || depth[i] === 0) continue;
          // a leaf or a bud, on the side away from the letter
          let out = -1;
          let far = -1;
          for (const j of [i - 1, i + 1, i - cols, i + cols]) {
            if (ring[j] || isName(j)) continue;
            if (w.dist[j] > far) {
              far = w.dist[j];
              out = j;
            }
          }
          if (out < 0) continue;
          const leaf = h < 0.16;
          extras.push({ i: out, leaf, at: born[i] + (leaf ? 0.5 : 1), open: born[i] + 3 + hash2(i, 3, 43) * 6, flash: -10 });
        }
      };
      interface Tendril { pts: Float32Array; n: number; start: number }
      const tendrils: Tendril[] = [];
      return {
        step(w, L, _dt, age) {
          const s = w.motion.speed;
          const t = age * s;
          const { cols } = w;
          if (version !== w.version) layout(version < 0 ? 0 : age, age);
          const grown = (at: number) => (age - at) * s;
          for (const i of cells) {
            const g = grown(born[i]);
            if (g < 0) continue;
            const c = i % cols;
            const r = (i / cols) | 0;
            const q = 1 - w.quiet[i];
            if (g < 0.25) put(w, L, c, r, G(9), 0.85 * q, 3);
            else put(w, L, c, r, dirG[i], (0.5 + 0.08 * Math.sin(t * 0.9 + c * 0.4)) * q, 1);
          }
          for (const e of extras) {
            const g = grown(e.at);
            if (g < 0) continue;
            const c = e.i % cols;
            const r = (e.i / cols) | 0;
            const q = room(w, e.i, 1) * (1 - w.quiet[e.i]);
            if (e.leaf) {
              put(w, L, c, r, G(g < 0.35 ? 10 : w.hash[e.i] < 0.5 ? 4 : 5), (0.55 + 0.15 * Math.sin(t * 1.4 + c)) * q, 1);
              continue;
            }
            const b = grown(e.open);
            const sparkle = age - e.flash < 0.6;
            const glyph = sparkle && age - e.flash < 0.25 ? G(11) : b < 0 ? G(6) : b < 0.5 ? G(7) : G(8);
            put(w, L, c, r, glyph, (b < 0 ? 0.6 : 0.8 + 0.12 * Math.sin(t * 1.2 + c)) * q, b < 0 ? 2 : w.hash[e.i] < 0.35 ? 3 : 2);
          }
          for (const td of tendrils) {
            const shown = Math.min(td.n, Math.floor(((age - td.start) * s) / 0.045));
            if (shown < td.n) {
              // where it is heading, marked until it gets there
              const i = indexAt(w, td.pts[td.n * 2 - 2], td.pts[td.n * 2 - 1]);
              if (i >= 0) put(w, L, i % cols, (i / cols) | 0, G(age - td.start < 0.35 ? 11 : 10), 0.85 * (1 - w.quiet[i]), 3);
            }
            for (let k = 1; k < shown; k++) {
              const x0 = td.pts[k * 2 - 2];
              const y0 = td.pts[k * 2 - 1];
              const x1 = td.pts[k * 2];
              const y1 = td.pts[k * 2 + 1];
              const i = indexAt(w, x1, y1);
              if (i < 0) continue;
              const q = 1 - w.quiet[i];
              const last = k === td.n - 1;
              if (last) put(w, L, i % cols, (i / cols) | 0, G(((age - td.start) * s) > td.n * 0.045 + 0.4 ? 8 : 6), 0.9 * q, 3);
              else put(w, L, i % cols, (i / cols) | 0, G(oriented(Math.atan2(y1 - y0, x1 - x0))), 0.6 * q, 1);
              if (k % 3 === 2 && !last) putPx(w, L, x1 + (k % 2 ? w.cw : -w.cw), y1, G(4), 0.5 * q, 1);
            }
          }
          sculpt(w, L, { color: (c, r) => (Math.sin(c * 0.1 - r * 0.5 + t * 0.4) > 0.8 ? 3 : 2), alpha: 1, odd: x.odd });
        },
        touch(w, tx, ty, age) {
          // the buds nearby open at once
          for (const e of extras) {
            const dx = ((e.i % w.cols) + 0.5) * w.cw - tx;
            const dy = (((e.i / w.cols) | 0) + 0.5) * w.ch - ty;
            if (dx * dx + dy * dy > 140 * 140) continue;
            e.at = Math.min(e.at, age);
            if (!e.leaf) {
              e.open = Math.min(e.open, age + 0.25);
              e.flash = age;
            }
          }
          // and a tendril reaches from the nearest vine towards the touch
          let sx = tx;
          let sy = ty + w.ch * 2;
          let best = 1e12;
          for (const i of cells) {
            if (born[i] > age) continue;
            const px = ((i % w.cols) + 0.5) * w.cw;
            const py = (((i / w.cols) | 0) + 0.5) * w.ch;
            const d = (px - tx) ** 2 + (py - ty) ** 2;
            if (d < best) {
              best = d;
              sx = px;
              sy = py;
            }
          }
          const dist = Math.hypot(tx - sx, ty - sy);
          const n = Math.round(clamp(dist / (w.cw * 0.9), 4, 22)) + 4;
          const pts = new Float32Array(n * 2);
          const nx = -(ty - sy) / (dist || 1);
          const ny = (tx - sx) / (dist || 1);
          const curl = (random() < 0.5 ? -1 : 1) * Math.min(28, dist * 0.25);
          const straight = n - 4;
          for (let k = 0; k < n; k++) {
            if (k < straight) {
              const u = k / (straight - 1 || 1);
              pts[k * 2] = sx + (tx - sx) * u + nx * Math.sin(u * Math.PI) * curl;
              pts[k * 2 + 1] = sy + (ty - sy) * u + ny * Math.sin(u * Math.PI) * curl;
            } else {
              // a small curl at the end
              const a = Math.atan2(ty - sy, tx - sx) + Math.sign(curl || 1) * (k - straight + 1) * 1.1;
              pts[k * 2] = pts[k * 2 - 2] + Math.cos(a) * w.cw * 0.9;
              pts[k * 2 + 1] = pts[k * 2 - 1] + Math.sin(a) * w.ch * 0.6;
            }
          }
          if (tendrils.length >= 6) tendrils.shift();
          tendrils.push({ pts, n, start: age });
        },
      };
    },
  },
};

// ───────── bamboo: a grove swaying behind the name, under a thin moon ─────────

const bamboo: Piece = {
  name: "Bamboo grove",
  touch: "tap to rustle the grove",
  light: { bg: "#05090c", ink: "#3a5058", a: "#8fd0bf", b: "#e2eee6", c: "#f3e2a2" },
  spec: {
    // 0–3 stalks and leaves, 4 a near stalk, 5–6 joints, 7 the moon, 8–9 mist
    glyphs: ["─", "╲", "│", "╱", "┃", "┼", "╋", "☾", "·", "~", "-"],
    create(w, x) {
      const random = rng(x.seed);
      const H = w.hero;
      const bottom = H.y + H.h;
      interface Leaf { y: number; side: number; n: number; ph: number }
      interface Stalk { x: number; near: boolean; ph: number; amp: number; freq: number; node: number; off: number; leaves: Leaf[]; kick: number; kickA: number }
      const stalks: Stalk[] = [];
      for (let px = H.x - 6 - random() * 10; px < H.x + H.w + 6; px += (22 + random() * 34) / w.motion.density) {
        const near = random() < 0.32;
        const node = 34 + random() * 30;
        const st: Stalk = { x: px, near, ph: random() * TAU, amp: 4 + random() * 8, freq: 0.35 + random() * 0.25, node, off: random() * node, leaves: [], kick: -100, kickA: 0 };
        for (let y = bottom - node * 2 - st.off; y > H.y - 10; y -= node) {
          if (y < bottom - H.h * 0.3 && random() < 0.42) st.leaves.push({ y, side: random() < 0.5 ? -1 : 1, n: 2 + Math.floor(random() * 2), ph: random() * TAU });
        }
        stalks.push(st);
      }
      // the far ones first, so the near ones stand in front
      stalks.sort((a, b) => Number(a.near) - Number(b.near));
      const bend = (st: Stalk, t: number, age: number) => {
        const tau = age - st.kick;
        const kick = tau > 0 && tau < 4 ? st.kickA * Math.exp(-1.5 * tau) * Math.sin(6 * tau) : 0;
        return st.amp * (0.6 * Math.sin(t * st.freq + st.ph) + 0.4 * Math.sin(t * st.freq * 0.43 + st.ph * 1.7)) + kick;
      };
      const energy = (st: Stalk, age: number) => {
        const tau = age - st.kick;
        return tau > 0 && tau < 4 ? Math.abs(st.kickA) * Math.exp(-1.5 * tau) / 12 : 0;
      };
      interface Falling { x: number; y: number; vx: number; vy: number; a: number; spin: number; on: boolean }
      const falling: Falling[] = Array.from({ length: 16 }, () => ({ x: 0, y: 0, vx: 0, vy: 0, a: 0, spin: 0, on: false }));
      let cursor = 0;
      let due = 0;
      const shed = (px: number, py: number, push: number) => {
        const f = falling[cursor++ % falling.length];
        f.x = px;
        f.y = py;
        f.vx = (random() - 0.5) * 30 + push;
        f.vy = 6 + random() * 10;
        f.a = random() * Math.PI;
        f.spin = (random() - 0.5) * 5;
        f.on = true;
      };
      const moon = { x: H.x + H.w * (random() < 0.5 ? 0.16 : 0.84), y: H.y + H.h * 0.16 };
      return {
        step(w, L, dt, age) {
          const s = w.motion.speed;
          const t = age * s;
          const { cols, rows, cw, ch } = w;
          const breeze = (noise(t * 0.1, 1, 3) - 0.5) * 10;
          for (const st of stalks) {
            const B = bend(st, t, age) + breeze;
            const flutter = 1 + energy(st, age);
            let below = -1;
            for (let r = rows - 1; r >= 0; r--) {
              const y = (r + 0.5) * ch;
              const hgt = clamp((bottom - y) / H.h);
              const c = Math.floor((st.x + B * Math.pow(hgt, 1.6)) / cw);
              const i = r * cols + Math.max(0, Math.min(cols - 1, c));
              const step = below >= 0 && c !== below;
              const joint = (bottom - y + st.off) % st.node < ch * 0.9;
              const g = step ? G(c > below ? 3 : 1) : joint ? G(st.near ? 6 : 5) : G(st.near ? 4 : 2);
              const a = (st.near ? 0.5 : 0.3) * (0.1 + 0.9 * room(w, i, 3));
              put(w, L, c, r, g, a, st.near ? 1 : 0);
              below = c;
            }
            for (const lf of st.leaves) {
              const hgt = clamp((bottom - lf.y) / H.h);
              const bx = st.x + B * Math.pow(hgt, 1.6);
              for (let k = 0; k < lf.n; k++) {
                const droop = 0.45 + k * 0.32 + 0.22 * flutter * Math.sin(t * 2.6 * flutter + lf.ph + k * 1.3);
                const a = lf.side > 0 ? droop : Math.PI - droop;
                for (let u = 1; u <= 3; u++) {
                  const px = bx + Math.cos(a) * u * cw * 0.95;
                  const py = lf.y + Math.sin(a) * u * cw * 0.95;
                  const i = indexAt(w, px, py);
                  if (i < 0) continue;
                  put(w, L, i % cols, (i / cols) | 0, G(oriented(a)), (st.near ? 0.55 : 0.32) * (1 - u * 0.12) * room(w, i, 2), st.near ? 1 : 0);
                }
              }
            }
          }
          // now and then a leaf lets go
          due += dt * s * 0.35;
          if (due >= 1) {
            due -= 1;
            const st = stalks[Math.floor(random() * stalks.length)];
            const lf = st.leaves[0];
            if (lf) shed(st.x, lf.y, breeze);
          }
          for (const f of falling) {
            if (!f.on) continue;
            f.vx += (breeze - f.vx) * clamp(dt * s);
            f.vy += (24 - f.vy) * clamp(dt * s);
            f.x += (f.vx + Math.sin(f.a * 2) * 10) * dt * s;
            f.y += f.vy * dt * s;
            f.a += f.spin * dt * s;
            if (f.y > bottom + 8 || f.x < H.x - 40 || f.x > H.x + H.w + 40) {
              f.on = false;
              continue;
            }
            const i = indexAt(w, f.x, f.y);
            if (i >= 0) putPx(w, L, f.x, f.y, G(oriented(f.a)), 0.62 * (1 - w.quiet[i]), 1);
          }
          // mist along the ground, and the moon
          for (let r = Math.max(0, rows - 2); r < rows; r++) {
            for (let c = 0; c < cols; c++) {
              const v = noise(c * 0.07 - t * 0.09, r * 0.8, 3);
              const i = r * cols + c;
              if (v < 0.58 || w.hash[i] < 0.3) continue;
              put(w, L, c, r, G(v > 0.7 ? 9 : 8), (v - 0.5) * 0.7 * room(w, i), 2);
            }
          }
          const mi = indexAt(w, moon.x, moon.y);
          if (mi >= 0) {
            const q = room(w, mi, 4);
            putPx(w, L, moon.x, moon.y, G(7), 0.95 * q, 3);
            for (let k = 0; k < 8; k++) {
              const a = (k / 8) * TAU + t * 0.05;
              putPx(w, L, moon.x + Math.cos(a) * cw * 2.2, moon.y + Math.sin(a) * ch * 1.1, G(8), (0.16 + 0.1 * Math.sin(t + k)) * q, 3);
            }
          }
          sculpt(w, L, { color: (c, r) => (Math.sin(c * 0.09 + r * 0.3 - t * 0.5) > 0.7 ? 3 : 2), alpha: 1, odd: x.odd });
        },
        touch(_w, tx, ty, age) {
          // a gust runs out through the grove from where it was touched
          for (const st of stalks) {
            const dx = st.x - tx;
            st.kick = age + Math.abs(dx) / 450;
            st.kickA = (dx >= 0 ? 1 : -1) * 30 * Math.exp(-Math.abs(dx) / 280);
          }
          let shedding = 6;
          for (const st of stalks) {
            if (!shedding || Math.abs(st.x - tx) > 150) continue;
            for (const lf of st.leaves) {
              if (!shedding) break;
              shed(st.x + (random() - 0.5) * 20, lf.y, (st.x >= tx ? 1 : -1) * 40);
              shedding--;
            }
          }
          for (let k = 0; k < shedding; k++) shed(tx + (random() - 0.5) * 80, ty - random() * 40, 0);
        },
      };
    },
  },
};

// ───────── koi: fish circling a pond around the name, rings where they turn ─────────

const koi: Piece = {
  name: "Koi pond",
  touch: "tap to scatter some food",
  light: { bg: "#040a12", ink: "#2c4a5c", a: "#ff7650", b: "#f6efe6", c: "#ffd36b" },
  spec: {
    // 0–1 water, 2–4 rings, 5–7 a fish's body, 8–11 its tail, 12 a lily flower, 13 food
    glyphs: ["~", "≈", "·", "○", "◦", "●", "•", "∙", "<", ">", "^", "v", "✿", "°"],
    create(w, x) {
      const random = rng(x.seed);
      const H = w.hero;
      interface Fish { seg: Float32Array; len: number; ang: number; speed: number; dir: number; orbit: number; skin: Uint8Array; ph: number; last: number; due: number; burst: number }
      const n = Math.round(clamp(w.w / 170, 3, 8) * Math.min(1.15, w.motion.density));
      const fish: Fish[] = [];
      for (let k = 0; k < n; k++) {
        const len = 5 + Math.floor(random() * 3);
        const seg = new Float32Array(len * 2);
        const a = random() * TAU;
        const px = w.center.x + Math.cos(a) * w.w * 0.35;
        const py = w.center.y + Math.sin(a) * w.h * 0.35;
        const ang = random() * TAU;
        for (let j = 0; j < len; j++) {
          seg[j * 2] = px - Math.cos(ang) * j * w.cw;
          seg[j * 2 + 1] = py - Math.sin(ang) * j * w.cw;
        }
        // kohaku (white with red), plain red, and now and then a golden one
        const kind = k === 2 ? 2 : random() < 0.65 ? 0 : 1;
        const skin = Uint8Array.from({ length: len }, () => (kind === 2 ? 3 : kind === 1 ? 1 : random() < 0.45 ? 1 : 2));
        fish.push({ seg, len, ang, speed: 22 + random() * 14, dir: random() < 0.75 ? 1 : -1, orbit: 0.85 + random() * 0.4, skin, ph: random() * TAU, last: -10, due: 3 + random() * 6, burst: 0 });
      }
      interface Ring { x: number; y: number; start: number; size: number }
      const rings: Ring[] = [];
      const ripple = (px: number, py: number, start: number, size: number) => {
        if (rings.length >= 16) rings.shift();
        rings.push({ x: px, y: py, start, size });
      };
      interface Food { x: number; y: number; born: number; on: boolean }
      const food: Food[] = Array.from({ length: 24 }, () => ({ x: 0, y: 0, born: 0, on: false }));
      let cursor = 0;
      const pads = Array.from({ length: Math.round(clamp(w.w / 240, 2, 5)) }, () => {
        const a = random() * TAU;
        return { x: H.x + H.w * (0.5 + Math.cos(a) * (0.3 + random() * 0.17)), y: H.y + H.h * (0.5 + Math.sin(a) * (0.32 + random() * 0.14)), flower: random() < 0.5, ph: random() * TAU };
      });
      return {
        step(w, L, dt, age) {
          const s = w.motion.speed;
          const t = age * s;
          const { cols, rows, cw, ch, box } = w;
          // the water: slow caustic lines
          for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
              const v = noise(c * 0.11 + t * 0.06, r * 0.34 - t * 0.04, 5);
              const lo = Math.abs(v - 0.7) < 0.022;
              if (!lo && Math.abs(v - 0.32) > 0.014) continue;
              const i = r * cols + c;
              put(w, L, c, r, G(lo ? (w.hash[i] < 0.3 ? 1 : 0) : 2), (lo ? 0.3 : 0.24) * room(w, i, 2), 0);
            }
          }
          for (const p of pads) {
            const px = p.x + Math.sin(t * 0.2 + p.ph) * 3;
            const i = indexAt(w, px, p.y);
            if (i < 0) continue;
            const q = room(w, i, 2);
            putPx(w, L, px, p.y, G(3), 0.5 * q, 0);
            putPx(w, L, px - cw, p.y, G(2), 0.35 * q, 0);
            putPx(w, L, px + cw, p.y, G(2), 0.35 * q, 0);
            if (p.flower) putPx(w, L, px + cw, p.y - ch * 0.6, G(12), 0.75 * q, 3);
          }
          sculpt(w, L, { color: (c, r) => (Math.sin(c * 0.08 + r * 0.45 + t * 0.35) > 0.62 ? 1 : 2), alpha: 1, odd: x.odd });
          // the fish
          const cx = w.center.x;
          const cy = w.center.y;
          const rx = clamp(((box.c1 - box.c0 + 1) * cw) / 2 + 44, 60, H.w / 2 - 14);
          const ry = clamp(((box.r1 - box.r0 + 1) * ch) / 2 + 26, 40, H.h / 2 - 10);
          for (const [k, f] of fish.entries()) {
            const hx = f.seg[0];
            const hy = f.seg[1];
            let gx: number;
            let gy: number;
            let hungry = false;
            let best = 420 * 420;
            let meal: Food | undefined;
            for (const p of food) {
              if (!p.on) continue;
              const d = (p.x - hx) ** 2 + (p.y - hy) ** 2;
              if (d < best) {
                best = d;
                meal = p;
              }
            }
            if (meal) {
              hungry = true;
              gx = meal.x;
              gy = meal.y;
              if (best < 100) {
                meal.on = false;
                ripple(meal.x, meal.y, age, 0.6);
                f.burst = 1;
              }
            } else {
              const th = Math.atan2((hy - cy) / ry, (hx - cx) / rx) + f.dir * 0.5;
              gx = cx + Math.cos(th) * rx * f.orbit;
              gy = cy + Math.sin(th) * ry * f.orbit;
            }
            const want = Math.atan2(gy - hy, gx - hx) + (noise(t * 0.2, k * 5.1, 8) - 0.5) * 0.9;
            const turn = clamp(wrap(want - f.ang) * 1.6, -1.8, 1.8);
            f.ang += turn * dt * s;
            if (Math.abs(turn) > 1.1 && age - f.last > 1.6) {
              ripple(hx, hy, age, 0.8);
              f.last = age;
            }
            if (age > f.due) {
              ripple(hx + Math.cos(f.ang) * cw, hy + Math.sin(f.ang) * cw, age, 0.45);
              f.due = age + 5 + hash2(k, Math.floor(age), 3) * 5;
            }
            f.burst *= Math.exp(-1.2 * dt);
            const v = f.speed * (hungry ? 1.7 : 1) * (1 + f.burst);
            f.seg[0] += Math.cos(f.ang) * v * dt * s;
            f.seg[1] += Math.sin(f.ang) * v * dt * s;
            for (let j = 1; j < f.len; j++) {
              const dx = f.seg[j * 2 - 2] - f.seg[j * 2];
              const dy = f.seg[j * 2 - 1] - f.seg[j * 2 + 1];
              const d = Math.hypot(dx, dy) || 1;
              const gap = 0.92 * Math.hypot((cw * dx) / d, (ch * dy) / d) * (j === f.len - 1 ? 0.9 : 1);
              if (d > gap) {
                f.seg[j * 2] += (dx / d) * (d - gap);
                f.seg[j * 2 + 1] += (dy / d) * (d - gap);
              }
            }
            // deeper, then nearer the surface
            const depth = 0.62 + 0.38 * (0.5 + 0.5 * Math.sin(t * 0.3 + f.ph));
            for (let j = f.len - 1; j >= 0; j--) {
              const px = f.seg[j * 2];
              const py = f.seg[j * 2 + 1];
              const i = indexAt(w, px, py);
              if (i < 0) continue;
              let g: number;
              if (j === f.len - 1) {
                const dx = (f.seg[j * 2 - 2] - px) / cw;
                const dy = (f.seg[j * 2 - 1] - py) / ch;
                g = Math.abs(dx) > Math.abs(dy) ? G(dx > 0 ? 9 : 8) : G(dy > 0 ? 11 : 10);
              } else g = G(j < 2 ? 5 : j < f.len - 2 ? 6 : 7);
              put(w, L, i % cols, (i / cols) | 0, g, (j === f.len - 1 ? 0.7 : 0.88) * depth * (1 - w.quiet[i]), f.skin[j]);
            }
          }
          for (const p of food) {
            if (!p.on) continue;
            if (age - p.born > 14) {
              p.on = false;
              continue;
            }
            const i = indexAt(w, p.x, p.y);
            if (i >= 0) put(w, L, i % cols, (i / cols) | 0, G((i & 1) === 0 ? 13 : 2), 0.9 * (1 - w.quiet[i]), 3);
          }
          for (const ring of rings) {
            const u = (age - ring.start) / (2.6 * ring.size + 0.6);
            if (u < 0 || u >= 1) continue;
            const R = 4 + u * 70 * ring.size;
            const steps = Math.min(64, Math.max(8, Math.ceil((TAU * R) / (cw * 1.1))));
            const a = 0.6 * (1 - u) ** 1.5;
            for (let j = 0; j < steps; j++) {
              const th = (j / steps) * TAU;
              const px = ring.x + Math.cos(th) * R;
              const py = ring.y + Math.sin(th) * R * 0.55;
              const i = indexAt(w, px, py);
              if (i >= 0) put(w, L, i % cols, (i / cols) | 0, G(u < 0.25 ? 4 : 2), a * room(w, i, 1.5), 2);
            }
          }
        },
        touch(_w, tx, ty, age) {
          ripple(tx, ty, age, 1);
          for (let k = 0; k < 8; k++) {
            const p = food[cursor++ % food.length];
            const a = (k / 8) * TAU + random();
            const d = k === 0 ? 0 : 8 + random() * 16;
            p.x = tx + Math.cos(a) * d;
            p.y = ty + Math.sin(a) * d * 0.6;
            p.born = age;
            p.on = true;
          }
        },
      };
    },
  },
};

// ───────── butterflies: a flower bed, and butterflies that land on the letters ─────────

const butterflies: Piece = {
  name: "Butterfly garden",
  touch: "tap to startle them",
  light: { bg: "#08081a", ink: "#4a4a72", a: "#7fb6ff", b: "#cfa8ff", c: "#ffb877" },
  spec: {
    // 0–5 wings (spread, half, folded), 6 a stem, 7–10 flowers, 11–12 pollen, 13 grass
    glyphs: ["◥", "◤", "▸", "◂", "›", "‹", "│", "✿", "❀", "✶", "*", "·", "˙", "'"],
    create(w, x) {
      const random = rng(x.seed);
      const H = w.hero;
      const { cw, ch } = w;
      // the flower bed along the bottom
      const beds: { c: number; h: number; g: number; col: number }[] = [];
      for (let c = 1 + Math.floor(random() * 3); c < w.cols - 1; c += 4 + Math.floor(random() * 7)) {
        beds.push({ c, h: 1 + Math.floor(random() * random() * 3), g: G(7 + Math.floor(random() * 4)), col: [1, 2, 3, 2][Math.floor(random() * 4)] });
      }
      let flowers = beds.length;
      // where they can land: the flowers, and the tops of the letters
      let spots: { x: number; y: number; taken: boolean }[] = [];
      let version = -1;
      const layout = () => {
        version = w.version;
        spots = beds.map((b) => ({ x: (b.c + 0.5) * cw, y: (w.rows - 1 - b.h + 0.5) * ch, taken: false }));
        flowers = spots.length;
        for (const t of spaced(tops(w), 4, 30, random)) {
          // just above the first of the letter's dots
          let r = t.r;
          while (r > 0 && w.cell[(r - 1) * w.cols + t.c] > 0.05) r--;
          if (r > 0) spots.push({ x: (t.c + 0.5) * cw, y: (r - 0.5) * ch, taken: false });
        }
      };
      layout();
      interface Fly { x: number; y: number; vx: number; vy: number; tx: number; ty: number; spot: number; until: number; ph: number; rate: number; col: number; bob: number }
      const roam = (f: Fly) => {
        f.tx = H.x + 20 + random() * (H.w - 40);
        f.ty = H.y + 14 + random() * (H.h - 28);
      };
      const choose = (f: Fly) => {
        f.spot = -1;
        if (random() < 0.55) {
          const letters = spots.length - flowers;
          const k = letters > 0 && random() < 0.65 ? flowers + Math.floor(random() * letters) : Math.floor(random() * flowers);
          if (spots[k] && !spots[k].taken) {
            f.tx = spots[k].x;
            f.ty = spots[k].y;
            f.spot = -2 - k;
            return;
          }
        }
        roam(f);
      };
      const count = Math.round(clamp(w.w / 72, 4, 16) * w.motion.density);
      const flies: Fly[] = [];
      for (let k = 0; k < count; k++) {
        const f: Fly = { x: H.x + random() * H.w, y: H.y + random() * H.h, vx: 0, vy: 0, tx: 0, ty: 0, spot: -1, until: 0, ph: random() * TAU, rate: 7 + random() * 4, col: k % 5 === 4 ? 3 : k % 2 ? 2 : 1, bob: random() * TAU };
        const s = spots.length > flowers && random() < 0.6 ? flowers + Math.floor(random() * (spots.length - flowers)) : Math.floor(random() * spots.length);
        if (random() < 0.55 && spots[s] && !spots[s].taken) {
          spots[s].taken = true;
          f.spot = s;
          f.x = spots[s].x;
          f.y = spots[s].y;
          f.until = 1 + random() * 9;
        } else choose(f);
        flies.push(f);
      }
      const pollen = Array.from({ length: 24 }, () => ({ x: 0, y: 0, vx: 0, vy: 0, born: -10 }));
      let cursor = 0;
      return {
        step(w, L, dt, age) {
          const s = w.motion.speed;
          const t = age * s;
          const { cols, rows } = w;
          if (version !== w.version) {
            layout();
            for (const f of flies) if (f.spot !== -1) choose(f);
          }
          for (let c = 0; c < cols; c++) {
            const i = (rows - 1) * cols + c;
            if (w.hash[i] < 0.35) put(w, L, c, rows - 1, G(13), 0.28 * room(w, i, 1.4), 0);
          }
          for (const b of beds) {
            for (let k = 1; k <= b.h; k++) {
              const r = rows - k;
              put(w, L, b.c, r, G(6), 0.35 * room(w, r * cols + b.c, 1.4), 0);
            }
            const r = rows - 1 - b.h;
            if (r >= 0) put(w, L, b.c, r, b.g, (0.7 + 0.15 * Math.sin(t * 0.9 + b.c)) * room(w, r * cols + b.c, 1.4), b.col);
          }
          const span = Math.max(1, w.box.c1 - w.box.c0);
          sculpt(w, L, { color: (c, r) => ((c - w.box.c0) / span + 0.18 * Math.sin(r * 0.8 + t * 0.6) > 0.5 ? 1 : 2), alpha: 1, odd: x.odd });
          for (const [k, f] of flies.entries()) {
            let open: number;
            if (f.spot >= 0) {
              const sp = spots[f.spot];
              if (sp) {
                f.x = sp.x;
                f.y = sp.y;
              }
              // perched: the wings open and close, slowly
              const v = Math.sin(age * 1.7 + f.ph);
              open = v > 0.3 ? 0 : v > -0.4 ? 1 : 2;
              if (age > f.until || !sp) {
                if (sp) sp.taken = false;
                roam(f);
                f.spot = -1;
                f.vy = -50;
              }
            } else {
              const dx = f.tx - f.x;
              const dy = f.ty - f.y;
              const d = Math.hypot(dx, dy) || 1;
              const a = (noise(t * 0.5, k * 3.7, 12) - 0.5) * 5;
              const ax = (dx / d) * 70 + Math.cos(a + f.ph) * 45;
              const ay = (dy / d) * 70 + Math.sin(a + f.ph) * 45;
              const ease = clamp(1.6 * dt * s);
              f.vx += (ax - f.vx) * ease;
              f.vy += (ay - f.vy) * ease;
              const v = Math.hypot(f.vx, f.vy);
              if (v > 220) {
                f.vx *= 220 / v;
                f.vy *= 220 / v;
              }
              f.x += f.vx * dt * s;
              f.y += f.vy * dt * s;
              if (f.spot <= -2 && d < 7) {
                const sp = spots[-2 - f.spot];
                if (sp && !sp.taken) {
                  sp.taken = true;
                  f.spot = -2 - f.spot;
                  f.until = age + 2.5 + random() * 6;
                } else choose(f);
              } else if (f.spot === -1 && d < 12) choose(f);
              else if (f.x < H.x - 40 || f.x > H.x + H.w + 40 || f.y < H.y - 40 || f.y > H.y + H.h + 40) choose(f);
              const p = Math.floor((age * f.rate * s + f.ph) * 4) & 3;
              open = p === 0 ? 0 : p === 2 ? 2 : 1;
            }
            const bob = f.spot >= 0 ? 0 : Math.sin(age * 9 * s + f.bob) * 3;
            const i = indexAt(w, f.x, f.y + bob);
            if (i < 0) continue;
            const c = i % cols;
            const r = (i / cols) | 0;
            const q = 0.95 * (1 - w.quiet[i]);
            put(w, L, c, r, G(open * 2), q, f.col);
            put(w, L, c + 1, r, G(open * 2 + 1), q, f.col);
          }
          for (const p of pollen) {
            const u = (age - p.born) / 1.3;
            if (u < 0 || u >= 1) continue;
            p.vy += 30 * dt;
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            const i = indexAt(w, p.x, p.y);
            if (i >= 0) put(w, L, i % cols, (i / cols) | 0, G(u < 0.5 ? 11 : 12), 0.8 * (1 - u) * (1 - w.quiet[i]), 3);
          }
        },
        touch(_w, tx, ty, age) {
          for (const f of flies) {
            const dx = f.x - tx;
            const dy = f.y - ty;
            const d = Math.hypot(dx, dy) || 1;
            if (d > 200 && !(f.spot >= 0 && d < 280)) continue;
            if (f.spot >= 0 && spots[f.spot]) spots[f.spot].taken = false;
            f.spot = -1;
            const away = 150 + random() * 70;
            f.vx = (dx / d) * away;
            f.vy = (dy / d) * away - 40;
            f.tx = f.x + (dx / d) * 160;
            f.ty = f.y + (dy / d) * 100 - 40;
          }
          for (let k = 0; k < 12; k++) {
            const p = pollen[cursor++ % pollen.length];
            const a = random() * TAU;
            const v = 20 + random() * 60;
            p.x = tx;
            p.y = ty;
            p.vx = Math.cos(a) * v;
            p.vy = Math.sin(a) * v * 0.6 - 20;
            p.born = age;
          }
        },
      };
    },
  },
};

// ───────── dandelion: seed heads beside the name, seeds drifting off on a breeze ─────────

const dandelion: Piece = {
  name: "Dandelion clock",
  touch: "tap to make a wish",
  light: { bg: "#0a0a12", ink: "#56556e", a: "#f4eedf", b: "#a9c08b", c: "#ffcf7d" },
  spec: {
    // 0–3 spokes and stems, 4–7 seeds near to far, 8 the seed head's heart, 9 a near seed, 10–11 a seed's stalk and the grass, 12 a breath, 13 a flower
    glyphs: ["─", "╲", "│", "╱", "*", "+", "×", "·", "●", "✧", "'", ",", "~", "✶"],
    create(w, x) {
      const random = rng(x.seed);
      const H = w.hero;
      const SPOKES = 26;
      interface Head { x: number; y: number; R: number; ph: number; angles: Float32Array; gone: Float32Array; regrow: Float32Array; due: number }
      let heads: Head[] = [];
      let version = -1;
      const layout = () => {
        version = w.version;
        const prev = heads;
        heads = [];
        const b = w.box;
        const left = w.hasName ? b.c0 * w.cw - H.x : H.w * 0.3;
        const right = w.hasName ? H.x + H.w - (b.c1 + 1) * w.cw : H.w * 0.3;
        const place = (hx: number, hy: number, R: number) => {
          const old = prev[heads.length];
          heads.push({
            x: hx,
            y: hy,
            R,
            ph: random() * TAU,
            angles: old?.angles ?? Float32Array.from({ length: SPOKES }, (_, k) => (k / SPOKES) * TAU + (random() - 0.5) * 0.18),
            gone: old?.gone ?? Float32Array.from({ length: SPOKES }, () => (random() < 0.18 ? -30 * random() : -1e9)),
            regrow: old?.regrow ?? Float32Array.from({ length: SPOKES }, () => 22 + random() * 16),
            due: 1 + random() * 2,
          });
        };
        const maxR = clamp(H.h * 0.16, 16, 46);
        if (left > 70) place(H.x + left * 0.5, H.y + H.h * (0.3 + random() * 0.12), Math.min(maxR, left / 2.6));
        if (right > 70) place(H.x + H.w - right * 0.5, H.y + H.h * (0.36 + random() * 0.12), Math.min(maxR, right / 2.6));
        if (!heads.length) place(H.x + H.w * (random() < 0.5 ? 0.12 : 0.88), H.y + H.h * 0.72, Math.min(maxR, 22));
      };
      interface Seed { x: number; y: number; vx: number; vy: number; z: number; spin: number; on: boolean }
      const seeds: Seed[] = Array.from({ length: 110 }, () => ({ x: 0, y: 0, vx: 0, vy: 0, z: 0, spin: 0, on: false }));
      let cursor = 0;
      const wind = random() < 0.5 ? 1 : -1;
      const launch = (px: number, py: number, vx: number, vy: number) => {
        const s = seeds[cursor++ % seeds.length];
        s.x = px;
        s.y = py;
        s.vx = vx;
        s.vy = vy;
        s.z = random();
        s.spin = random() * 6;
        s.on = true;
      };
      // some already in the air
      const keep = Math.round(clamp(w.w / 22, 10, 55) * w.motion.density);
      for (let k = 0; k < keep; k++) launch(H.x + random() * H.w, H.y + random() * H.h, wind * 16, -4);
      let breath = { x: 0, y: 0, start: -10 };
      const grass = Uint8Array.from({ length: w.cols }, () => (random() < 0.45 ? 0 : random() < 0.75 ? 1 : 2));
      const blooms = Array.from({ length: Math.round(clamp(w.w / 260, 1, 4)) }, () => Math.floor(random() * w.cols));
      return {
        step(w, L, dt, age) {
          const s = w.motion.speed;
          const t = age * s;
          const { cols, rows, cw, ch } = w;
          if (version !== w.version) layout();
          const bottom = H.y + H.h;
          for (let c = 0; c < cols; c++) {
            for (let k = 0; k < grass[c]; k++) {
              const i = (rows - 1 - k) * cols + c;
              put(w, L, c, rows - 1 - k, G(k || w.hash[i] < 0.6 ? 10 : 11), 0.3 * room(w, i, 1.4), 2);
            }
          }
          for (const c of blooms) putPx(w, L, (c + 0.5) * cw, bottom - ch * 1.5, G(13), 0.7 * room(w, (rows - 2) * cols + c, 1.4), 3);
          let alive = 0;
          for (const sd of seeds) if (sd.on) alive++;
          for (const hd of heads) {
            const sway = Math.sin(t * 0.7 + hd.ph) * 3;
            const hx = hd.x + sway;
            // the stem, curving down to the ground
            for (let r = Math.floor((hd.y + hd.R * 0.3) / ch) + 1; r < rows; r++) {
              const y = (r + 0.5) * ch;
              const u = clamp((bottom - y) / (bottom - hd.y));
              const px = hd.x - 10 + (sway + 10) * u * u;
              const slope = (2 * (sway + 10) * u) / (bottom - hd.y);
              const i = indexAt(w, px, y);
              if (i >= 0) put(w, L, i % cols, r, G(Math.abs(slope) < 0.25 ? 2 : slope > 0 ? 3 : 1), 0.5 * room(w, i, 1.6), 2);
            }
            const hi = indexAt(w, hx, hd.y);
            if (hi >= 0) put(w, L, hi % cols, (hi / cols) | 0, G(8), 0.7 * room(w, hi, 1.6), 0);
            let left = 0;
            for (let k = 0; k < SPOKES; k++) {
              const gone = hd.gone[k];
              if (age - gone < hd.regrow[k]) continue;
              left++;
              const fresh = clamp((age - gone - hd.regrow[k]) / 3);
              const a = hd.angles[k];
              const ca = Math.cos(a);
              const sa = Math.sin(a);
              const steps = Math.max(2, Math.round(hd.R / (cw * 0.9)));
              for (let j = 1; j <= steps; j++) {
                const u = j / steps;
                const px = hx + ca * u * hd.R;
                const py = hd.y + sa * u * hd.R * 0.95;
                const i = indexAt(w, px, py);
                if (i < 0) continue;
                const tip = j === steps;
                put(w, L, i % cols, (i / cols) | 0, tip ? G(4) : G(oriented(a)), (tip ? 0.9 : 0.3) * fresh * room(w, i, 1.6), tip ? 1 : 0);
              }
            }
            // a seed lets go now and then, while there are plenty
            if (age > hd.due) {
              hd.due = age + (1.4 + random() * 1.6) / (w.motion.density * s);
              if (left > SPOKES * 0.35 && alive < keep * 1.6) {
                for (let tries = 0; tries < 4; tries++) {
                  const k = Math.floor(random() * SPOKES);
                  if (age - hd.gone[k] < hd.regrow[k]) continue;
                  hd.gone[k] = age;
                  launch(hx + Math.cos(hd.angles[k]) * hd.R, hd.y + Math.sin(hd.angles[k]) * hd.R, Math.cos(hd.angles[k]) * 12, Math.sin(hd.angles[k]) * 8 - 6);
                  break;
                }
              }
            }
          }
          // fresh seeds drift in from upwind, so the air is never empty
          if (alive < keep && random() < dt * s * 2) launch(wind > 0 ? H.x - 6 : H.x + H.w + 6, H.y + random() * H.h * 0.8, wind * 18, -3);
          sculpt(w, L, { color: (c, r) => (Math.sin(c * 0.11 + r * 0.35 - t * 0.6) > 0.72 ? 3 : 1), alpha: 1, odd: x.odd });
          const gust = wind * (14 + 10 * noise(t * 0.12, 4, 7));
          for (const sd of seeds) {
            if (!sd.on) continue;
            const tx = gust + (noise(sd.x * 0.008, sd.y * 0.01 + t * 0.15, 3) - 0.5) * 44;
            const ty = -5 + (noise(sd.x * 0.01 + 40, sd.y * 0.008 - t * 0.12, 5) - 0.5) * 34;
            const ease = clamp(1.1 * dt * s);
            sd.vx += (tx - sd.vx) * ease;
            sd.vy += (ty - sd.vy) * ease;
            // the breeze parts around the letters
            const near = sense(w, sd.x, sd.y);
            if (near.d < ch * 2.2) {
              const push = 80 * (1 - near.d / (ch * 2.2));
              sd.vx += near.gx * push * dt * s;
              sd.vy += (near.gy * push - (near.d === 0 ? 50 : 0)) * dt * s;
            }
            sd.x += sd.vx * dt * s;
            sd.y += sd.vy * dt * s;
            sd.spin += dt * s * (1 + sd.z);
            if (sd.x < H.x - 30 || sd.x > H.x + H.w + 30 || sd.y < H.y - 30 || sd.y > bottom + 10) {
              sd.on = false;
              continue;
            }
            const i = indexAt(w, sd.x, sd.y);
            if (i < 0) continue;
            const q = 1 - w.quiet[i];
            const c = i % cols;
            const r = (i / cols) | 0;
            if (sd.z > 0.62) {
              put(w, L, c, r, G(sd.z > 0.9 ? 9 : 4), 0.92 * q, 1);
              put(w, L, c, r + 1, G(10), 0.4 * q, 0);
            } else if (sd.z > 0.3) put(w, L, c, r, G(Math.floor(sd.spin) & 1 ? 6 : 5), 0.62 * q, 1);
            else put(w, L, c, r, G(7), 0.5 * q, 1);
          }
          const since = age - breath.start;
          if (since < 0.8) {
            for (let k = 0; k < 6; k++) {
              const a = (k / 6) * TAU;
              const d = 10 + since * 120;
              putPx(w, L, breath.x + Math.cos(a) * d, breath.y + Math.sin(a) * d * 0.6, G(12), 0.5 * (1 - since / 0.8), 0);
            }
          }
        },
        touch(_w, tx, ty, age) {
          breath = { x: tx, y: ty, start: age };
          for (let k = 0; k < 22; k++) {
            const a = random() * TAU;
            const v = 50 + random() * 80;
            launch(tx + Math.cos(a) * 6, ty + Math.sin(a) * 4, Math.cos(a) * v, Math.sin(a) * v * 0.7 - 20);
          }
          // and the nearest head gives up a handful
          let near: Head | undefined;
          let best = 300 * 300;
          for (const hd of heads) {
            const d = (hd.x - tx) ** 2 + (hd.y - ty) ** 2;
            if (d < best) {
              best = d;
              near = hd;
            }
          }
          if (!near) return;
          let n = 9;
          for (let k = 0; k < SPOKES && n > 0; k++) {
            const j = (k * 7 + Math.floor(age * 13)) % SPOKES;
            if (age - near.gone[j] < near.regrow[j]) continue;
            near.gone[j] = age;
            const a = near.angles[j];
            const px = near.x + Math.cos(a) * near.R;
            const py = near.y + Math.sin(a) * near.R;
            const d = Math.hypot(px - tx, py - ty) || 1;
            launch(px, py, ((px - tx) / d) * 90, ((py - ty) / d) * 50 - 15);
            n--;
          }
        },
      };
    },
  },
};

// ───────── surf: long swells and breaking crests along the bottom, spray ─────────

const surf: Piece = {
  name: "Breakers",
  touch: "tap to send a wave",
  light: { bg: "#070b14", ink: "#3a4b64", a: "#5cc4e0", b: "#eef5f2", c: "#ffd88f" },
  spec: {
    // 0–7 the water's surface, 8–10 foam, 11 a streak, 12–15 spray, 16 a lip, 17 the horizon, 18 the sun
    glyphs: ["▁", "▂", "▃", "▄", "▅", "▆", "▇", "█", "░", "▒", "▓", "~", "·", "˙", "°", "∙", "▀", "─", "●"],
    create(w, x) {
      const random = rng(x.seed);
      const H = w.hero;
      const phase = [random() * TAU, random() * TAU, random() * TAU];
      interface Wave { x: number; h: number; hm: number; born: number; speed: number; breakAt: number; broke: number }
      const waves: Wave[] = [];
      const hmax = clamp(H.h * 0.12, 16, 42);
      const send = (x0: number, born: number, breakAt: number) => {
        if (waves.length >= 5) waves.shift();
        waves.push({ x: x0, h: 0, hm: hmax * (0.75 + random() * 0.4), born, speed: 55 + random() * 22, breakAt, broke: -1 });
      };
      // a set already rolling in
      send(H.x + H.w * 0.35, -6, H.x + H.w * 0.45);
      send(H.x - 40, -2, H.x + H.w * (0.3 + random() * 0.4));
      let next = 3 + random() * 3;
      interface Drop { x: number; y: number; vx: number; vy: number; born: number; on: boolean }
      const spray: Drop[] = Array.from({ length: 90 }, () => ({ x: 0, y: 0, vx: 0, vy: 0, born: 0, on: false }));
      let cursor = 0;
      const fling = (px: number, py: number, vx: number, vy: number, age: number) => {
        const d = spray[cursor++ % spray.length];
        d.x = px;
        d.y = py;
        d.vx = vx;
        d.vy = vy;
        d.born = age;
        d.on = true;
      };
      const sun = { u: 0.2 + random() * 0.6 };
      let sea = H.y + H.h * 0.78;
      const surface = (px: number, t: number) => {
        let y = sea - 6 * Math.sin(px * 0.011 - t * 0.8 + phase[0]) - 3.5 * Math.sin(px * 0.026 - t * 1.3 + phase[1]) - 1.8 * Math.sin(px * 0.059 - t * 2 + phase[2]);
        for (const wv of waves) {
          const dx = px - wv.x;
          const f = dx > 0 ? Math.exp(-((dx / 20) ** 2)) : Math.exp(-((dx / 95) ** 2));
          y -= wv.h * f;
        }
        return y;
      };
      const foamAt = (px: number, age: number) => {
        let f = 0;
        for (const wv of waves) {
          if (wv.broke < 0) continue;
          const dx = px - wv.x;
          const since = age - wv.broke;
          const reach = 12 + Math.min(260, since * wv.speed * 0.8);
          if (dx > 14 || dx < -reach) continue;
          f = Math.max(f, (1 - -Math.min(0, dx) / reach) * Math.exp(-since * 0.28));
        }
        return f;
      };
      return {
        step(w, L, dt, age) {
          const s = w.motion.speed;
          const t = age * s;
          const { cols, rows, cw, ch, box } = w;
          sea = clamp(Math.max(H.y + H.h * 0.76, w.hasName ? (box.r1 + 1) * ch + ch * 0.5 : 0), H.y + H.h * 0.5, H.y + H.h - ch * 2.4);
          // the swell: new waves roll in from the left and break somewhere along the way
          if (age > next) {
            send(H.x - 60, age, H.x + H.w * (0.25 + random() * 0.45));
            next = age + (5.5 + random() * 3) / s;
          }
          for (const wv of waves) {
            wv.x += wv.speed * dt * s;
            if (wv.broke < 0 && wv.x >= wv.breakAt) wv.broke = age;
            if (wv.broke >= 0) {
              wv.h *= Math.exp(-0.45 * dt * s);
              if (wv.h > 6 && random() < dt * s * 24 * w.motion.density) fling(wv.x + 6, surface(wv.x, t) - 2, wv.speed * (0.4 + random() * 0.6), -(50 + random() * 90), age);
            } else wv.h = wv.hm * smooth(0, 3, age - wv.born);
          }
          while (waves.length && waves[0].x > H.x + H.w + 220) waves.shift();
          // the horizon, and the sun on it
          const hr = Math.floor((sea - hmax - ch * 1.2) / ch);
          if (hr > 0 && (!w.hasName || hr > box.r1 + 1 || hr < box.r0 - 1)) {
            for (let c = 0; c < cols; c++) {
              const i = hr * cols + c;
              if (w.hash[i] < 0.75) put(w, L, c, hr, G(17), 0.22 * room(w, i), 0);
            }
            const sx = H.x + H.w * sun.u;
            const R = Math.max(ch * 1.1, Math.min(26, H.h * 0.07));
            for (let r = Math.max(0, Math.floor((hr * ch - R) / ch)); r < hr; r++) {
              for (let c = Math.floor((sx - R * 1.6) / cw); c <= Math.ceil((sx + R * 1.6) / cw); c++) {
                if (c < 0 || c >= cols) continue;
                const d = Math.hypot((c + 0.5) * cw - sx, (r + 0.5) * ch - hr * ch);
                const i = r * cols + c;
                if (d < R) put(w, L, c, r, G(18), 0.75 * room(w, i, 2), 3);
              }
            }
          }
          sculpt(w, L, { color: (_c, r) => (r - w.box.r0 > (w.box.r1 - w.box.r0) * 0.55 ? 1 : 2), alpha: 1, odd: x.odd });
          // the water, column by column
          for (let c = 0; c < cols; c++) {
            const px = (c + 0.5) * cw;
            const ys = surface(px, t);
            const foam = foamAt(px, age);
            const rs = Math.floor(ys / ch);
            const top = rs + 1 - ys / ch;
            for (let r = Math.max(0, rs); r < rows; r++) {
              const i = r * cols + c;
              const q = 0.35 + 0.65 * room(w, i, 1.6);
              if (r === rs) {
                const k = Math.round(top * 8) - 1;
                if (k >= 0) put(w, L, c, r, G(foam > 0.3 ? 10 : Math.min(7, k)), (foam > 0.3 ? 0.75 : 0.7) * q, foam > 0.3 ? 2 : 1);
                continue;
              }
              const d = r - ys / ch;
              if (foam > 0.25 && d < 2.2) {
                put(w, L, c, r, G(d < 1.2 ? 9 : 8), (0.35 + 0.4 * foam) * q, 2);
                continue;
              }
              const streak = noise(px * 0.02 - t * 0.35, r * 0.9, 13);
              if (streak > 0.64 && d > 0.8) put(w, L, c, r, G(11), 0.32 * q, 2);
              else put(w, L, c, r, G(d < 1.2 ? 10 : d < 2.4 ? 9 : 8), (d < 1.2 ? 0.34 : d < 2.4 ? 0.24 : Math.max(0.1, 0.2 - d * 0.015)) * q, 1);
            }
          }
          // the lip of a breaking wave, pitching forward
          for (const wv of waves) {
            if (wv.broke < 0 || wv.h < 9) continue;
            const ly = surface(wv.x, t);
            const i = indexAt(w, wv.x + cw * 1.2, ly);
            if (i >= 0) put(w, L, i % cols, (i / cols) | 0, G(16), 0.8, 2);
            const j = indexAt(w, wv.x, ly - ch * 0.4);
            if (j >= 0) put(w, L, j % cols, (j / cols) | 0, G(9), 0.7, 2);
          }
          for (const d of spray) {
            if (!d.on) continue;
            const u = age - d.born;
            d.vy += 240 * dt * s;
            d.vx *= Math.exp(-0.8 * dt * s);
            d.x += d.vx * dt * s;
            d.y += d.vy * dt * s;
            if (u > 1.8 || (d.vy > 0 && d.y > surface(d.x, t))) {
              d.on = false;
              continue;
            }
            const i = indexAt(w, d.x, d.y);
            if (i >= 0) put(w, L, i % cols, (i / cols) | 0, G(u < 0.3 ? 14 : u < 0.8 ? 15 : u < 1.2 ? 12 : 13), (0.85 - u * 0.4) * (1 - w.quiet[i]), w.hash[i] < 0.2 ? 3 : 2);
          }
        },
        touch(_w, tx, _ty, age) {
          // a wave rises where it was touched, already breaking
          send(tx - 30, age - 3, tx - 31);
          waves[waves.length - 1].hm = hmax * 1.25;
          waves[waves.length - 1].h = hmax * 1.25;
          for (let k = 0; k < 26; k++) fling(tx + (random() - 0.5) * 50, sea - hmax * 0.8, (random() - 0.3) * 120, -(90 + random() * 150), age);
        },
      };
    },
  },
};

// ───────── ridges: mountain ridges receding into mist, a slow sun ─────────

const ridges: Piece = {
  name: "Ridgelines",
  touch: "tap to call into the valley",
  light: { bg: "#07090f", ink: "#3c4559", a: "#8eaac9", b: "#dfe7ef", c: "#ff8562" },
  spec: {
    // 0–3 a ridge's line, 4–6 its slopes, 7 the sun, 8–9 echoes, 10 mist, 11 a peak
    glyphs: ["─", "╲", "│", "╱", "·", "∙", "░", "●", "○", "◦", "~", "^"],
    create(w, x) {
      const random = rng(x.seed);
      const H = w.hero;
      const LAYERS = [
        { base: 0.5, amp: 0.17, freq: 0.0055, pan: 0.5, slot: 2, line: 0.3, fill: 0.12 },
        { base: 0.64, amp: 0.14, freq: 0.0085, pan: 1.1, slot: 1, line: 0.42, fill: 0.18 },
        { base: 0.77, amp: 0.11, freq: 0.012, pan: 2.2, slot: 1, line: 0.58, fill: 0.24 },
        { base: 0.9, amp: 0.08, freq: 0.017, pan: 4, slot: 0, line: 0.85, fill: 0.42 },
      ];
      const seeds = LAYERS.map(() => random() * 1000);
      const ridge = new Float32Array(w.cols * LAYERS.length);
      const sun = { u: 0.25 + random() * 0.5, ph: random() * TAU };
      interface Echo { x: number; y: number; start: number; strength: number }
      const echoes: Echo[] = [];
      const heightAt = (k: number, px: number, t: number) => {
        const L = LAYERS[k];
        const u = (px + t * L.pan) * L.freq + seeds[k];
        const n = noise(u, k * 13, 2) * 0.6 + noise(u * 2.1, k * 13 + 5, 2) * 0.28 + noise(u * 4.6, k * 13 + 9, 2) * 0.12;
        const peaky = 1 - Math.abs(2 * n - 1);
        return H.y + H.h * L.base - H.h * L.amp * (0.35 * n + 0.65 * peaky * peaky) * 1.6;
      };
      return {
        step(w, L, _dt, age) {
          const s = w.motion.speed;
          const t = age * s;
          const { cols, rows, cw, ch } = w;
          for (let k = 0; k < LAYERS.length; k++) {
            for (let c = 0; c < cols; c++) ridge[k * cols + c] = heightAt(k, (c + 0.5) * cw, t) / ch;
          }
          // the sun finds open sky beside the name, or above it, and sinks and rises very slowly
          const R = clamp(H.h * 0.075, 12, 30);
          const { box } = w;
          const left = w.hasName ? box.c0 * cw - H.x : H.w / 2;
          const right = w.hasName ? H.x + H.w - (box.c1 + 1) * cw : H.w / 2;
          let sx = H.x + H.w * sun.u;
          let sy = H.y + H.h * 0.28;
          if (Math.max(left, right) > R * 3) sx = left > right ? H.x + left / 2 : H.x + H.w - right / 2;
          else if (w.hasName && box.r0 * ch - H.y > R * 2.6) sy = H.y + (box.r0 * ch - H.y) / 2;
          sx += Math.sin(t * 0.011 + sun.ph) * R * 0.6;
          sy += Math.sin(t * 0.017 + sun.ph) * R * 0.8;
          let live = 0;
          for (const e of echoes) if (age - e.start >= 0 && age - e.start < 3.2) live++;
          for (let c = 0; c < cols; c++) {
            const px = (c + 0.5) * cw;
            for (let r = 0; r < rows; r++) {
              const i = r * cols + c;
              let cover = -1;
              for (let k = LAYERS.length - 1; k >= 0; k--) {
                if (r >= Math.floor(ridge[k * cols + c])) {
                  cover = k;
                  break;
                }
              }
              const py = (r + 0.5) * ch;
              if (cover < 0) {
                // the sky: the sun, low and slow
                const d = Math.hypot(px - sx, py - sy);
                if (d < R) put(w, L, c, r, G(7), 0.82 * room(w, i, 2), 3);
                else if (d < R * 1.9 && w.hash[i] < 0.45) put(w, L, c, r, G(4), 0.22 * (1 - (d - R) / (R * 0.9)) * room(w, i, 2), 3);
                continue;
              }
              const Ly = LAYERS[cover];
              const line = ridge[cover * cols + c];
              const depth = r - Math.floor(line);
              const inside = w.hasName && c >= box.c0 - 1 && c <= box.c1 + 1 && r >= box.r0 - 1 && r <= box.r1 + 1;
              const q = (inside ? 0.4 : 1) * (0.2 + 0.8 * room(w, i, 2));
              if (depth === 0) {
                const l = ridge[cover * cols + Math.max(0, c - 1)];
                const rr = ridge[cover * cols + Math.min(cols - 1, c + 1)];
                let g = G(oriented(Math.atan2((rr - l) * ch, 2 * cw)));
                if (l - line > 0.35 && rr - line > 0.35) g = G(11);
                let a = Ly.line;
                let slot = Ly.slot;
                for (let n = 0; live && n < echoes.length; n++) {
                  const e = echoes[n];
                  if (age < e.start || age - e.start >= 3.2) continue;
                  const ring = (age - e.start) * 170;
                  if (Math.abs(Math.hypot(px - e.x, py - e.y) - ring) < 11) {
                    a = Math.max(a, 0.95 * e.strength * (1 - (age - e.start) / 3.2));
                    slot = 3;
                  }
                }
                put(w, L, c, r, g, a * q, slot);
                continue;
              }
              // the slope below the line, dissolving into mist
              if (inside) continue;
              const p = Math.exp(-depth * 0.6);
              const mist = noise(c * 0.05 - t * 0.03 + cover * 7, r * 0.6, 4);
              if (depth > 1 && mist > 0.68 && w.hash[i] > 0.45) {
                put(w, L, c, r, G(10), 0.2 * (mist - 0.55) * 4 * q, 2);
                continue;
              }
              if (hash2(c, r, 51 + cover) < p * 0.7) put(w, L, c, r, G(p > 0.6 ? 6 : p > 0.3 ? 5 : 4), Ly.fill * (0.5 + p) * q, Ly.slot);
            }
          }
          sculpt(w, L, { color: (c, r) => (Math.hypot((c + 0.5) * cw - sx, (r + 0.5) * ch - sy) < R * 5 ? 3 : r > w.box.r1 - 1 ? 1 : 2), alpha: 1, odd: x.odd });
          // the echoes themselves
          for (const e of echoes) {
            if (age < e.start || age - e.start >= 3.2) continue;
            const u = (age - e.start) / 3.2;
            const R2 = (age - e.start) * 170;
            const steps = Math.min(160, Math.max(10, Math.ceil((TAU * R2) / (cw * 1.4))));
            const a = 0.55 * e.strength * (1 - u) ** 2;
            for (let j = 0; j < steps; j++) {
              const th = (j / steps) * TAU;
              const i = indexAt(w, e.x + Math.cos(th) * R2, e.y + Math.sin(th) * R2);
              if (i >= 0) put(w, L, i % cols, (i / cols) | 0, G(u < 0.2 ? 8 : 9), a * room(w, i, 1.5), 3);
            }
          }
        },
        touch(_w, tx, ty, age) {
          // a call, and the valley answering twice, fainter
          if (echoes.length > 9) echoes.splice(0, 3);
          for (let k = 0; k < 3; k++) echoes.push({ x: tx, y: ty, start: age + k * 0.5, strength: 0.6 ** k });
        },
      };
    },
  },
};

export const NATURE: Record<"sakura" | "leaves" | "fireflies" | "vines" | "bamboo" | "koi" | "butterflies" | "dandelion" | "surf" | "ridges", Piece> = {
  sakura,
  leaves,
  fireflies,
  vines,
  bamboo,
  koi,
  butterflies,
  dandelion,
  surf,
  ridges,
};
