import { rng } from "@/terminal/lib/seed";
import { oriented, put, putPx, sculpt } from "../draw";
import { clamp, easeOut, G, hash2, noise, smooth, type Layer, type World } from "../engine";
import type { Piece } from "./types";

/**
 * The party: ten artworks of things people bring out when something is worth
 * marking. Balloons tied to the letters, soap bubbles that slide round them,
 * paper streamers that drape over them, sparklers writing light, a mirror
 * ball, kites, a flock of paper cranes, lights out of focus, a row of
 * tealights and glitter that catches on the name.
 */

const TAU = Math.PI * 2;

// ───────── shared ─────────

/** The cell under a point, or -1 off the grid. */
function at(w: World, x: number, y: number): number {
  const c = Math.floor(x / w.cw);
  const r = Math.floor(y / w.ch);
  return c < 0 || r < 0 || c >= w.cols || r >= w.rows ? -1 : r * w.cols + c;
}

/** How much the art may show at a cell: it steps back where text sits and right against the letters. */
function room(w: World, i: number, near = 4, far = 24): number {
  if (i < 0) return 0;
  const q = 1 - w.quiet[i];
  return w.hasName ? q * smooth(near, far, w.dist[i]) : q;
}

/** A letter is here (as soon as the name is set, so things can land on it while it gathers). */
const solid = (w: World, i: number) => i >= 0 && w.cell[i] >= 0.45;

/** A thin line in the four strokes ─ ╲ │ ╱ (glyphs base … base + 3), slanted in cell space so it matches the glyphs. */
function stroke(w: World, L: Layer, x0: number, y0: number, x1: number, y1: number, base: number, a: number, col: number, near = 0, far = 12): void {
  const u = (x1 - x0) / w.cw;
  const v = (y1 - y0) / w.ch;
  const n = Math.max(1, Math.ceil(Math.hypot(u, v) * 1.5));
  const g = G(base + oriented(Math.atan2(v, u)));
  for (let k = 0; k <= n; k++) {
    const i = at(w, x0 + ((x1 - x0) * k) / n, y0 + ((y1 - y0) * k) / n);
    if (i < 0) continue;
    const c = i % w.cols;
    put(w, L, c, (i - c) / w.cols, g, a * room(w, i, near, far), col);
  }
}

/** The highest cell of each column of the name, left to right. */
function crowns(w: World): { c: number; r: number }[] {
  const out: { c: number; r: number }[] = [];
  if (!w.hasName) return out;
  const { box, cols, cell } = w;
  for (let c = box.c0; c <= box.c1; c++) {
    for (let r = box.r0; r <= box.r1; r++) {
      if (cell[r * cols + c] < 0.45) continue;
      out.push({ c, r });
      break;
    }
  }
  return out;
}

/** Faint fixed motes in the dark, so no stage is ever quite empty. */
function motes(w: World, L: Layer, t: number, above: number, glyph: number, a: number, col: number): void {
  const { hash, cols } = w;
  for (let i = 0; i < hash.length; i++) {
    const h = hash[i];
    if (h < above) continue;
    const c = i % cols;
    put(w, L, c, (i - c) / cols, glyph, a * (0.6 + 0.4 * Math.sin(t * 0.8 + h * 900)) * room(w, i), col);
  }
}

// ───────── balloons: tied to the letters, and drifting past ─────────

/** Quadrant blocks by their bits: 1 top left, 2 top right, 4 bottom left, 8 bottom right. */
const QUADS = ["▘", "▝", "▀", "▖", "▌", "▞", "▛", "▗", "▚", "▐", "▜", "▄", "▙", "▟", "█"];

/** A balloon's body in quadrant blocks (glyphs base … base + 14): an egg, a little fuller below, lit from the upper left. */
function egg(w: World, L: Layer, x: number, y: number, rx: number, a: number, col: number, base: number): void {
  const { cw, ch } = w;
  const ry = rx * 1.18;
  const below = ry * 1.12;
  const c0 = Math.max(0, Math.floor((x - rx) / cw));
  const c1 = Math.min(w.cols - 1, Math.floor((x + rx) / cw));
  const r0 = Math.max(0, Math.floor((y - ry) / ch));
  const r1 = Math.min(w.rows - 1, Math.floor((y + below) / ch));
  for (let r = r0; r <= r1; r++) {
    for (let c = c0; c <= c1; c++) {
      let bits = 0;
      for (let q = 0; q < 4; q++) {
        const qx = (c + 0.25 + 0.5 * (q & 1)) * cw - x;
        const qy = (r + 0.25 + 0.5 * (q >> 1)) * ch - y;
        const u = qx / rx;
        const v = qy / (qy > 0 ? below : ry);
        if (u * u + v * v < 1) bits |= 1 << q;
      }
      if (!bits) continue;
      const sx = ((c + 0.5) * cw - x) / rx + 0.45;
      const sy = ((r + 0.5) * ch - y) / ry + 0.5;
      const shade = 1 - 0.5 * clamp(Math.hypot(sx, sy) / 1.5);
      put(w, L, c, r, G(base + bits - 1), a * shade * room(w, r * w.cols + c, 0, 14), col);
    }
  }
}

const balloons: Piece = {
  name: "Helium",
  touch: "tap a balloon to let it go",
  light: { bg: "#0c0814", ink: "#5a4c70", a: "#ff7088", b: "#ffcb5c", c: "#86d4ff" },
  nameScale: 0.44,
  spec: {
    glyphs: [...QUADS, "─", "╲", "│", "╱", "▲", "·"],
    create(w, x) {
      const random = rng(x.seed);
      const STRING = 15;
      const KNOT = 19;
      const DOT = 20;
      const scale = w.cw / 8;
      const far = Array.from({ length: Math.round(clamp(w.w / 130, 2, 9) * w.motion.density) }, (_, k) => ({
        x: random() * w.w,
        y: random() * (w.h + 60),
        rx: (5 + random() * 5) * scale,
        vy: 7 + random() * 8,
        ph: random() * TAU,
        col: 1 + ((k + 1) % 3),
      }));
      interface Tied { c: number; r: number; lean: number; rx: number; len: number; col: number; since: number; x: number; y: number }
      interface Loose { x: number; y: number; rx: number; col: number; ph: number; start: number }
      let tied: Tied[] = [];
      const loose: Loose[] = [];
      let version = -1;
      let tint = 0;

      const tie = () => {
        tied = [];
        let anchors = crowns(w);
        // only the tops of the letters, not the valleys between them
        const high = anchors.reduce((m, a) => Math.min(m, a.r), Infinity);
        const outer = anchors.filter((a) => a.r <= high + 1);
        if (outer.length >= 3) anchors = outer;
        // nothing to tie them to yet: only the ones drifting by
        if (!anchors.length) return;
        const n = anchors.length < 3 ? 1 : clamp(Math.round(anchors.length / 12), 1, w.cols < 70 ? 3 : 5);
        for (let k = 0; k < n; k++) {
          const j = clamp(Math.round(((k + 0.5) / n) * (anchors.length - 1) + (random() - 0.5) * 3), 0, anchors.length - 1);
          const { c, r } = anchors[j];
          const rx = (12 + random() * 5) * scale;
          const ay = r * w.ch;
          const len = clamp(ay - rx * 1.5 - 4, rx * 1.4 + 10, (3.4 + random() * 1.6) * w.ch);
          tied.push({ c, r, lean: (k - (n - 1) / 2) * 7 * scale + (random() - 0.5) * 12, rx, len, col: [2, 3, 1][k % 3], since: -10, x: 0, y: 0 });
        }
      };

      /** A string hanging loose under a balloon, waving. */
      const tail = (L: Layer, bx: number, ky: number, t: number, ph: number, segs: number, a: number) => {
        let px = bx;
        let py = ky;
        for (let j = 1; j <= segs; j++) {
          const nx = bx + Math.sin(t * 1.3 + ph + j * 0.9) * 2.2 * j;
          const ny = ky + j * 8 * scale;
          stroke(w, L, px, py, nx, ny, STRING, a, 0, 0, 8);
          px = nx;
          py = ny;
        }
      };

      /** One balloon with its knot; returns where its string starts. */
      const balloon = (L: Layer, bx: number, by: number, rx: number, a: number, col: number) => {
        const kr = Math.floor((by + rx * 1.32) / w.ch) + 1;
        put(w, L, Math.floor(bx / w.cw), kr, G(KNOT), a * 0.85 * room(w, at(w, bx, kr * w.ch + 1), 0, 10), col);
        egg(w, L, bx, by, rx, a, col, 0);
        return (kr + 1) * w.ch;
      };

      return {
        step(w, L, dt, age) {
          const s = w.motion.speed;
          const t = age * s;
          if (version !== w.version) {
            version = w.version;
            tie();
          }
          motes(w, L, t, 0.988, G(DOT), 0.22, 0);
          for (const b of far) {
            b.y -= b.vy * dt * s;
            if (b.y < -b.rx * 3 - 40) {
              b.y = w.h + b.rx + 20 + random() * 50;
              b.x = random() * w.w;
            }
            const bx = b.x + Math.sin(t * 0.3 + b.ph) * 10;
            const ky = balloon(L, bx, b.y, b.rx, 0.34, b.col);
            tail(L, bx, ky - w.ch * 0.5, t, b.ph, 3, 0.16);
          }
          for (let j = loose.length - 1; j >= 0; j--) {
            const b = loose[j];
            const e = age - b.start;
            b.y -= (24 + 60 * Math.min(e, 2)) * dt * s;
            b.x += (Math.sin(t * 1.1 + b.ph) * 16 + 10) * dt * s;
            if (b.y < -b.rx * 3 - 70) {
              loose.splice(j, 1);
              continue;
            }
            const ky = balloon(L, b.x, b.y, b.rx, 0.95, b.col);
            tail(L, b.x, ky - w.ch * 0.5, t * 1.6, b.ph, 5, 0.42);
          }
          for (let k = 0; k < tied.length; k++) {
            const b = tied[k];
            const grown = b.since < 0 ? 1 : easeOut((age - b.since) / 1.6);
            if (grown <= 0 || age < b.since) continue;
            const ax = (b.c + 0.5) * w.cw;
            const ay = b.r * w.ch + 1;
            const sway = Math.sin(t * 0.7 + k * 1.9) * 6 + (noise(t * 0.25, k, 5) - 0.5) * 14;
            const rx = b.rx * (0.3 + 0.7 * grown);
            b.x = ax + (b.lean + sway) * (0.4 + 0.6 * grown);
            b.y = ay - b.len * (0.35 + 0.65 * grown) + Math.sin(t * 1.1 + k) * 2;
            const sy = balloon(L, b.x, b.y, rx, 0.95, b.col);
            // the string, bowing a little with the sway, down to the top of its letter
            let px = b.x;
            let py = sy;
            for (let j = 1; j <= 6; j++) {
              const f = j / 6;
              const nx = b.x + (ax - b.x) * f + Math.sin(f * Math.PI) * sway * 0.4;
              const ny = sy + (ay - sy) * f;
              stroke(w, L, px, py, nx, ny, STRING, 0.5, 0, 0, 8);
              px = nx;
              py = ny;
            }
          }
          sculpt(w, L, { color: 1, alpha: 1, odd: x.odd });
        },
        touch(w, tx, ty, age) {
          let best = -1;
          let near = 150 * scale;
          tied.forEach((b, k) => {
            if (age < b.since + 1.2) return;
            const d = Math.hypot(b.x - tx, b.y - ty);
            if (d < near) {
              near = d;
              best = k;
            }
          });
          if (best >= 0) {
            const b = tied[best];
            loose.push({ x: b.x, y: b.y, rx: b.rx, col: b.col, ph: random() * TAU, start: age });
            // a new one on the same letter, in another colour, after a moment
            b.since = age + 2.2;
            b.col = 1 + ((b.col + tint++) % 3);
          } else {
            loose.push({ x: tx, y: Math.min(ty, w.h - 20), rx: (9 + random() * 4) * scale, col: 1 + (tint++ % 3), ph: random() * TAU, start: age });
          }
          if (loose.length > 6) loose.shift();
        },
      };
    },
  },
};

