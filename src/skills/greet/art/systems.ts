import { rng } from "@/terminal/lib/seed";
import { clamp, DOTS, easeOut, G, hash2, noise, rasterize, smooth, type Layer, type World } from "./engine";

/**
 * One artwork per occasion. Each one sculpts the recipient's name out of its
 * own material and gives it its own weather: confetti that finds its places,
 * frost and pines, a year that rolls over, two strands that weave together,
 * contour lines spreading like rings on water, light, kintsugi, sprouts, a
 * horizon, things lining up, a friendship bracelet, a line out for a walk.
 *
 * A system writes glyph indices into a Layer each frame. Colours are palette
 * slots: 0 ink (the quiet one), 1 and 2 the occasion's pair, 3 its spark.
 * Every system answers a tap in its own way.
 */

interface SystemContext {
  seed: number;
  /** For New Year: the year being arrived at. */
  year: number;
  /** The glyph index of the first "odd" character (Unhinged's misprints). */
  odd: number;
}

export interface System {
  /** `age` is seconds since this artwork started (or since its opening was replayed). */
  step(w: World, L: Layer, dt: number, age: number): void;
  touch?(w: World, x: number, y: number, age: number): void;
}

export interface SystemSpec {
  glyphs: string[];
  create(w: World, ctx: SystemContext): System;
}

/** Characters a well-behaved artwork never shows. Unhinged lets one slip now and then. */
export const ODD = ["‽", "?", "¿", "§", "∞", "¶"];

// ───────── shared drawing ─────────

function put(w: World, L: Layer, c: number, r: number, g: number, a: number, col: number): void {
  if (c < 0 || r < 0 || c >= w.cols || r >= w.rows || a <= 0.015) return;
  const i = r * w.cols + c;
  if (a >= L.alpha[i]) {
    L.glyph[i] = g;
    L.alpha[i] = a > 1 ? 1 : a;
    L.color[i] = col;
  }
}

const putPx = (w: World, L: Layer, x: number, y: number, g: number, a: number, col: number) => put(w, L, Math.floor(x / w.cw), Math.floor(y / w.ch), g, a, col);

/** The art's region, in cells. */
function heroCells(w: World) {
  const { hero, cw, ch, cols, rows } = w;
  return {
    c0: Math.max(0, Math.floor(hero.x / cw)),
    c1: Math.min(cols - 1, Math.ceil((hero.x + hero.w) / cw) - 1),
    r0: Math.max(0, Math.floor(hero.y / ch)),
    r1: Math.min(rows - 1, Math.ceil((hero.y + hero.h) / ch) - 1),
  };
}

interface SculptOptions {
  color: number | ((c: number, r: number, i: number) => number);
  alpha: number | ((c: number, r: number, i: number) => number);
  margin?: number;
  /** Dots to read, default the name's presence. */
  source?: Float32Array;
  odd?: number;
}

/**
 * The name, drawn in braille: eight dots a cell, read from the presence
 * buffer. The personality's motion bends it (wobble, heat), and the pointer
 * nudges the dots out of its way.
 */
function sculpt(w: World, L: Layer, o: SculptOptions): void {
  const src = o.source ?? w.presence;
  const { dw, dh, cw, ch, cols, motion, time, pointer, box } = w;
  const m = o.margin ?? 3;
  const c0 = Math.max(0, box.c0 - m);
  const c1 = Math.min(cols - 1, box.c1 + m);
  const r0 = Math.max(0, box.r0 - m);
  const r1 = Math.min(w.rows - 1, box.r1 + m);
  const wob = motion.wobble;
  const heat = motion.heat;
  const jitter = motion.jitter;
  for (let r = r0; r <= r1; r++) {
    for (let c = c0; c <= c1; c++) {
      let ox = 0;
      let oy = 0;
      if (pointer.on) {
        const dx = (c + 0.5) * cw - pointer.x;
        const dy = (r + 0.5) * ch - pointer.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < 8100) {
          const d = Math.sqrt(d2) || 1;
          const f = (1 - d / 90) ** 2 * 10;
          ox += ((dx / d) * f) / (cw / 2);
          oy += ((dy / d) * f) / (ch / 4);
        }
      }
      let bits = 0;
      for (let b = 0; b < 8; b++) {
        const X = c * 2 + DOTS[b][0];
        const Y = r * 4 + DOTS[b][1];
        let sx = X - ox;
        let sy = Y - oy;
        if (wob) sy -= wob * 2.4 * Math.sin(X * 0.11 + time * 2.6) + wob * 0.8 * Math.sin(X * 0.37 - time * 4.1);
        if (heat) sx -= heat * 1.2 * Math.sin(Y * 0.45 - time * 8);
        const xi = Math.round(sx);
        const yi = Math.round(sy);
        if (xi >= 0 && yi >= 0 && xi < dw && yi < dh && src[yi * dw + xi] > 0.5) bits |= 1 << b;
      }
      if (!bits) continue;
      const i = r * cols + c;
      const a = typeof o.alpha === "number" ? o.alpha : o.alpha(c, r, i);
      const col = typeof o.color === "number" ? o.color : o.color(c, r, i);
      if (jitter > 0 && o.odd !== undefined && hash2(c, r * 31 + Math.floor(time * 1.3), 9) < jitter * 0.012) {
        put(w, L, c, r, o.odd + Math.floor(hash2(c, r, Math.floor(time)) * ODD.length), 1, 3);
        continue;
      }
      put(w, L, c, r, bits, a, col);
    }
  }
}

/** The top cell of each column of the name: where candles stand, snow lands and sprouts grow. */
function tops(w: World): { c: number; r: number }[] {
  const out: { c: number; r: number }[] = [];
  if (!w.hasName) return out;
  const { box, cols, cell } = w;
  for (let c = box.c0; c <= box.c1; c++) {
    for (let r = box.r0; r <= box.r1; r++) {
      const i = r * cols + c;
      if (cell[i] >= 0.45 && (r === 0 || cell[i - cols] < 0.2)) out.push({ c, r });
    }
  }
  return out;
}

/** Picks spaced-out tops, one per letter-ish. */
function spaced(list: { c: number; r: number }[], gap: number, max: number, random: () => number) {
  const byColumn = new Map<number, number>();
  for (const t of list) if (!byColumn.has(t.c) || byColumn.get(t.c)! > t.r) byColumn.set(t.c, t.r);
  const out: { c: number; r: number }[] = [];
  let last = -1e9;
  for (const [c, r] of [...byColumn.entries()].sort((a, b) => a[0] - b[0])) {
    if (c - last >= gap && random() < 0.8 && out.length < max) {
      out.push({ c, r });
      last = c;
    }
  }
  return out;
}

const oriented = (theta: number) => {
  const phi = ((theta % Math.PI) + Math.PI) % Math.PI;
  return Math.round(phi / (Math.PI / 4)) % 4; // 0 ─  1 ╲  2 │  3 ╱
};

// ───────── birthday (and custom): a constellation that finds its places ─────────

