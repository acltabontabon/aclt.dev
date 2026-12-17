import { FramePacer } from "@/frame";
import { buildAtlas, BRAILLE, DOTS, hash2, noise, type Atlas } from "../greet/art/engine";
import { moonPhase, stageOf, type DayMark } from "./cycle";
import { along, flash, lightAt, type Light } from "./scene";

/**
 * The seascape, drawn in braille stipple on one canvas. The horizon is the
 * pay cycle: the last payday's lighthouse on the left, the next one's on the
 * right, rest days as low islands and holidays as brass ones between them.
 * The sun (first half) or the moon (second half) stands over "now". What
 * the sky does is lightAt() in scene.ts; this file only draws it.
 *
 * Every frame is a function of the clock and the cycle, nothing else: no
 * particles, no state carried from one frame to the next. It runs at about
 * 12 frames a second, only while on screen and visible, and under reduced
 * motion it draws a still once a minute.
 */

export interface SeaInput {
  prevAt: number;
  nextAt: number;
  /** When the previous payday's own day ends: until then it's payday. */
  paydayEnd: number;
  firstDay: number;
  length: number;
  /** One per day of the cycle, from `firstDay`. */
  marks: DayMark[];
  seed: number;
}

/** Palette roles, in the order the atlas draws them. */
const VARS = ["--fg", "--fg-2", "--fg-3", "--hair", "--sage", "--sand", "--accent", "--terra"] as const;
const FG = 0;
const FG2 = 1;
const FG3 = 2;
const HAIR = 3;
const SAGE = 4;
const SAND = 5;
const ACCENT = 6;
const TERRA = 7;

/** The few glyphs that aren't dots. */
const GLYPHS = ["·", "+"];
const DOT_GLYPH = BRAILLE;
const PLUS_GLYPH = BRAILLE + 1;

/** Interleaved gradient noise: an even, patternless threshold for dithering light into dots. */
const dither = (x: number, y: number) => {
  const v = 52.9829189 * ((0.06711056 * x + 0.00583715 * y) % 1);
  return v - Math.floor(v);
};

/** Bit for a dot at column (0–1), row (0–3) of a braille cell. */
const BIT: number[][] = [[], []];
DOTS.forEach(([x, y], b) => (BIT[x][y] = 1 << b));

const FRAME_MS = 1000 / 12;

interface Layout {
  cols: number;
  rows: number;
  cw: number;
  ch: number;
  /** Width and height in dots. */
  X: number;
  Y: number;
  /** The horizon's dot row. */
  yh: number;
  /** The two lighthouses' dot columns. */
  lx: number;
  rx: number;
  /** Body radius in dots, across and down. */
  bodyX: number;
  bodyY: number;
  /** Highest the body's centre may climb, in dots from the top. */
  arcTop: number;
  narrow: boolean;
}

export class Sea {
  private root: HTMLElement;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private quietEl: () => HTMLElement | null;
  private onPoint: (day: number | null) => void;
  private input: SeaInput | null = null;
  private layout: Layout | null = null;
  private atlas: Atlas | null = null;
  private dpr = 1;
  private reduced: boolean;
  private visible = true;
  private onScreen = true;
  private frame = 0;
  private paints = new FramePacer();
  private stillTimer = 0;
  private born = performance.now();
  /** Rise of the sun when payday is opened, or arrives while watching. */
  private sunrise = -Infinity;
  private pointer: number | null = null;
  private pointed: number | null = null;
  private cleanups: (() => void)[] = [];
  // per-cell buffers
  private bits = new Uint8Array(0);
  private color = new Uint8Array(0);
  private alpha = new Float32Array(0);
  private prio = new Uint8Array(0);
  private glyph = new Int16Array(0);
  private quiet = new Float32Array(0);