// ───────── bubbles: soap film, sliding round the name ─────────

const bubbles: Piece = {
  name: "Soap film",
  touch: "tap to pop one",
  light: { bg: "#04101a", ink: "#2d5468", a: "#a6ecff", b: "#d8b4ff", c: "#fff2cc" },
  spec: {
    // the rim: sides, top and bottom, the four shoulders, the slopes between them
    glyphs: ["(", ")", "─", "╭", "╮", "╰", "╯", "╱", "╲", "○", "◦", "°", "·", "✧", "'"],
    create(w, x) {
      const random = rng(x.seed);
      const ROUND = 9;
      const SMALL = 10;
      const DROP = 11;
      const DOT = 12;
      const GLINT = 13;
      const TICK = 14;
      /** The rim's glyph at an angle: by how steep it runs there, in cells, and which quarter it's in. */
      const rim = (th: number) => {
        const slope = Math.atan2(Math.abs(Math.cos(th)) / w.ch, Math.abs(Math.sin(th)) / w.cw);
        const right = Math.cos(th) > 0;
        const low = Math.sin(th) > 0;
        if (slope < 0.42) return 2;
        if (slope > 1.2) return right ? 1 : 0;
        if (slope < 0.62) return low ? (right ? 6 : 5) : right ? 4 : 3;
        return low === right ? 7 : 8;
      };
      const scale = w.cw / 8;
      interface B { x: number; y: number; vx: number; vy: number; R: number; rise: number; ph: number }
      const size = () => {
        const p = random();
        return (p < 0.45 ? 4 + random() * 5 : p < 0.82 ? 12 + random() * 10 : 24 + random() * 14) * scale;
      };
      const make = (y: number): B => ({ x: random() * w.w, y, vx: 0, vy: 0, R: size(), rise: 10 + random() * 14, ph: random() * TAU });
      const count = Math.round(clamp(w.w / 75, 4, 16) * w.motion.density);
      const all: B[] = Array.from({ length: count }, () => make(random() * (w.h + 40)));
      const respawn = (b: B) => Object.assign(b, make(w.h + 30 + random() * 60));
      // the spray from a popped bubble
      const SPRAY = 48;
      const dx = new Float32Array(SPRAY);
      const dy = new Float32Array(SPRAY);
      const dvx = new Float32Array(SPRAY);
      const dvy = new Float32Array(SPRAY);
      const dborn = new Float32Array(SPRAY).fill(-99);
      const dlife = new Float32Array(SPRAY).fill(0.5);
      const dcol = new Uint8Array(SPRAY);
      let next = 0;
      let flash = { x: 0, y: 0, at: -99 };

      const film = (c: number, r: number) => {
        const t = w.time * w.motion.speed;
        const sweep = (c + r * 0.6 - t * 9) % (w.cols + 50);
        if (sweep > 0 && sweep < 2.5) return 3;
        return Math.sin(c * 0.09 - r * 0.35 + t * 0.6) > 0.55 ? 2 : 1;
      };

      return {
        step(w, L, dt, age) {
          const s = w.motion.speed;
          const t = age * s;
          const { cols, rows, dist } = w;
          for (const b of all) {
            // drifting up on air of their own; the name is in the way, so they slide round it
            const tx = (noise(t * 0.2, b.ph, 3) - 0.5) * 26;
            b.vx += (tx - b.vx) * Math.min(1, dt * 1.2);
            b.vy += (-b.rise - b.vy) * Math.min(1, dt * 1.2);
            const i = at(w, b.x, b.y);
            if (w.hasName && i >= 0) {
              const reach = b.R + 12;
              const d = dist[i];
              if (d < reach) {
                const c = i % cols;
                const r = (i - c) / cols;
                let gx = dist[r * cols + Math.min(c + 1, cols - 1)] - dist[r * cols + Math.max(c - 1, 0)];
                let gy = dist[Math.min(r + 1, rows - 1) * cols + c] - dist[Math.max(r - 1, 0) * cols + c];
                if (Math.abs(gx) + Math.abs(gy) < 0.01) gy = b.y - w.center.y;
                const gl = Math.hypot(gx, gy) || 1;
                gx /= gl;
                gy /= gl;
                const push = (1 - d / reach) * 110;
                const side = b.x < w.center.x ? -1 : 1;
                b.vx += (gx * push + side * push * 0.7) * dt * 2;
                b.vy += gy * push * dt * 2;
              }
            }
            b.x += b.vx * dt * s;
            b.y += b.vy * dt * s;
            if (b.y < -b.R - 30 || b.x < -b.R - 60 || b.x > w.w + b.R + 60) respawn(b);
            // drawn
            if (b.R < 10) {
              const j = at(w, b.x, b.y);
              putPx(w, L, b.x, b.y, G(b.R < 6.5 * scale ? SMALL : ROUND), 0.62 * room(w, j, 0, 14), b.R < 7 * scale ? 1 : 2);
              continue;
            }
            const steps = Math.ceil((TAU * b.R) / 4);
            for (let j = 0; j < steps; j++) {
              const th = (j / steps) * TAU - Math.PI;
              const wob = b.R * (1 + 0.07 * Math.sin(2 * th + t * 2.1 + b.ph) + 0.04 * Math.sin(3 * th - t * 1.3 + b.ph));
              const i = at(w, b.x + wob * Math.cos(th), b.y + wob * Math.sin(th));
              if (i < 0) continue;
              const face = rim(th);
              const band = Math.sin(th * 2 + t * 0.8 + b.ph);
              const col = band > 0.4 ? 2 : band < -0.5 ? 1 : band > -0.05 && band < 0.12 ? 3 : 1;
              const lit = 0.5 + 0.32 * Math.cos(th + 2.36);
              const c = i % cols;
              put(w, L, c, (i - c) / cols, G(face), lit * room(w, i, 0, 14), col);
            }
            const gi = at(w, b.x - b.R * 0.45, b.y - b.R * 0.5);
            putPx(w, L, b.x - b.R * 0.45, b.y - b.R * 0.5, G(b.R > 20 * scale ? GLINT : TICK), 0.8 * room(w, gi, 0, 14), 3);
          }
          // the spray
          const fall = 150 * dt * s;
          for (let k = 0; k < SPRAY; k++) {
            const e = (age - dborn[k]) / dlife[k];
            if (e < 0 || e > 1) continue;
            dvy[k] += fall;
            dx[k] += dvx[k] * dt * s;
            dy[k] += dvy[k] * dt * s;
            putPx(w, L, dx[k], dy[k], G(e < 0.3 ? TICK : e < 0.7 ? DOT : DROP), (1 - e) * 0.9, dcol[k]);
          }
          if (age - flash.at < 0.14) putPx(w, L, flash.x, flash.y, G(GLINT), 1, 3);
          sculpt(w, L, { color: film, alpha: 1, odd: x.odd });
        },
        touch(_w, tx, ty, age) {
          let best = all[0];
          let near = Infinity;
          for (const b of all) {
            const d = Math.max(0, Math.hypot(b.x - tx, b.y - ty) - b.R);
            if (d < near) {
              near = d;
              best = b;
            }
          }
          const n = best.R < 10 ? 8 : 16;
          for (let j = 0; j < n; j++) {
            const k = next++ % SPRAY;
            const th = (j / n) * TAU + random() * 0.4;
            dx[k] = best.x + Math.cos(th) * best.R;
            dy[k] = best.y + Math.sin(th) * best.R;
            const v = 50 + random() * 80;
            dvx[k] = Math.cos(th) * v;
            dvy[k] = Math.sin(th) * v - 30;
            dborn[k] = age;
            dlife[k] = 0.4 + random() * 0.4;
            dcol[k] = 1 + (j % 3);
          }
          flash = { x: best.x, y: best.y, at: age };
          respawn(best);
        },
      };
    },
  },
};