function constellation(candles: boolean): SystemSpec {
  // ✦ ∗ + · ˙ × │ • ~ ∙ °
  const glyphs = ["✦", "∗", "+", "·", "˙", "×", "│", "•", "~", "∙", "°"];
  const CONFETTI = [0, 1, 2, 5, 10];
  return {
    glyphs,
    create(w, x) {
      const random = rng(x.seed);
      const H = w.hero;
      interface P {
        x: number;
        y: number;
        vx: number;
        vy: number;
        tx: number;
        ty: number;
        hx: number;
        hy: number;
        g: number;
        col: number;
        ph: number;
        bound: boolean;
        /** Flying free after a tap, until this age. */
        loose: number;
      }
      const ps: P[] = [];
      const spawn = (): P => {
        const hx = H.x + random() * H.w;
        const hy = H.y + random() * H.h;
        return {
          x: H.x + random() * H.w,
          y: H.y + H.h * (0.3 + random() * 0.9),
          vx: (random() - 0.5) * 160,
          vy: -random() * 220,
          tx: hx,
          ty: hy,
          hx,
          hy,
          g: CONFETTI[Math.floor(random() * CONFETTI.length)],
          col: 1 + Math.floor(random() * 3),
          ph: random() * Math.PI * 2,
          bound: false,
          loose: 0,
        };
      };
      const free = Math.round(((H.w * H.h) / (w.cw * w.ch * 60)) * w.motion.density);
      let version = -1;
      let lines: number[][] = [];
      let wicks: { c: number; r: number }[] = [];
      let blownAt = -1;

      const retarget = () => {
        const targets: [number, number][] = [];
        if (w.hasName) {
          for (let r = w.box.r0; r <= w.box.r1; r++) {
            for (let c = w.box.c0; c <= w.box.c1; c++) if (w.cell[r * w.cols + c] >= 0.45) targets.push([(c + 0.5) * w.cw, (r + 0.5) * w.ch]);
          }
        }
        targets.sort((a, b) => a[0] - b[0]);
        const need = targets.length + free;
        while (ps.length < need) ps.push(spawn());
        if (ps.length > need + 120) ps.length = need + 120;
        const order = ps.map((_, i) => i).sort((a, b) => ps[a].x - ps[b].x);
        for (const p of ps) p.bound = false;
        const T = targets.length;
        for (let k = 0; k < T; k++) {
          const p = ps[order[Math.floor(((k + 0.5) * ps.length) / T)]];
          p.bound = true;
          p.tx = targets[k][0];
          p.ty = targets[k][1];
        }
        // a few constellations among the free stars, joined by faint dotted lines
        const loose = ps.filter((p) => !p.bound && w.dist[Math.floor(p.hy / w.ch) * w.cols + Math.floor(p.hx / w.cw)] > 30);
        lines = [];
        for (let n = 0; n < 3 && loose.length > 6; n++) {
          const chain = [ps.indexOf(loose[Math.floor(random() * loose.length)])];
          for (let k = 0; k < 3; k++) {
            const at = ps[chain[chain.length - 1]];
            let best = -1;
            let bestD = Infinity;
            for (const p of loose) {
              const j = ps.indexOf(p);
              if (chain.includes(j)) continue;
              const d = Math.hypot(p.hx - at.hx, p.hy - at.hy);
              if (d > 40 && d < bestD) {
                bestD = d;
                best = j;
              }
            }
            if (best < 0 || bestD > 220) break;
            chain.push(best);
          }
          if (chain.length > 2) lines.push(chain);
        }
        wicks = candles ? spaced(tops(w), 7, 9, random) : [];
      };

      return {
        step(w, L, dt, age) {
          if (version !== w.version) {
            version = w.version;
            retarget();
          }
          const s = w.motion.speed;
          const time = w.time;
          sculpt(w, L, { color: 0, alpha: 0.5, odd: x.odd });
          for (const chain of lines) {
            for (let k = 1; k < chain.length; k++) {
              const a = ps[chain[k - 1]];
              const b = ps[chain[k]];
              const steps = Math.max(2, Math.round(Math.hypot(b.x - a.x, b.y - a.y) / (w.cw * 1.6)));
              for (let t = 1; t < steps; t++) {
                const px = a.x + ((b.x - a.x) * t) / steps;
                const py = a.y + ((b.y - a.y) * t) / steps;
                if (w.cell[Math.floor(py / w.ch) * w.cols + Math.floor(px / w.cw)] > 0.1) continue;
                putPx(w, L, px, py, G(3), 0.16, 0);
              }
            }
          }
          for (const p of ps) {
            // during an opening the confetti takes its time finding its places
            const free = age < p.loose;
            const k = free ? 0 : p.bound ? 30 * s * w.speed * w.speed : 2.4;
            const damp = free ? 0.8 : p.bound ? 7.5 * Math.sqrt(s) * w.speed : 2.2;
            if (free) p.vy += 380 * dt;
            const tx = p.bound ? p.tx + Math.sin(time * 2.1 + p.ph) * 1.2 : p.hx + Math.sin(time * 0.3 + p.ph) * 10;
            // confetti sways with the letters it belongs to (Unhinged)
            const X = p.tx / (w.cw / 2);
            const sway = w.motion.wobble ? (w.motion.wobble * 2.4 * Math.sin(X * 0.11 + time * 2.6) + w.motion.wobble * 0.8 * Math.sin(X * 0.37 - time * 4.1)) * (w.ch / 4) : 0;
            const ty = p.bound ? p.ty + sway + Math.cos(time * 1.7 + p.ph) * 1.2 : p.hy + Math.cos(time * 0.23 + p.ph) * 6;
            p.vx += ((tx - p.x) * k - p.vx * damp) * dt;
            p.vy += ((ty - p.y) * k - p.vy * damp) * dt;
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            if (p.bound) putPx(w, L, p.x, p.y, G(p.g), 0.95, p.col);
            else {
              const tw = 0.5 + 0.5 * Math.sin(time * (0.8 + (p.ph % 1)) + p.ph * 3);
              putPx(w, L, p.x, p.y, G(p.ph > 5.6 ? 0 : p.ph > 4.4 ? 2 : 3), (0.16 + 0.3 * tw) * w.motion.density, p.ph > 3 ? 2 : 0);
            }
          }
          // the candles: a wick on top of each letter, flickering; blown out, a little smoke
          for (const wick of wicks) {
            put(w, L, wick.c, wick.r - 1, G(6), 0.8, 1);
            if (blownAt < 0) {
              const f = noise(time * 7 * s, wick.c, 3);
              put(w, L, wick.c, wick.r - 2, G(7), 0.6 + 0.4 * f, 2);
              if (f > 0.7) put(w, L, wick.c, wick.r - 3, G(4), 0.45, 2);
            } else {
              const since = age - blownAt;
              if (since < 3) {
                const rise = Math.floor(since * 1.6);
                put(w, L, wick.c + (rise % 2), wick.r - 2 - rise, G(8), 0.55 * (1 - since / 3), 0);
              }
            }
          }
        },
        touch(_w, tx, ty, age) {
          if (wicks.length) blownAt = blownAt < 0 ? age : -1;
          for (const p of ps) {
            const dx = p.x - tx;
            const dy = p.y - ty;
            const d = Math.hypot(dx, dy) || 1;
            if (d > 200) continue;
            const f = (1 - d / 200) * 420;
            p.vx += (dx / d) * f;
            p.vy += (dy / d) * f - 160;
            p.loose = age + 0.35 + random() * 0.5;
          }
        },
      };
    },
  };
}

// ───────── christmas: frost, pines, and snow that settles on the letters ─────────

