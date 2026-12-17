import { rng } from "@/terminal/lib/seed";
import { oriented, put, putPx, sculpt } from "../draw";
import { clamp, easeOut, G, hash2, noise, smooth, type Layer, type World } from "../engine";
import type { Piece } from "./types";

/**
 * The sky: weather and light around the name. Northern lights, rain on a
 * window, a comet, an eclipse, a sunrise, a snow globe, clouds, a storm, a
 * rainbow and a meteor shower. Each one leaves the name its own clear air and
 * answers a tap in its own way.
 *
 * Line glyphs, where a piece has them, come first and in the order ─ ╲ │ ╱,
 * so `G(oriented(angle))` draws a line in that direction.
 */

const TAU = Math.PI * 2;

/** How much of its material a cell may show: none on the name, a little beside it, less where text sits. */
function room(w: World, i: number, near = 8, far = 26): number {
  const open = 1 - w.quiet[i];
  return w.hasName ? smooth(near, far, w.dist[i]) * open : open;
}

/** The cell under a point, or -1 off the art. */
function cellAt(w: World, x: number, y: number): number {
  const c = Math.floor(x / w.cw);
  const r = Math.floor(y / w.ch);
  return c < 0 || r < 0 || c >= w.cols || r >= w.rows ? -1 : r * w.cols + c;
}

const onName = (w: World, i: number) => i >= 0 && w.cell[i] >= 0.45;

/** Signed distance in pixels from the edge of an ellipse (negative inside); close enough near the edge. */
function ellipseDist(dx: number, dy: number, rx: number, ry: number): number {
  const nx = dx / rx;
  const ny = dy / ry;
  const e = Math.hypot(nx, ny) || 1e-6;
  const g = Math.hypot(nx / rx, ny / ry) / e;
  return (e - 1) / (g || 1e-6);
}

/** Whether a cell is in the name's box, grown by `m` cells. */
const inBox = (w: World, c: number, r: number, m: number) => w.hasName && c >= w.box.c0 - m && c <= w.box.c1 + m && r >= w.box.r0 - m && r <= w.box.r1 + m;

/** Where the name is, in rows, as a 0–1 position from its top: for colouring it by height. */
const heightIn = (w: World, r: number) => (r - w.box.r0) / Math.max(1, w.box.r1 - w.box.r0);

// ───────── aurora: curtains of light, the name lit from above ─────────

const aurora: Piece = {
  name: "Northern lights",
  touch: "tap to stir the lights",
  light: { bg: "#03090b", ink: "#2d5752", a: "#79f0b2", b: "#b28dff", c: "#eafff5" },
  spec: {
    // 0 ─ 1 ╲ 2 │ 3 ╱ 4 ┃ 5 ╎ 6 ' 7 · 8 ˙ 9 ✦ 10 ∙
    glyphs: ["─", "╲", "│", "╱", "┃", "╎", "'", "·", "˙", "✦", "∙"],
    create(w, x) {
      const random = rng(x.seed);
      const s = Math.floor(random() * 997);
      const H = w.hero;
      const { cols } = w;
      const edge = new Float32Array(cols * 2);
      const glow = new Float32Array(cols * 2);
      const lit = new Float32Array(cols);
      const ridge = new Int16Array(cols);
      // the mountains: peaks joined by straight slopes, as heights above the foot of the art
      const peaks: number[] = [];
      for (let px = H.x - 80, up = random() < 0.5; px < H.x + H.w + 160; px += 34 + random() * 70, up = !up) peaks.push(px, up ? 0.1 + random() * 0.1 : 0.02 + random() * 0.04);
      const heightAt = (px: number) => {
        for (let k = 0; k + 3 < peaks.length; k += 2) {
          if (px < peaks[k + 2]) {
            const u = clamp((px - peaks[k]) / (peaks[k + 2] - peaks[k]));
            return peaks[k + 1] + (peaks[k + 3] - peaks[k + 1]) * u;
          }
        }
        return peaks[peaks.length - 1];
      };
      const pulses: { x: number; t: number }[] = [];
      const tint = (c: number, r: number) => {
        const v = heightIn(w, r);
        return v < 0.34 ? (lit[c] > 0.72 ? 3 : 1) : v < 0.8 ? 1 : 2;
      };
      return {
        step(w, L, _dt, age) {
          const t = age * w.motion.speed;
          const { rows, cw, ch } = w;
          // the light along the sky: two curtains, each with its lower edge, its folds and its rays
          for (let c = 0; c < cols; c++) {
            const px = (c + 0.5) * cw;
            let boost = 0;
            let dip = 0;
            for (const p of pulses) {
              const tau = t - p.t;
              if (tau > 6) continue;
              const d = Math.abs(px - p.x);
              const ring = Math.exp(-((d - tau * 230) ** 2) / 4200) + 1.4 * Math.exp(-(d * d) / 3200 - tau * 2.2);
              const env = Math.exp(-tau * 0.75);
              boost += ring * env;
              dip += ring * env * 20;
            }
            for (let k = 0; k < 2; k++) {
              edge[k * cols + c] =
                H.y +
                H.h * (0.3 + 0.1 * k) +
                H.h * 0.07 * Math.sin(px * 0.0042 + t * (k ? -0.17 : 0.21) + k * 2.1) +
                H.h * 0.1 * (noise(px * 0.008 + t * 0.09, k * 5, s) - 0.5) +
                dip;
              const fold = noise(px * 0.012 + t * (k ? -0.11 : 0.14), 3 + k, s);
              const rays = 0.45 + 0.55 * noise(px * 0.09 + t * (k ? 0.35 : -0.45), 9 + k, s);
              glow[k * cols + c] = clamp(fold ** 1.6 * 2.6 * rays * (k ? 0.75 : 1) + boost * (k ? 0.4 : 0.9), 0, 1.5);
            }
            lit[c] = Math.max(glow[c], glow[cols + c] * 0.7);
          }
          const reach = H.h * 0.42;
          const sky = H.y + H.h * 0.8;
          for (let r = 0; r < rows; r++) {
            const y = (r + 0.5) * ch;
            for (let c = 0; c < cols; c++) {
              const i = r * cols + c;
              const rm = room(w, i, 6, 24);
              if (rm < 0.02) continue;
              let best = 0;
              let above = 0;
              for (let k = 0; k < 2; k++) {
                const dv = edge[k * cols + c] - y;
                const f = glow[k * cols + c];
                const I = dv >= 0 ? f * Math.exp(-dv / reach) * (0.55 + 0.45 * Math.exp(-dv / (reach * 0.22))) : f * Math.exp(dv / 6);
                if (I > best) {
                  best = I;
                  above = dv;
                }
              }
              if (best > 0.12) {
                const g = best > 0.8 ? 4 : best > 0.5 ? 2 : best > 0.28 ? 5 : 6;
                const col = best > 1 && above < 18 ? 3 : above < reach * 0.3 ? 1 : 2;
                put(w, L, c, r, G(g), clamp(0.15 + best) * rm, col);
              } else if (y < sky) {
                const h = w.hash[i];
                if (h > 0.962) {
                  const a = (0.26 + 0.2 * Math.sin(t * (0.7 + h * 2) + i)) * (1 - best * 7) * rm;
                  put(w, L, c, r, G(h > 0.996 ? 9 : h > 0.985 ? 10 : 7), a, h > 0.996 ? 3 : 0);
                }
              }
            }
          }
          // the mountains, their snowy ridges catching the light
          for (let c = 0; c < cols; c++) {
            let row = Math.floor((H.y + H.h * (1 - heightAt((c + 0.5) * cw))) / ch);
            if (w.hasName && row <= w.box.r1) row = w.box.r1 + 1;
            ridge[c] = row;
          }
          for (let c = 0; c < cols; c++) {
            const row = ridge[c];
            if (row >= rows) continue;
            const a = ridge[Math.max(0, c - 1)];
            const b = ridge[Math.min(cols - 1, c + 1)];
            const i = row * cols + c;
            const open = 1 - w.quiet[i];
            const peak = a > row && b > row;
            put(w, L, c, row, G(b < row ? 3 : a < row ? 1 : b > row && !peak ? 1 : 0), (0.5 + 0.4 * clamp(lit[c])) * open, lit[c] > 0.75 || peak ? 1 : 0);
            // the far slope, where the row jumps by more than one
            for (let r = Math.min(a, b) + 1; r < row; r++) put(w, L, c, r, G(a < b ? 1 : 3), 0.4 * open, 0);
            for (let r = row + 1; r < rows; r++) {
              const j = r * cols + c;
              if (w.hash[j] > 0.8 - 0.04 * (r - row)) put(w, L, c, r, G(7), (0.12 + 0.02 * (r - row)) * (1 - w.quiet[j]), 0);
            }
          }
          sculpt(w, L, { color: tint, alpha: 1, odd: x.odd });
        },
        touch(w, tx, _ty, age) {
          pulses.push({ x: tx, t: age * w.motion.speed });
          if (pulses.length > 4) pulses.shift();
        },
      };
    },
  },
};

// ───────── rain: rain on a window, drops gathering on the letters ─────────