// ───────── streamers: paper ribbons that fall, twist and drape over the letters ─────────

const streamers: Piece = {
  name: "Serpentine",
  touch: "tap to throw a streamer",
  light: { bg: "#0d0911", ink: "#5a4a5e", a: "#ff6aa8", b: "#5ce0c4", c: "#ffe070" },
  spec: {
    glyphs: ["─", "╲", "│", "╱", "━", "╲", "┃", "╱", "·", "˙"],
    create(w, x) {
      const random = rng(x.seed);
      const HEAVY = 4;
      const DOT = 8;
      const scale = w.cw / 8;
      const N = 26;
      const seg = 5.5 * scale;
      const count = Math.round(clamp(w.w / 90, 3, 13) * w.motion.density);
      const S = count + 3;
      const px = new Float32Array(S * N);
      const py = new Float32Array(S * N);
      const ox = new Float32Array(S * N);
      const oy = new Float32Array(S * N);
      const born = new Float32Array(S);
      const life = new Float32Array(S);
      const ph = new Float32Array(S);
      const col = new Uint8Array(S);
      const thrown = new Float32Array(S).fill(-99);
      /** How tightly each one curls: paper that remembers being rolled up. */
      const curl = new Float32Array(S);
      let clock = 0;
      let tint = 0;

      /** The turn a streamer wants between one piece and the next, curling one way and then the other. */
      const bend = (k: number, j: number, t: number) => curl[k] * Math.sin(j * 0.3 + ph[k] + t * 0.25);

      /** A new streamer, in its curls, at a point, moving (the far end faster, so a throw unrolls). */
      const spawn = (k: number, x0: number, y0: number, vx: number, vy: number) => {
        ph[k] = random() * TAU;
        curl[k] = 0.32 + random() * 0.26;
        let a = random() * TAU;
        let x1 = x0;
        let y1 = y0;
        for (let j = 0; j < N; j++) {
          const n = k * N + j;
          if (j) {
            a += bend(k, j, clock);
            x1 += Math.cos(a) * seg;
            y1 += Math.sin(a) * seg;
          }
          px[n] = x1;
          py[n] = y1;
          const f = 0.35 + 0.65 * (j / N);
          ox[n] = px[n] - (vx * f) / 30;
          oy[n] = py[n] - (vy * f) / 30;
        }
        born[k] = clock;
        life[k] = 13 + random() * 10;
        col[k] = [2, 3, 2, 3, 1][tint++ % 5];
      };
      const fromAbove = (k: number) => spawn(k, random() * w.w, -N * seg * 0.5 - random() * w.h * 0.5, (random() - 0.5) * 20, 0);
      for (let k = 0; k < S; k++) {
        if (k < count) spawn(k, random() * w.w, -random() * w.h * 1.1, 0, 0);
        else born[k] = -1e9;
      }

      const simulate = (dt: number, t: number) => {
        const { cols } = w;
        const h = dt;
        for (let k = 0; k < S; k++) {
          if (born[k] < -1e8) continue;
          const loose = clamp(1 - (clock - thrown[k]) / 1.3);
          const damp = Math.pow(0.93 + 0.05 * loose, dt * 30);
          const wind = (noise(t * 0.2, k, 9) - 0.5) * 50;
          for (let j = 0; j < N; j++) {
            const n = k * N + j;
            const vx = (px[n] - ox[n]) * damp;
            const vy = (py[n] - oy[n]) * damp;
            ox[n] = px[n];
            oy[n] = py[n];
            const flutter = Math.sin(t * 3 + j * 0.55 + ph[k]) * 34;
            px[n] += vx + (wind + flutter) * h * h;
            py[n] += vy + 90 * h * h;
          }
          for (let it = 0; it < 3; it++) {
            // the curl, a gentle pull towards the shape it was rolled in
            for (let j = 1; j < N - 1; j++) {
              const a = k * N + j;
              const ex = px[a] - px[a - 1];
              const ey = py[a] - py[a - 1];
              const d = Math.hypot(ex, ey) || 1;
              const turn = bend(k, j + 1, t);
              const cs = Math.cos(turn);
              const sn = Math.sin(turn);
              px[a + 1] += (px[a] + ((ex * cs - ey * sn) / d) * seg - px[a + 1]) * 0.12;
              py[a + 1] += (py[a] + ((ex * sn + ey * cs) / d) * seg - py[a + 1]) * 0.12;
            }
            for (let j = 0; j < N - 1; j++) {
              const a = k * N + j;
              const b = a + 1;
              const ex = px[b] - px[a];
              const ey = py[b] - py[a];
              const d = Math.hypot(ex, ey) || 1;
              const f = ((d - seg) / d) * 0.5;
              px[a] += ex * f;
              py[a] += ey * f;
              px[b] -= ex * f;
              py[b] -= ey * f;
            }
          }
          // landing on the letters: from above it rests on top; from the side it's stopped
          let below = 0;
          for (let j = 0; j < N; j++) {
            const n = k * N + j;
            if (py[n] > w.h + 12) below++;
            const i = at(w, px[n], py[n]);
            if (!solid(w, i)) continue;
            const p = at(w, ox[n], oy[n]);
            if (solid(w, p)) continue;
            if (oy[n] < Math.floor(i / cols) * w.ch) {
              let top = i;
              while (top - cols >= 0 && solid(w, top - cols)) top -= cols;
              py[n] = Math.floor(top / cols) * w.ch - 0.5;
              oy[n] = py[n];
              ox[n] = px[n] - (px[n] - ox[n]) * 0.15;
            } else {
              px[n] = ox[n];
            }
          }
          if (below === N || clock - born[k] > life[k] + 1.6 || px[k * N] < -w.w * 0.3 || px[k * N] > w.w * 1.3) {
            if (k < count) fromAbove(k);
            else born[k] = -1e9;
          }
        }
      };
      // fall for a while before anyone looks, so the first picture already has some draped
      for (let f = 0; f < 150; f++) {
        clock += 1 / 30;
        simulate(1 / 30, clock);
      }
      const start = clock;

      return {
        step(w, L, dt, age) {
          const s = w.motion.speed;
          const h = Math.min(dt, 1 / 20) * s;
          clock = start + age * s;
          simulate(h, clock);
          const t = clock;
          for (let k = 0; k < S; k++) {
            if (born[k] < -1e8) continue;
            const fade = 1 - smooth(life[k], life[k] + 1.5, clock - born[k]);
            if (fade <= 0) continue;
            for (let j = 0; j < N - 1; j++) {
              const n = k * N + j;
              const ex = px[n + 1] - px[n];
              const ey = py[n + 1] - py[n];
              // the paper turns as it falls: face on it's broad and bright, edge on a thread
              const twist = Math.cos(j * 0.5 + t * 1.7 + ph[k]);
              const i = at(w, px[n], py[n]);
              if (i < 0) continue;
              const ori = oriented(Math.atan2(ey / w.ch, ex / w.cw));
              const flat = Math.abs(twist);
              const g = flat < 0.15 ? G(DOT) : G((flat > 0.6 ? HEAVY : 0) + ori);
              const a = (twist > 0 ? 0.45 + 0.55 * flat : 0.3 + 0.35 * flat) * fade * room(w, i, 0, 9);
              const c = i % w.cols;
              put(w, L, c, (i - c) / w.cols, g, a, col[k]);
            }
          }
          sculpt(w, L, { color: 1, alpha: 1, odd: x.odd });
        },
        touch(w, tx, ty) {
          // throw one: it leaves the hand rolled up and unrolls in the air
          let k = count;
          for (let j = count; j < S; j++) if (born[j] < born[k]) k = j;
          const side = tx < w.w / 2 ? 1 : -1;
          spawn(k, tx, ty, side * (90 + random() * 80), -(220 + random() * 120));
          curl[k] = 0.6;
          thrown[k] = clock;
          life[k] = 9 + random() * 6;
        },
      };
    },
  },
};

// ───────── sparklers: light written in the air, sparks spitting off ─────────