const winter: SystemSpec = {
  // · ∙ * ▁ ▂ ▃ ✦ •
  glyphs: ["·", "∙", "*", "▁", "▂", "▃", "✦", "•"],
  create(w, x) {
    const random = rng(x.seed);
    const H = w.hero;
    const hc = heroCells(w);
    // the landscape, in dots: 1 a tree, 2 the ground
    const scene = new Uint8Array(w.dw * w.dh);
    const groundY = H.y + H.h - w.ch * 1.4;
    const dotX = (px: number) => Math.round(px / (w.cw / 2));
    const dotY = (py: number) => Math.round(py / (w.ch / 4));
    let tallest = { x: 0, y: Infinity };
    const lights: [number, number][] = [];
    for (let px = H.x + random() * 30; px < H.x + H.w; px += 26 + random() * 52) {
      const away = smooth(0, H.w * 0.34, Math.abs(px - (H.x + H.w / 2)));
      const height = H.h * (0.14 + random() * 0.2) * (0.4 + 0.6 * away + 0.2 * random());
      const top = groundY - height;
      const half = height * 0.34;
      const X0 = dotX(px);
      for (let Y = dotY(top); Y <= dotY(groundY); Y++) {
        const rel = (Y * (w.ch / 4) - top) / height;
        const tier = Math.min(2, Math.floor(rel * 3));
        const local = rel * 3 - tier;
        const spread = half * ((0.15 * tier) + local * (0.45 + 0.125 * tier));
        const span = Math.round(spread / (w.cw / 2));
        for (let X = X0 - span; X <= X0 + span; X++) {
          if (X < 0 || X >= w.dw || Y < 0 || Y >= w.dh) continue;
          const edge = Math.abs(X - X0) >= span - 1;
          if (edge || hash2(X, Y, 17) < 0.3) scene[Y * w.dw + X] = 1;
          if (!edge && hash2(X, Y, 19) < 0.012) lights.push([X, Y]);
        }
      }
      if (top < tallest.y) tallest = { x: px, y: top };
    }
    for (let X = 0; X < w.dw; X++) {
      const line = dotY(groundY + Math.sin(X * 0.04 + x.seed) * 5);
      for (let Y = line; Y < dotY(H.y + H.h); Y++) {
        if (Y < 0 || Y >= w.dh) continue;
        if (Y === line || hash2(X, Y, 23) < 0.16 * (1 - (Y - line) / 14)) if (!scene[Y * w.dw + X]) scene[Y * w.dw + X] = 2;
      }
    }
    // per cell, once: the scene's dots and what they are
    const sceneBits = new Int16Array(w.cols * w.rows);
    const sceneKind = new Uint8Array(w.cols * w.rows);
    for (let r = hc.r0; r <= hc.r1; r++) {
      for (let c = hc.c0; c <= hc.c1; c++) {
        let bits = 0;
        let kind = 0;
        for (let b = 0; b < 8; b++) {
          const v = scene[(r * 4 + DOTS[b][1]) * w.dw + c * 2 + DOTS[b][0]];
          if (v) {
            bits |= 1 << b;
            kind = Math.max(kind, v === 1 ? 2 : 1);
          }
        }
        sceneBits[r * w.cols + c] = bits;
        sceneKind[r * w.cols + c] = kind;
      }
    }
    const caps = new Float32Array(w.cols * w.rows);
    const count = Math.round(((H.w * H.h) / (w.cw * w.ch * 26)) * w.motion.density);
    const flakes = Array.from({ length: count }, () => ({
      x: H.x + random() * H.w,
      y: H.y + random() * H.h,
      v: 16 + random() * 34,
      size: random() < 0.55 ? 0 : random() < 0.75 ? 1 : 2,
      ph: random() * 6.28,
    }));
    const respawn = (f: (typeof flakes)[number]) => {
      f.x = H.x + random() * H.w;
      f.y = H.y - random() * 40;
    };
    return {
      step(w, L, dt, age) {
        const s = w.motion.speed;
        const time = w.time;
        for (let r = hc.r0; r <= hc.r1; r++) {
          for (let c = hc.c0; c <= hc.c1; c++) {
            const i = r * w.cols + c;
            if (sceneBits[i]) put(w, L, c, r, sceneBits[i], sceneKind[i] === 2 ? 0.5 : 0.3, sceneKind[i] === 2 ? 2 : 1);
          }
        }
        for (const [X, Y] of lights) {
          put(w, L, Math.floor(X / 2), Math.floor(Y / 4), G(7), 0.45 + 0.55 * noise(time * 1.5, X, Y), 3);
        }
        if (tallest.y < Infinity) put(w, L, Math.floor(tallest.x / w.cw), Math.floor(tallest.y / w.ch) - 1, G(6), 0.7 + 0.3 * Math.sin(time * 2), 3);
        const span = Math.max(1, w.box.r1 - w.box.r0);
        sculpt(w, L, { color: 1, alpha: (_c, r) => 0.98 - 0.32 * ((r - w.box.r0) / span), odd: x.odd });
        // the snow, settling on the tops of the letters
        const wind = (noise(time * 0.12, 0, 4) - 0.5) * 30;
        for (const f of flakes) {
          f.y += f.v * dt * s;
          f.x += (Math.sin(time * 0.6 + f.ph) * 7 + wind) * dt * s;
          const c = Math.floor(f.x / w.cw);
          const r = Math.floor(f.y / w.ch);
          if (r > hc.r1 || c < hc.c0 - 2 || c > hc.c1 + 2) {
            respawn(f);
            continue;
          }
          if (r >= 0 && c >= 0 && c < w.cols) {
            const i = r * w.cols + c;
            if (w.hasName && w.cell[i] >= 0.45 && w.pcell[i] > 0.4) {
              if (r > 0 && w.cell[i - w.cols] < 0.45 && caps[i] < 3) caps[i] += 0.4 + random() * 0.4;
              respawn(f);
              continue;
            }
            if (sceneKind[i] === 2 && hash2(c, r, Math.floor(time)) < 0.04) {
              respawn(f);
              continue;
            }
          }
          putPx(w, L, f.x, f.y, G(f.size), [0.32, 0.5, 0.75][f.size], 1);
        }
        for (let i = 0; i < caps.length; i++) {
          if (caps[i] < 0.5) continue;
          if (w.cell[i] < 0.45) {
            caps[i] = 0;
            continue;
          }
          const c = i % w.cols;
          const r = (i - c) / w.cols;
          put(w, L, c, r - 1, G(caps[i] < 1.4 ? 3 : caps[i] < 2.3 ? 4 : 5), 0.92, 1);
        }
        void age;
      },
      touch(w, tx, ty) {
        // a shake: the snow comes off the letters, and a gust where it was touched
        for (let i = 0; i < caps.length; i++) {
          if (caps[i] < 0.5) continue;
          const c = i % w.cols;
          const r = (i - c) / w.cols;
          const f = flakes[Math.floor(random() * flakes.length)];
          f.x = (c + 0.5) * w.cw;
          f.y = (r - 1) * w.ch;
          caps[i] = 0;
        }
        for (let n = 0; n < 24; n++) {
          const f = flakes[Math.floor(random() * flakes.length)];
          f.x = tx + (random() - 0.5) * 120;
          f.y = ty + (random() - 0.5) * 60;
        }
      },
    };
  },
};

// ───────── new year: the old year rolls into the new one; fireworks ─────────

const newYear: SystemSpec = {
  // ✦ + · ˙ • │ ∙
  glyphs: ["✦", "+", "·", "˙", "•", "│", "∙"],
  create(w, x) {
    const random = rng(x.seed);
    const H = w.hero;
    const hc = heroCells(w);
    const size = Math.min(H.h * 1.08, (H.w * 0.96) / (4 * 0.6));
    const at = (text: string) => rasterize(w, [{ text, font: `200 ${size}px "Geist Mono Variable", ui-monospace, monospace`, x: H.x + H.w / 2, y: H.y + H.h / 2 + size * 0.36 }]);
    const before = at(String(x.year - 1));
    const after = at(String(x.year));
    let rollFrom = 0.9;
    interface Burst {
      x: number;
      y: number;
      born: number;
      col: number;
      n: number;
      v: number;
      rocket: boolean;
    }
    const bursts: Burst[] = [];
    let next = 0.4;
    const launch = (bx: number, by: number, born: number, rocket: boolean) =>
      bursts.push({ x: bx, y: by, born, col: 1 + Math.floor(random() * 3), n: 20 + Math.floor(random() * 14), v: 50 + random() * 40, rocket });
    return {
      step(w, L, _dt, age) {
        const s = w.motion.speed;
        const time = w.time;
        const p = clamp((age - rollFrom) / (2.2 / s));
        // the numerals, huge and faint: digits that differ scramble across
        for (let r = hc.r0; r <= hc.r1; r++) {
          for (let c = hc.c0; c <= hc.c1; c++) {
            let bits = 0;
            for (let b = 0; b < 8; b++) {
              const X = c * 2 + DOTS[b][0];
              const Y = r * 4 + DOTS[b][1];
              const j = Y * w.dw + X;
              const h = hash2(X, Y, 21);
              let on: boolean;
              if (Math.abs(h - p) < 0.09 && p > 0 && p < 1 && (before[j] > 0.45) !== (after[j] > 0.45)) on = hash2(X, Y, Math.floor(time * 14)) < 0.4;
              else on = (h < p ? after[j] : before[j]) > 0.45;
              if (on) bits |= 1 << b;
            }
            if (bits) put(w, L, c, r, bits, 0.2, 2);
          }
        }
        if (age > next) {
          launch(H.x + H.w * (0.08 + 0.84 * random()), H.y + H.h * (0.08 + 0.42 * random()), age, true);
          next = age + (1.1 + random() * 1.5) / s;
        }
        let light = 0;
        for (let k = bursts.length - 1; k >= 0; k--) {
          const f = bursts[k];
          const t = (age - f.born) * s;
          const fly = f.rocket ? 0.5 : 0;
          if (t > fly + 2) {
            bursts.splice(k, 1);
            continue;
          }
          if (t < fly) {
            const y = H.y + H.h - (H.y + H.h - f.y) * easeOut(t / fly);
            putPx(w, L, f.x, y, G(5), 0.6, 0);
            putPx(w, L, f.x, y + w.ch, G(2), 0.3, 0);
            continue;
          }
          const e = t - fly;
          const fade = Math.pow(1 - e / 2, 1.3);
          light = Math.max(light, fade * (1 - smooth(0, 300, Math.hypot(f.x - w.center.x, f.y - w.center.y))));
          const g = e < 0.3 ? 0 : e < 0.8 ? 1 : e < 1.3 ? 2 : 3;
          for (let n = 0; n < f.n; n++) {
            const ang = (n / f.n) * Math.PI * 2 + hash2(n, f.born * 100, 2) * 0.3;
            const reach = f.v * e * (1 - e * 0.22);
            const px = f.x + Math.cos(ang) * reach * 1.25;
            const py = f.y + Math.sin(ang) * reach * 0.8 + 18 * e * e;
            putPx(w, L, px, py, G(g), fade, f.col);
            if (e > 0.15) putPx(w, L, f.x + Math.cos(ang) * reach * 0.8, f.y + Math.sin(ang) * reach * 0.52 + 10 * e * e, G(3), fade * 0.35, f.col);
          }
        }
        sculpt(w, L, { color: 1, alpha: 0.72 + 0.28 * light, odd: x.odd });
      },
      touch(_w, tx, ty, age) {
        launch(tx, ty, age, false);
        if (age - rollFrom > 4) rollFrom = age + 0.2;
      },
    };
  },
};