const rain: Piece = {
  name: "Rainy window",
  touch: "tap to drop a big one",
  light: { bg: "#05090f", ink: "#3a4b60", a: "#93bfe6", b: "#dbe9f5", c: "#ffc988" },
  spec: {
    // 0 │ 1 ╎ 2 · 3 ∙ 4 • 5 ● 6 ◦
    glyphs: ["│", "╎", "·", "∙", "•", "●", "◦"],
    create(w, x) {
      const random = rng(x.seed);
      const H = w.hero;
      const { cols, rows } = w;
      const d = w.motion.density;
      const cells = (H.w * H.h) / (w.cw * w.ch);
      // the street behind the glass, out of focus
      const lamps = Array.from({ length: clamp(Math.round((cols / 6) * d), 4, 28) }, () => ({
        x: H.x + random() * H.w,
        y: H.y + H.h * (0.3 + 0.7 * Math.sqrt(random())),
        warm: random() < 0.65,
        ph: random() * TAU,
        size: random(),
      }));
      // rain falling beyond the glass
      const NS = Math.min(420, Math.round((cells / 14) * d));
      const sx = new Float32Array(NS);
      const sy = new Float32Array(NS);
      const sv = new Float32Array(NS);
      for (let j = 0; j < NS; j++) {
        sx[j] = H.x + random() * H.w;
        sy[j] = H.y + random() * H.h;
        sv[j] = 240 + random() * 260;
      }
      // drops on the glass: sitting and growing, or running down
      const NB = Math.min(240, Math.round((cells / 18) * d));
      const bx = new Float32Array(NB);
      const by = new Float32Array(NB);
      const bs = new Float32Array(NB);
      const bv = new Float32Array(NB);
      const place = (j: number) => {
        for (let n = 0; n < 6; n++) {
          bx[j] = H.x + random() * H.w;
          by[j] = H.y + random() * H.h;
          const i = cellAt(w, bx[j], by[j]);
          if (i >= 0 && (!w.hasName || w.dist[i] > 12)) break;
        }
        bs[j] = random() * 0.7;
        bv[j] = 0;
      };
      for (let j = 0; j < NB; j++) place(j);
      const trail = new Float32Array(cols * rows);
      // water on the letters, per column: how much has gathered on top, and a drop running down
      const wet = new Float32Array(cols);
      const run = new Float32Array(cols).fill(-1);
      const top = new Int16Array(cols).fill(-1);
      const bottom = new Int16Array(cols);
      let version = -1;
      let next = 0;
      let now = 0;
      const tint = (c: number, r: number) => {
        const g = run[c];
        if (g >= 0 && Math.abs(r - (top[c] + g * (bottom[c] - top[c]))) < 0.8) return 3;
        return (((r * 0.8 - now * 1.4 + hash2(c >> 2, 3, 1) * 9) % 6) + 6) % 6 < 1 ? 2 : 1;
      };
      return {
        step(w, L, dt, age) {
          const sp = w.motion.speed;
          const k = dt * sp;
          const t = age * sp;
          now = t;
          const { cw, ch } = w;
          if (version !== w.version) {
            version = w.version;
            top.fill(-1);
            if (w.hasName) {
              for (let c = w.box.c0; c <= w.box.c1; c++) {
                for (let r = w.box.r0; r <= w.box.r1; r++) {
                  if (w.cell[r * cols + c] < 0.45) continue;
                  if (top[c] < 0) top[c] = r;
                  bottom[c] = r;
                }
              }
            }
          }
          for (const [n, lamp] of lamps.entries()) {
            const i = cellAt(w, lamp.x, lamp.y);
            if (i < 0) continue;
            const c = i % cols;
            const r = (i - c) / cols;
            const a = (0.26 + 0.1 * Math.sin(t * 0.5 + lamp.ph)) * (0.7 + 0.6 * lamp.size) * room(w, i, 10, 30);
            const col = lamp.warm ? 3 : n % 3 ? 2 : 1;
            put(w, L, c, r, G(5), a, col);
            put(w, L, c - 1, r, G(6), a * 0.45, col);
            put(w, L, c + 1, r, G(6), a * 0.45, col);
          }
          for (let j = 0; j < NS; j++) {
            sy[j] += sv[j] * k;
            if (sy[j] > H.y + H.h) {
              sy[j] = H.y - random() * 30;
              sx[j] = H.x + random() * H.w;
            }
            const i = cellAt(w, sx[j], sy[j]);
            if (i < 0) continue;
            const c = i % cols;
            const r = (i - c) / cols;
            if (onName(w, i)) {
              if (r <= top[c] + 1) wet[c] += 0.05;
              sy[j] = H.y - random() * 30;
              sx[j] = H.x + random() * H.w;
              continue;
            }
            const rm = room(w, i, 4, 14);
            put(w, L, c, r, G(0), 0.3 * rm, 0);
            put(w, L, c, r - 1, G(1), 0.15 * rm, 0);
          }
          for (let i = 0; i < trail.length; i++) {
            if (trail[i] < 0.02) continue;
            trail[i] -= k * 0.12;
            const c = i % cols;
            put(w, L, c, (i - c) / cols, G(trail[i] > 0.6 ? 0 : 1), trail[i] * 0.32 * (1 - w.quiet[i]), 1);
          }
          for (let j = 0; j < NB; j++) {
            if (bv[j] === 0) {
              bs[j] = Math.min(1.3, bs[j] + k * (0.02 + 0.05 * hash2(j, 3)));
              if (bs[j] > 1 && hash2(j, Math.floor(t * 3), 7) < 0.03) bv[j] = 25;
            } else {
              const big = bs[j] > 1.8;
              bv[j] = Math.min(big ? 190 : 140, bv[j] + 70 * k);
              by[j] += bv[j] * k;
              bx[j] += Math.sin(t * 2.3 + j) * 5 * k;
              const i = cellAt(w, bx[j], by[j]);
              if (i < 0) {
                place(j);
                continue;
              }
              if (onName(w, i)) {
                wet[i % cols] += 0.4 * bs[j];
                place(j);
                continue;
              }
              trail[i] = Math.min(1, trail[i] + (big ? 1 : 0.7));
              if (big && i % cols > 0) trail[i - 1] = Math.max(trail[i - 1], 0.4);
            }
            const i = cellAt(w, bx[j], by[j]);
            if (i < 0) continue;
            const size = bs[j];
            const g = size > 1.8 ? 5 : size > 0.75 || bv[j] > 0 ? 4 : size > 0.35 ? 3 : 2;
            const a = size > 1.8 ? 0.95 : bv[j] > 0 ? 0.75 : 0.25 + 0.35 * size;
            const c = i % cols;
            put(w, L, c, (i - c) / cols, G(g), a * (1 - w.quiet[i]), size > 1.8 ? 3 : 2);
          }
          if (w.hasName) {
            for (let c = w.box.c0; c <= w.box.c1; c++) {
              if (top[c] < 0) continue;
              wet[c] += k * 0.012 * (0.4 + hash2(c, 5));
              if (run[c] < 0 && wet[c] > 1) {
                run[c] = 0;
                wet[c] = 0;
              }
              if (run[c] >= 0) {
                run[c] += (k * 2.2) / (bottom[c] - top[c] + 1);
                if (run[c] >= 1) {
                  run[c] = -1;
                  const j = next++ % NB;
                  bx[j] = (c + 0.5) * cw;
                  by[j] = (bottom[c] + 1) * ch + 1;
                  bs[j] = 1.1;
                  bv[j] = 50;
                }
              } else if (wet[c] > 0.3 && hash2(c, 11) < 0.45) {
                put(w, L, c, top[c] - 1, G(wet[c] > 0.7 ? 4 : 3), 0.4 + 0.5 * Math.min(1, wet[c]), 2);
              }
            }
          }
          sculpt(w, L, { color: tint, alpha: 1, odd: x.odd });
        },
        touch(_w, tx, ty) {
          let j = next++ % NB;
          bx[j] = tx;
          by[j] = ty;
          bs[j] = 2.2;
          bv[j] = 12;
          for (let n = 0; n < 7; n++) {
            j = next++ % NB;
            const a = random() * TAU;
            const r = 14 + random() * 26;
            bx[j] = tx + Math.cos(a) * r;
            by[j] = ty + Math.sin(a) * r * 0.7;
            bs[j] = 0.3 + random() * 0.5;
            bv[j] = 0;
          }
        },
      };
    },
  },
};

// ───────── comet: a long tail arcing slowly past ─────────