const sparklers: Piece = {
  name: "Light writing",
  touch: "tap for sparks",
  light: { bg: "#08060c", ink: "#4b4256", a: "#ffd27a", b: "#ff7f4a", c: "#fff7e8" },
  spec: {
    glyphs: ["─", "╲", "│", "╱", "·", "✺", "✶", "*", "+", "'", "×", "˙"],
    create(w, x) {
      const random = rng(x.seed);
      const DOT = 4;
      const TIP = 5;
      const STAR = 6;
      const ASTER = 7;
      const PLUS = 8;
      const TICK = 9;
      const CROSS = 10;
      const n = w.w < 560 ? 2 : 3;
      const scale = w.cw / 8;
      // each one circles the name on its own orbit, writing curls as it goes
      const tips = Array.from({ length: n }, (_, k) => ({
        ph: (k / n) * TAU + random() * 0.6,
        dir: k % 2 ? -1 : 1,
        om: 0.42 + random() * 0.14,
        loops: 15 + Math.floor(random() * 7),
        curl: (22 + random() * 8) * scale,
        lane: k / Math.max(1, n - 1),
        rx: 0,
        ry: 0,
        x: NaN,
        y: NaN,
        owed: 0,
      }));
      const cells = w.cols * w.rows;
      const trail = new Float32Array(cells);
      const way = new Uint8Array(cells);
      const MAX = 280;
      const sx = new Float32Array(MAX);
      const sy = new Float32Array(MAX);
      const svx = new Float32Array(MAX);
      const svy = new Float32Array(MAX);
      const sborn = new Float32Array(MAX).fill(-99);
      const slife = new Float32Array(MAX).fill(1);
      const fork = new Uint8Array(MAX);
      let next = 0;
      let version = -1;

      const place = () => {
        const hw = w.hasName ? ((w.box.c1 - w.box.c0 + 1) * w.cw) / 2 : w.w * 0.25;
        const hh = w.hasName ? ((w.box.r1 - w.box.r0 + 1) * w.ch) / 2 : w.h * 0.15;
        for (const p of tips) {
          p.rx = Math.min(hw + (26 + 26 * p.lane) * scale, w.w * 0.47);
          p.ry = Math.min(hh + w.ch * (1.5 + p.lane * 0.9), w.h * 0.42);
        }
      };
      const where = (p: (typeof tips)[number], t: number) => {
        const th = p.dir * p.om * t + p.ph;
        const loop = th * p.loops;
        return [w.center.x + p.rx * Math.cos(th) + p.curl * Math.cos(loop), w.center.y + p.ry * Math.sin(th) + p.curl * 0.8 * Math.sin(loop)];
      };
      /** Moves a tip to time t, in small steps, writing as it goes. */
      const move = (p: (typeof tips)[number], t0: number, t1: number) => {
        for (let q = 1; q <= 5; q++) {
          const [nx, ny] = where(p, t0 + ((t1 - t0) * q) / 5);
          if (!Number.isNaN(p.x)) write(p.x, p.y, nx, ny);
          p.x = nx;
          p.y = ny;
        }
      };
      /** Writes light along the way a tip moved. */
      const write = (x0: number, y0: number, x1: number, y1: number) => {
        const u = (x1 - x0) / w.cw;
        const v = (y1 - y0) / w.ch;
        const steps = Math.max(1, Math.ceil(Math.hypot(u, v) * 2));
        const ori = oriented(Math.atan2(v, u));
        for (let k = 1; k <= steps; k++) {
          const i = at(w, x0 + ((x1 - x0) * k) / steps, y0 + ((y1 - y0) * k) / steps);
          if (i < 0) continue;
          trail[i] = 1;
          way[i] = ori;
        }
      };
      const spark = (x0: number, y0: number, th: number, v: number, life: number, age: number, forks: boolean) => {
        const k = next++ % MAX;
        sx[k] = x0;
        sy[k] = y0;
        svx[k] = Math.cos(th) * v;
        svy[k] = Math.sin(th) * v;
        sborn[k] = age;
        slife[k] = life;
        fork[k] = forks ? 1 : 0;
      };
      const glow = (c: number, r: number) => {
        let d = Infinity;
        const px = (c + 0.5) * w.cw;
        const py = (r + 0.5) * w.ch;
        for (const p of tips) d = Math.min(d, Math.hypot(p.x - px, p.y - py));
        return d < 46 ? 3 : d < 140 ? 1 : 2;
      };

      return {
        step(w, L, dt, age) {
          const s = w.motion.speed;
          const t = age * s;
          if (version !== w.version) {
            const first = version < 0;
            version = w.version;
            place();
            if (first) {
              // a second and a half of writing already in the air
              for (let f = 45; f > 0; f--) {
                const decay = Math.exp(-1.3 / 30);
                for (let i = 0; i < cells; i++) trail[i] *= decay;
                for (const p of tips) move(p, t - ((f + 1) / 30) * s, t - (f / 30) * s);
              }
            }
          }
          const decay = Math.exp(-1.05 * dt * s);
          for (const p of tips) {
            move(p, t - dt * s, t);
            p.owed += dt * s * 46 * w.motion.density;
            while (p.owed >= 1) {
              p.owed--;
              spark(p.x, p.y, random() * TAU, 30 + random() * 110, 0.2 + random() * 0.45, age, random() < 0.22);
            }
          }
          // the light that's been written, cooling from white through gold to ember
          for (let i = 0; i < cells; i++) {
            let v = trail[i];
            if (v < 0.04) {
              trail[i] = 0;
              continue;
            }
            v *= decay;
            trail[i] = v;
            const c = i % w.cols;
            put(w, L, c, (i - c) / w.cols, G(v < 0.22 ? DOT : way[i]), (0.2 + 0.8 * v) * room(w, i, 0, 18), v > 0.72 ? 3 : v > 0.36 ? 1 : 2);
          }
          // the sparks
          const drag = Math.exp(-2.4 * dt * s);
          for (let k = 0; k < MAX; k++) {
            const e = (age - sborn[k]) / slife[k];
            if (e < 0 || e > 1) continue;
            svx[k] *= drag;
            svy[k] = svy[k] * drag + 110 * dt * s;
            sx[k] += svx[k] * dt * s;
            sy[k] += svy[k] * dt * s;
            if (fork[k] && e > 0.5) {
              fork[k] = 0;
              const th = Math.atan2(svy[k], svx[k]);
              spark(sx[k], sy[k], th + 0.7, 60, 0.18, age, false);
              spark(sx[k], sy[k], th - 0.7, 60, 0.18, age, false);
            }
            const i = at(w, sx[k], sy[k]);
            const g = e < 0.2 ? ASTER : e < 0.45 ? PLUS : e < 0.7 ? (k % 3 ? CROSS : TICK) : DOT;
            putPx(w, L, sx[k], sy[k], G(g), (1 - e * 0.8) * room(w, i, 0, 10), e < 0.3 ? 3 : e < 0.65 ? 1 : 2);
          }
          for (const p of tips) putPx(w, L, p.x, p.y, G(Math.sin(t * 23 + p.ph) > 0 ? TIP : STAR), 1, 3);
          sculpt(w, L, { color: glow, alpha: 1, odd: x.odd });
        },
        touch(_w, tx, ty, age) {
          for (let j = 0; j < 70; j++) spark(tx, ty, random() * TAU, 70 + random() * 190, 0.4 + random() * 0.6, age, random() < 0.3);
          for (let j = 0; j < 10; j++) {
            const th = (j / 10) * TAU + random() * 0.3;
            const len = (26 + random() * 26) * scale;
            write(tx + Math.cos(th) * 6, ty + Math.sin(th) * 6, tx + Math.cos(th) * len, ty + Math.sin(th) * len * 0.8);
          }
        },
      };
    },
  },
};

// ───────── disco: a mirror ball's light sweeping over everything ─────────