// ───────── anniversary: two names, apart, weaving into one ─────────

const strands: SystemSpec = {
  // ╱ ╲ ╳ · ∙ ◦ •
  glyphs: ["╱", "╲", "╳", "·", "∙", "◦", "•"],
  create(w, x) {
    const H = w.hero;
    const hc = heroCells(w);
    const pulses: { x: number; born: number }[] = [];
    return {
      step(w, L, _dt, age) {
        const s = w.motion.speed;
        const time = w.time;
        const joined = easeOut((age - 0.3) / (4.2 / s));
        const off = (1 - joined) * Math.min(H.w * 0.1, 110) + joined * 2.2 * Math.sin(time * 0.7);
        // the two threads behind, crossing more often as they come together
        const amp = H.h * 0.3;
        const f = (Math.PI * 2) / (H.w * 0.62);
        const phase = Math.PI * (1 - 0.8 * joined) + 0.2 * Math.sin(time * 0.3);
        for (let c = hc.c0; c <= hc.c1; c++) {
          const px = (c + 0.5) * w.cw;
          const edge = smooth(0, H.w * 0.12, Math.min(px - H.x, H.x + H.w - px));
          const ya = w.center.y + amp * Math.sin(px * f + time * 0.5 * s);
          const yb = w.center.y + amp * Math.sin(px * f + time * 0.5 * s + phase);
          let boost = 0;
          for (const p of pulses) {
            const t = age - p.born;
            const d = Math.min(Math.abs(px - (p.x + 170 * t)), Math.abs(px - (p.x - 170 * t)));
            if (d < 16) boost = Math.max(boost, 1 - t / 2.5);
          }
          if (Math.abs(ya - yb) < w.ch * 0.9) putPx(w, L, px, (ya + yb) / 2, G(5), 0.75 * edge, 3);
          else {
            putPx(w, L, px, ya, G(boost > 0.1 ? 6 : 4), (0.36 + 0.6 * boost) * edge, 1);
            putPx(w, L, px, yb, G(boost > 0.1 ? 6 : 4), (0.36 + 0.6 * boost) * edge, 2);
          }
        }
        for (let k = pulses.length - 1; k >= 0; k--) if (age - pulses[k].born > 2.5) pulses.splice(k, 1);
        if (!w.hasName) return;
        // the name twice, one in each colour, drifting together; where their dots meet, a third
        const ox = off / (w.cw / 2);
        const oy = (off * 0.3) / (w.ch / 4);
        const m = Math.ceil(off / w.cw) + 2;
        const dot = (X: number, Y: number) => {
          const xi = Math.round(X);
          const yi = Math.round(Y);
          return xi >= 0 && yi >= 0 && xi < w.dw && yi < w.dh && w.presence[yi * w.dw + xi] > 0.5;
        };
        for (let r = Math.max(0, w.box.r0 - 3); r <= Math.min(w.rows - 1, w.box.r1 + 3); r++) {
          for (let c = Math.max(0, w.box.c0 - m); c <= Math.min(w.cols - 1, w.box.c1 + m); c++) {
            let A = 0;
            let B = 0;
            for (let b = 0; b < 8; b++) {
              const X = c * 2 + DOTS[b][0];
              const Y = r * 4 + DOTS[b][1];
              if (dot(X + ox, Y + oy)) A |= 1 << b;
              if (dot(X - ox, Y - oy)) B |= 1 << b;
            }
            if (!A && !B) continue;
            const both = A & B;
            if (both) put(w, L, c, r, A | B, 0.96, 3);
            else put(w, L, c, r, A | B, 0.85, A ? 1 : 2);
          }
        }
        if (w.motion.jitter > 0) sculpt(w, L, { color: 0, alpha: 0.01, odd: x.odd });
      },
      touch(_w, tx, _ty, age) {
        pulses.push({ x: tx, born: age });
      },
    };
  },
};

// ───────── thank you: contour lines spreading out from the name ─────────

const contours: SystemSpec = {
  // · ∘ ◦ ○ •
  glyphs: ["·", "∘", "◦", "○", "•"],
  create(w, x) {
    const H = w.hero;
    const hc = heroCells(w);
    const ripples: { x: number; y: number; born: number }[] = [];
    return {
      step(w, L, _dt, age) {
        const s = w.motion.speed;
        const spacing = Math.max(24, H.h * 0.1);
        const flow = w.time * 0.16 * s;
        const maxD = Math.max(H.w, H.h) * 0.6;
        // the ellipse around the name the far rings follow
        const ax = w.hasName ? ((w.box.c1 - w.box.c0 + 1) * w.cw) / 2 + 12 : 10;
        const ay = w.hasName ? ((w.box.r1 - w.box.r0 + 1) * w.ch) / 2 + 12 : 10;
        for (let r = hc.r0; r <= hc.r1; r++) {
          for (let c = hc.c0; c <= hc.c1; c++) {
            const i = r * w.cols + c;
            if (w.cell[i] > 0.3) continue;
            const near = w.dist[i];
            const ex = ((c + 0.5) * w.cw - w.center.x) / ax;
            const ey = ((r + 0.5) * w.ch - w.center.y) / ay;
            const round = Math.max(0, (Math.hypot(ex, ey) - 1) * ((ax + ay) / 2));
            const k = smooth(6, 110, near);
            const d = near * (1 - k) + Math.max(near, round) * k;
            if (d > maxD) continue;
            const ph = d / spacing - flow;
            const f = ph - Math.floor(ph);
            const line = 1 - smooth(0.02, 0.17, Math.min(f, 1 - f));
            if (line < 0.05) continue;
            if (w.hash[i] > 0.8 - 0.2 * (d / maxD)) continue;
            const fade = Math.pow(1 - d / maxD, 1.3) * smooth(4, 16, d) * w.motion.density;
            const a = line * fade * 0.8;
            put(w, L, c, r, G(a > 0.5 ? 2 : a > 0.25 ? 1 : 0), a, Math.floor(ph) % 2 ? 1 : 2);
          }
        }
        for (let k = ripples.length - 1; k >= 0; k--) {
          const rp = ripples[k];
          const t = (age - rp.born) * s;
          if (t > 2.8) {
            ripples.splice(k, 1);
            continue;
          }
          const R = 150 * t;
          const steps = Math.max(12, Math.round((R * Math.PI * 2) / (w.cw * 1.4)));
          for (let n = 0; n < steps; n++) {
            const ang = (n / steps) * Math.PI * 2;
            putPx(w, L, rp.x + Math.cos(ang) * R, rp.y + Math.sin(ang) * R * 0.9, G(2), 0.8 * (1 - t / 2.8), 2);
          }
        }
        sculpt(w, L, { color: 3, alpha: 0.95, odd: x.odd });
      },
      touch(_w, tx, ty, age) {
        ripples.push({ x: tx, y: ty, born: age });
      },
    };
  },
};

// ───────── congratulations: light, coming off the name ─────────