const comet: Piece = {
  name: "Passing comet",
  touch: "tap to send one off",
  light: { bg: "#04070e", ink: "#38476a", a: "#86e6ff", b: "#ffcf94", c: "#f6fcff" },
  spec: {
    // 0 ─ 1 ╲ 2 │ 3 ╱ 4 · 5 ˙ 6 ∙ 7 • 8 ✦ 9 ✧
    glyphs: ["─", "╲", "│", "╱", "·", "˙", "∙", "•", "✦", "✧"],
    create(w, x) {
      const random = rng(x.seed);
      const s = Math.floor(random() * 997);
      const H = w.hero;
      const P = 46;
      const phase = 0.34 + random() * 0.08;
      // the sun is far off ahead of it: the tails stream back, and a little up
      const away = -Math.PI + 0.1 + random() * 0.1;
      const out = [0, 0];
      const main = (tm: number) => {
        const u = (((tm / P + phase) % 1) + 1) % 1;
        out[0] = H.x + H.w * (-0.1 + 1.45 * u);
        out[1] = H.y + H.h * (0.2 + 0.12 * u - 0.06 * Math.sin(Math.PI * u));
      };
      const visitors: { x: number; y: number; vx: number; vy: number; t: number }[] = [];
      let vis = visitors[0];
      const visitor = (tm: number) => {
        const tau = tm - vis.t;
        out[0] = vis.x + vis.vx * tau;
        out[1] = vis.y + vis.vy * tau + 4 * tau * tau;
      };
      const scale = clamp(w.w / 900, 0.45, 1) * w.motion.density;
      const heads = new Float32Array(8);
      let nh = 0;
      const tint = (c: number, r: number) => {
        const px = (c + 0.5) * w.cw;
        const py = (r + 0.5) * w.ch;
        for (let k = 0; k < nh; k += 2) {
          const d = Math.hypot(px - heads[k], py - heads[k + 1]);
          if (d < H.w * 0.12) return 3;
          if (d < H.w * (0.3 + 0.08 * w.hash[r * w.cols + c])) return 1;
        }
        return 2;
      };
      /** One comet: its tails as particles, each worked out from when it left the nucleus, so nothing is stored. */
      const draw = (w: World, L: Layer, t: number, path: (tm: number) => void, born: number, anti: number, seedK: number, life: number, strength: number) => {
        for (let kind = 0; kind < 2; kind++) {
          const ion = kind === 1;
          const rate = (ion ? 46 : 90) * scale;
          const span = ion ? life * 0.7 : life;
          const n = Math.ceil(span * rate);
          const j0 = Math.floor(t * rate);
          for (let q = 0; q < n; q++) {
            const j = j0 - q;
            const te = j / rate;
            if (te < born) break;
            const a = t - te;
            if (a > span) break;
            const h1 = hash2(j, seedK + kind, 1);
            const h2 = hash2(j, seedK + kind, 2);
            const h3 = hash2(j, seedK + kind, 3);
            path(te);
            const ang = anti + (h1 - 0.5) * (ion ? 0.06 : 0.2);
            const v = ion ? 110 + 90 * h2 : 28 + 50 * h2;
            // dust fans out sideways as it ages; the ion tail stays straight
            const fan = ion ? 0 : (hash2(j, seedK, 4) - 0.5) * (16 * a + 14 * Math.sqrt(a));
            const px = out[0] + Math.cos(ang) * v * a - Math.sin(anti) * fan;
            const py = out[1] + Math.sin(ang) * v * a + Math.cos(anti) * fan + (ion ? 0 : 2.4 * a * a);
            const i = cellAt(w, px, py);
            if (i < 0) continue;
            const fade = 1 - a / span;
            const alpha = fade ** 1.1 * (0.55 + 0.45 * h3) * strength * (0.4 + 0.6 * room(w, i, 4, 16));
            const g = ion ? (fade > 0.45 ? oriented(ang) : 4) : fade > 0.8 ? 7 : fade > 0.55 ? 6 : fade > 0.25 ? 4 : 5;
            putPx(w, L, px, py, G(g), alpha, ion ? 1 : fade > 0.88 ? 3 : 2);
          }
        }
        path(t);
        const nx = out[0];
        const ny = out[1];
        const c0 = Math.floor(nx / w.cw);
        const r0 = Math.floor(ny / w.ch);
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -3; dc <= 3; dc++) {
            const dd = Math.hypot(dc * w.cw, dr * w.ch);
            if (dd > 30 || (!dc && !dr)) continue;
            put(w, L, c0 + dc, r0 + dr, G(dd < 12 ? 7 : dd < 20 ? 6 : 4), 0.95 * Math.exp(-dd / 16) * strength, dd < 12 ? 3 : 1);
          }
        }
        put(w, L, c0, r0, G(8), strength, 3);
        if (nh < heads.length) {
          heads[nh++] = nx;
          heads[nh++] = ny;
        }
      };
      return {
        step(w, L, _dt, age) {
          const t = age * w.motion.speed;
          nh = 0;
          for (let i = 0; i < w.hash.length; i++) {
            const h = w.hash[i];
            if (h < 0.958) continue;
            const c = i % w.cols;
            const a = (0.22 + 0.2 * Math.sin(t * (0.5 + h * 3) + i)) * room(w, i, 8, 20);
            put(w, L, c, (i - c) / w.cols, G(h > 0.997 ? 9 : h > 0.985 ? 6 : 4), a, h > 0.997 ? 3 : 0);
          }
          draw(w, L, t, main, -Infinity, away, s, 6.5, 1);
          for (let k = visitors.length - 1; k >= 0; k--) {
            vis = visitors[k];
            const tau = t - vis.t;
            if (tau > 5) {
              visitors.splice(k, 1);
              continue;
            }
            draw(w, L, t, visitor, vis.t, Math.atan2(-vis.vy, -vis.vx), s + 17 * (k + 1) + Math.floor(vis.t * 10), 2.4, Math.min(1, 1.6 - tau * 0.32));
          }
          sculpt(w, L, { color: tint, alpha: 1, odd: x.odd });
        },
        touch(w, tx, ty, age) {
          const side = tx < w.center.x ? -1 : 1;
          const v = 170 + random() * 80;
          visitors.push({ x: tx, y: ty, vx: side * v, vy: (ty < w.center.y ? -0.12 : 0.08) * v, t: age * w.motion.speed });
          if (visitors.length > 3) visitors.shift();
        },
      };
    },
  },
};

// ───────── eclipse: the corona round a dark disc, behind the name ─────────

const eclipse: Piece = {
  name: "Totality",
  touch: "tap for the diamond ring",
  light: { bg: "#040404", ink: "#4b453d", a: "#ece2c8", b: "#ff5f4f", c: "#ffffff" },
  spec: {
    // 0 ─ 1 ╲ 2 │ 3 ╱ 4 · 5 ˙ 6 ∙ 7 • 8 ✦ 9 ✺ 10 ~ 11 *
    glyphs: ["─", "╲", "│", "╱", "·", "˙", "∙", "•", "✦", "✺", "~", "*"],
    create(w, x) {
      const random = rng(x.seed);
      const s = Math.floor(random() * 997);
      const H = w.hero;
      const tilt = random() * Math.PI;
      const planet = { u: random() < 0.5 ? 0.12 + random() * 0.1 : 0.78 + random() * 0.1, v: 0.12 + random() * 0.2 };
      let ring = { a: 0, t: -99 };
      let sheen = 0;
      let flare = 0;
      const tint = (c: number, r: number) => {
        const dx = (c + 0.5) * w.cw - w.center.x;
        const dy = (r + 0.5) * w.ch - w.center.y;
        const rr = Math.hypot(dx, dy) || 1;
        const lightA = (dx * Math.cos(sheen) + dy * Math.sin(sheen)) / rr;
        const ringA = (dx * Math.cos(ring.a) + dy * Math.sin(ring.a)) / rr;
        return lightA > 0.9 || (flare > 0.3 && ringA > 1 - flare * 0.25) ? 3 : 1;
      };
      return {
        step(w, L, _dt, age) {
          const t = age * w.motion.speed;
          const { cols, rows, cw, ch } = w;
          const tall = w.hasName ? ((w.box.r1 - w.box.r0 + 1) * ch) / 2 : 0;
          const R = clamp(Math.max(H.h * 0.38, tall + ch), 28, H.w * 0.32);
          const cx = w.center.x;
          const cy = w.center.y;
          sheen = t * 0.11 + s;
          flare = Math.exp(-(age - ring.t) * 0.9);
          for (let r = 0; r < rows; r++) {
            const dy = (r + 0.5) * ch - cy;
            for (let c = 0; c < cols; c++) {
              const i = r * cols + c;
              const dx = (c + 0.5) * cw - cx;
              const rr = Math.hypot(dx, dy);
              const ca = dx / (rr || 1);
              const sa = dy / (rr || 1);
              // half a cell, measured across the edge
              const half = 0.5 * (Math.abs(ca) * cw + Math.abs(sa) * ch);
              if (rr < R - half) continue;
              const rm = room(w, i, 6, 22);
              if (rm < 0.02) continue;
              const theta = Math.atan2(dy, dx);
              const prom = noise(ca * 2.4 + 7, sa * 2.4 + 7, s);
              if (rr < R + half) {
                put(w, L, c, r, G(7), (0.75 + 0.25 * prom) * rm, prom > 0.68 ? 2 : 1);
                continue;
              }
              const out = rr - R;
              if (out < half * 2.2 && prom > 0.68 && noise(ca * 6 + 1, sa * 6 + 1, s + 2) > 0.45) {
                put(w, L, c, r, G(out < half * 1.6 ? 11 : 10), 0.85 * rm, 2);
                continue;
              }
              const streamer = noise(ca * 1.7 + 3, sa * 1.7 + 3, s);
              const eq = 0.5 + 0.5 * Math.cos(2 * (theta - tilt));
              const reach = R * (0.14 + 0.55 * streamer * streamer + 0.55 * eq * eq) * (1 + flare * 0.5);
              const fine = noise(ca * 11 + t * 0.2, sa * 11 - t * 0.15, s + 1);
              const I = Math.exp(-out / reach) * (0.45 + 0.55 * fine) * (1 + 0.7 * flare);
              const h = w.hash[i];
              // stippled: a dot wherever the corona is bright enough for one, its filaments as lines
              if (I > 0.06 && I > h * 0.75) {
                const g = fine > 0.7 && I > 0.3 && !inBox(w, c, r, 0) ? oriented(theta) : I > 0.55 ? 7 : I > 0.3 ? 6 : 4;
                put(w, L, c, r, G(g), clamp(0.3 + I * 0.8) * rm, I > 0.32 ? 1 : 0);
              } else if (rr > R * 1.5 && h > 0.968) {
                put(w, L, c, r, G(h > 0.997 ? 8 : 4), (0.2 + 0.2 * Math.sin(t * (0.5 + h * 3) + i)) * rm, h > 0.997 ? 3 : 0);
              }
            }
          }
          putPx(w, L, H.x + H.w * planet.u, H.y + H.h * planet.v, G(7), 0.9, 1);
          // the diamond ring: the last of the sun, on the edge of the disc
          if (age - ring.t < 4) {
            const env = Math.exp(-(age - ring.t) * 1.2);
            const bx = cx + Math.cos(ring.a) * R;
            const by = cy + Math.sin(ring.a) * R;
            for (let b = -4; b <= 4; b++) {
              if (!b) continue;
              const a = ring.a + b * 0.08;
              const flick = 0.6 + 0.4 * Math.sin(age * 9 + b * 2);
              putPx(w, L, cx + Math.cos(a) * R, cy + Math.sin(a) * R, G(7), env * flick * (1 - Math.abs(b) / 5), 3);
            }
            const c0 = Math.floor(bx / cw);
            const r0 = Math.floor(by / ch);
            for (let d = 1; d <= 5; d++) {
              const a = env * (1 - d / 6);
              put(w, L, c0 - d, r0, G(0), a, 3);
              put(w, L, c0 + d, r0, G(0), a, 3);
              if (d <= 2) {
                put(w, L, c0, r0 - d, G(2), a, 3);
                put(w, L, c0, r0 + d, G(2), a, 3);
              }
            }
            put(w, L, c0, r0, G(9), Math.min(1, env + 0.2), 3);
          }
          sculpt(w, L, { color: tint, alpha: 1, odd: x.odd });
        },
        touch(w, tx, ty, age) {
          ring = { a: Math.atan2(ty - w.center.y, tx - w.center.x), t: age };
        },
      };
    },
  },
};