  constructor(root: HTMLElement, canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D, quietEl: () => HTMLElement | null, onPoint: (day: number | null) => void) {
    this.root = root;
    this.canvas = canvas;
    this.ctx = ctx;
    this.quietEl = quietEl;
    this.onPoint = onPoint;
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    this.reduced = media.matches;

    const resize = new ResizeObserver(() => this.resize());
    resize.observe(root);
    const q = quietEl();
    if (q) resize.observe(q);
    const seen = new IntersectionObserver(([entry]) => {
      this.onScreen = entry.isIntersecting;
      this.wake();
    });
    seen.observe(root);
    const theme = new MutationObserver(() => this.paint());
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    const onVisibility = () => {
      this.visible = document.visibilityState !== "hidden";
      this.wake();
    };
    const onMotion = () => {
      this.reduced = media.matches;
      this.wake();
    };
    const onMove = (e: PointerEvent) => this.point(e.clientX);
    const onLeave = (e: PointerEvent) => {
      if (e.pointerType === "mouse") this.point(null);
    };
    // a tap leaves its day named until the next tap: one anywhere else lets it go
    const onOutside = (e: PointerEvent) => {
      if (this.pointer !== null && !canvas.contains(e.target as Node)) this.point(null);
    };
    document.addEventListener("visibilitychange", onVisibility);
    media.addEventListener("change", onMotion);
    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointerdown", onMove);
    canvas.addEventListener("pointerleave", onLeave);
    document.addEventListener("pointerdown", onOutside);
    this.cleanups.push(
      () => resize.disconnect(),
      () => seen.disconnect(),
      () => theme.disconnect(),
      () => document.removeEventListener("visibilitychange", onVisibility),
      () => media.removeEventListener("change", onMotion),
      () => canvas.removeEventListener("pointermove", onMove),
      () => canvas.removeEventListener("pointerdown", onMove),
      () => canvas.removeEventListener("pointerleave", onLeave),
      () => document.removeEventListener("pointerdown", onOutside),
    );
    void document.fonts?.ready.then(() => this.paint());
    this.resize();
  }

  destroy() {
    cancelAnimationFrame(this.frame);
    window.clearInterval(this.stillTimer);
    this.cleanups.forEach((fn) => fn());
  }

  set(input: SeaInput) {
    const previous = this.input;
    this.input = input;
    // payday opened, or arriving while someone watches: the sun rises
    const now = Date.now();
    const isPayday = now >= input.prevAt && now < input.paydayEnd;
    if (isPayday && (!previous || previous.prevAt !== input.prevAt)) this.sunrise = performance.now();
    this.draw();
    this.wake();
  }

  /** Forget the pointer, e.g. when the readout is dismissed from outside. */
  release() {
    this.point(null);
  }

  // ───────── lifecycle ─────────

  private wake() {
    cancelAnimationFrame(this.frame);
    window.clearInterval(this.stillTimer);
    if (!this.visible || !this.onScreen) return;
    if (this.reduced) {
      this.draw();
      this.stillTimer = window.setInterval(() => this.draw(), 60_000);
      return;
    }
    this.frame = requestAnimationFrame(this.tick);
  }

  private tick = (ts: number) => {
    this.frame = requestAnimationFrame(this.tick);
    if (this.paints.due(ts, FRAME_MS)) this.draw();
  };