const rays: SystemSpec = {
  // ─ ╲ │ ╱ · ✦ ∙ •
  glyphs: ["─", "╲", "│", "╱", "·", "✦", "∙", "•"],
  create(w, x) {
    const random = rng(x.seed);
    const H = w.hero;
    const hc = heroCells(w);
    const N = 22;
    let flare = 0;
    const sparks: { x: number; y: number; vx: number; vy: number; born: number }[] = [];
    return {
      step(w, L, dt, age) {
        const s = w.motion.speed;
        const time = w.time;
        flare *= Math.exp(-dt * 1.4);
        const rot = time * 0.035 * s;
        const reach = H.w * (0.26 + 0.1 * flare);
        for (let r = hc.r0; r <= hc.r1; r++) {
          for (let c = hc.c0; c <= hc.c1; c++) {
            const i = r * w.cols + c;
            if (w.cell[i] > 0.3) continue;
            const dd = w.dist[i];
            if (dd < 8) continue;
            const dx = (c + 0.5) * w.cw - w.center.x;
            const dy = (r + 0.5) * w.ch - w.center.y;
            const rr = Math.hypot(dx, dy);
            const theta = Math.atan2(dy, dx);
            const unit = ((theta + rot) * N) / (Math.PI * 2);
            const near = Math.round(unit);
            const lateral = Math.abs(unit - near) * ((Math.PI * 2) / N) * rr;
            const band = 1 - smooth(2, 7 + 8 * flare, lateral);
            if (band < 0.05) continue;
            const dash = 0.55 + 0.45 * Math.sin(rr * 0.055 - time * 2.4 * s);
            const a = band * Math.exp(-dd / reach) * dash * 0.85 * (1 + flare * 0.6) * w.motion.density;
            const g = [0, 1, 2, 3][oriented(theta)];
            put(w, L, c, r, G(g), a, near % 2 ? 1 : 2);
          }
        }
        sculpt(w, L, { color: 2, alpha: 1, odd: x.odd });
        if (w.hasName) {
          for (let r = w.box.r0; r <= w.box.r1; r++) {
            for (let c = w.box.c0; c <= w.box.c1; c++) {
              const i = r * w.cols + c;
              if (w.cell[i] > 0.2 && w.cell[i] < 0.6 && w.hash[i] < 0.07) put(w, L, c, r, G(5), 0.5 + 0.5 * Math.sin(time * 3 + w.hash[i] * 90), 3);
            }
          }
        }
        for (let k = sparks.length - 1; k >= 0; k--) {
          const p = sparks[k];
          const t = age - p.born;
          if (t > 1.3) {
            sparks.splice(k, 1);
            continue;
          }
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.vy += 60 * dt;
          putPx(w, L, p.x, p.y, G(t < 0.5 ? 5 : 4), 1 - t / 1.3, 3);
        }
      },
      touch(_w, tx, ty, age) {
        flare = 1;
        for (let n = 0; n < 16; n++) {
          const ang = random() * Math.PI * 2;
          const v = 90 + random() * 120;
          sparks.push({ x: tx, y: ty, vx: Math.cos(ang) * v, vy: Math.sin(ang) * v * 0.7, born: age });
        }
      },
    };
  },
};

// ───────── encouragement: broken, mended with gold ─────────

/** Whether `ang` is within `tol` radians of any of `angles` (going the short way round). */
export function nearAngle(ang: number, angles: readonly number[], tol: number): boolean {
  return angles.some((a) => {
    const d = Math.abs(ang - a) % (Math.PI * 2);
    return Math.min(d, Math.PI * 2 - d) < tol;
  });
}

const kintsugi: SystemSpec = {
  glyphs: ["·", "∙", "•"],
  create(w, x) {
    const random = rng(x.seed);
    const H = w.hero;
    const hc = heroCells(w);
    let version = -1;
    let lit: Int32Array = new Int32Array(0);
    let shardOf: Int16Array = new Int16Array(0);
    let seam: Uint8Array = new Uint8Array(0);
    let offs: [number, number][] = [];
    let start = 0;
    const out = new Uint8Array(w.dw * w.dh);
    // the rim of a bowl behind the name, cracked in five places
    const rimR = Math.min(H.h * 0.47, H.w * 0.44);
    const cracks = Array.from({ length: 5 }, (_, k) => ((k + random() * 0.6) / 5) * Math.PI * 2).sort((a, b) => a - b);
    const segShift = cracks.map(() => 18 + random() * 30);
    const reshard = () => {
      const { dw, mask } = w;
      const list: number[] = [];
      for (let j = 0; j < mask.length; j++) if (mask[j] > 0.42) list.push(j);
      lit = Int32Array.from(list);
      const K = Math.max(5, Math.min(15, Math.round(list.length / 320)));
      const seeds: [number, number][] = Array.from({ length: K }, () => {
        const j = list[Math.floor(random() * list.length)] ?? 0;
        return [(j % dw) * (w.cw / 2), Math.floor(j / dw) * (w.ch / 4)];
      });
      offs = seeds.map(() => {
        const ang = random() * Math.PI * 2;
        const mag = 22 + random() * 40;
        return [(Math.cos(ang) * mag) / (w.cw / 2), (Math.sin(ang) * mag) / (w.ch / 4)];
      });
      shardOf = new Int16Array(mask.length).fill(-1);
      for (const j of list) {
        const px = (j % dw) * (w.cw / 2);
        const py = Math.floor(j / dw) * (w.ch / 4);
        let best = 0;
        let bestD = Infinity;
        seeds.forEach(([sx, sy], k) => {
          const d = (px - sx) ** 2 + (py - sy) ** 2;
          if (d < bestD) {
            bestD = d;
            best = k;
          }
        });
        shardOf[j] = best;
      }
      seam = new Uint8Array(list.length);
      list.forEach((j, n) => {
        const own = shardOf[j];
        // one side only, so a seam is a single dot wide
        for (const nb of [j + 1, j + dw]) {
          if (nb >= 0 && nb < shardOf.length && shardOf[nb] >= 0 && shardOf[nb] !== own) seam[n] = 1;
        }
      });
    };
    return {
      step(w, L, _dt, age) {
        if (version !== w.version) {
          version = w.version;
          reshard();
        }
        const s = w.motion.speed;
        const k = easeOut((age - start - 0.3) / (3.4 / s));
        const { dw, dh, presence } = w;
        out.fill(0);
        // the rim
        const cx = H.x + H.w / 2;
        const cy = H.y + H.h / 2;
        const turn = w.time * 0.02;
        const steps = Math.round((rimR * Math.PI * 2) / (w.cw / 2));
        for (let n = 0; n < steps; n++) {
          const ang = (n / steps) * Math.PI * 2;
          let seg = cracks.findIndex((c) => c > ang);
          if (seg < 0) seg = 0;
          const nearCrack = nearAngle(ang, cracks, 0.035);
          const shift = (1 - k) * segShift[seg];
          for (let t = 0; t < 3; t++) {
            const R = rimR + shift + t * (w.ch / 4);
            const X = Math.round((cx + Math.cos(ang + turn) * R) / (w.cw / 2));
            const Y = Math.round((cy + Math.sin(ang + turn) * R * 0.92) / (w.ch / 4));
            if (X >= 0 && Y >= 0 && X < dw && Y < dh) out[Y * dw + X] = Math.max(out[Y * dw + X], nearCrack && k > 0.7 ? 4 : 3);
          }
        }
        // the name, in shards that find their way back
        for (let n = 0; n < lit.length; n++) {
          const j = lit[n];
          if (presence[j] < 0.5) continue;
          const o = offs[shardOf[j]] ?? [0, 0];
          const X = Math.round((j % dw) + o[0] * (1 - k));
          const Y = Math.round(Math.floor(j / dw) + o[1] * (1 - k));
          if (X < 0 || Y < 0 || X >= dw || Y >= dh) continue;
          const code = seam[n] && k > 0.7 ? 2 : 1;
          if (code > out[Y * dw + X] || out[Y * dw + X] > 2) out[Y * dw + X] = code;
        }
        const glow = smooth(0.7, 1, k);
        for (let r = hc.r0; r <= hc.r1; r++) {
          for (let c = hc.c0; c <= hc.c1; c++) {
            let bits = 0;
            let gold = 0;
            let best = 0;
            for (let b = 0; b < 8; b++) {
              const v = out[(r * 4 + DOTS[b][1]) * dw + c * 2 + DOTS[b][0]];
              if (!v) continue;
              bits |= 1 << b;
              if (v === 2) gold |= 1 << b;
              const rank = [0, 3, 4, 1, 2][v];
              if (rank > best) best = rank;
            }
            if (!bits) continue;
            // rank 4 gold seam (only its own dots, so it reads as a fine line), 3 porcelain, 2 rim crack, 1 rim
            if (best === 4) put(w, L, c, r, gold, 0.6 + 0.4 * glow, 2);
            else if (best === 3) put(w, L, c, r, bits, 0.9, 1);
            else if (best === 2) put(w, L, c, r, bits, 0.6 * glow, 2);
            else put(w, L, c, r, bits, 0.22, 0);
          }
        }
        if (w.motion.jitter > 0) sculpt(w, L, { color: 1, alpha: 0.01, odd: x.odd });
      },
      touch(_w, _tx, _ty, age) {
        start = age - 1.6;
      },
    };
  },
};