// ───────── dawn: a sun rising behind the horizon, the sky warming band by band ─────────

const dawn: Piece = {
  name: "First light",
  touch: "tap to wake the birds",
  light: { bg: "#0b0608", ink: "#5c4249", a: "#ffb08a", b: "#f27aa0", c: "#ffe9a6" },
  nameScale: 0.46,
  spec: {
    // 0 ─ 1 ╲ 2 │ 3 ╱ 4 - 5 · 6 ∙ 7 v 8 ^ 9 ~ 10 ✦ 11 _ 12 •
    glyphs: ["─", "╲", "│", "╱", "-", "·", "∙", "v", "^", "~", "✦", "_", "•"],
    create(w, x) {
      const random = rng(x.seed);
      const s = Math.floor(random() * 997);
      const H = w.hero;
      const BAND = [3, 1, 1, 2, 2, 0, 0];
      const side = random() < 0.5 ? -1 : 1;
      const birds: { x: number; y: number; vx: number; vy: number; ph: number }[] = [];
      let flareAt = -99;
      const sun = { x: 0, y: 0, R: 1 };
      const tint = (c: number, r: number) => {
        const d = Math.hypot((c + 0.5) * w.cw - sun.x, (r + 0.5) * w.ch - sun.y);
        if (d < sun.R * 1.7) return 3;
        return heightIn(w, r) > 0.5 ? 1 : 2;
      };
      return {
        step(w, L, dt, age) {
          const sp = w.motion.speed;
          const t = age * sp;
          const { cols, rows, cw, ch } = w;
          const horizon = clamp(Math.max(H.y + H.h * 0.8, (w.box.r1 + 1.4) * ch), H.y + H.h * 0.5, H.y + H.h - ch * 1.5);
          const hRow = Math.floor(horizon / ch);
          const rise = 0.18 + 0.62 * easeOut(t / 34);
          const R = clamp(H.h * 0.22, 24, 120);
          sun.R = R;
          const free = w.hasName ? Math.min(w.box.c0 * cw - H.x, H.x + H.w - (w.box.c1 + 1) * cw) : 0;
          sun.x = free > R * 1.6 ? (side < 0 ? (w.box.c0 * cw + H.x) / 2 : ((w.box.c1 + 1) * cw + H.x + H.w) / 2) : w.center.x;
          sun.y = horizon + R * (0.75 - rise);
          const flare = 1 + 1.3 * Math.exp(-(age - flareAt) * 1.4);
          const bandH = Math.max(ch, (horizon - H.y) / 6.5);
          const N = 14;
          for (let r = 0; r < rows; r++) {
            const y = (r + 0.5) * ch;
            for (let c = 0; c < cols; c++) {
              const i = r * cols + c;
              const rm = room(w, i, 5, 20);
              if (rm < 0.02) continue;
              const px = (c + 0.5) * cw;
              const dx = px - sun.x;
              const dy = y - sun.y;
              const d = Math.hypot(dx, dy);
              if (r < hRow) {
                if (d < R) {
                  const rim = d > R - ch * 0.8;
                  put(w, L, c, r, G(rim ? 6 : 12), (rim ? 0.95 : 0.9 - 0.35 * (d / R)) * rm, 3);
                  continue;
                }
                if (d < R * 1.5 && w.hash[i] < 0.5 * (1 - (d - R) / (R * 0.5))) {
                  put(w, L, c, r, G(5), 0.5 * rm, 3);
                  continue;
                }
                let ray = 0;
                if (dy < 0 && !inBox(w, c, r, 1)) {
                  const theta = Math.atan2(-dy, dx);
                  const unit = ((theta - Math.PI / 2 + 0.04 * Math.sin(t * 0.2)) * N) / Math.PI;
                  const near = Math.round(unit);
                  const lateral = Math.abs(unit - near) * (Math.PI / N) * d;
                  const long = near % 2 ? 0.55 : 1;
                  ray = (1 - smooth(2, 6 + d * 0.025, lateral)) * Math.exp(-(d - R) / (H.h * 0.6 * long)) * (0.3 + 0.7 * rise) * (0.65 + 0.35 * Math.sin(d * 0.06 - t * 1.6)) * flare;
                }
                const band = Math.floor((horizon - y) / bandH);
                const warm = clamp(rise * 2.3 - band * 0.3);
                if (ray > 0.14) {
                  put(w, L, c, r, G(oriented(Math.atan2(dy, dx))), clamp(0.15 + ray * 0.75) * rm, band < 2 ? 3 : 1);
                  continue;
                }
                const n = noise((px + t * 6) / 64, r * 1.7, s);
                if (warm > 0.05 && n > 0.66 - 0.1 * warm) {
                  put(w, L, c, r, G(n > 0.74 ? 0 : 4), (0.08 + 0.26 * warm) * rm, BAND[Math.min(BAND.length - 1, band)]);
                  continue;
                }
                const h = w.hash[i];
                if (h > 0.968 && warm < 0.55) put(w, L, c, r, G(h > 0.997 ? 10 : 5), (0.4 * (1 - warm * 1.8) + 0.08) * rm, h > 0.997 ? 3 : 0);
              } else if (r === hRow) {
                const near = Math.abs(dx) < R * 1.6;
                put(w, L, c, r, G(0), (near ? 0.85 : 0.45) * rm, near ? 3 : 0);
              } else {
                // the water: the sun's path on it, and small waves
                const depth = y - horizon;
                const path = Math.exp(-((dx / (R * 0.6 + depth * 0.7)) ** 2));
                const ripple = noise(px * 0.05 + t * 0.4, r * 2.3 + t * 0.2, s + 3);
                if (ripple * path > 0.3) put(w, L, c, r, G(ripple > 0.7 ? 0 : 9), path * (0.4 + 0.6 * rise) * rm, 3);
                else if (ripple > 0.64) put(w, L, c, r, G(11), 0.2 * rm, 0);
              }
            }
          }
          for (let k = birds.length - 1; k >= 0; k--) {
            const b = birds[k];
            b.x += b.vx * dt * sp;
            b.y += b.vy * dt * sp;
            b.vy -= 5 * dt * sp;
            if (b.y < H.y - 20 || b.x < H.x - 20 || b.x > H.x + H.w + 20) {
              birds.splice(k, 1);
              continue;
            }
            putPx(w, L, b.x, b.y, G(Math.floor(age * 5 + b.ph) % 2 ? 8 : 7), 0.9, 0);
          }
          sculpt(w, L, { color: tint, alpha: 1, odd: x.odd });
        },
        touch(_w, tx, ty, age) {
          flareAt = age;
          const dir = tx < sun.x ? -1 : 1;
          const n = 5 + Math.floor(random() * 3);
          for (let k = 0; k < n; k++) {
            birds.push({ x: tx + (random() - 0.5) * 40, y: ty + (random() - 0.5) * 24, vx: dir * (40 + random() * 45), vy: -(18 + random() * 28), ph: random() * 2 });
          }
          while (birds.length > 14) birds.shift();
        },
      };
    },
  },
};

// ───────── snow globe: flakes swirl in a dome and settle on the name ─────────