const disco: Piece = {
  name: "Mirror ball",
  touch: "tap to spin it faster",
  light: { bg: "#0b0719", ink: "#4e4378", a: "#e4e0ff", b: "#ff62cf", c: "#5ef0ff" },
  spec: {
    glyphs: ["░", "▒", "▓", "█", "│", "●", "•", "∙", "·", "✦"],
    create(w, x) {
      const random = rng(x.seed);
      const WIRE = 4;
      const BIG = 5;
      const MID = 6;
      const SMALL = 7;
      const DOT = 8;
      const GLINT = 9;
      const cells = w.cols * w.rows;
      const lit = new Float32Array(cells);
      const hue = new Uint8Array(cells);
      const count = Math.round(clamp(80 * w.motion.density, 44, 110));
      const spots = Array.from({ length: count }, (_, k) => ({
        lon: random() * TAU,
        lat: 0.02 + random() * 0.96,
        big: random() < 0.3,
        col: [2, 3, 2, 3, 1][k % 5],
      }));
      let rot = random() * TAU;
      let spin = 0;
      let flash = 0;
      let version = -1;
      const ball = { x: 0, y: 0, R: 0 };
      const place = () => {
        ball.R = clamp(w.h * 0.1, 15, 34);
        ball.x = w.w / 2;
        const above = (w.hasName ? w.box.r0 : w.rows * 0.4) * w.ch;
        ball.y = clamp(above * 0.45, ball.R * 0.35, Math.max(ball.R * 0.35, above - ball.R - 6));
      };
      const shine = (_c: number, _r: number, i: number) => (lit[i] > 0.3 ? hue[i] : 1);

      return {
        step(w, L, dt) {
          const s = w.motion.speed;
          if (version !== w.version) {
            version = w.version;
            place();
          }
          rot += dt * s * (0.22 + spin);
          spin *= Math.exp(-dt * 0.7);
          flash *= Math.exp(-dt * 3);
          lit.fill(0);
          const { cw, ch, cols, rows } = w;
          // the spots, thrown round the room: the half facing you, sweeping across, fading at the sides
          const K = w.w * 0.56;
          for (let k = 0; k < spots.length; k++) {
            const sp = spots[k];
            let lam = (sp.lon + rot) % TAU;
            if (lam > Math.PI) lam -= TAU;
            if (Math.abs(lam) > 1.5) continue;
            const cl = Math.cos(lam);
            const sx = ball.x + K * Math.sin(lam);
            const sy = sp.lat * w.h + (1 - cl) * (sp.lat - 0.5) * w.h * 0.2;
            if (sx < -20 || sx > w.w + 20) continue;
            const size = (sp.big ? 1.5 : 1) * (0.8 + 0.4 * cl);
            const bright = Math.min(1, (0.55 + 0.45 * cl) * (1 + flash * 0.5));
            const rx = 6 * size;
            const ry = 7 * size;
            const c0 = Math.max(0, Math.floor((sx - rx) / cw));
            const c1 = Math.min(cols - 1, Math.floor((sx + rx) / cw));
            const r0 = Math.max(0, Math.floor((sy - ry) / ch));
            const r1 = Math.min(rows - 1, Math.floor((sy + ry) / ch));
            for (let r = r0; r <= r1; r++) {
              for (let c = c0; c <= c1; c++) {
                const u = ((c + 0.5) * cw - sx) / rx;
                const v = ((r + 0.5) * ch - sy) / ry;
                const q = 1 - u * u - v * v;
                if (q <= 0) continue;
                const i = r * cols + c;
                const val = bright * (0.35 + 0.65 * q);
                if (val > lit[i]) {
                  lit[i] = val;
                  hue[i] = sp.col;
                }
              }
            }
            // a faint beam back to the ball, through the haze
            if (k % 5 === 0 && Math.abs(lam) < 0.7) {
              const steps = Math.floor(Math.hypot(sx - ball.x, sy - ball.y) / 16);
              for (let j = 2; j < steps; j++) {
                const f = j / steps;
                const bx = ball.x + (sx - ball.x) * f;
                const by = ball.y + (sy - ball.y) * f;
                putPx(w, L, bx, by, G(DOT), 0.12 * f * room(w, at(w, bx, by), 0, 20), sp.col);
              }
            }
          }
          for (let i = 0; i < cells; i++) {
            const v = lit[i];
            if (v < 0.06 || w.cell[i] >= 0.45) continue;
            const c = i % cols;
            // nothing lands on the ball itself
            const bu = ((c + 0.5) * cw - ball.x) / (ball.R + cw * 0.5);
            const bv = ((Math.floor(i / cols) + 0.5) * ch - ball.y) / (ball.R + ch * 0.3);
            if (bu * bu + bv * bv < 1) continue;
            put(w, L, c, (i - c) / cols, G(v > 0.78 ? BIG : v > 0.5 ? MID : v > 0.25 ? SMALL : DOT), (0.3 + 0.7 * v) * room(w, i, 0, 10), hue[i]);
          }
          // the ball and its wire
          for (let r = 0; r < Math.floor((ball.y - ball.R) / ch); r++) put(w, L, Math.floor(ball.x / cw), r, G(WIRE), 0.4, 0);
          const c0 = Math.max(0, Math.floor((ball.x - ball.R) / cw));
          const c1 = Math.min(cols - 1, Math.floor((ball.x + ball.R) / cw));
          const r0 = Math.max(0, Math.floor((ball.y - ball.R) / ch));
          const r1 = Math.min(rows - 1, Math.floor((ball.y + ball.R) / ch));
          for (let r = r0; r <= r1; r++) {
            for (let c = c0; c <= c1; c++) {
              const u = ((c + 0.5) * cw - ball.x) / ball.R;
              const v = ((r + 0.5) * ch - ball.y) / ball.R;
              const q = u * u + v * v;
              if (q > 1) continue;
              const nz = Math.sqrt(1 - q);
              const lon = Math.atan2(u, nz) + rot;
              const lat = Math.asin(clamp(v, -1, 1));
              const fi = ((Math.floor(lon / (TAU / 18)) % 18) + 18) % 18;
              const fj = Math.floor((lat + Math.PI / 2) / (Math.PI / 9));
              const facet = hash2(fi, fj, 31);
              const shade = nz * (0.35 + 0.65 * facet);
              if (facet > 0.84 && Math.sin(rot * 7 + facet * 60) > 0.6 - flash) {
                put(w, L, c, r, G(GLINT), 1, 3);
                continue;
              }
              put(w, L, c, r, G(shade < 0.3 ? 0 : shade < 0.55 ? 1 : shade < 0.8 ? 2 : 3), 0.5 + 0.45 * nz, 1);
            }
          }
          sculpt(w, L, { color: shine, alpha: 1, odd: x.odd });
        },
        touch() {
          spin = Math.min(spin + 1.5, 4.5);
          flash = 1;
        },
      };
    },
  },
};

// ───────── kites: high up on long strings, tails in the wind ─────────

const kites: Piece = {
  name: "Kite weather",
  touch: "tap for a gust",
  light: { bg: "#06111a", ink: "#3c5a6e", a: "#ff8a5c", b: "#6fe0b4", c: "#ffe48a" },
  spec: {
    glyphs: ["─", "╲", "│", "╱", "▒", "░", "×", "·", "~", "-"],
    create(w, x) {
      const random = rng(x.seed);
      const FILL = 4;
      const FAINT = 5;
      const BOW = 6;
      const DOT = 7;
      const WAVE = 8;
      const DASH = 9;
      const scale = w.cw / 8;
      const n = w.w < 560 ? 2 : clamp(Math.round((w.w / 340) * w.motion.density) + 1, 2, 4);
      const kites = Array.from({ length: n }, (_, k) => {
        const u = (k + 0.5) / n + (random() - 0.5) * (0.5 / n);
        return {
          u,
          v: 0.12 + random() * 0.16,
          s: clamp(w.h * 0.11, 15, 40) * (0.85 + random() * 0.3),
          ph: random() * TAU,
          a: 1 + (k % 2),
          b: 2 - (k % 2),
          anchor: u - 0.25 - random() * 0.15,
          tail: 9 + Math.floor(random() * 5),
          x: 0,
          y: 0,
          th: 0,
        };
      });
      const POOL = 16;
      const ambient = Math.round(clamp(4 * w.motion.density, 2, 6));
      const wx = new Float32Array(POOL);
      const wy = new Float32Array(POOL);
      const wlen = new Float32Array(POOL);
      const wv = new Float32Array(POOL);
      const wa = new Float32Array(POOL);
      for (let k = 0; k < POOL; k++) {
        wx[k] = k < ambient ? random() * w.w : -1e5;
        wy[k] = random() * w.h;
        wlen[k] = (30 + random() * 60) * scale;
        wv[k] = 90 + random() * 70;
        wa[k] = 0.16;
      }
      let next = ambient;
      let gust = 0;
      let push = 0;

      const kite = (L: Layer, kx: number, ky: number, s: number, th: number, ca: number, cb: number) => {
        const hw = s * 0.72;
        const t1 = s * 0.72;
        const t2 = s * 1.45;
        const cos = Math.cos(th);
        const sin = Math.sin(th);
        const reach = t2 + w.cw;
        const c0 = Math.max(0, Math.floor((kx - reach) / w.cw));
        const c1 = Math.min(w.cols - 1, Math.floor((kx + reach) / w.cw));
        const r0 = Math.max(0, Math.floor((ky - reach) / w.ch));
        const r1 = Math.min(w.rows - 1, Math.floor((ky + reach) / w.ch));
        const edge = 1 - Math.min(0.45, (w.cw * 1.1) / hw);
        for (let r = r0; r <= r1; r++) {
          for (let c = c0; c <= c1; c++) {
            const dx = (c + 0.5) * w.cw - kx;
            const dy = (r + 0.5) * w.ch - ky;
            const u = dx * cos + dy * sin;
            const v = -dx * sin + dy * cos;
            const e = Math.abs(u) / hw + (v < 0 ? -v / t1 : v / t2);
            if (e > 1) continue;
            const i = r * w.cols + c;
            const f = room(w, i, 0, 12);
            const col = u < 0 ? ca : cb;
            if (e > edge) {
              // the edge it sits on, turned with the kite
              const ex = v < 0 ? hw : u > 0 ? -hw : hw;
              const ey = v < 0 ? (u > 0 ? t1 : -t1) : t2;
              const gx = ex * cos - ey * sin;
              const gy = ex * sin + ey * cos;
              put(w, L, c, r, G(oriented(Math.atan2(gy / w.ch, gx / w.cw))), 0.95 * f, col);
            } else {
              put(w, L, c, r, G(v < 0 ? FILL : FAINT), 0.7 * f, col);
            }
          }
        }
      };

      return {
        step(w, L, dt, age) {
          const s = w.motion.speed;
          const t = age * s;
          push *= Math.exp(-dt * 0.9);
          gust += (push - gust) * Math.min(1, dt * 4);
          const W = noise(t * 0.18, 3.3, 7);
          const blow = 0.6 + W + gust * 2;
          // wind, in streaks that part round the name
          for (let k = 0; k < POOL; k++) {
            if (wx[k] < -1e4) continue;
            wx[k] += wv[k] * blow * dt * s;
            const head = at(w, wx[k], wy[k]);
            if (w.hasName && head >= 0 && w.dist[head] < 30) wy[k] += Math.sign(wy[k] - w.center.y || 1) * (1 - w.dist[head] / 30) * 70 * dt * s;
            if (wx[k] - wlen[k] > w.w) {
              if (k < ambient) {
                wx[k] = -random() * w.w * 0.4;
                wy[k] = random() * w.h;
                wa[k] = 0.16;
              } else wx[k] = -1e5;
              continue;
            }
            const steps = Math.ceil(wlen[k] / w.cw);
            for (let j = 0; j < steps; j++) {
              const px = wx[k] - j * w.cw;
              const py = wy[k] + Math.sin(px * 0.03 + t * 2 + k) * 3;
              const taper = Math.sin((j / steps) * Math.PI);
              const i = at(w, px, py);
              putPx(w, L, px, py, G(hash2(k, j, 5) < 0.3 ? WAVE : DASH), wa[k] * taper * room(w, i, 6, 26), 0);
            }
          }
          for (let k = 0; k < kites.length; k++) {
            const q = kites[k];
            const sc = q.s / 20;
            q.x = q.u * w.w + (W - 0.5) * 40 * sc + gust * 46 + Math.sin(t * 0.6 + q.ph) * 12 + (noise(t * 0.9, k, 2) - 0.5) * 16;
            q.y = q.v * w.h - (W - 0.5) * 16 - gust * 20 + Math.sin(t * 0.8 + q.ph * 1.3) * 7 + (noise(t * 1.1, k, 4) - 0.5) * 10;
            q.th = 0.18 * Math.sin(t * 0.9 + q.ph) + (W - 0.5) * 0.5 + gust * 0.4 + (noise(t * 1.4, k, 6) - 0.5) * 0.35;
            // the string, sagging down to someone below the picture
            const ax = q.anchor * w.w;
            const ay = w.h + 30;
            const mx = (ax + q.x) / 2;
            const my = (ay + q.y) / 2 + Math.hypot(ax - q.x, ay - q.y) * (0.12 - gust * 0.05);
            let lx = q.x;
            let ly = q.y;
            for (let j = 1; j <= 12; j++) {
              const f = j / 12;
              const nx = (1 - f) * (1 - f) * q.x + 2 * (1 - f) * f * mx + f * f * ax;
              const ny = (1 - f) * (1 - f) * q.y + 2 * (1 - f) * f * my + f * f * ay;
              stroke(w, L, lx, ly, nx, ny, 0, 0.3, 0, 4, 24);
              lx = nx;
              ly = ny;
            }
            // the tail, streaming out behind and fluttering
            const t2 = q.s * 1.45;
            let tx = q.x - t2 * Math.sin(q.th);
            let ty = q.y + t2 * Math.cos(q.th);
            const base = Math.PI / 2 + 0.45 + W * 0.4 + gust * 0.5;
            const segLen = 7 * scale;
            for (let j = 1; j <= q.tail; j++) {
              const ang = base + Math.sin(t * (6 + gust * 4) - j * 0.9 + q.ph) * (0.2 + 0.05 * j) * (0.5 + W + gust);
              const nx = tx + Math.cos(ang) * segLen;
              const ny = ty + Math.sin(ang) * segLen;
              stroke(w, L, tx, ty, nx, ny, 0, 0.62, j % 2 ? q.a : q.b, 0, 12);
              if (j % 3 === 2) putPx(w, L, nx, ny, G(BOW), 0.9 * room(w, at(w, nx, ny), 0, 12), 3);
              tx = nx;
              ty = ny;
            }
            kite(L, q.x, q.y, q.s, q.th, q.a, q.b);
            putPx(w, L, q.x, q.y + q.s * 0.15, G(DOT), 0.9, 3);
          }
          sculpt(w, L, { color: 3, alpha: 1, odd: x.odd });
        },
        touch(w, tx, ty) {
          push = Math.min(push + 1, 2.2);
          for (let j = 0; j < 7; j++) {
            const k = ambient + (next++ % (POOL - ambient));
            wx[k] = tx - random() * 80;
            wy[k] = ty + (random() - 0.5) * 90;
            wlen[k] = (40 + random() * 70) * (w.cw / 8);
            wv[k] = 260 + random() * 140;
            wa[k] = 0.42;
          }
        },
      };
    },
  },
};