// ───────── get well: things growing, slowly ─────────

const bloom: SystemSpec = {
  // │ ╯ ╰ · ✿ ❀ ✾ ‚ * •
  glyphs: ["│", "╯", "╰", "·", "✿", "❀", "✾", "‚", "*", "•"],
  create(w, x) {
    const random = rng(x.seed);
    const H = w.hero;
    const hc = heroCells(w);
    const ground = hc.r1 - 1;
    interface Sprout {
      c: number;
      base: number;
      height: number;
      delay: number;
      dur: number;
      flower: number;
      col: number;
      leaves: number[];
      letter: boolean;
    }
    const make = (c: number, base: number, height: number, delay: number, dur: number, letter: boolean): Sprout => ({
      c,
      base,
      height,
      delay,
      dur,
      flower: 4 + Math.floor(random() * 3),
      col: random() < 0.5 ? 2 : 3,
      leaves: Array.from({ length: height }, (_, k) => (k > 0 && k < height - 1 && random() < 0.35 ? (random() < 0.5 ? -1 : 1) : 0)),
      letter,
    });
    const sprouts: Sprout[] = [];
    for (let c = hc.c0 + 2; c < hc.c1 - 1; c += 6 + Math.floor(random() * 10)) {
      const centre = Math.abs((c + 0.5) * w.cw - (H.x + H.w / 2)) / (H.w / 2);
      sprouts.push(make(c, ground, 2 + Math.floor(random() * 3 + centre * 5), 0.3 + random() * 2.4, 2.4 + random() * 2, false));
    }
    let version = -1;
    return {
      step(w, L, _dt, age) {
        const s = w.motion.speed;
        if (version !== w.version) {
          version = w.version;
          for (let k = sprouts.length - 1; k >= 0; k--) if (sprouts[k].letter) sprouts.splice(k, 1);
          for (const t of spaced(tops(w), 5, 7, random)) sprouts.push(make(t.c, t.r, 2 + Math.floor(random() * 3), age + 0.6 + random() * 1.5, 2 + random() * 1.5, true));
        }
        for (let c = hc.c0; c <= hc.c1; c++) {
          const h = hash2(c, ground, 5);
          if (h < 0.45) put(w, L, c, ground, G(h < 0.1 ? 3 : 7), 0.28, 1);
        }
        sculpt(w, L, { color: 1, alpha: 0.92, odd: x.odd });
        for (const sp of sprouts) {
          const g = clamp(((age - sp.delay) * s) / sp.dur);
          const tall = Math.round(g * sp.height);
          for (let k = 0; k < tall; k++) {
            const r = sp.base - 1 - k;
            put(w, L, sp.c, r, G(0), 0.55, 1);
            if (sp.leaves[k] < 0) put(w, L, sp.c - 1, r, G(2), 0.5, 1);
            if (sp.leaves[k] > 0) put(w, L, sp.c + 1, r, G(1), 0.5, 1);
          }
          if (g >= 1) {
            const b = clamp(((age - sp.delay) * s - sp.dur) / 0.8);
            const breathe = 0.82 + 0.18 * Math.sin(w.time * 1.2 + sp.c);
            const top = sp.base - 1 - sp.height;
            if (b < 0.4) put(w, L, sp.c, top, G(b < 0.2 ? 3 : 9), breathe, sp.col);
            else {
              // ⢎⡱: a blossom drawn in braille, opening
              put(w, L, sp.c, top, b < 0.75 ? 0x0e : 0x8e, breathe, sp.col);
              put(w, L, sp.c + 1, top, b < 0.75 ? 0x31 : 0x71, breathe, sp.col);
            }
          }
        }
      },
      touch(w, tx, _ty, age) {
        if (sprouts.length > 44) sprouts.splice(sprouts.findIndex((sp) => !sp.letter), 1);
        sprouts.push(make(Math.floor(tx / w.cw), ground, 3 + Math.floor(random() * 5), age, 1.4, false));
      },
    };
  },
};

// ───────── farewell: a horizon, a reflection, birds leaving ─────────

const horizon: SystemSpec = {
  // ─ v ᵛ · ˙ ∙
  glyphs: ["─", "v", "ᵛ", "·", "˙", "∙"],
  create(w, x) {
    const random = rng(x.seed);
    const H = w.hero;
    const hc = heroCells(w);
    let version = -1;
    let line = 0;
    let sun = new Uint8Array(0);
    const birds: { x: number; y: number; vx: number; vy: number; born: number; ph: number }[] = [];
    let next = 1.2;
    const fly = (bx: number, by: number, age: number) => birds.push({ x: bx, y: by, vx: 24 + random() * 18, vy: -(8 + random() * 10), born: age, ph: random() * 6 });
    const layout = () => {
      const fallback = Math.floor((H.y + H.h * 0.64) / w.ch);
      line = Math.min(hc.r1 - 2, w.hasName ? w.box.r1 + 2 : fallback);
      sun = new Uint8Array(w.dw * w.dh);
      const sx = H.x + H.w * 0.76;
      const sy = (line + 0.5) * w.ch;
      const R = Math.min(H.h * 0.2, 92);
      for (let Y = Math.floor((sy - R) / (w.ch / 4)); Y <= (line + 1) * 4 + 1; Y++) {
        for (let X = Math.floor((sx - R) / (w.cw / 2)); X <= Math.ceil((sx + R) / (w.cw / 2)); X++) {
          if (X < 0 || Y < 0 || X >= w.dw || Y >= w.dh) continue;
          const d = Math.hypot(X * (w.cw / 2) - sx, Y * (w.ch / 4) - sy);
          if (d < R && hash2(X, Y, 31) < 0.92 - 0.6 * (d / R)) sun[Y * w.dw + X] = 1;
        }
      }
    };
    return {
      step(w, L, _dt, age) {
        const s = w.motion.speed;
        const time = w.time;
        if (version !== w.version) {
          version = w.version;
          layout();
        }
        const cx = H.x + H.w / 2;
        for (let c = hc.c0; c <= hc.c1; c++) {
          const px = (c + 0.5) * w.cw;
          const g = Math.exp(-(((px - cx) / (H.w * 0.42)) ** 2));
          put(w, L, c, line, G(0), 0.6 * g * (0.85 + 0.15 * noise(c * 0.3, time * 0.6, 2)), 1);
        }
        // the sun, low, and everything above the line mirrored below it, rippling
        const depth = Math.max(1, hc.r1 - line);
        for (let r = hc.r0; r <= hc.r1; r++) {
          for (let c = hc.c0; c <= hc.c1; c++) {
            let bits = 0;
            let refl = 0;
            for (let b = 0; b < 8; b++) {
              const X = c * 2 + DOTS[b][0];
              const Y = r * 4 + DOTS[b][1];
              if (r < line) {
                if (sun[Y * w.dw + X]) bits |= 1 << b;
              } else if (r > line) {
                const my = 2 * (line * 4 + 2) - Y;
                const mx = Math.round(X + Math.sin(Y * 0.9 + time * 1.8 * s) * 1.6);
                if (my < 0 || mx < 0 || mx >= w.dw) continue;
                const j = my * w.dw + mx;
                if (w.presence[j] > 0.5) {
                  bits |= 1 << b;
                  refl = Math.max(refl, 2);
                } else if (sun[j]) {
                  bits |= 1 << b;
                  refl = Math.max(refl, 1);
                }
              }
            }
            if (!bits) continue;
            if (r < line) put(w, L, c, r, bits, 0.42, 3);
            else put(w, L, c, r, bits, 0.34 * (1 - (r - line) / (depth + 1)), refl === 2 ? 2 : 3);
          }
        }
        sculpt(w, L, { color: 1, alpha: 0.95, odd: x.odd });
        if (age > next) {
          const bx = w.hasName ? w.center.x + (random() - 0.2) * ((w.box.c1 - w.box.c0) * w.cw * 0.5) : cx;
          const by = w.hasName ? w.box.r0 * w.ch : H.y + H.h * 0.4;
          const flock = 1 + Math.floor(random() * 3);
          for (let n = 0; n < flock; n++) fly(bx + n * 14, by - n * 8, age);
          next = age + (2.4 + random() * 2.4) / s;
        }
        for (let k = birds.length - 1; k >= 0; k--) {
          const b = birds[k];
          const t = age - b.born;
          if (t > 10 || b.y < H.y - 20 || b.x > H.x + H.w + 20) {
            birds.splice(k, 1);
            continue;
          }
          b.x += b.vx * _dt * s;
          b.y += (b.vy + Math.sin(t * 2 + b.ph) * 6) * _dt * s;
          const flap = Math.floor((t * s + b.ph) * 3.2) % 2;
          putPx(w, L, b.x, b.y, G(flap ? 1 : 2), 0.85 * (1 - t / 10), 0);
        }
      },
      touch(_w, tx, ty, age) {
        fly(tx, ty, age);
      },
    };
  },
};