const snowglobe: Piece = {
  name: "Snow globe",
  touch: "tap to shake it",
  light: { bg: "#07070f", ink: "#47456a", a: "#f0f3ff", b: "#a99cff", c: "#ffcf96" },
  nameScale: 0.42,
  spec: {
    // 0 ─ 1 ╲ 2 │ 3 ╱ 4 · 5 ∙ 6 * 7 ▁ 8 ▂ 9 ▄ 10 ▆ 11 █ 12 ▓ 13 ═ 14 ░
    glyphs: ["─", "╲", "│", "╱", "·", "∙", "*", "▁", "▂", "▄", "▆", "█", "▓", "═", "░"],
    create(w, x) {
      const random = rng(x.seed);
      const s = Math.floor(random() * 997);
      const H = w.hero;
      const { cols, rows } = w;
      const g = { cx: 0, cy: 0, rx: 1, ry: 1, floor: 0, base: 0 };
      const shape = () => {
        const { cw, ch } = w;
        const bh = Math.max(ch * 2, H.h * 0.1);
        g.cx = w.center.x;
        g.cy = clamp(w.center.y, H.y + H.h * 0.3, H.y + H.h * 0.6);
        const half = w.hasName ? ((w.box.c1 - w.box.c0 + 1) * cw) / 2 : 0;
        const nameH = w.hasName ? ((w.box.r1 - w.box.r0 + 1) * ch) / 2 : 0;
        g.ry = Math.max(ch * 3, Math.min(Math.max(H.h * 0.42, nameH + ch * 2.5), g.cy - H.y - 2, (H.y + H.h - bh - g.cy) / 0.82));
        g.rx = clamp(Math.max(g.ry * 1.1, half + cw * 3), g.ry, Math.min(H.w * 0.48, g.ry * 1.7));
        g.floor = g.cy + g.ry * 0.82;
        g.base = bh;
      };
      shape();
      const N = clamp(Math.round(((Math.PI * g.rx * g.ry) / (w.cw * w.ch * 6)) * w.motion.density), 40, 480);
      const fx = new Float32Array(N);
      const fy = new Float32Array(N);
      const vx = new Float32Array(N);
      const vy = new Float32Array(N);
      const size = new Float32Array(N);
      // 0 in the water, 1 on the floor, 2 on the name (at the cell in `at`)
      const mode = new Uint8Array(N);
      const at = new Int32Array(N);
      for (let j = 0; j < N; j++) {
        const a = random() * TAU;
        const r = Math.sqrt(random()) * 0.9;
        fx[j] = g.cx + Math.cos(a) * r * g.rx;
        fy[j] = Math.min(g.floor - 4, g.cy + Math.sin(a) * r * g.ry);
        size[j] = random();
      }
      const pile = new Float32Array(cols);
      const caps = new Uint8Array(cols * rows);
      let energy = 0.8;
      let shook = -99;
      return {
        step(w, L, dt, age) {
          const sp = w.motion.speed;
          const k = Math.min(0.05, dt * sp);
          const t = age * sp;
          const { cw, ch } = w;
          shape();
          energy = Math.max(0.05, energy * Math.exp(-k * 0.45));
          const since = age - shook;
          const jiggle = since < 2 ? 7 * Math.sin(since * 24) * Math.exp(-since * 3.2) : 0;
          const cx = g.cx + jiggle;
          // the glass: its rim one cell thick, and a reflection inside it, upper left
          for (let r = 0; r < rows; r++) {
            const y = (r + 0.5) * ch;
            if (y > g.floor) break;
            const dy = y - g.cy;
            for (let c = 0; c < cols; c++) {
              const dx = (c + 0.5) * cw - cx;
              const d = ellipseDist(dx, dy, g.rx, g.ry);
              if (d < -ch * 2.2 || d > ch) continue;
              // the edge's direction, and half a cell measured across it
              const nx = dx / (g.rx * g.rx);
              const ny = dy / (g.ry * g.ry);
              const nl = Math.hypot(nx, ny) || 1;
              const half = 0.5 * (Math.abs(nx / nl) * cw + Math.abs(ny / nl) * ch);
              const theta = Math.atan2(ny, nx);
              const glint = theta < -1.8 && theta > -2.7;
              const i = r * cols + c;
              const open = 1 - w.quiet[i];
              if (Math.abs(d) <= half) put(w, L, c, r, G(glint ? oriented(theta + Math.PI / 2) : 5), (glint ? 0.85 : 0.6) * open, glint ? 1 : 2);
              else if (glint && theta < -2 && theta > -2.5 && Math.abs(d + ch * 1.4) <= half) put(w, L, c, r, G(oriented(theta + Math.PI / 2)), 0.45 * open, 1);
            }
          }
          // the base, with a brass band
          const fRow = Math.floor(g.floor / ch);
          const footHalf = g.rx * Math.sqrt(Math.max(0, 1 - 0.82 * 0.82));
          const baseRows = Math.max(2, Math.round(g.base / ch));
          for (let b = 0; b < baseRows; b++) {
            const r = fRow + 1 + b;
            if (r >= rows) break;
            const half = footHalf * (1.05 + (0.3 * b) / baseRows) + cw;
            const c0 = Math.floor((cx - half) / cw);
            const c1 = Math.ceil((cx + half) / cw);
            for (let c = c0; c <= c1; c++) {
              const brass = b === 1;
              put(w, L, c, r, G(brass ? 13 : c === c0 || c === c1 ? 14 : 12), brass ? 0.7 : 0.45, brass ? 3 : 0);
            }
          }
          for (let c = Math.floor((cx - footHalf) / cw); c <= Math.ceil((cx + footHalf) / cw); c++) put(w, L, c, fRow, G(0), 0.35, 2);
          // the snow
          pile.fill(0);
          caps.fill(0);
          for (let j = 0; j < N; j++) {
            if (mode[j] === 1) {
              const c = Math.floor(fx[j] / cw);
              if (c >= 0 && c < cols) pile[c] += 0.16;
              if (hash2(j, Math.floor(t * 2), s) < k * 0.04 * (1 + energy * 4)) {
                mode[j] = 0;
                vy[j] = -(20 + 40 * random());
                vx[j] = (random() - 0.5) * 30;
              }
              continue;
            }
            if (mode[j] === 2) {
              if (w.cell[at[j]] < 0.45 || hash2(j, Math.floor(t * 2), s + 1) < k * 0.006) {
                mode[j] = 0;
                vy[j] = -10;
              } else {
                caps[at[j]]++;
                continue;
              }
            }
            const dx = (fx[j] - g.cx) / g.rx;
            const dy = (fy[j] - g.cy) / g.ry;
            const nx = noise(fx[j] * 0.012, fy[j] * 0.012 + t * 0.3, s) - 0.5;
            const ny = noise(fx[j] * 0.012 + 40, fy[j] * 0.012 - t * 0.3, s) - 0.5;
            const tx = energy * (-dy * 120 + nx * 160);
            const ty = energy * (dx * 120 + ny * 160) + 8 + 9 * size[j];
            const pull = Math.min(1, k * 1.6);
            vx[j] += (tx - vx[j]) * pull;
            vy[j] += (ty - vy[j]) * pull;
            fx[j] += vx[j] * k;
            fy[j] += vy[j] * k;
            const ex = (fx[j] - g.cx) / g.rx;
            const ey = (fy[j] - g.cy) / g.ry;
            const e = Math.hypot(ex, ey);
            if (e > 0.95) {
              fx[j] = g.cx + (ex / e) * 0.95 * g.rx;
              fy[j] = g.cy + (ey / e) * 0.95 * g.ry;
              vx[j] *= -0.3;
              vy[j] *= -0.3;
            }
            const c = Math.floor(fx[j] / cw);
            const ground = g.floor - (c >= 0 && c < cols ? pile[c] : 0) * ch;
            if (fy[j] >= ground) {
              fy[j] = Math.min(fy[j], g.floor - 1);
              if (energy < 0.4) {
                mode[j] = 1;
                continue;
              }
              vy[j] = -Math.abs(vy[j]) * 0.4;
            }
            const i = cellAt(w, fx[j], fy[j]);
            if (onName(w, i) && energy < 0.5) {
              let top = i;
              for (let n = 0; n < 8 && top - cols >= 0 && w.cell[top - cols] >= 0.45; n++) top -= cols;
              if (caps[top] < 4) {
                mode[j] = 2;
                at[j] = top;
                caps[top]++;
                continue;
              }
            }
            if (i >= 0) putPx(w, L, fx[j] + jiggle, fy[j], G(size[j] > 0.94 ? 6 : size[j] > 0.5 ? 5 : 4), (0.5 + 0.45 * size[j]) * (1 - w.quiet[i]), 1);
          }
          for (let c = 0; c < cols; c++) {
            const h = Math.min(2, pile[c]);
            if (h < 0.1) continue;
            for (let b = 0; b < 2 && h - b > 0.1; b++) {
              const part = Math.min(1, h - b);
              put(w, L, c, fRow - b, G(part > 0.85 ? 11 : part > 0.6 ? 10 : part > 0.35 ? 9 : 8), 0.8, 1);
            }
          }
          for (let i = 0; i < caps.length; i++) {
            const n = caps[i];
            if (!n || i < cols) continue;
            const c = i % cols;
            put(w, L, c, (i - c) / cols - 1, G(n >= 3 ? 9 : n >= 2 ? 8 : 7), 0.92, 1);
          }
          sculpt(w, L, { color: (_c, r) => (heightIn(w, r) < 0.25 ? 1 : 2), alpha: 1, odd: x.odd });
        },
        touch(_w, tx, ty, age) {
          energy = 1;
          shook = age;
          for (let j = 0; j < N; j++) {
            const dx = fx[j] - tx;
            const dy = fy[j] - ty;
            const d = Math.hypot(dx, dy) || 1;
            const push = 160 * Math.exp(-d / 120);
            if (mode[j]) {
              mode[j] = 0;
              fy[j] -= 2;
              vy[j] = -(80 + random() * 140);
              vx[j] = (random() - 0.5) * 220;
            } else {
              vx[j] += (random() - 0.5) * 160 + (dx / d) * push;
              vy[j] += (random() - 0.5) * 160 + (dy / d) * push;
            }
          }
        },
      };
    },
  },
};

// ───────── clouds: cumulus drifting by, the name among them ─────────