// ───────── cranes: a slow flock of folded paper round the name ─────────

const cranes: Piece = {
  name: "Thousand cranes",
  touch: "tap to fold another",
  light: { bg: "#080b16", ink: "#404a6c", a: "#f3e9d6", b: "#ff6a4c", c: "#e9c27c" },
  spec: {
    // wings: up, level, down; the body; a strand's thread and small wings
    glyphs: ["╲", "╱", "─", "◆", "◇", "□", "┊", "╶", "╴", "·"],
    create(w, x) {
      const random = rng(x.seed);
      const UP_L = 0;
      const UP_R = 1;
      const LEVEL = 2;
      const BODY = 3;
      const HOLLOW = 4;
      const SHEET = 5;
      const THREAD = 6;
      const WING_L = 7;
      const WING_R = 8;
      const DOT = 9;
      const scale = w.cw / 8;
      const n = Math.round(clamp(w.w / 80, 5, 14) * w.motion.density);
      interface Crane { th: number; lane: number; ph: number; col: number; born: number; fx: number; fy: number }
      const flock: Crane[] = Array.from({ length: n }, (_, k) => ({
        // two loose flocks, on opposite sides
        th: (k % 2 ? Math.PI : 0) + (random() - 0.5) * 1.5,
        lane: random(),
        ph: random() * TAU,
        col: [2, 1, 1, 2, 3][k % 5],
        born: -99,
        fx: 0,
        fy: 0,
      }));
      const cap = n + 8;
      const OM = 0.11;

      const orbit = (q: Crane, t: number) => {
        const hw = w.hasName ? ((w.box.c1 - w.box.c0 + 1) * w.cw) / 2 : w.w * 0.2;
        const hh = w.hasName ? ((w.box.r1 - w.box.r0 + 1) * w.ch) / 2 : w.h * 0.12;
        const rx = hw + (34 + q.lane * 56) * scale;
        const ry = hh + w.ch * (1.3 + q.lane * 1.6);
        const th = q.th + t * OM + 0.15 * Math.sin(t * 0.27 + q.ph);
        return {
          x: w.center.x + rx * Math.cos(th) + (noise(t * 0.15, q.ph, 2) - 0.5) * 24,
          y: w.center.y + ry * Math.sin(th) + Math.sin(t * 0.5 + q.ph) * 5,
          depth: Math.sin(th),
          rx,
          ry,
        };
      };
      const draw = (L: Layer, px: number, py: number, frame: number, a: number, col: number, near: boolean) => {
        const i = at(w, px, py);
        if (i < 0) return;
        const f = room(w, i, 0, 14);
        const c = i % w.cols;
        const r = (i - c) / w.cols;
        put(w, L, c, r, G(near ? BODY : HOLLOW), a * f, col);
        const wa = a * 0.85 * f;
        if (!near) {
          put(w, L, c - 1, r, G(WING_L), wa, 1);
          put(w, L, c + 1, r, G(WING_R), wa, 1);
        } else if (frame > 0) {
          put(w, L, c - 1, r, G(UP_L), wa, 1);
          put(w, L, c + 1, r, G(UP_R), wa, 1);
        } else if (frame < 0) {
          put(w, L, c - 1, r, G(UP_R), wa, 1);
          put(w, L, c + 1, r, G(UP_L), wa, 1);
        } else {
          put(w, L, c - 1, r, G(LEVEL), wa, 1);
          put(w, L, c + 1, r, G(LEVEL), wa, 1);
        }
      };

      return {
        step(w, L, _dt, age) {
          const s = w.motion.speed;
          const t = age * s;
          motes(w, L, t, 0.99, G(DOT), 0.2, 0);
          // strands of folded cranes hanging at the sides, where there's room
          const side = w.hasName ? w.box.c0 * w.cw : w.w * 0.3;
          if (side > 56 * scale) {
            const bottom = w.h * 0.62;
            for (const k of [0, 1]) {
              const hx = k ? w.w - side * 0.45 : side * 0.45;
              for (let r = 0; r * w.ch < bottom; r++) {
                const py = (r + 0.5) * w.ch;
                const px = hx + Math.sin(t * 0.6 + k * 2 + py * 0.012) * 3 * (py / bottom);
                const i = at(w, px, py);
                const c = i % w.cols;
                if (r % 2 === 0 || r < 1) {
                  put(w, L, c, r, G(THREAD), 0.28 * room(w, i), 0);
                  continue;
                }
                const turn = Math.sin(t * 0.8 + r * 1.7 + k);
                const a = (0.55 + 0.3 * Math.abs(turn)) * room(w, i);
                put(w, L, c, r, G(turn > -0.3 ? BODY : HOLLOW), a, (r + k) % 4 === 1 ? 2 : 1);
                if (Math.abs(turn) > 0.35) {
                  put(w, L, c - 1, r, G(WING_L), a * 0.8, 1);
                  put(w, L, c + 1, r, G(WING_R), a * 0.8, 1);
                }
              }
            }
          }
          // the flock: far ones first, so the near ones are drawn over them
          for (let k = 0; k < flock.length; k++) {
            const q = flock[k];
            const o = orbit(q, t);
            const e = age - q.born;
            if (e < 0.9) {
              // being folded where it was tapped: a sheet, a diamond, a crane
              const i = at(w, q.fx, q.fy);
              if (i < 0) continue;
              const c = i % w.cols;
              const r = (i - c) / w.cols;
              if (e < 0.22) put(w, L, c, r, G(SHEET), 1, q.col);
              else if (e < 0.45) {
                put(w, L, c, r, G(HOLLOW), 1, q.col);
                put(w, L, c - 1, r - 1, G(UP_L), 0.5, 0);
                put(w, L, c + 1, r + 1, G(UP_L), 0.5, 0);
              } else {
                put(w, L, c, r, G(BODY), 1, q.col);
                put(w, L, c - 1, r, G(e < 0.65 ? LEVEL : UP_L), 1, 1);
                put(w, L, c + 1, r, G(e < 0.65 ? LEVEL : UP_R), 1, 1);
              }
              continue;
            }
            const join = easeOut((e - 0.9) / 2.4);
            const px = q.fx + (o.x - q.fx) * join;
            const py = q.fy + (o.y - q.fy) * join;
            const depth = q.born > 0 && join < 1 ? Math.max(o.depth, 1 - join) : o.depth;
            const glide = smooth(0.5, 0.7, noise(t * 0.35, k, 8));
            const beat = Math.sin(t * 5 + q.ph) * glide;
            draw(L, px, py, beat > 0.45 ? 1 : beat < -0.45 ? -1 : 0, 0.42 + 0.5 * (0.5 + 0.5 * depth), q.col, depth > -0.25);
          }
          sculpt(w, L, { color: 1, alpha: 1, odd: x.odd });
        },
        touch(w, tx, ty, age) {
          const t = age * w.motion.speed;
          const lane = random();
          const probe: Crane = { th: 0, lane, ph: 0, col: 1, born: 0, fx: 0, fy: 0 };
          const o = orbit(probe, 0);
          // join the orbit near where it was folded
          const th = Math.atan2((ty - w.center.y) / o.ry, (tx - w.center.x) / o.rx) - (t + 3.3 * w.motion.speed) * OM;
          flock.push({ th, lane, ph: random() * TAU, col: [2, 3, 1][flock.length % 3], born: age, fx: tx, fy: ty });
          if (flock.length > cap) flock.splice(n, 1);
        },
      };
    },
  },
};