// ───────── good luck: everything turning to line up around the name ─────────

const align: SystemSpec = {
  // ─ ╲ │ ╱ ✤ ✦ ·
  glyphs: ["─", "╲", "│", "╱", "✤", "✦", "·"],
  create(w, x) {
    const random = rng(x.seed);
    const H = w.hero;
    const hc = heroCells(w);
    const disorder = new Float32Array(w.cols * w.rows);
    let clover = -1;
    let version = -1;
    const place = () => {
      for (let n = 0; n < 60; n++) {
        const c = hc.c0 + 2 + Math.floor(random() * Math.max(1, hc.c1 - hc.c0 - 4));
        const r = hc.r0 + 1 + Math.floor(random() * Math.max(1, hc.r1 - hc.r0 - 2));
        const i = r * w.cols + c;
        if (w.dist[i] > 40 && w.quiet[i] < 0.2) {
          clover = i;
          return;
        }
      }
    };
    return {
      step(w, L, dt, age) {
        const s = w.motion.speed;
        const time = w.time;
        if (version !== w.version) {
          version = w.version;
          if (clover < 0 || w.dist[clover] < 40) place();
        }
        const settled = easeOut((age - 0.4) / (4.5 / s));
        const fade = Math.max(H.w, H.h) * 0.28;
        const density = 0.46 * w.motion.density;
        for (let r = Math.max(1, hc.r0); r <= Math.min(w.rows - 2, hc.r1); r++) {
          for (let c = Math.max(1, hc.c0); c <= Math.min(w.cols - 2, hc.c1); c++) {
            const i = r * w.cols + c;
            disorder[i] *= Math.exp(-dt * 0.55);
            if (w.hash[i] > density || w.cell[i] > 0.3 || i === clover) continue;
            const d = w.dist[i];
            const gx = (w.dist[i + 1] - w.dist[i - 1]) / (2 * w.cw);
            const gy = (w.dist[i + w.cols] - w.dist[i - w.cols]) / (2 * w.ch);
            const target = Math.atan2(gy, gx) + Math.PI / 2;
            const wild = hash2(c, r, 41) * Math.PI + 0.4 * Math.sin(time * 0.4 + w.hash[i] * 6);
            const a = settled * (1 - disorder[i]);
            const diff = ((((target - wild + Math.PI / 2) % Math.PI) + Math.PI) % Math.PI) - Math.PI / 2;
            const theta = wild + diff * a;
            put(w, L, c, r, G(oriented(theta)), 0.16 + 0.5 * Math.exp(-d / fade), d < 34 ? 1 : 0);
          }
        }
        if (clover >= 0) {
          const cc = clover % w.cols;
          const cr = (clover - cc) / w.cols;
          const near = w.pointer.on && Math.hypot((cc + 0.5) * w.cw - w.pointer.x, (cr + 0.5) * w.ch - w.pointer.y) < 60;
          put(w, L, cc, cr, G(4), near ? 1 : 0.75, near ? 2 : 1);
        }
        sculpt(w, L, { color: 1, alpha: 0.95, odd: x.odd });
        if (w.hasName) {
          for (let r = w.box.r0; r <= w.box.r1; r++) {
            for (let c = w.box.c0; c <= w.box.c1; c++) {
              const i = r * w.cols + c;
              if (w.pcell[i] > 0.5 && w.hash[i] < 0.035) put(w, L, c, r, G(5), 0.55 + 0.45 * Math.sin(time * 2.4 + w.hash[i] * 200), 2);
            }
          }
        }
      },
      touch(w, tx, ty) {
        for (let r = 0; r < w.rows; r++) {
          for (let c = 0; c < w.cols; c++) {
            const d = Math.hypot((c + 0.5) * w.cw - tx, (r + 0.5) * w.ch - ty);
            if (d < 110) disorder[r * w.cols + c] = Math.max(disorder[r * w.cols + c], 1 - d / 110);
          }
        }
      },
    };
  },
};

// ───────── friendship: the name as a friendship bracelet ─────────

const weave: SystemSpec = {
  // ╲ ╱ ─ ◦ · •
  glyphs: ["╲", "╱", "─", "◦", "·", "•"],
  create(w, x) {
    const H = w.hero;
    const hc = heroCells(w);
    let turn = 0;
    return {
      step(w, L) {
        const s = w.motion.speed;
        const time = w.time;
        const P = 8;
        const off = time * 1.3 * s;
        sculpt(w, L, { color: 0, alpha: 0.6, odd: x.odd });
        if (w.hasName) {
          for (let r = w.box.r0; r <= w.box.r1; r++) {
            for (let c = w.box.c0; c <= w.box.c1; c++) {
              const i = r * w.cols + c;
              if (w.pcell[i] < 0.38) continue;
              const u = (((c + off) % P) + P) % P;
              const band = Math.floor((r + Math.abs(u - P / 2)) / 1.4);
              put(w, L, c, r, G(u < P / 2 ? 0 : 1), 0.94, ((band + turn) % 3) + 1);
            }
          }
        }
        // the loose ends, fanning out on both sides
        const mid = w.hasName ? Math.round((w.box.r0 + w.box.r1) / 2) : Math.floor(w.center.y / w.ch);
        const sides: [number, number, number][] = w.hasName
          ? [
              [w.box.c0 - 1, hc.c0 + 2, -1],
              [w.box.c1 + 1, hc.c1 - 2, 1],
            ]
          : [
              [Math.floor(w.center.x / w.cw) - 1, hc.c0 + 2, -1],
              [Math.floor(w.center.x / w.cw) + 1, hc.c1 - 2, 1],
            ];
        for (const [from, to, dir] of sides) {
          const len = Math.abs(to - from);
          if (len < 3) continue;
          for (let k = 0; k < 3; k++) {
            for (let n = 0; n <= len; n++) {
              const t = n / len;
              const c = from + dir * n;
              const r = Math.round(mid + (k - 1) * (1 + t * 2.4) + 0.6 * Math.sin(c * 0.12 + time * 0.8 * s + k));
              const col = ((k + turn) % 3) + 1;
              if (n === len) put(w, L, c, r, G(3), 0.8, col);
              else put(w, L, c, r, G(2), 0.75 * Math.pow(1 - t, 0.7) + 0.1, col);
            }
          }
        }
        if (!w.hasName) put(w, L, Math.floor(w.center.x / w.cw), mid, G(3), 0.9, 3);
        void H;
      },
      touch() {
        turn = (turn + 1) % 3;
      },
    };
  },
};

// ───────── just because: a line, out for a walk ─────────