const clouds: Piece = {
  name: "Cumulus",
  touch: "tap to part the clouds",
  light: { bg: "#0b0711", ink: "#4f4064", a: "#f3e6ff", b: "#b08ccc", c: "#ffc790" },
  spec: {
    // 0 · 1 ∙ 2 • 3 ● 4 ✧ 5 ☾ 6 ˙
    glyphs: ["·", "∙", "•", "●", "✧", "☾", "˙"],
    create(w, x) {
      const random = rng(x.seed);
      const s = Math.floor(random() * 997);
      const H = w.hero;
      const { cols, rows } = w;
      const K = clamp(Math.round((H.w / 200) * w.motion.density), 3, 8);
      interface Cloud {
        x: number;
        y: number;
        w: number;
        h: number;
        v: number;
        ox: number;
        oy: number;
        px: number;
        py: number;
        blobs: { x: number; y: number; r: number }[];
      }
      const make = (i: number): Cloud => {
        const cw = H.w * 0.12 + random() * Math.min(240, H.w * 0.22);
        const chh = H.h * (0.15 + random() * 0.14);
        const n = 6 + Math.floor(random() * 4);
        const blobs = Array.from({ length: n }, (_, b) => {
          const u = n > 1 ? b / (n - 1) - 0.5 : 0;
          const middle = 1 - Math.abs(u) * 1.2;
          return { x: u * cw * 0.8 + (random() - 0.5) * 14, y: -chh * (0.1 + 0.5 * middle * (0.4 + 0.6 * random())), r: chh * (0.4 + 0.4 * middle + 0.15 * random()) };
        });
        return {
          x: H.x + ((i + random() * 0.8) / K) * (H.w + 200) - 100,
          y: H.y + H.h * (0.12 + 0.8 * ((i * 0.618 + random() * 0.3) % 1)),
          w: cw,
          h: chh,
          v: 5 + random() * 9,
          ox: 0,
          oy: 0,
          px: 0,
          py: 0,
          blobs,
        };
      };
      const fleet = Array.from({ length: K }, (_, i) => make(i));
      const dense = new Float32Array(cols * rows);
      const lit = new Float32Array(cols * rows);
      const holes: { x: number; y: number; t: number }[] = [];
      const moon = { u: random() < 0.5 ? 0.14 + random() * 0.08 : 0.8 + random() * 0.08, v: 0.14 + random() * 0.08 };
      const tint = (_c: number, r: number, i: number) => (r === 0 || w.cell[i - cols] < 0.2 ? 3 : heightIn(w, r) > 0.7 ? 2 : 1);
      return {
        step(w, L, dt, age) {
          const sp = w.motion.speed;
          const k = dt * sp;
          const t = age * sp;
          const { cw, ch } = w;
          // the sky behind: stars and a moon
          for (let i = 0; i < w.hash.length; i++) {
            const h = w.hash[i];
            if (h < 0.972) continue;
            const c = i % cols;
            put(w, L, c, (i - c) / cols, G(h > 0.996 ? 4 : 6), (0.18 + 0.16 * Math.sin(t * (0.4 + h * 2) + i)) * room(w, i, 8, 20), h > 0.996 ? 3 : 0);
          }
          const mi = cellAt(w, H.x + H.w * moon.u, H.y + H.h * moon.v);
          if (mi >= 0) putPx(w, L, H.x + H.w * moon.u, H.y + H.h * moon.v, G(5), 0.95 * room(w, mi, 6, 16), 3);
          for (const cl of fleet) {
            cl.x += cl.v * k;
            // pushed aside by a tap, springing back slowly
            cl.px += -cl.ox * 0.9 * k;
            cl.py += -cl.oy * 0.9 * k;
            cl.px *= Math.exp(-k * 1.4);
            cl.py *= Math.exp(-k * 1.4);
            cl.ox += cl.px * k;
            cl.oy += cl.py * k;
            if (cl.x - cl.w > H.x + H.w) {
              cl.x = H.x - cl.w;
              cl.y = H.y + H.h * (0.12 + 0.76 * random());
            }
            const X = cl.x + cl.ox;
            const Y = cl.y + cl.oy;
            const base = Y + cl.h * 0.25;
            const c0 = Math.max(0, Math.floor((X - cl.w * 0.6 - cl.h) / cw));
            const c1 = Math.min(cols - 1, Math.ceil((X + cl.w * 0.6 + cl.h) / cw));
            const r0 = Math.max(0, Math.floor((Y - cl.h * 1.4) / ch));
            const r1 = Math.min(rows - 1, Math.ceil((base + 6) / ch));
            for (let r = r0; r <= r1; r++) {
              const py = (r + 0.5) * ch;
              for (let c = c0; c <= c1; c++) {
                const px = (c + 0.5) * cw;
                let best = 0;
                let light = 0;
                for (const b of cl.blobs) {
                  const by = Y + b.y;
                  const rr = b.r * (0.92 + 0.1 * Math.sin(t * 0.3 + b.x));
                  const dx = px - X - b.x;
                  const dy = py - by;
                  const v = 1 - (dx * dx + dy * dy) / (rr * rr);
                  if (v > best) {
                    best = v;
                    light = clamp(0.5 - dy / (rr * 1.4));
                  }
                }
                if (best <= 0) continue;
                if (py > base) best *= Math.exp(-(py - base) / 4);
                best += (noise(px * 0.06 + t * 0.15, py * 0.09, s) - 0.5) * 0.25;
                const i = r * cols + c;
                if (best > dense[i]) {
                  dense[i] = best;
                  lit[i] = light;
                }
              }
            }
          }
          for (let i = 0; i < dense.length; i++) {
            let v = dense[i];
            if (v <= 0.04) continue;
            dense[i] = 0;
            const c = i % cols;
            const r = (i - c) / cols;
            for (const hole of holes) {
              const tau = age - hole.t;
              const reach = 150 * easeOut(tau / 0.7) * (tau < 3 ? 1 : Math.exp(-(tau - 3) * 0.45));
              const d = Math.hypot((c + 0.5) * cw - hole.x, (r + 0.5) * ch - hole.y);
              v *= smooth(reach * 0.55, reach + 1, d);
            }
            if (v <= 0.04) continue;
            const rm = room(w, i, 8, 30);
            const l = lit[i];
            // a halftone: the denser the cloud, the larger the dot
            const g = v > 0.72 ? 3 : v > 0.45 ? 2 : v > 0.22 ? 1 : 0;
            const col = l > 0.8 && v < 0.55 ? 3 : l > 0.5 ? 1 : l > 0.22 ? 2 : 0;
            put(w, L, c, r, G(g), (0.3 + 0.55 * Math.min(1, v)) * (col === 1 ? 0.8 : 1) * rm, col);
          }
          // light through the gap
          for (const [n, hole] of holes.entries()) {
            const tau = age - hole.t;
            if (tau > 5) continue;
            for (let q = 0; q < 10; q++) {
              const a = hash2(q, n, 3) * TAU + tau * 0.2;
              const d = 10 + hash2(q, n, 4) * 90 * easeOut(tau / 0.7);
              putPx(w, L, hole.x + Math.cos(a) * d, hole.y + Math.sin(a) * d * 0.6, G(4), (0.5 + 0.5 * Math.sin(age * 5 + q)) * Math.exp(-tau * 0.5), 3);
            }
          }
          sculpt(w, L, { color: tint, alpha: 1, odd: x.odd });
        },
        touch(_w, tx, ty, age) {
          holes.push({ x: tx, y: ty, t: age });
          if (holes.length > 3) holes.shift();
          for (const cl of fleet) {
            const dx = cl.x + cl.ox - tx;
            const dy = cl.y + cl.oy - ty;
            const d = Math.hypot(dx, dy) || 1;
            const push = 90 * Math.exp(-d / 160);
            cl.px += (dx / d) * push;
            cl.py += (dy / d) * push * 0.5;
          }
        },
      };
    },
  },
};

// ───────── storm: driving rain, far-off flicker; lightning that lights the name ─────────