  private resize() {
    const width = this.root.clientWidth;
    if (width === 0) return;
    const narrow = width < 640;
    const cw = narrow ? 6 : 7;
    const ch = narrow ? 11 : 12.5;
    const rows = narrow ? 19 : 28;
    const cols = Math.max(20, Math.floor(width / cw));
    const X = cols * 2;
    const Y = rows * 4;
    const seaRows = narrow ? 6 : 8;
    const yh = (rows - seaRows) * 4 - 1;
    const bodyR = narrow ? 10 : 15;
    const bodyX = bodyR / (cw / 2);
    const bodyY = bodyR / (ch / 4);

    // the countdown sits in the sky on wide screens: keep the stars and the arc clear of it
    const n = cols * rows;
    this.quiet = new Float32Array(n).fill(1);
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const side = Math.min(1, Math.min(col + 0.5, cols - col - 0.5) / 5);
        const foot = Math.min(1, (rows - row - 0.5) / 4);
        this.quiet[row * cols + col] = Math.min(side, row >= rows - 8 ? foot : 1);
      }
    }
    let quietBottom = 0;
    const q = this.quietEl();
    if (q && q.offsetParent !== null) {
      // measured against the canvas: on narrow screens the countdown stands above it, not in its sky
      const box = this.canvas.getBoundingClientRect();
      const r = q.getBoundingClientRect();
      const inside = r.bottom > box.top + 1 && r.top < box.top + rows * ch && r.width > 0;
      if (inside) {
        const c0 = Math.floor((r.left - box.left) / cw) - 2;
        const c1 = Math.ceil((r.right - box.left) / cw) + 2;
        const r0 = Math.floor((r.top - box.top) / ch) - 1;
        const r1 = Math.ceil((r.bottom - box.top) / ch);
        for (let row = 0; row < rows; row++) {
          for (let col = 0; col < cols; col++) {
            const dx = col < c0 ? c0 - col : col > c1 ? col - c1 : 0;
            const dy = row < r0 ? r0 - row : row > r1 ? row - r1 : 0;
            const d = Math.max(dx / 3, dy);
            if (d < 2) this.quiet[row * cols + col] *= d === 0 ? 0 : d / 2;
          }
        }
        quietBottom = (r1 + 1) * 4;
      }
    }
    const arcTop = Math.max(quietBottom + bodyY + 2, bodyY + 6);
    this.layout = {
      cols,
      rows,
      cw,
      ch,
      X,
      Y,
      yh,
      // the cycle sits inside the picture, with sea beyond both paydays
      lx: Math.max(8, Math.round(X * 0.065)),
      rx: X - Math.max(9, Math.round(X * 0.065)),
      bodyX,
      bodyY,
      arcTop: Math.min(arcTop, yh - bodyY * 2 - 4),
      narrow,
    };
    this.bits = new Uint8Array(n);
    this.color = new Uint8Array(n);
    this.alpha = new Float32Array(n);
    this.prio = new Uint8Array(n);
    this.glyph = new Int16Array(n);
    this.paint();
  }

  /** Canvas size and glyph atlas, from the current theme. */
  private paint() {
    const L = this.layout;
    if (!L) return;
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = Math.round(L.cw * this.dpr);
    const H = Math.round(L.ch * this.dpr);
    this.canvas.width = L.cols * W;
    this.canvas.height = L.rows * H;
    this.canvas.style.height = `${L.rows * L.ch}px`;
    const style = getComputedStyle(this.root);
    const colors = VARS.map((v) => style.getPropertyValue(v).trim() || "#999");
    this.atlas = buildAtlas(GLYPHS, colors, W, H);
    this.draw();
  }

  private point(clientX: number | null) {
    const L = this.layout;
    const input = this.input;
    if (!L || !input || clientX === null) {
      this.pointer = null;
    } else {
      const x = (clientX - this.canvas.getBoundingClientRect().left) / (L.cw / 2);
      this.pointer = x;
    }
    let day: number | null = null;
    if (this.pointer !== null && L && input) {
      const f = (this.pointer - L.lx) / (L.rx - L.lx);
      if (f >= 0 && f < 1) day = input.firstDay + Math.floor(f * input.length);
      else if (f >= 1 && f < 1 + 6 / (L.rx - L.lx)) day = input.firstDay + input.length;
    }
    if (day !== this.pointed) {
      this.pointed = day;
      this.onPoint(day);
    }
    if (this.reduced) this.draw();
  }

  // ───────── drawing ─────────

  private dot(x: number, y: number, color: number, a: number, prio: number) {
    const L = this.layout!;
    if (x < 0 || y < 0 || x >= L.X || y >= L.Y || a <= 0.02) return;
    x |= 0;
    y |= 0;
    const cell = (y >> 2) * L.cols + (x >> 1);
    if (this.glyph[cell] >= 0) {
      if (this.prio[cell] > prio) return;
      this.glyph[cell] = -1;
      this.prio[cell] = 0;
      this.alpha[cell] = 0;
    }
    this.bits[cell] |= BIT[x & 1][y & 3];
    if (prio > this.prio[cell]) {
      this.prio[cell] = prio;
      this.color[cell] = color;
      this.alpha[cell] = a;
    } else if (prio === this.prio[cell] && a > this.alpha[cell]) {
      this.alpha[cell] = a;
      this.color[cell] = color;
    }
  }

  private mark(col: number, row: number, glyph: number, color: number, a: number, prio: number) {
    const L = this.layout!;
    if (col < 0 || row < 0 || col >= L.cols || row >= L.rows) return;
    const cell = row * L.cols + col;
    if (prio < this.prio[cell]) return;
    this.glyph[cell] = glyph;
    this.color[cell] = color;
    this.alpha[cell] = a;
    this.prio[cell] = prio;
  }

  private x(f: number) {
    const L = this.layout!;
    return L.lx + f * (L.rx - L.lx);
  }

  draw(now = Date.now()) {
    const L = this.layout;
    const A = this.atlas;
    const input = this.input;
    if (!L || !A || !input) return;
    const t = this.reduced ? 0 : (performance.now() - this.born) / 1000;
    this.bits.fill(0);
    this.prio.fill(0);
    this.alpha.fill(0);
    this.glyph.fill(-1);

    const progress = along(now, input.prevAt, input.nextAt);
    const left = input.nextAt - now;
    const stage = stageOf(progress, left, now < input.paydayEnd);
    const light = lightAt(progress, left, stage);
    // the sun climbs out of the sea when payday is opened
    const rise = this.reduced ? 1 : Math.min(1, (performance.now() - this.sunrise) / 2600);
    const eased = 1 - Math.pow(1 - rise, 3);
    const sunAlt = rise < 1 ? -0.3 + (light.sun + 0.3) * eased : light.sun;
    const bx = this.x(progress);

    this.sky(light, bx, sunAlt, t);
    this.stars(light, t, input.seed);
    this.body(light, bx, sunAlt, now);
    this.coast(input, light, bx, stage === "payday", t);
    this.water(light, bx, sunAlt, progress, stage === "eve" || stage === "payday", t);
    if (this.pointer !== null) this.plumb(this.pointer);
    this.render(A);
  }

  /**
   * Light in the air, hatched the way an engraver shades a sky: horizontal
   * strokes on rows that crowd towards the horizon, longer where the light
   * is stronger: warmth round a low sun, and the dawn over the next payday.
   * By day the sky is left clear; the sun and the water carry the light.
   */
  private sky(light: Light, bx: number, sunAlt: number, t: number) {
    const L = this.layout!;
    const { X, yh } = L;
    const warm = light.warm * (sunAlt > -0.3 ? 1 : 0);
    const dawnW = L.X * (0.12 + 0.45 * light.dawn);
    if (warm < 0.01 && light.dawn < 0.01) return;
    const drift = this.reduced ? 0 : t * 0.8;
    for (let k = 1; ; k++) {
      const y = yh - 2 - Math.round(0.9 * k ** 1.5);
      if (y < 0) break;
      const h = (yh - y) / yh;
      const warmV = warm * 0.75 * Math.exp(-h * 3);
      const dawnV = light.dawn * (0.95 * Math.exp(-h * 5) + 0.15 * Math.exp(-h * 1.8));
      for (let x = 0; x < X; x++) {
        const dw = (x - bx) / (X * 0.28);
        const w = warmV * Math.exp(-dw * dw);
        const dd = (x - L.rx) / dawnW;
        const d = dawnV * Math.exp(-dd * dd);
        const v = Math.max(w, d);
        if (v < 0.03) continue;
        // a stroke where the noise dips under the tone: more tone, longer strokes
        const n = noise((x + drift * (k % 2 ? 1 : -0.6)) * 0.07, k * 3.7, 12);
        if (n > v * 1.25) continue;
        if (d >= w) this.dot(x, y, h < 0.1 ? TERRA : SAND, 0.3 + 0.55 * d, 1);
        else this.dot(x, y, h < 0.08 ? TERRA : SAND, 0.28 + 0.55 * w, 1);
      }
    }
  }

  /** Fixed stars for this cycle, twinkling at their own pace. */
  private stars(light: Light, t: number, seed: number) {
    if (light.night < 0.02) return;
    const L = this.layout!;
    const skyRows = L.yh >> 2;
    for (let r = 0; r < skyRows; r++) {
      for (let c = 0; c < L.cols; c++) {
        const h = hash2(c, r, seed);
        if (h > 0.05) continue;
        const b = hash2(c, r, seed + 1);
        const tw = this.reduced ? 1 : 0.55 + 0.45 * Math.sin(t * (0.5 + b * 1.6) + h * 400);
        const low = Math.min(1, (skyRows - r) / 4);
        const a = light.night * (0.25 + 0.7 * b) * tw * low * this.quiet[r * L.cols + c];
        if (a < 0.04) continue;
        if (b > 0.97) this.mark(c, r, PLUS_GLYPH, FG, a, 2);
        else if (b > 0.88) this.mark(c, r, DOT_GLYPH, FG2, a, 2);
        else this.dot(c * 2 + (h * 40 > 1 ? 1 : 0), r * 4 + Math.floor(b * 4), FG2, a, 2);
      }
    }
  }

  /** The sun, or the moon in its real phase, standing over now. */
  private body(light: Light, bx: number, sunAlt: number, now: number) {
    const L = this.layout!;
    const { bodyX: rx, bodyY: ry, yh } = L;
    const span = yh - L.arcTop;
    const cyOf = (alt: number) => yh - alt * span;
    if (sunAlt > -0.25) {
      // an engraver's sun: a solid disc, a fine ring, twelve short rays turning very slowly
      const cy = cyOf(sunAlt);
      const turn = this.reduced ? 0 : (now / 1000 / 240) * Math.PI * 2;
      for (let y = Math.floor(cy - ry * 2.5); y <= cy + ry * 2.5 && y < yh; y++) {
        for (let x = Math.floor(bx - rx * 2.5); x <= bx + rx * 2.5; x++) {
          const u = (x - bx) / rx;
          const v = (y - cy) / ry;
          const r = Math.sqrt(u * u + v * v);
          if (r <= 1) {
            this.dot(x, y, SAND, 0.95, 6);
            continue;
          }
          if (Math.abs(r - 1.42) < 0.16 && (x + y) % 2 === 0) {
            this.dot(x, y, SAND, 0.5, 5);
            continue;
          }
          if (r > 1.75 && r < 2.35) {
            const a = Math.atan2(v, u) - turn;
            const k = (((a / (Math.PI * 2)) * 12) % 1 + 1) % 1;
            if (k < 0.08 || k > 0.92) this.dot(x, y, SAND, 0.65 * (2.35 - r) / 0.6 + 0.2, 5);
          }
        }
      }
    }
    if (light.moon > -0.25) {
      const cy = cyOf(light.moon);
      const phase = moonPhase(now);
      const k = Math.cos(2 * Math.PI * phase);
      const lit = (u: number, v: number) => {
        const edge = Math.sqrt(Math.max(0, 1 - v * v));
        return phase < 0.5 ? u > k * edge : u < -k * edge;
      };
      const fullness = 0.5 - 0.5 * k;
      const fade = 1 - 0.85 * light.dawn;
      for (let y = Math.floor(cy - ry * 2); y <= cy + ry * 2 && y < yh; y++) {
        for (let x = Math.floor(bx - rx * 2); x <= bx + rx * 2; x++) {
          const u = (x - bx) / rx;
          const v = (y - cy) / ry;
          const r = Math.sqrt(u * u + v * v);
          if (r <= 1) {
            if (lit(u, v)) this.dot(x, y, FG, 0.92 * fade, 6);
            else if (hash2(x, y, 32) < 0.3) this.dot(x, y, FG3, 0.35 * fade, 5);
          } else if (r < 1.9 && hash2(x, y, 33) < 0.25 * fullness * ((1.9 - r) / 0.9) ** 2) this.dot(x, y, FG2, 0.4 * fade, 5);
        }
      }
    }
  }

  /** The horizon: the cycle's days, its islands of rest, its two lighthouses. */
  private coast(input: SeaInput, light: Light, bx: number, payday: boolean, t: number) {
    const L = this.layout!;
    const { X, yh } = L;
    // the line: drawn solid behind now, dotted ahead, faint beyond the two paydays
    for (let x = 0; x < X; x++) {
      if (x < L.lx || x > L.rx) {
        if (x % 3 === 0) this.dot(x, yh, HAIR, 0.8, 3);
      } else if (x <= bx) this.dot(x, yh, SAGE, 0.75, 3);
      else if (x % 2 === 0) this.dot(x, yh, FG3, 0.7, 3);
    }
    // islands: runs of rest days and holidays rise out of the line
    const { marks, length } = input;
    let i = 0;
    while (i < length) {
      if (marks[i] === "work") {
        i++;
        continue;
      }
      let j = i;
      while (j + 1 < length && marks[j + 1] !== "work") j++;
      const xa = this.x(i / length);
      const xb = this.x((j + 1) / length);
      for (let x = Math.ceil(xa); x <= xb; x++) {
        const f = (x - xa) / Math.max(1, xb - xa);
        const day = Math.min(j, i + Math.floor(f * (j - i + 1)));
        const holiday = marks[day] === "holiday";
        const top = holiday ? (L.narrow ? 3.5 : 4.5) : L.narrow ? 2 : 2.6;
        const edge = Math.min(1, Math.max(0, Math.min(f, 1 - f) / 0.22));
        const env = edge * edge * (3 - 2 * edge);
        const h = Math.round(top * env + (noise(x * 0.4, 3, input.seed) - 0.5) * 1.4 * env);
        for (let k = 1; k <= h; k++) this.dot(x, yh - k, holiday ? ACCENT : FG3, holiday ? 0.85 : 0.6, 4);
        // a broken reflection
        for (let k = 1; k <= Math.round(h * 0.45); k++) if (dither(x, yh + k) < 0.5) this.dot(x, yh + k, holiday ? ACCENT : FG3, 0.25, 4);
      }
      i = j + 1;
    }
    // the days, as ticks just under the line
    for (let d = 1; d < length; d++) this.dot(Math.round(this.x(d / length)), yh + 1, FG3, 0.45, 3);

    // the lighthouses: the one you left, and the one you're sailing to
    const towerH = L.narrow ? 9 : 13;
    const next = flash(t, light.beacon);
    const nextLamp = this.reduced ? 0.6 : Math.max(0.18 + light.dawn * 0.4, next);
    const prevLamp = payday ? 0.85 : 0;
    this.lighthouse(L.lx, towerH, payday ? FG2 : FG3, prevLamp, payday ? 0.8 : 0.5, 0.3);
    this.lighthouse(L.rx, towerH, FG2, nextLamp, 0.85, 0.22 + 0.4 * light.dawn);
  }

  private lighthouse(cx: number, height: number, color: number, lamp: number, a: number, reach: number) {
    const L = this.layout!;
    const { yh } = L;
    for (let k = 1; k <= height; k++) {
      const w = k < height * 0.45 ? 1 : 0.5;
      for (let x = Math.round(cx - w); x <= Math.round(cx + w); x++) this.dot(x, yh - k, color, a, 7);
    }
    // the gallery and the lamp
    const top = yh - height - 1;
    for (let x = cx - 2; x <= cx + 2; x++) this.dot(x, top, color, a, 7);
    const lampY = top - 2;
    if (lamp <= 0.02) {
      this.dot(cx, lampY, FG3, 0.5, 7);
      this.dot(cx, lampY + 1, FG3, 0.5, 7);
      return;
    }
    for (let y = lampY - 1; y <= lampY + 1; y++) for (let x = cx - 1; x <= cx + 1; x++) this.dot(x, y, ACCENT, 0.4 + 0.6 * lamp, 8);
    // the beam, thrown both ways along the horizon
    const len = lamp * L.X * reach;
    for (let k = 3; k < len; k++) {
      const fade = Math.pow(1 - k / len, 1.6) * lamp;
      for (const dir of [-1, 1]) {
        const x = cx + dir * k;
        this.dot(x, lampY, ACCENT, 0.75 * fade, 2);
        if (k < len * 0.6 && dither(x, lampY - 1) < fade * 0.6) this.dot(x, lampY - 1, ACCENT, 0.5 * fade, 2);
        if (k < len * 0.6 && dither(x, lampY + 1) < fade * 0.6) this.dot(x, lampY + 1, ACCENT, 0.5 * fade, 2);
      }
    }
    // a glint on the water under it
    for (let k = 2; k < 4 + lamp * 8; k++) if (dither(cx, yh + k) < lamp * 0.8) this.dot(cx + ((k * 7) % 3) - 1, yh + k, ACCENT, 0.5 * lamp, 4);
  }

  /**
   * The sea, as an etcher would cut it: broken horizontal strokes on rows
   * that open out towards the viewer, drifting slowly; a path of light under
   * the sun or moon; the dawn's own path under the next payday.
   */
  private water(light: Light, bx: number, sunAlt: number, progress: number, lively: boolean, t: number) {
    const L = this.layout!;
    const { X, Y, yh } = L;
    const energy = 0.45 + 0.55 * (1 - progress) + (lively ? 0.35 : 0);
    const sunUp = sunAlt > -0.05;
    const moonUp = light.moon > -0.05;
    const pathColor = sunUp ? SAND : FG;
    const pathPower = sunUp ? Math.min(1, 0.45 + sunAlt * 1.4) : moonUp ? Math.min(0.75, 0.3 + light.moon) * (1 - light.dawn * 0.85) : 0;
    const lineRows = new Set<number>();
    for (let k = 1; ; k++) {
      const y = yh + 1 + Math.round(0.55 * k ** 1.55);
      if (y >= Y) break;
      lineRows.add(y);
    }
    const strokeColor = light.day > 0.5 ? FG2 : FG3;
    for (let y = yh + 2; y < Y; y++) {
      const d = (y - yh) / (Y - yh);
      const scale = 0.22 + 0.78 * d;
      const line = lineRows.has(y);
      const drift = t * (1.2 + 4 * scale) * energy * (y % 2 ? 1 : 0.75);
      const hw = L.bodyX * 0.7 + d * (L.bodyX * 2.6 + 6);
      const dawnHW = 2 + d * (5 + 30 * light.dawn);
      for (let x = 0; x < X; x++) {
        // light on the water: short bright strokes, more of them on the swell's lines
        const glint = noise((x + drift * 0.4) * (0.42 / scale), y * 1.7 + t * 0.5, 7);
        const off = Math.abs(x - bx);
        if (pathPower > 0 && off < hw) {
          const p = (1 - off / hw) * pathPower;
          if (glint > (line ? 0.62 - p * 0.35 : 0.8 - p * 0.2)) {
            this.dot(x, y, pathColor, 0.35 + 0.55 * p, 3);
            continue;
          }
        }
        if (light.dawn > 0.02) {
          const od = Math.abs(x - L.rx);
          if (od < dawnHW) {
            const p = (1 - od / dawnHW) * light.dawn;
            if (glint > (line ? 0.66 - p * 0.35 : 0.84 - p * 0.2)) {
              this.dot(x, y, d < 0.25 ? TERRA : SAND, 0.35 + 0.5 * p, 3);
              continue;
            }
          }
        }
        if (!line) continue;
        const n = noise((x + drift) * (0.085 / scale), y * 0.37, 4);
        const patch = noise(x * 0.012 + t * 0.01, y * 0.05, 11);
        if (n > 0.6 - 0.05 * energy + (1 - d) * 0.08 - (patch - 0.5) * 0.18) this.dot(x, y, strokeColor, 0.1 + 0.5 * d * d + 0.08 * d, 1);
      }
    }
  }

  /** A plumb line from the horizon up, where the pointer is. */
  private plumb(x: number) {
    const L = this.layout!;
    const px = Math.round(x);
    for (let y = L.yh - 1; y > L.arcTop - L.bodyY; y -= 2) this.dot(px, y, FG2, 0.4 * Math.min(1, (y - L.arcTop + L.bodyY) / 20), 9);
  }

  private render(atlas: Atlas) {
    const L = this.layout!;
    const ctx = this.ctx;
    const { W, H, perRow, rowsPerColor } = atlas;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    for (let r = 0; r < L.rows; r++) {
      for (let c = 0; c < L.cols; c++) {
        const i = r * L.cols + c;
        const g = this.glyph[i] >= 0 ? this.glyph[i] : this.bits[i];
        if (g === 0) continue;
        let a = this.alpha[i] * this.quiet[i];
        if (a < 0.02) continue;
        if (a > 1) a = 1;
        const sx = (g % perRow) * W;
        const sy = (this.color[i] * rowsPerColor + Math.floor(g / perRow)) * H;
        ctx.globalAlpha = a;
        ctx.drawImage(atlas.canvas, sx, sy, W, H, c * W, r * H, W, H);
      }
    }
    ctx.globalAlpha = 1;
  }
}
