import { DOTS, hash2, type Layer, type World } from "./engine";

/**
 * What every artwork is made of: the contract (a SystemSpec makes a System
 * that writes glyph indices into a Layer each frame) and the shared drawing
 * helpers, above all `sculpt`, which draws the recipient's name in braille.
 * The occasion artworks are in systems.ts, the gallery's in gallery/.
 */
export interface SystemContext {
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

export function put(w: World, L: Layer, c: number, r: number, g: number, a: number, col: number): void {
  if (c < 0 || r < 0 || c >= w.cols || r >= w.rows || a <= 0.015) return;
  const i = r * w.cols + c;
  if (a >= L.alpha[i]) {
    L.glyph[i] = g;
    L.alpha[i] = a > 1 ? 1 : a;
    L.color[i] = col;
  }
}

export const putPx = (w: World, L: Layer, x: number, y: number, g: number, a: number, col: number) => put(w, L, Math.floor(x / w.cw), Math.floor(y / w.ch), g, a, col);

/** The art's region, in cells. */
export function heroCells(w: World) {
  const { hero, cw, ch, cols, rows } = w;
  return {
    c0: Math.max(0, Math.floor(hero.x / cw)),
    c1: Math.min(cols - 1, Math.ceil((hero.x + hero.w) / cw) - 1),
    r0: Math.max(0, Math.floor(hero.y / ch)),
    r1: Math.min(rows - 1, Math.ceil((hero.y + hero.h) / ch) - 1),
  };
}

/**
 * Letters set this small can't be read through one ornament a cell: their own
 * dots have to carry them. The busier the ornament, the taller they need to be.
 */
export const fine = (w: World, cells = 6.5) => w.letter < cells;

export interface SculptOptions {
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
export function sculpt(w: World, L: Layer, o: SculptOptions): void {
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
export function tops(w: World): { c: number; r: number }[] {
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
export function spaced(list: { c: number; r: number }[], gap: number, max: number, random: () => number) {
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

export const oriented = (theta: number) => {
  const phi = ((theta % Math.PI) + Math.PI) % Math.PI;
  return Math.round(phi / (Math.PI / 4)) % 4; // 0 ─  1 ╲  2 │  3 ╱
};