const storm: Piece = {
  name: "Night storm",
  touch: "tap to call the lightning",
  light: { bg: "#04040b", ink: "#363a5c", a: "#aaa4ff", b: "#6c6cb0", c: "#fffbe2" },
  spec: {
    // 0 ─ 1 ╲ 2 │ 3 ╱ 4 / 5 ' 6 · 7 ░ 8 ▒ 9 ▓ 10 ˙ 11 ┃
    glyphs: ["─", "╲", "│", "╱", "/", "'", "·", "░", "▒", "▓", "˙", "┃"],
    create(w, x) {
      const random = rng(x.seed);
      const s = Math.floor(random() * 997);
      const H = w.hero;
      const { cols, rows } = w;
      const cells = (H.w * H.h) / (w.cw * w.ch);
      const NR = Math.min(700, Math.round((cells / 6) * w.motion.density));
      const rx = new Float32Array(NR);
      const ry = new Float32Array(NR);
      const rv = new Float32Array(NR);
      for (let j = 0; j < NR; j++) {
        rx[j] = H.x + random() * H.w;
        ry[j] = H.y + random() * H.h;
        rv[j] = 520 + random() * 260;
      }
      const glowAt = new Float32Array(cols);
      const ceil = new Float32Array(cols);
      // bolts: their cells, their glyphs, and whether a cell is a branch
      const MAX = rows * 6 + 80;
      const bolts = [0, 1].map(() => ({ cell: new Int32Array(MAX), glyph: new Uint8Array(MAX), branch: new Uint8Array(MAX), n: 0, t: -99, x: 0, y: 0 }));
      let nextBolt = 0;
      let flash = 0;
      const strike = { x: 0, y: 0, t: -99 };
      let lastAge = 0;
      const tint = (c: number, r: number) => {
        if (flash > 0.25) return 3;
        const px = (c + 0.5) * w.cw;
        const since = lastAge - strike.t;
        if (since < 2.2 && Math.hypot(px - strike.x, (r + 0.5) * w.ch - strike.y) < 110 * (1 - since / 2.2)) return 3;
        return glowAt[c] > 0.55 ? 3 : heightIn(w, r) > 0.7 ? 2 : 1;
      };
      const envelope = (tau: number) => (tau < 0 ? 0 : tau < 0.07 ? 1 : tau < 0.14 ? 0.25 : tau < 0.24 ? 0.95 : 0.9 * Math.exp(-(tau - 0.24) * 5));
      const segment = (b: (typeof bolts)[number], x0: number, y0: number, x1: number, y1: number, branch: number) => {
        const steps = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0) / w.cw, Math.abs(y1 - y0) / w.ch) * 1.5));
        const dx = x1 - x0;
        const dy = y1 - y0;
        const g = Math.abs(dx) < Math.abs(dy) * 0.35 ? 2 : dx > 0 ? 1 : 3;
        for (let q = 0; q <= steps && b.n < MAX; q++) {
          const i = cellAt(w, x0 + (dx * q) / steps, y0 + (dy * q) / steps);
          if (i < 0 || (b.n && b.cell[b.n - 1] === i)) continue;
          b.cell[b.n] = i;
          b.glyph[b.n] = g;
          b.branch[b.n] = branch;
          b.n++;
        }
      };
      return {
        step(w, L, dt, age) {
          const sp = w.motion.speed;
          const k = dt * sp;
          const t = age * sp;
          lastAge = age;
          const { cw, ch } = w;
          // far-off lightning, deep in the cloud
          const slot = Math.floor(t / 1.7);
          for (let c = 0; c < cols; c++) glowAt[c] = 0;
          for (let n = slot - 1; n <= slot; n++) {
            if (hash2(n, s, 1) > 0.62) continue;
            const tau = t - (n * 1.7 + hash2(n, s, 2) * 1.2);
            if (tau < 0 || tau > 0.6) continue;
            const f = Math.exp(-((tau / 0.05) ** 2)) + 0.6 * Math.exp(-(((tau - 0.13) / 0.04) ** 2)) + 0.3 * Math.exp(-(tau - 0.13) * 8) * (tau > 0.13 ? 1 : 0);
            const fx = H.x + hash2(n, s, 3) * H.w;
            for (let c = 0; c < cols; c++) glowAt[c] += f * Math.exp(-Math.abs((c + 0.5) * cw - fx) / (H.w * 0.22));
          }
          flash = 0;
          for (const b of bolts) flash = Math.max(flash, envelope(age - b.t));
          for (let c = 0; c < cols; c++) {
            const px = (c + 0.5) * cw;
            ceil[c] = H.y + H.h * (0.1 + 0.1 * noise(px * 0.008 + t * 0.07, 3, s) + 0.04 * Math.abs(Math.sin(px * 0.035 + t * 0.2)));
          }
          // the cloud ceiling
          for (let r = 0; r < rows; r++) {
            const y = (r + 0.5) * ch;
            for (let c = 0; c < cols; c++) {
              const depth = (ceil[c] - y) / ch;
              if (depth < -1) continue;
              const i = r * cols + c;
              const rm = room(w, i, 6, 22);
              const v = clamp(0.2 + depth * 0.18 + (noise((c + 0.5) * cw * 0.03 + t * 0.12, y * 0.06, s + 1) - 0.5) * 1.1);
              if (v < 0.16) continue;
              const glow = Math.min(1.5, glowAt[c] + flash * 0.8);
              put(w, L, c, r, G(v > 0.78 ? 9 : v > 0.5 ? 8 : 7), clamp((0.12 + 0.22 * v) * (1 + glow)) * rm, glow > 0.45 ? (glow > 1 ? 1 : 2) : 0);
            }
          }
          // driving rain, leaning into the wind
          const wind = -(0.32 + 0.16 * noise(t * 0.3, 7, s));
          for (let j = 0; j < NR; j++) {
            rx[j] += rv[j] * wind * k;
            ry[j] += rv[j] * k;
            if (ry[j] > H.y + H.h || rx[j] < H.x - 20) {
              ry[j] = H.y - random() * 40;
              rx[j] = H.x + random() * (H.w + H.h * 0.5);
            }
            const i = cellAt(w, rx[j], ry[j]);
            if (i < 0) continue;
            const c = i % cols;
            const r = (i - c) / cols;
            const near = rv[j] > 650;
            const rm = room(w, i, 4, 14);
            const lit = flash > 0.3;
            put(w, L, c, r, G(near ? 3 : j % 3 ? 4 : 5), (near ? 0.42 : 0.24) * rm * (lit ? 1.8 : 1), lit ? 3 : near ? 1 : 0);
            if (near) put(w, L, c + 1, r - 1, G(4), 0.16 * rm * (lit ? 1.8 : 1), 0);
          }
          // splashes on the letters
          if (w.hasName) {
            for (let c = w.box.c0; c <= w.box.c1; c++) {
              for (let r = Math.max(1, w.box.r0); r <= w.box.r1; r++) {
                const i = r * cols + c;
                if (w.cell[i] < 0.45 || w.cell[i - cols] >= 0.2) continue;
                if (hash2(c, Math.floor(t * 7), r) < 0.18) put(w, L, c, r - 1, G(hash2(c, r, 3) < 0.5 ? 10 : 6), 0.6, 1);
              }
            }
          }
          for (const b of bolts) {
            const e = envelope(age - b.t);
            if (e < 0.02) continue;
            for (let q = 0; q < b.n; q++) {
              const i = b.cell[q];
              const c = i % cols;
              const r = (i - c) / cols;
              const branch = b.branch[q];
              put(w, L, c, r, G(b.glyph[q] === 2 && !branch ? 11 : b.glyph[q]), e * (branch ? 0.65 : 1), branch ? 1 : 3);
              if (!branch) {
                put(w, L, c - 1, r, G(6), e * 0.35, 1);
                put(w, L, c + 1, r, G(6), e * 0.35, 1);
              }
            }
          }
          sculpt(w, L, { color: tint, alpha: 1, odd: x.odd });
        },
        touch(w, tx, ty, age) {
          const b = bolts[nextBolt++ % bolts.length];
          b.n = 0;
          b.t = age;
          let px = tx + (random() - 0.5) * 70;
          let py = H.y;
          // down to where it was touched, or onto the name below
          let endY = Math.max(ty, py + H.h * 0.45);
          const ci = Math.floor(tx / w.cw);
          if (w.hasName && ci >= w.box.c0 && ci <= w.box.c1 && ty < w.center.y) {
            for (let r = w.box.r0; r <= w.box.r1; r++) {
              if (w.cell[r * w.cols + ci] >= 0.45) {
                endY = Math.max(py + w.ch * 2, r * w.ch);
                break;
              }
            }
          }
          const steps = Math.max(4, Math.ceil((endY - py) / (w.ch * 0.9)));
          const forks = [Math.floor(steps * (0.25 + random() * 0.2)), Math.floor(steps * (0.55 + random() * 0.2))];
          for (let q = 0; q < steps; q++) {
            const left = steps - q;
            const nx = px + (random() - 0.5) * w.cw * 2.6 + (tx - px) / left;
            const ny = py + (endY - py) / left;
            segment(b, px, py, nx, ny, 0);
            if (forks.includes(q)) {
              let bx = nx;
              let by = ny;
              const dir = random() < 0.5 ? -1 : 1;
              for (let f = 0; f < 3 + Math.floor(random() * 3); f++) {
                const fx = bx + dir * (w.cw * (1 + random() * 2));
                const fy = by + w.ch * (0.6 + random() * 0.6);
                segment(b, bx, by, fx, fy, 1);
                bx = fx;
                by = fy;
              }
            }
            px = nx;
            py = ny;
          }
          strike.x = px;
          strike.y = py;
          strike.t = age;
        },
      };
    },
  },
};

// ───────── rainbow: bands arcing over the name, a light drizzle ─────────

const rainbow: Piece = {
  name: "Sun shower",
  touch: "tap to draw another arc",
  light: { bg: "#08080c", ink: "#6a5b8e", a: "#ff8270", b: "#6fc4ff", c: "#ffd96e" },
  nameScale: 0.46,
  spec: {
    // 0 ░ 1 ▒ 2 · 3 ' 4 ╎ 5 ∙ 6 ˙ 7 ✧
    glyphs: ["░", "▒", "·", "'", "╎", "∙", "˙", "✧"],
    create(w, x) {
      const random = rng(x.seed);
      const H = w.hero;
      const { cols, rows } = w;
      // outside in: red, yellow, blue, violet
      const BANDS = [1, 3, 2, 0];
      interface Arc {
        cx: number;
        cy: number;
        rx: number;
        ry: number;
        width: number;
        t: number;
        strength: number;
        reversed: boolean;
      }
      const main: Arc = { cx: 0, cy: 0, rx: 1, ry: 1, width: 40, t: 0, strength: 1, reversed: false };
      const second: Arc = { ...main, strength: 0.32, reversed: true };
      const extra: Arc[] = [];
      const fit = () => {
        const { cw, ch } = w;
        main.cx = w.center.x;
        main.cy = H.y + H.h * 1.05;
        // the bands' thickness, in pixels; the inner edge clears the top of the name
        const clear = (w.hasName ? w.box.r0 * ch : H.y + H.h * 0.35) - ch * 0.7;
        main.width = clamp(ch * 4.2, ch * 2.4, clear - H.y - 2);
        main.ry = Math.max(ch * 4, main.cy - (clear - main.width));
        const half = w.hasName ? ((w.box.c1 - w.box.c0 + 1) * cw) / 2 : 0;
        main.rx = clamp(Math.max(main.ry * 1.3, half + cw * 4 + main.width), main.ry, H.w * 0.62);
        second.cx = main.cx;
        second.cy = main.cy;
        second.width = main.width * 0.7;
        second.rx = main.rx + main.width * 1.9;
        second.ry = main.ry + main.width * 1.9;
      };
      /** Where a point falls across an arc's bands: 0 at its outer edge to 4 at its inner one, or -1. */
      const across = (a: Arc, px: number, py: number, sweep: number) => {
        if (py > a.cy) return -1;
        const u = -ellipseDist(px - a.cx, py - a.cy, a.rx, a.ry) / a.width;
        if (u < 0 || u >= 1) return -1;
        // drawn from the left foot round to the right one
        if (Math.PI - Math.atan2((a.cy - py) / a.ry, (px - a.cx) / a.rx) > sweep) return -1;
        return u * 4;
      };
      const N = Math.min(320, Math.round(((H.w * H.h) / (w.cw * w.ch * 15)) * w.motion.density));
      const dx = new Float32Array(N);
      const dy = new Float32Array(N);
      const dv = new Float32Array(N);
      for (let j = 0; j < N; j++) {
        dx[j] = H.x + random() * H.w;
        dy[j] = H.y + random() * H.h;
        dv[j] = 150 + random() * 100;
      }
      let now = 0;
      const tint = (c: number) => {
        const u = (c - w.box.c0) / Math.max(1, w.box.c1 - w.box.c0) + 0.08 * Math.sin(now * 0.5);
        return u < 0.33 ? 1 : u < 0.66 ? 3 : 2;
      };
      return {
        step(w, L, dt, age) {
          const sp = w.motion.speed;
          const t = age * sp;
          now = t;
          const { cw, ch } = w;
          fit();
          const sweep = Math.PI * easeOut(age / 2.6);
          for (let r = 0; r < rows; r++) {
            const py = (r + 0.5) * ch;
            for (let c = 0; c < cols; c++) {
              const px = (c + 0.5) * cw;
              const i = r * cols + c;
              let u = across(main, px, py, sweep);
              let arc = main;
              if (u < 0) {
                u = across(second, px, py, sweep);
                arc = second;
              }
              for (const e of extra) {
                if (u >= 0) break;
                u = across(e, px, py, Math.PI * easeOut((age - e.t) / 1.2));
                arc = e;
              }
              if (u < 0) continue;
              const rm = room(w, i, 6, 24);
              if (rm < 0.02) continue;
              const band = Math.floor(u);
              const col = BANDS[arc.reversed ? 3 - band : band];
              const feet = smooth(0, 0.35, (arc.cy - py) / arc.ry);
              let strength = arc.strength;
              if (arc !== main && arc !== second) {
                const tau = age - arc.t;
                strength *= tau < 6 ? 1 : Math.exp(-(tau - 6) * 0.8);
              }
              const shimmer = 0.86 + 0.14 * Math.sin(t * 0.8 + px * 0.012 + band);
              const edge = u < 0.35 || u > 3.65;
              put(w, L, c, r, G(edge ? 0 : 1), (edge ? 0.5 : col ? 0.72 : 0.6) * feet * shimmer * strength * rm, col);
            }
          }
          for (let k = extra.length - 1; k >= 0; k--) if (age - extra[k].t > 12) extra.splice(k, 1);
          // a drizzle, catching the colours where it falls through the bow
          for (let j = 0; j < N; j++) {
            dy[j] += dv[j] * dt * sp;
            dx[j] -= dv[j] * 0.08 * dt * sp;
            if (dy[j] > H.y + H.h) {
              dy[j] = H.y - random() * 30;
              dx[j] = H.x + random() * (H.w + 30);
            }
            const i = cellAt(w, dx[j], dy[j]);
            if (i < 0) continue;
            const c = i % cols;
            const r = (i - c) / cols;
            if (onName(w, i)) {
              if (r > 0 && w.cell[i - cols] < 0.2) put(w, L, c, r - 1, G(5), 0.55, 2);
              dy[j] = H.y - random() * 30;
              continue;
            }
            const u = across(main, dx[j], dy[j], sweep);
            const rm = room(w, i, 4, 14);
            if (u >= 0) put(w, L, c, r, G(4), 0.55 * rm, BANDS[Math.floor(u)]);
            else put(w, L, c, r, G(j % 3 ? 3 : 2), 0.26 * rm, 0);
          }
          sculpt(w, L, { color: tint, alpha: 1, odd: x.odd });
        },
        touch(w, tx, ty, age) {
          const cy = H.y + H.h * 1.05;
          const width = main.width * 0.85;
          const ry = Math.max(w.ch * 4, cy - ty + width / 2);
          extra.push({ cx: tx, cy, rx: ry * 1.3, ry, width, t: age, strength: 0.85, reversed: false });
          if (extra.length > 3) extra.shift();
        },
      };
    },
  },
};