// ───────── bokeh: party lights out of focus behind a name that isn't ─────────

const bokeh: Piece = {
  name: "Soft focus",
  touch: "tap to switch on a light",
  light: { bg: "#06070f", ink: "#3d4466", a: "#7ea6ff", b: "#ff8fb3", c: "#ffe3a3" },
  spec: {
    glyphs: ["·", "∙", "•", "●", "˙", "✦"],
    create(w, x) {
      const random = rng(x.seed);
      const SPECK = 4;
      const scale = w.cw / 8;
      const cells = w.cols * w.rows;
      const I = new Float32Array(cells);
      const M = new Float32Array(cells);
      const K = new Uint8Array(cells);
      interface Light { x: number; y: number; R: number; col: number; vx: number; vy: number; ph: number; b: number; born: number }
      const make = (k: number): Light => ({
        x: random() * w.w,
        y: random() * w.h,
        R: (18 + Math.pow(random(), 1.3) * 44) * scale,
        col: 1 + (k % 3),
        vx: (random() - 0.5) * 7,
        vy: -2 - random() * 5,
        ph: random() * TAU,
        b: 0.32 + random() * 0.3,
        born: -1,
      });
      const n = Math.round(clamp((w.w * w.h) / 12000, 8, 26) * w.motion.density);
      const lights: Light[] = Array.from({ length: n }, (_, k) => make(k));
      const cap = n + 6;
      let tint = 0;

      return {
        step(w, L, dt, age) {
          const s = w.motion.speed;
          const t = age * s;
          const { cw, ch, cols, rows } = w;
          I.fill(0);
          M.fill(0);
          for (const p of lights) {
            p.x += (p.vx + (noise(t * 0.1, p.ph, 1) - 0.5) * 10) * dt * s;
            p.y += p.vy * dt * s;
            const m = p.R + 10;
            if (p.y < -m) p.y += w.h + 2 * m;
            if (p.x < -m) p.x += w.w + 2 * m;
            if (p.x > w.w + m) p.x -= w.w + 2 * m;
            // each light drifts in and out of focus: smaller and brighter, larger and fainter
            const focus = 0.5 + 0.5 * Math.sin(t * 0.16 + p.ph);
            let R = p.R * (0.6 + 0.4 * focus);
            let b = p.b * Math.pow(p.R / R, 0.7) * (0.9 + 0.1 * Math.sin(t * 0.7 + p.ph * 3));
            if (p.born >= 0) {
              const g = easeOut((age - p.born) / 0.9);
              R *= 0.12 + 0.88 * g;
              b *= 1 + 1.3 * (1 - g);
            }
            const c0 = Math.max(0, Math.floor((p.x - R) / cw));
            const c1 = Math.min(cols - 1, Math.floor((p.x + R) / cw));
            const r0 = Math.max(0, Math.floor((p.y - R) / ch));
            const r1 = Math.min(rows - 1, Math.floor((p.y + R) / ch));
            for (let r = r0; r <= r1; r++) {
              for (let c = c0; c <= c1; c++) {
                const hx = Math.abs((c + 0.5) * cw - p.x) / R;
                const hy = Math.abs((r + 0.5) * ch - p.y) / R;
                // the aperture's six blades
                const d = Math.max(hx * 0.866 + hy * 0.5, hy);
                if (d >= 1) continue;
                const v = b * (0.62 + 0.38 * smooth(0.62, 0.94, d)) * (1 - smooth(0.9, 1, d));
                const i = r * cols + c;
                I[i] += v;
                if (v > M[i]) {
                  M[i] = v;
                  K[i] = p.col;
                }
              }
            }
          }
          for (let i = 0; i < cells; i++) {
            const v = I[i];
            const c = i % cols;
            const r = (i - c) / cols;
            if (v < 0.05) {
              if (w.hash[i] > 0.993) put(w, L, c, r, G(w.hash[i] > 0.998 ? 5 : SPECK), (0.3 + 0.3 * Math.sin(t * 1.3 + i)) * room(w, i), 3);
              continue;
            }
            const behind = (1 - w.quiet[i]) * (w.hasName ? 0.2 + 0.8 * smooth(0, 22, w.dist[i]) : 1);
            put(w, L, c, r, G(v < 0.16 ? 0 : v < 0.32 ? 1 : v < 0.6 ? 2 : 3), clamp(0.18 + v * 0.95) * behind, K[i]);
          }
          sculpt(w, L, { color: 3, alpha: 1, odd: x.odd });
        },
        touch(w, tx, ty, age) {
          const p = make(tint);
          Object.assign(p, { x: tx, y: ty, R: (24 + random() * 18) * (w.cw / 8), b: 0.5 + random() * 0.15, born: age, col: 1 + (tint++ % 3) });
          if (lights.length < cap) lights.push(p);
          else {
            // the oldest light someone switched on makes way
            let k = n;
            for (let j = n; j < lights.length; j++) if (lights[j].born < lights[k].born) k = j;
            lights[k] = p;
          }
        },
      };
    },
  },
};

// ───────── vigil: a row of tealights under the name ─────────

const vigil: Piece = {
  name: "Tealights",
  touch: "tap to light another",
  light: { bg: "#0e0805", ink: "#5f4a3a", a: "#ffb44c", b: "#d4876a", c: "#fff1c4" },
  spec: {
    glyphs: ["╰", "─", "╯", "●", "▲", "^", "'", "`", "·", "˙", "✦"],
    create(w, x) {
      const random = rng(x.seed);
      const CUP_L = 0;
      const CUP = 1;
      const CUP_R = 2;
      const CORE = 3;
      const TALL = 4;
      const LOW = 5;
      const RIGHT = 6;
      const LEFT = 7;
      const DOT = 8;
      const EMBER = 9;
      const SPARK = 10;
      const cells = w.cols * w.rows;
      const glow = new Float32Array(cells);
      const warmth = new Float32Array(w.cols);
      interface Candle { c: number; ph: number; born: number; flare: number; f: number; grown: number; ember: number }
      const most = Math.max(3, Math.floor((w.cols - 4) / 4));
      const first = Math.round(clamp((w.cols / 11) * w.motion.density, 3, most - 1));
      const candles: Candle[] = [];
      for (let k = 0; k < first; k++) {
        const c = Math.round(2 + ((k + 0.5) / first) * (w.cols - 5) + (random() - 0.5) * 2.5);
        candles.push({ c, ph: random() * 50, born: -99, flare: 0, f: 1, grown: 1, ember: random() * 3 });
      }
      const EMBERS = 24;
      const ex = new Float32Array(EMBERS);
      const ey = new Float32Array(EMBERS);
      const eborn = new Float32Array(EMBERS).fill(-99);
      let enext = 0;
      let row = w.rows - 2;
      let checked = -99;

      /** The lowest row clear of text, and clear of the letters above it. */
      const findRow = () => {
        let best = w.rows - 2;
        for (let r = w.rows - 1; r > 2; r--) {
          let q = 0;
          for (let c = 0; c < w.cols; c++) q += w.quiet[r * w.cols + c];
          if (q / w.cols < 0.2) {
            best = r;
            break;
          }
        }
        if (w.hasName) best = Math.max(best, w.box.r1 + 2);
        return Math.min(best, w.rows - 1);
      };
      const lit = (c: number, r: number) => {
        const span = Math.max(1, w.box.r1 - w.box.r0);
        const v = warmth[c] * (0.45 + 0.55 * clamp((r - w.box.r0) / span));
        return v > 0.42 ? 1 : 2;
      };

      return {
        step(w, L, dt, age) {
          const s = w.motion.speed;
          const t = age * s;
          if (age - checked > 1 || age < checked) {
            checked = age;
            row = findRow();
          }
          const R = row;
          glow.fill(0);
          warmth.fill(0);
          const draught = (noise(t * 0.4, 0, 3) - 0.5) * 1.2;
          for (let k = 0; k < candles.length; k++) {
            const q = candles[k];
            q.flare *= Math.exp(-dt * 1.2);
            const e = age - q.born;
            q.grown = clamp((e - 0.3) / 1.1);
            q.f = 0.55 + 0.45 * noise(t * 6 + q.ph, k, 1);
            let lean = (noise(t * 1.3 + q.ph, k, 2) - 0.5) * 1.6 + draught;
            if (w.pointer.on) {
              const dx = (q.c + 0.5) * w.cw - w.pointer.x;
              if (Math.abs(dx) < 70 && Math.abs(R * w.ch - w.pointer.y) < 90) lean += Math.sign(dx) * (1 - Math.abs(dx) / 70) * 1.5;
            }
            const on = q.grown;
            // the light it gives: a halo on the dark, and warmth on the letters above
            const strength = on * (0.75 + 0.35 * q.f) * (1 + q.flare * 0.8);
            for (let r = Math.max(0, R - 6); r <= Math.min(w.rows - 1, R + 1); r++) {
              for (let c = Math.max(0, q.c - 7); c <= Math.min(w.cols - 1, q.c + 7); c++) {
                const u = (c - q.c) / 6.5;
                const v = (r - R + 1) / 3.6;
                const g = strength * Math.exp(-(u * u + v * v) * 2);
                const i = r * w.cols + c;
                if (g > glow[i]) glow[i] = g;
              }
            }
            for (let c = Math.max(0, q.c - 16); c <= Math.min(w.cols - 1, q.c + 16); c++) {
              const u = (c - q.c) / 9;
              warmth[c] += strength * Math.exp(-u * u);
            }
            // the cup, the flame, its reflection on the table
            const cup = 0.55 + 0.25 * on * q.f;
            put(w, L, q.c - 1, R, G(CUP_L), cup, 2);
            put(w, L, q.c, R, G(CUP), cup, 2);
            put(w, L, q.c + 1, R, G(CUP_R), cup, 2);
            if (e < 0.35) {
              put(w, L, q.c, R - 1, G(SPARK), 1, 3);
              continue;
            }
            if (on <= 0) continue;
            put(w, L, q.c, R - 1, G(CORE), 0.75 + 0.25 * q.f, 3);
            if (on > 0.5) {
              const tip = lean < -0.45 ? LEFT : lean > 0.45 ? RIGHT : q.f > 0.62 || q.flare > 0.3 ? TALL : LOW;
              put(w, L, q.c, R - 2, G(tip), 0.7 + 0.3 * q.f, 1);
              if (q.flare > 0.25) put(w, L, q.c + (lean > 0.3 ? 1 : lean < -0.3 ? -1 : 0), R - 3, G(q.flare > 0.6 ? TALL : RIGHT), q.flare, 1);
            }
            put(w, L, q.c, R + 1, G(DOT), 0.3 * on * q.f, 1);
            if (on > 0.5 && t > q.ember) {
              q.ember = t + 0.8 + random() * 2.6;
              const j = enext++ % EMBERS;
              ex[j] = (q.c + 0.5) * w.cw;
              ey[j] = (R - 2) * w.ch;
              eborn[j] = age;
            }
          }
          // the halo as a stipple: denser where it's brighter
          for (let r = Math.max(0, R - 6); r <= Math.min(w.rows - 1, R + 1); r++) {
            for (let c = 0; c < w.cols; c++) {
              const i = r * w.cols + c;
              const g = glow[i];
              if (g < 0.05 || L.alpha[i] > 0) continue;
              if (w.hash[i] < g * 0.62) put(w, L, c, r, G(DOT), (0.18 + 0.4 * g) * room(w, i, 0, 10), 1);
            }
          }
          for (let j = 0; j < EMBERS; j++) {
            const e = age - eborn[j];
            if (e > 2.4) continue;
            const px = ex[j] + Math.sin(e * 2.6 + j) * 4;
            const py = ey[j] - e * 16 * s;
            putPx(w, L, px, py, G(EMBER), (1 - e / 2.4) * 0.7 * room(w, at(w, px, py), 0, 14), 1);
          }
          sculpt(w, L, { color: lit, alpha: 1, odd: x.odd });
        },
        touch(w, tx, _ty, age) {
          const tc = clamp(Math.floor(tx / w.cw), 2, w.cols - 3);
          let near = -1;
          let gap = Infinity;
          candles.forEach((q, k) => {
            const d = Math.abs(q.c - tc);
            if (d < gap) {
              gap = d;
              near = k;
            }
          });
          if (gap >= 4 && candles.length < most) {
            candles.push({ c: tc, ph: random() * 50, born: age, flare: 0.6, f: 1, grown: 0, ember: 0 });
          } else if (near >= 0) candles[near].flare = 1;
        },
      };
    },
  },
};