const meander: SystemSpec = {
  // ─ │ ╭ ╮ ╰ ╯ · ◦
  glyphs: ["─", "│", "╭", "╮", "╰", "╯", "·", "◦"],
  create(w, x) {
    const random = rng(x.seed);
    const hc = heroCells(w);
    const len = Math.round(230 * w.motion.density);
    const path: { c: number; r: number; g: number }[] = [];
    let head = { c: Math.floor(w.center.x / w.cw), r: hc.r0 + 2 };
    let dir = 0; // 0 right, 1 down, 2 left, 3 up
    let acc = 0;
    const glow = new Float32Array(w.cols * w.rows);
    const DX = [1, 0, -1, 0];
    const DY = [0, 1, 0, -1];
    // the glyph for a cell entered going `a` and left going `b`
    const corner = (a: number, b: number) => {
      if (a === b) return a % 2 === 0 ? 0 : 1;
      const key = `${a}${b}`;
      return { "01": 3, "03": 5, "21": 2, "23": 4, "10": 4, "12": 5, "30": 2, "32": 3 }[key] ?? 0;
    };
    const inside = (c: number, r: number) => c > hc.c0 + 1 && c < hc.c1 - 1 && r > hc.r0 && r < hc.r1 - 1;
    return {
      step(w, L, dt) {
        const s = w.motion.speed;
        acc += dt * s * 13;
        while (acc >= 1) {
          acc -= 1;
          let next = dir;
          if (random() < 0.15) next = (dir + (random() < 0.5 ? 1 : 3)) % 4;
          if (!inside(head.c + DX[next], head.r + DY[next])) {
            const options = [(dir + 1) % 4, (dir + 3) % 4, dir].filter((d) => inside(head.c + DX[d], head.r + DY[d]));
            next = options.length ? options[Math.floor(random() * options.length)] : (dir + 2) % 4;
          }
          path.push({ c: head.c, r: head.r, g: corner(dir, next) });
          if (path.length > len) path.shift();
          head = { c: head.c + DX[next], r: head.r + DY[next] };
          dir = next;
          for (let dr = -2; dr <= 2; dr++) {
            for (let dc = -3; dc <= 3; dc++) {
              const c = head.c + dc;
              const r = head.r + dr;
              if (c >= 0 && r >= 0 && c < w.cols && r < w.rows) glow[r * w.cols + c] = 1;
            }
          }
        }
        const decay = Math.exp(-dt * 0.3);
        for (let i = 0; i < glow.length; i++) if (glow[i] > 0) glow[i] *= decay;
        sculpt(w, L, { color: 3, alpha: (_c, _r, i) => 0.5 + 0.48 * glow[i], odd: x.odd });
        path.forEach((p, k) => {
          if (p.g >= 0) put(w, L, p.c, p.r, G(p.g), 0.12 + 0.7 * Math.pow(k / path.length, 1.5), 1);
        });
        put(w, L, head.c, head.r, G(7), 1, 2);
      },
      touch(w, tx, ty) {
        const c = Math.floor(tx / w.cw);
        const r = Math.floor(ty / w.ch);
        if (inside(c, r)) {
          path.push({ c: head.c, r: head.r, g: -1 });
          head = { c, r };
        }
      },
    };
  },
};

// Three night skies for any occasion. Use the same grid as the lettering so
// even a still frame has the texture of a print made from terminal glyphs.
const orbit: SystemSpec = {
  glyphs: ["·", "✧", "✦", "●", "°", "╱"],
  create(_w, x) {
    const random = rng(x.seed);
    const rings = [0.31, 0.39, 0.47].map((radius, i) => ({
      radius, phase: random() * 2 * Math.PI, tilt: [-0.42, 0.27, -0.18][i],
    }));
    let meteor: { x: number; y: number; start: number } | undefined;
    return {
      step(w, L, _dt, age) {
        const t = age * w.motion.speed;
        for (let i = 0; i < w.hash.length; i++) {
          if (w.hash[i] < 0.963) continue;
          put(w, L, i % w.cols, Math.floor(i / w.cols), G(w.hash[i] > 0.997 ? 1 : 0), 0.36 + 0.26 * Math.cos(t + i), 1);
        }
        for (const [i, ring] of rings.entries()) {
          const angle = ring.phase + t * (0.36 - i * 0.08);
          const steps = Math.ceil(w.w / 3);
          for (let j = 0; j < steps; j++) {
            const a = j / steps * Math.PI * 2;
            const u = Math.cos(a) * ring.radius;
            const v = Math.sin(a) * ring.radius * 0.72 + ring.tilt * u;
            putPx(w, L, w.w * (0.5 + u), w.h * (0.5 + v), G(0), 0.29 + 0.17 * Math.sin(a - angle), i + 1);
          }
          const u = Math.cos(angle) * ring.radius;
          const v = Math.sin(angle) * ring.radius * 0.72 + ring.tilt * u;
          putPx(w, L, w.w * (0.5 + u), w.h * (0.5 + v), G(2 + i), 0.98, i + 1);
        }
        if (meteor) {
          for (let j = 0; j < 14; j++) {
            const u = (age - meteor.start) * 1.2 - j * 0.022;
            putPx(w, L, meteor.x + w.w * (0.5 - u), meteor.y + w.h * (u - 0.5), G(j ? 5 : 2), 1 - j / 14, 3);
          }
          if (age - meteor.start > 1.6) meteor = undefined;
        }
        sculpt(w, L, { color: (c, r) => Math.sin(c * 0.06 + r * 0.18 - t * 0.5) > 0 ? 1 : 2, alpha: 1, odd: x.odd });
      },
      touch(_w, tx, ty, age) { meteor = { x: tx, y: ty, start: age }; },
    };
  },
};

const lanterns: SystemSpec = {
  glyphs: ["╭", "╮", "╰", "╯", "▥", "✦", "·", "▫", "˙"],
  create(w, x) {
    const random = rng(x.seed);
    const lights = Array.from({ length: Math.round(w.w / 37 * w.motion.density) }, (_, i) => ({
      u: random(), v: random(), speed: 0.027 + random() * 0.04, large: i % 3 === 0,
    }));
    return {
      step(w, L, dt, age) {
        const t = age * w.motion.speed;
        for (const [i, light] of lights.entries()) {
          light.v -= dt * light.speed * w.motion.speed;
          if (light.v < -0.12) light.v += 1.24;
          const c = Math.round(light.u * (w.cols - 4) + 2 + Math.sin(t * 0.55 + i) * 1.6);
          const r = Math.round(light.v * w.rows);
          const glow = 0.72 + 0.18 * Math.sin(t * 2.5 + i);
          if (light.large) {
            for (const side of [-1, 1]) {
              put(w, L, c + side, r - 1, G(side < 0 ? 0 : 1), glow, 2);
              put(w, L, c + side, r, G(side < 0 ? 2 : 3), glow, 2);
            }
            put(w, L, c, r - 1, G(4), glow, 1);
          }
          put(w, L, c, r, G(light.large ? 5 : 7), glow, light.large ? 3 : 1);
          put(w, L, c, r + 1, G(8), glow * 0.65, 2);
          put(w, L, c + (i % 2 ? -1 : 1), r + 2, G(6), glow * 0.45, 1);
        }
        sculpt(w, L, { color: (_c, r) => r > w.center.y / w.ch ? 1 : 3, alpha: 1, odd: x.odd });
      },
      touch(w, tx, ty) {
        lights.push({ u: tx / w.w, v: ty / w.h, speed: 0.12, large: true });
        lights.shift();
      },
    };
  },
};

const tide: SystemSpec = {
  glyphs: ["·", "~", "≈", "─", "✧", "☾"],
  create(_w, x) {
    const moon = 0.2 + rng(x.seed)() * 0.6;
    let ripple = { u: 0, start: -10 };
    return {
      step(w, L, _dt, age) {
        const t = age * w.motion.speed;
        const since = age - ripple.start;
        for (let c = 0; c < w.cols; c++) {
          const u = c / w.cols;
          const d = Math.abs(u - ripple.u) - since * 0.4;
          const wave = Math.exp(-120 * d * d - since) * 0.28;
          for (let r = 0; r < w.rows; r++) {
            const n = w.hash[r * w.cols + c];
            const v = r / w.rows;
            if (v < 0.42 && n > 0.945) put(w, L, c, r, G(n > 0.995 ? 4 : 0), 0.35 + 0.22 * Math.sin(t + n * 800), 1);
            const depth = v - 0.73 + wave + 0.06 * Math.sin(u * 8 + t) + 0.026 * Math.sin(u * 19 - t);
            if (depth < 0) continue;
            const foam = depth < 1 / w.rows;
            const shine = Math.abs(u - moon + 0.035 * Math.sin(r * 3 + t)) < 0.08 * n;
            const light = 0.5 + 0.5 * Math.sin(r * 2 + u * 34 + t + n * 3);
            put(w, L, c, r, G(shine ? 3 : foam ? 1 : n > 0.6 ? 2 : 0), (foam ? 0.74 : 0.24 + light * 0.48) * clamp((1 - v) * 5), shine ? 3 : foam ? 1 : 2);
          }
        }
        putPx(w, L, w.w * moon, w.h * 0.14, G(5), 1, 3);
        sculpt(w, L, { color: (c, r) => r > w.rows * 0.55 + Math.sin(c * 0.16 + t) ? 2 : 1, alpha: 1, odd: x.odd });
      },
      touch(w, tx, _ty, age) { ripple = { u: tx / w.w, start: age }; },
    };
  },
};

export const SYSTEMS = {
  orbit, lanterns, tide,
  birthday: constellation(true),
  christmas: winter,
  "new-year": newYear,
  congratulations: rays,
  "thank-you": contours,
  anniversary: strands,
  farewell: horizon,
  "get-well": bloom,
  "good-luck": align,
  encouragement: kintsugi,
  friendship: weave,
  "just-because": meander,
  custom: constellation(false),
} as const;

/** A fresh layer, for a system about to draw. */
;