// ───────── meteors: a shower of thin streaks over a starfield ─────────

const meteors: Piece = {
  name: "Shooting stars",
  touch: "tap for a burst of them",
  light: { bg: "#07040d", ink: "#4b3f66", a: "#ffa2d6", b: "#c4b2ff", c: "#fffbea" },
  spec: {
    // 0 ─ 1 ╲ 2 │ 3 ╱ 4 · 5 ˙ 6 ∙ 7 • 8 ✦ 9 ✧ 10 +
    glyphs: ["─", "╲", "│", "╱", "·", "˙", "∙", "•", "✦", "✧", "+"],
    create(w, x) {
      const random = rng(x.seed);
      const s = Math.floor(random() * 997);
      const H = w.hero;
      const { cols, rows } = w;
      const radiant = { x: H.x + H.w * (random() < 0.5 ? 0.12 : 0.88), y: H.y - H.h * 0.3 };
      const every = 0.13 / w.motion.density;
      const bursts: { x: number; y: number; t: number; k: number }[] = [];
      let made = 0;
      const heads = new Float32Array(96);
      let nh = 0;
      const tint = (c: number, r: number) => {
        const px = (c + 0.5) * w.cw;
        const py = (r + 0.5) * w.ch;
        for (let k = 0; k < nh; k += 2) if (Math.abs(px - heads[k]) < 70 && Math.abs(py - heads[k + 1]) < 50) return 3;
        return (c - w.box.c0) / Math.max(1, w.box.c1 - w.box.c0) + heightIn(w, r) * 0.3 < 0.55 ? 2 : 1;
      };
      /** One streak, from where it is now back along where it came from. */
      const streak = (w: World, L: Layer, hx: number, hy: number, ux: number, uy: number, len: number, env: number, bright: boolean, col: number) => {
        const ang = Math.atan2(uy, ux);
        const line = G(oriented(ang));
        const n = Math.ceil(len / 5);
        for (let q = n; q >= 0; q--) {
          const px = hx - ux * q * 5;
          const py = hy - uy * q * 5;
          const i = cellAt(w, px, py);
          if (i < 0) continue;
          const fall = 1 - q / (n + 1);
          const a = env * fall ** 1.2 * (q ? 0.35 + 0.65 * room(w, i, 4, 14) : 1);
          putPx(w, L, px, py, q === 0 ? G(bright ? 8 : 7) : q < n * 0.55 ? line : G(4), a, q < 3 || bright ? 3 : col);
        }
        if (nh < heads.length) {
          heads[nh++] = hx;
          heads[nh++] = hy;
        }
      };
      return {
        step(w, L, _dt, age) {
          const t = age * w.motion.speed;
          nh = 0;
          // the starfield, and the faint band of the galaxy across it
          for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
              const i = r * cols + c;
              const rm = room(w, i, 6, 18);
              if (rm < 0.02) continue;
              const h = w.hash[i];
              const tw = 0.6 + 0.4 * Math.sin(t * (0.6 + h * 3) + i);
              if (h > 0.955) {
                const g = h > 0.996 ? 8 : h > 0.99 ? 9 : h > 0.975 ? 6 : 4;
                put(w, L, c, r, G(g), (h > 0.99 ? 0.7 : 0.38) * tw * rm, h > 0.996 ? 3 : h > 0.99 ? 2 : 0);
                continue;
              }
              const u = c / cols;
              const v = r / rows;
              const band = Math.exp(-(((v - (0.85 - 0.7 * u)) / 0.2) ** 2));
              if (band * noise(c * 0.35, r * 0.6, s) > 0.42) put(w, L, c, r, G(h > 0.5 ? 5 : 4), 0.17 * band * rm, h > 0.8 ? 2 : 0);
            }
          }
          // the shower: each one scheduled by the clock, so nothing is stored
          const first = Math.floor((t - 1.8) / every);
          const last = Math.floor(t / every);
          for (let j = first; j <= last; j++) {
            if (hash2(j, s, 0) > 0.8) continue;
            const fire = hash2(j, s, 7) < 0.08;
            const life = (0.55 + 0.7 * hash2(j, s, 2)) * (fire ? 1.4 : 1);
            const tau = t - (j * every + hash2(j, s, 1) * every);
            if (tau < 0 || tau > life) continue;
            const sx = H.x + hash2(j, s, 3) * H.w;
            const sy = H.y + hash2(j, s, 4) * H.h * 0.75;
            const ddx = sx - radiant.x;
            const ddy = sy - radiant.y;
            const dd = Math.hypot(ddx, ddy) || 1;
            const v = 380 + 300 * hash2(j, s, 5);
            const len = (50 + 90 * hash2(j, s, 6)) * (fire ? 1.6 : 1) * Math.min(1, tau * 8);
            const env = Math.sin((Math.PI * tau) / life) ** 0.7;
            streak(w, L, sx + (ddx / dd) * v * tau, sy + (ddy / dd) * v * tau, ddx / dd, ddy / dd, len, env, fire, hash2(j, s, 8) < 0.5 ? 1 : 2);
          }
          // bursts from a tap
          for (let b = bursts.length - 1; b >= 0; b--) {
            const burst = bursts[b];
            const since = age - burst.t;
            if (since > 1.8) {
              bursts.splice(b, 1);
              continue;
            }
            if (since < 0.25) {
              const fl = 1 - since / 0.25;
              putPx(w, L, burst.x, burst.y, G(8), fl, 3);
              for (const [ox, oy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) putPx(w, L, burst.x + ox * w.cw, burst.y + oy * w.ch, G(10), fl * 0.7, 3);
            }
            for (let m = 0; m < 12; m++) {
              const delay = hash2(m, burst.k, 1) * 0.25;
              const life = 0.7 + 0.4 * hash2(m, burst.k, 2);
              const tau = since - delay;
              if (tau < 0 || tau > life) continue;
              const ang = (TAU * m) / 12 + hash2(m, burst.k, 3) * 0.4;
              const ux = Math.cos(ang);
              const uy = Math.sin(ang);
              const v = 220 + 220 * hash2(m, burst.k, 4);
              const len = (30 + 50 * hash2(m, burst.k, 5)) * Math.min(1, tau * 8);
              const env = Math.sin((Math.PI * Math.max(tau, 0.04)) / life) ** 0.6;
              streak(w, L, burst.x + ux * (6 + v * tau), burst.y + uy * (6 + v * tau) + 30 * tau * tau, ux, uy, len, env, m % 4 === 0, m % 2 ? 1 : 2);
            }
          }
          sculpt(w, L, { color: tint, alpha: 1, odd: x.odd });
        },
        touch(_w, tx, ty, age) {
          bursts.push({ x: tx, y: ty, t: age, k: s + ++made * 31 });
          if (bursts.length > 3) bursts.shift();
        },
      };
    },
  },
};

export const SKY: Record<"aurora" | "rain" | "comet" | "eclipse" | "dawn" | "snowglobe" | "clouds" | "storm" | "rainbow" | "meteors", Piece> = {
  aurora,
  rain,
  comet,
  eclipse,
  dawn,
  snowglobe,
  clouds,
  storm,
  rainbow,
  meteors,
};