// ───────── glitter: falling, twinkling, catching on the letters ─────────

const glitter: Piece = {
  name: "Glitterfall",
  touch: "tap to throw a handful",
  light: { bg: "#0b0711", ink: "#54496a", a: "#e2d6ff", b: "#ffcc66", c: "#fff8ec" },
  spec: {
    glyphs: ["·", "∙", "+", "✦", "✧", "˙", "×"],
    create(w, x) {
      const random = rng(x.seed);
      const DOT = 0;
      const BEAD = 1;
      const PLUS = 2;
      const STAR = 3;
      const OPEN = 4;
      const SPECK = 5;
      const CROSS = 6;
      const cells = w.cols * w.rows;
      const n = Math.round(clamp((w.w * w.h) / (w.cw * w.ch * 16), 30, 320) * w.motion.density);
      const fx = new Float32Array(n);
      const fy = new Float32Array(n);
      const vx = new Float32Array(n);
      const vy = new Float32Array(n);
      const ph = new Float32Array(n);
      const spin = new Float32Array(n);
      const fall = new Float32Array(n);
      const col = new Uint8Array(n);
      for (let k = 0; k < n; k++) {
        fx[k] = random() * w.w;
        fy[k] = random() * w.h;
        fall[k] = 16 + random() * 26;
        vy[k] = fall[k];
        ph[k] = random() * TAU;
        spin[k] = 1.5 + random() * 3;
        col[k] = random() < 0.55 ? 2 : 1;
      }
      const stuck = new Float32Array(cells);
      const caps = new Float32Array(cells);
      let version = -1;
      let next = 0;

      const sparkle = (c: number, r: number, i: number) => {
        const v = stuck[i];
        if (v > 0.05) {
          const tw = hash2(c, r, Math.floor(w.time * w.motion.speed * 5 + w.hash[i] * 11));
          if (tw < v * 0.35) return tw < v * 0.12 ? 3 : 2;
        }
        return 1;
      };

      return {
        step(w, L, dt, age) {
          const s = w.motion.speed;
          const t = age * s;
          const { cols } = w;
          if (version !== w.version) {
            // it has been falling for a while: some has already caught
            version = w.version;
            stuck.fill(0);
            caps.fill(0);
            for (let i = 0; i < cells; i++) {
              if (!solid(w, i)) continue;
              const c = i % cols;
              const r = (i - c) / cols;
              const h = hash2(c, r, 41);
              if (h < 0.3) stuck[i] = 0.3 + h * 1.5;
              if (r > 0 && !solid(w, i - cols) && hash2(c, r, 43) < 0.4) caps[i - cols] = 0.8 + hash2(c, r, 47) * 1.6;
            }
          }
          const keep = Math.exp(-dt / 45);
          const lose = Math.exp(-dt / 30);
          for (let i = 0; i < cells; i++) {
            if (stuck[i] > 0) stuck[i] *= keep;
            const cap = caps[i];
            if (cap <= 0) continue;
            caps[i] = cap * lose;
            if (cap < 0.3) continue;
            const c = i % cols;
            const r = (i - c) / cols;
            const tw = hash2(c, r, Math.floor(t * 4 + w.hash[i] * 13));
            put(w, L, c, r, G(tw > 0.88 ? STAR : tw > 0.6 ? BEAD : SPECK), (tw > 0.88 ? 1 : 0.45 + 0.15 * cap) * (1 - w.quiet[i]), tw > 0.88 ? 3 : w.hash[i] > 0.5 ? 2 : 1);
          }
          const wind = (noise(t * 0.15, 0, 3) - 0.5) * 18;
          const ease = Math.min(1, dt * 1.6);
          for (let k = 0; k < n; k++) {
            vx[k] += (wind + Math.sin(t * 1.4 + ph[k]) * 9 - vx[k]) * ease;
            vy[k] += (fall[k] - vy[k]) * ease;
            fx[k] += vx[k] * dt * s;
            fy[k] += vy[k] * dt * s;
            if (fy[k] > w.h + 6 || fx[k] < -20 || fx[k] > w.w + 20) {
              fy[k] = -random() * 30;
              fx[k] = random() * w.w;
              vx[k] = 0;
              vy[k] = fall[k];
              continue;
            }
            const i = at(w, fx[k], fy[k]);
            if (i < 0) continue;
            if (solid(w, i) && vy[k] > 0) {
              const h = random();
              if (h < 0.5) {
                // caught: on the top of the letter, or in it
                const up = i - cols;
                if (up >= 0 && !solid(w, up) && h < 0.3) caps[up] = Math.min(3, caps[up] + 0.7);
                else stuck[i] = Math.min(1, stuck[i] + 0.4);
                fy[k] = -random() * 30;
                fx[k] = random() * w.w;
                vx[k] = 0;
                vy[k] = fall[k];
              }
              continue;
            }
            // a flake catches the light only when it turns to face you
            const face = Math.abs(Math.cos(ph[k] + t * spin[k]));
            const f = room(w, i, 0, 10);
            const c = i % cols;
            const r = (i - c) / cols;
            if (face > 0.97) put(w, L, c, r, G(STAR), f, 3);
            else if (face > 0.85) put(w, L, c, r, G(k % 4 ? PLUS : CROSS), 0.8 * f, col[k]);
            else if (face > 0.6) put(w, L, c, r, G(k % 3 ? BEAD : OPEN), 0.55 * f, col[k]);
            else put(w, L, c, r, G(DOT), (0.25 + 0.3 * face) * f, col[k]);
          }
          sculpt(w, L, { color: sparkle, alpha: 1, odd: x.odd });
        },
        touch(_w, tx, ty) {
          for (let j = 0; j < 46; j++) {
            const k = next++ % n;
            fx[k] = tx + (random() - 0.5) * 10;
            fy[k] = ty + (random() - 0.5) * 6;
            vx[k] = (random() - 0.5) * 280;
            vy[k] = -(50 + random() * 210);
            spin[k] = 4 + random() * 6;
          }
        },
      };
    },
  },
};

export const PARTY: Record<"balloons" | "bubbles" | "streamers" | "sparklers" | "disco" | "kites" | "cranes" | "bokeh" | "vigil" | "glitter", Piece> = {
  balloons,
  bubbles,
  streamers,
  sparklers,
  disco,
  kites,
  cranes,
  bokeh,
  vigil,
  glitter,
};
