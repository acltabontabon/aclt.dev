import { FramePacer } from "@/frame";
import { buildAtlas, DOTS, hash2, noise, type Atlas } from "../greet/art/engine";
import type { Kind } from "./prompts";
import {
  alive,
  blinking,
  bob,
  CELL,
  crest,
  drift,
  driftHeading,
  ease,
  hop,
  lightHome,
  lightRow,
  nearness,
  nod,
  pondGrid,
  reach,
  RING_ASPECT,
  RIPPLES,
  type PondLayout,
  type RippleKind,
} from "./scene";

/**
 * The pond, drawn in braille stipple on one canvas: still water cut in fine
 * horizontal strokes that thin into mist, reeds at its edges, a duck with its
 * broken reflection, the visitor's thoughts as small lights on the water, and
 * rings wherever something touches it. Geometry and motion come from
 * scene.ts; this file only draws, about 30 times a second while on screen
 * and visible, and only when asked under reduced motion.
 */

export interface PondLight {
  id: number;
  kind: Kind | "conclusion";
}

export interface PondInput {
  lights: PondLight[];
  ending: boolean;
  highlight: number | null;
  /** Someone is writing: the duck turns to the page. */
  writing: boolean;
  seed: number;
}

export interface PondEvents {
  onPoke: () => void;
  onSplash: () => void;
  onHover: (id: number | null) => void;
  onPick: (id: number) => void;
}

const VARS = ["--fg", "--fg-2", "--fg-3", "--hair", "--sage", "--sand", "--accent", "--terra"] as const;
const FG = 0;
const FG2 = 1;
const FG3 = 2;
const SAGE = 4;
const SAND = 5;
const ACCENT = 6;
const TERRA = 7;

const CW = CELL.w;
const CH = CELL.h;
const DX = CW / 2;
const DY = CH / 4;
const FRAME_MS = 1000 / 30;

/** Bit for a dot at column (0–1), row (0–3) of a braille cell. */
const BIT: number[][] = [[], []];
DOTS.forEach(([x, y], b) => (BIT[x][y] = 1 << b));

/** Interleaved gradient noise: an even, patternless threshold for turning tone into dots. */
const dither = (x: number, y: number) => {
  const v = 52.9829189 * ((0.06711056 * x + 0.00583715 * y) % 1);
  return v - Math.floor(v);
};

interface Ripple {
  x: number;
  y: number;
  at: number;
  kind: RippleKind;
  color: number;
}

interface Shown {
  id: number;
  kind: PondLight["kind"];
  /** Index among the visitor's notes, which decides where it floats. */
  n: number;
  born: number;
  /** When it began to go under, if it is going. */
  gone: number | null;
}

// ───────── the duck, as shapes ─────────

/** An ellipse in duck units, optionally turned. */
interface Oval {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  turn?: number;
}

const BODY: Oval[] = [
  // the hull, rising a little towards the tail
  { cx: -5, cy: -12, rx: 40, ry: 18, turn: -0.06 },
  // the chest
  { cx: 15, cy: -16, rx: 22, ry: 17 },
  // the tail, turned up
  { cx: -36, cy: -24, rx: 14, ry: 7.5, turn: -0.62 },
];
const HEAD: Oval = { cx: 17, cy: -45, rx: 17.5, ry: 17 };
const BEAK_UP: Oval = { cx: 37, cy: -42.5, rx: 11, ry: 4, turn: 0.04 };
const BEAK_LOW: Oval = { cx: 34.5, cy: -38.4, rx: 8, ry: 2.7, turn: 0.12 };
const EYE = { cx: 23.5, cy: -49.5, r: 2.9 };
const WING: Oval = { cx: -9, cy: -17, rx: 20, ry: 10, turn: -0.12 };
/** The head turns about the neck. */
const NECK = { x: 12, y: -29 };

/** Position inside an oval: u, v in its own radii, and r² (under 1 is inside). */
function inOval(o: Oval, x: number, y: number): { u: number; v: number; r2: number } {
  let dx = x - o.cx;
  let dy = y - o.cy;
  if (o.turn) {
    const c = Math.cos(-o.turn);
    const s = Math.sin(-o.turn);
    [dx, dy] = [dx * c - dy * s, dx * s + dy * c];
  }
  const u = dx / o.rx;
  const v = dy / o.ry;
  return { u, v, r2: u * u + v * v };
}

/** Light from the upper left, towards the viewer. */
const LIGHT = (() => {
  const l = [-0.42, -0.72, 0.55];
  const m = Math.hypot(...l);
  return l.map((c) => c / m);
})();

function shade(u: number, v: number, r2: number, mirror: number): number {
  const z = Math.sqrt(Math.max(0, 1 - r2));
  const n = [u * mirror, v, z];
  const m = Math.hypot(n[0], n[1], n[2]) || 1;
  return Math.max(0, (n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2]) / m);
}

export class PondArt {
  private root: HTMLElement;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private events: PondEvents;
  private input: PondInput = { lights: [], ending: false, highlight: null, writing: false, seed: 1 };
  private L: PondLayout | null = null;
  private cols = 0;
  private rows = 0;
  private X = 0;
  private Y = 0;
  private atlas: Atlas | null = null;
  private dpr = 1;
  private reduced: boolean;
  private visible = true;
  private onScreen = true;
  private frame = 0;
  private paints = new FramePacer();
  private born = performance.now();
  private cleanups: (() => void)[] = [];

  // what moves
  private ripples: Ripple[] = [];
  private shown: Shown[] = [];
  private facing = 1;
  private tilt = 0;
  private tiltUntil = -1;
  private nodAt = -10;
  private hopAt = -10;
  private lookX: number | null = null;
  private lookUntil = -1;
  private lastPaddle = -1;
  private endingAt: number | null = null;
  private resumedAt: number | null = null;
  private lastT = 0;
  private paper = false;
  private hover: number | null = null;

  // per-cell and per-dot buffers
  private bits = new Uint8Array(0);
  private color = new Uint8Array(0);
  private alpha = new Float32Array(0);
  private prio = new Uint8Array(0);
  private crestV = new Float32Array(0);
  private crestC = new Uint8Array(0);
  private duckDots: number[] = [];

  constructor(root: HTMLElement, canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D, events: PondEvents) {
    this.root = root;
    this.canvas = canvas;
    this.ctx = ctx;
    this.events = events;
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    this.reduced = media.matches;

    const resize = new ResizeObserver(() => this.resize());
    resize.observe(root);
    const seen = new IntersectionObserver(([entry]) => {
      this.onScreen = entry.isIntersecting;
      this.wake();
    });
    seen.observe(root);
    const theme = new MutationObserver(() => this.paint());
    // the theme is the one thing that recolours the inks; `style` also changes with the on-screen keyboard (--keyboard), which must not rebuild the canvas
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    const onVisibility = () => {
      this.visible = document.visibilityState !== "hidden";
      this.wake();
    };
    const onMotion = () => {
      this.reduced = media.matches;
      this.wake();
    };
    const onMove = (e: PointerEvent) => this.point(e, false);
    const onDown = (e: PointerEvent) => this.point(e, true);
    const onLeave = () => this.unpoint();
    document.addEventListener("visibilitychange", onVisibility);
    media.addEventListener("change", onMotion);
    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointerdown", onDown);
    canvas.addEventListener("pointerleave", onLeave);
    this.cleanups.push(
      () => resize.disconnect(),
      () => seen.disconnect(),
      () => theme.disconnect(),
      () => document.removeEventListener("visibilitychange", onVisibility),
      () => media.removeEventListener("change", onMotion),
      () => canvas.removeEventListener("pointermove", onMove),
      () => canvas.removeEventListener("pointerdown", onDown),
      () => canvas.removeEventListener("pointerleave", onLeave),
    );
    void document.fonts?.ready.then(() => this.paint());
    this.resize();
  }

  destroy() {
    cancelAnimationFrame(this.frame);
    this.cleanups.forEach((fn) => fn());
  }

  get layout(): PondLayout | null {
    return this.L;
  }

  // ───────── what the page tells it ─────────

  set(input: PondInput) {
    const t = this.now();
    const was = new Map(this.shown.map((s) => [s.id, s]));
    const next: Shown[] = [];
    let n = 0;
    for (const light of input.lights) {
      const old = was.get(light.id);
      const index = light.kind === "conclusion" ? -1 : n++;
      if (old && old.gone === null) next.push({ ...old, kind: light.kind, n: index });
      else next.push({ id: light.id, kind: light.kind, n: index, born: t, gone: null });
      was.delete(light.id);
    }
    // the ones that went: they sink where they were
    for (const old of was.values()) {
      if (old.gone !== null || !this.L) continue;
      next.push({ ...old, gone: t });
      const p = this.where(old, t);
      this.ripple(p.x, p.y, "sink", FG3);
    }
    for (const old of this.shown) if (old.gone !== null && t - old.gone < 1.4 && !next.includes(old)) next.push(old);
    this.shown = next;
    if (input.ending && !this.input.ending) {
      this.endingAt = t;
      this.resumedAt = null;
      this.nodAt = t + 0.5;
      const L = this.L;
      if (L) this.ripple(L.duckX, L.waterline + 2, "settle", ACCENT);
    }
    if (!input.ending && this.input.ending) {
      this.resumedAt = t;
      this.endingAt = null;
    }
    this.input = input;
    this.redraw();
  }

  /** A key was pressed in the notebook: the duck paddles a little. */
  typing() {
    const t = this.now();
    if (t - this.lastPaddle < 0.28 || !this.L) return;
    this.lastPaddle = t;
    const L = this.L;
    const x = this.duckX(t) + this.facing * L.duckLen * 0.34;
    this.ripple(x, L.waterline + 1.5, "paddle", FG3);
  }

  /** A thought was set down: its light lands with a ring. */
  drop(id: number) {
    const s = this.shown.find((l) => l.id === id);
    const L = this.L;
    if (!s || !L) return;
    const p = this.where(s, this.now());
    this.ripple(p.x, p.y, "drop", s.kind === "conclusion" ? ACCENT : SAND);
  }

  /** The duck wonders, briefly. */
  wonder(seconds = 2.2) {
    this.tiltUntil = this.now() + seconds;
    this.redraw();
  }

  poke() {
    const t = this.now();
    this.hopAt = t;
    const L = this.L;
    if (L) this.ripple(this.duckX(t), L.waterline + 2, "poke", FG2);
    this.redraw();
  }

  // ───────── lifecycle ─────────

  private now(): number {
    return (performance.now() - this.born) / 1000;
  }

  private wake() {
    cancelAnimationFrame(this.frame);
    if (!this.visible || !this.onScreen) return;
    if (this.reduced) {
      this.draw();
      return;
    }
    this.frame = requestAnimationFrame(this.tick);
  }

  private redraw() {
    if (this.reduced) this.draw();
  }

  private tick = (ts: number) => {
    this.frame = requestAnimationFrame(this.tick);
    if (!this.paints.due(ts, FRAME_MS)) return;
    this.draw();
  };

  private resize() {
    const w = this.root.clientWidth;
    const h = this.root.clientHeight;
    if (w === 0 || h === 0) return;
    const grid = pondGrid(w, h);
    this.cols = grid.cols;
    this.rows = grid.rows;
    this.X = this.cols * 2;
    this.Y = this.rows * 4;
    this.L = grid.layout;
    const n = this.cols * this.rows;
    this.bits = new Uint8Array(n);
    this.color = new Uint8Array(n);
    this.alpha = new Float32Array(n);
    this.prio = new Uint8Array(n);
    this.crestV = new Float32Array(this.X * this.Y);
    this.crestC = new Uint8Array(this.X * this.Y);
    this.paint();
  }

  /** Canvas size and glyph atlas, from the current theme. */
  private paint() {
    if (!this.L) return;
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = Math.round(CW * this.dpr);
    const H = Math.round(CH * this.dpr);
    this.canvas.width = this.cols * W;
    this.canvas.height = this.rows * H;
    this.canvas.style.width = `${this.cols * CW}px`;
    this.canvas.style.height = `${this.rows * CH}px`;
    const style = getComputedStyle(this.root);
    this.atlas = buildAtlas([], VARS.map((v) => style.getPropertyValue(v).trim() || "#999"), W, H);
    // on a light page the dots are ink: shade with density, and let the paper be the gloss
    this.ctx.fillStyle = style.getPropertyValue("--bg").trim() || "#000";
    const hex = /^#([0-9a-f]{6})$/i.exec(String(this.ctx.fillStyle));
    const n = hex ? parseInt(hex[1], 16) : 0;
    this.paper = 0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255) > 128;
    this.draw();
  }

  // ───────── pointer ─────────

  private local(e: PointerEvent) {
    const r = this.canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  private hit(x: number, y: number): { light: number | null; duck: boolean } {
    const L = this.L;
    if (!L) return { light: null, duck: false };
    const t = this.now();
    let best: number | null = null;
    let bestD = 14;
    for (const s of this.shown) {
      if (s.gone !== null || s.kind === "conclusion") continue;
      const p = this.where(s, t);
      const d = Math.hypot(p.x - x, (p.y - y) * 1.6);
      if (d < bestD) {
        bestD = d;
        best = s.id;
      }
    }
    const dx = this.duckX(t);
    const duck = Math.abs(x - dx) < L.duckLen * 0.55 && y > L.waterline - L.duckLen * 0.66 && y < L.waterline + 6;
    return { light: best, duck };
  }

  private point(e: PointerEvent, press: boolean) {
    const { x, y } = this.local(e);
    const { light, duck } = this.hit(x, y);
    if (light !== this.hover) {
      this.hover = light;
      this.events.onHover(light);
    }
    this.canvas.style.cursor = light !== null || duck ? "pointer" : "default";
    if (!press || e.button > 0) return;
    if (light !== null) this.events.onPick(light);
    else if (duck) {
      this.poke();
      this.events.onPoke();
    } else if (this.L && y > this.L.horizon) {
      this.ripple(x, y, "splash", FG2);
      this.lookX = x;
      this.lookUntil = this.now() + 3.5;
      this.events.onSplash();
      this.redraw();
    }
  }

  private unpoint() {
    if (this.hover !== null) {
      this.hover = null;
      this.events.onHover(null);
    }
  }

  // ───────── state over time ─────────

  private ripple(x: number, y: number, kind: RippleKind, color: number) {
    if (this.reduced) return;
    this.ripples.push({ x, y, at: this.now(), kind, color });
    if (this.ripples.length > 28) this.ripples.shift();
  }

  /** How settled the end is, 0 to 1: everything gathers and calms. */
  private gathered(t: number): number {
    if (this.reduced) return this.input.ending ? 1 : 0;
    if (this.endingAt !== null) return ease((t - this.endingAt) / 2.6);
    if (this.resumedAt !== null) return 1 - ease((t - this.resumedAt) / 1.4);
    return 0;
  }

  private duckX(t: number): number {
    const L = this.L!;
    const g = this.gathered(t);
    const at = this.reduced ? 0 : drift(t);
    return L.duckX + at * L.wander * (1 - g);
  }

  private where(s: Shown, t: number): { x: number; y: number } {
    const L = this.L!;
    if (s.kind === "conclusion") return { x: this.duckX(t), y: L.waterline + (L.h - L.waterline) * 0.34 };
    const home = lightHome(s.n, L);
    const g = this.gathered(t);
    if (g <= 0) return home;
    const count = this.shown.filter((l) => l.kind !== "conclusion" && l.gone === null).length;
    const row = lightRow(s.n, count, L);
    return { x: home.x + (row.x - home.x) * g, y: home.y + (row.y - home.y) * g };
  }

  // ───────── drawing ─────────

  private dot(x: number, y: number, color: number, a: number, prio: number) {
    if (a <= 0.02) return;
    x = Math.round(x);
    y = Math.round(y);
    if (x < 0 || y < 0 || x >= this.X || y >= this.Y) return;
    const cell = (y >> 2) * this.cols + (x >> 1);
    this.bits[cell] |= BIT[x & 1][y & 3];
    if (prio > this.prio[cell] || (prio === this.prio[cell] && a > this.alpha[cell])) {
      this.prio[cell] = prio;
      this.color[cell] = color;
      this.alpha[cell] = Math.min(1, a);
    }
  }

  draw() {
    const L = this.L;
    const A = this.atlas;
    if (!L || !A) return;
    // reduced motion: one moment, held
    const t = this.reduced ? 9.5 : this.now();
    const dt = Math.min(0.1, Math.max(0, t - this.lastT));
    this.lastT = t;
    this.bits.fill(0);
    this.prio.fill(0);
    this.alpha.fill(0);

    const g = this.gathered(t);
    this.rippling(t);
    this.water(t, g);
    this.reeds(t);
    this.lights(t);
    this.duck(t, dt);
    this.render(A);
  }

  /** Every live ripple, summed into one field of crests. */
  private rippling(t: number) {
    this.crestV.fill(0);
    this.ripples = this.ripples.filter((r) => alive(t - r.at, RIPPLES[r.kind]));
    const { X, Y } = this;
    for (const r of this.ripples) {
      const spec = RIPPLES[r.kind];
      const age = t - r.at;
      const R = reach(age, spec);
      const x0 = Math.max(0, Math.floor((r.x - R) / DX));
      const x1 = Math.min(X - 1, Math.ceil((r.x + R) / DX));
      const y0 = Math.max(0, Math.floor((r.y - R * RING_ASPECT) / DY));
      const y1 = Math.min(Y - 1, Math.ceil((r.y + R * RING_ASPECT) / DY));
      for (let y = y0; y <= y1; y++) {
        const py = (y + 0.5) * DY;
        if (py < this.L!.horizon) continue;
        const dy = (py - r.y) / RING_ASPECT;
        for (let x = x0; x <= x1; x++) {
          const dx = (x + 0.5) * DX - r.x;
          const v = crest(Math.sqrt(dx * dx + dy * dy), age, spec);
          if (v < 0.02) continue;
          const i = y * X + x;
          if (v > this.crestV[i]) this.crestC[i] = r.color;
          this.crestV[i] += v;
        }
      }
    }
  }

  /**
   * Still water: fine horizontal strokes on rows that open out towards the
   * viewer and fade into mist towards the far side, longer and fewer as the
   * pond settles. Rings show wherever the crest field is high.
   */
  private water(t: number, calm: number) {
    const L = this.L!;
    const { X, Y } = this;
    const hz = Math.round(L.horizon / DY);
    const lines = new Set<number>();
    for (let k = 1; ; k++) {
      const y = hz + Math.round(0.42 * k ** 1.62);
      if (y >= Y) break;
      lines.add(y);
    }
    const drift = this.reduced ? 0 : t * (1 - calm * 0.8);
    const edge = X * 0.09;
    for (let y = hz; y < Y; y++) {
      const d = (y - hz) / (Y - hz);
      const mist = Math.min(1, d / 0.3);
      const scale = 0.25 + 0.75 * d;
      const line = lines.has(y);
      for (let x = 0; x < X; x++) {
        const i = y * X + x;
        const c = this.crestV[i];
        const side = Math.min(1, x / edge, (X - 1 - x) / edge);
        if (c > 0.05 && dither(x, y) < c * 1.05) {
          this.dot(x, y, this.crestC[i], (0.25 + 0.6 * Math.min(1, c)) * (0.4 + 0.6 * mist), 2);
          continue;
        }
        if (!line) continue;
        const n = noise((x + drift * (0.6 + 2.2 * scale) * (y % 2 ? 1 : -0.7)) * (0.075 / scale) * (1 - calm * 0.45), y * 0.41, 5);
        const patch = noise(x * 0.015, y * 0.06 + t * 0.004, 13);
        const threshold = 0.6 + (1 - d) * 0.06 - (patch - 0.5) * 0.22 - calm * 0.05;
        if (n > threshold) this.dot(x, y, d < 0.4 ? FG3 : FG3, (0.12 + 0.42 * d * d) * mist * Math.max(0, side), 1);
      }
    }
  }

  /**
   * Reeds: a few low tufts on the far side, and one clump close by in the
   * corner, its blades curving in the same slow air, thinning to their tips,
   * with broken reflections. Never a frame round the picture.
   */
  private reeds(t: number) {
    const L = this.L!;
    const { X, Y } = this;
    const hz = L.horizon / DY;
    const air = this.reduced ? 0 : Math.sin(t * 0.35) * 0.6 + Math.sin(t * 0.83 + 1) * 0.25;
    const blade = (x0: number, y0: number, height: number, curve: number, color: number, a: number, k: number, head = false) => {
      const sway = air * (0.4 + 0.6 * hash2(k, 2, 5)) * height * 0.045;
      const bend = (f: number) => (curve * height * 0.32 + sway) * f * f;
      for (let j = 0; j <= height; j++) {
        const f = j / height;
        // the tip thins out into single dots
        if (f > 0.72 && dither(k * 13 + j, j * 3) > (1 - f) / 0.28 + 0.15) continue;
        this.dot(x0 + bend(f), y0 - j, color, a * (1 - 0.45 * f), 3);
        if (j < height * 0.45 && (j & 1) === 0 && dither(x0 + j, y0 + j) < 0.5) this.dot(x0 + bend(f) * 0.6, y0 + 1 + j, color, a * 0.2 * (1 - 2 * f), 1);
      }
      if (head) {
        const hx = x0 + bend(0.86);
        const hy = y0 - Math.round(height * 0.86);
        for (let j = 0; j < 5; j++) for (let dx = 0; dx < 2; dx++) this.dot(hx + dx - 0.5, hy - j, TERRA, a * 0.8, 3);
      }
    };
    // the far shore: a faint dotted line where the water ends, fading at both ends
    const shore = Math.round(hz);
    for (let x = 0; x < X; x++) {
      const f = Math.min(1, x / (X * 0.25), (X - 1 - x) / (X * 0.25));
      if (dither(x, shore) < 0.6 * f) this.dot(x, shore + (noise(x * 0.05, 1, 41) > 0.62 ? -1 : 0), FG3, 0.3 * f, 1);
    }
    // a clump close by, in the corner, and a few blades in the other
    const water = Y - hz;
    const clump = (x0: number, count: number, tall: number, lean: number, salt: number) => {
      for (let k = 0; k < count; k++) {
        const x = x0 + k * 3.4 * Math.sign(lean) + (hash2(k, salt, 31) - 0.5) * 3;
        const height = Math.round(water * tall * (0.55 + 0.45 * hash2(k, salt, 32)));
        const curve = lean * (0.35 + 0.9 * hash2(k, salt, 33)) - (k % 3 === 1 ? lean * 0.9 : 0);
        blade(x, Y + 1, height, curve, k % 3 === 0 ? SAGE : FG3, k % 3 === 0 ? 0.5 : 0.36, k + salt * 50, k === 1 || k === 4);
      }
    };
    // fewer and lower on a small pond, where a dozen stems would read as a fence
    const many = Math.max(3, Math.min(7, Math.round(X / 120)));
    clump(X * 0.03, many, L.portrait ? 0.34 : X < 900 ? 0.38 : 0.5, 1, 4);
    clump(X * 0.975, Math.max(2, many - 3), L.portrait ? 0.2 : 0.26, -1, 5);
  }

  /** The visitor's thoughts, as small lights floating where they landed. */
  private lights(t: number) {
    const L = this.L!;
    const keep: Shown[] = [];
    for (const s of this.shown) {
      const p = this.where(s, t);
      const age = t - s.born;
      const sink = s.gone === null ? 1 : Math.max(0, 1 - (t - s.gone) / 1.1);
      if (sink <= 0) continue;
      keep.push(s);
      const grow = this.reduced ? 1 : ease(age / 0.7);
      const a = sink * grow;
      const bobY = this.reduced ? 0 : Math.sin(t * 0.8 + s.n * 1.7) * 0.55;
      const cx = p.x / DX;
      const cy = p.y / DY + bobY;
      const near = nearness(p.y, L);
      const lit = s.id === this.input.highlight || s.id === this.hover;
      // a light floats flat on the water: discs and rings are ellipses, sized in pixels, nearer is bigger
      const disc = (r: number, color: number, alpha: number, prio = 6) => {
        const rx = (r * near) / DX;
        const ry = (r * near * 0.55) / DY;
        for (let dy = -Math.ceil(ry); dy <= Math.ceil(ry); dy++) {
          for (let dx = -Math.ceil(rx); dx <= Math.ceil(rx); dx++) {
            const d = (dx / rx) ** 2 + (dy / ry) ** 2;
            if (d <= 1) this.dot(cx + dx, cy + dy, color, alpha * a * (1 - 0.3 * d), prio);
          }
        }
      };
      const ring = (r: number, color: number, alpha: number, prio = 5) => {
        const rx = (r * near) / DX;
        const ry = (r * near * 0.55) / DY;
        const steps = Math.ceil(rx * 6.5);
        for (let k = 0; k < steps; k++) {
          const ang = (k / steps) * Math.PI * 2;
          this.dot(cx + Math.cos(ang) * rx, cy + Math.sin(ang) * ry, color, alpha * a, prio);
        }
      };
      // its reflection, a broken streak down into the water
      const streak = (color: number, len: number, strength: number) => {
        const top = Math.ceil((6 * near * 0.55) / DY) + 1;
        for (let k = 0; k < len; k++) {
          const y = cy + top + k;
          if ((Math.round(y) & 1) === 1 || dither(cx + k, y) > 0.8 - (k / len) * 0.5) continue;
          const wob = this.reduced ? 0 : Math.round(Math.sin(y * 0.9 + t * 2) * 0.6);
          this.dot(cx + wob, y, color, strength * (1 - k / len) * a, 4);
          if (k < len * 0.4) this.dot(cx + wob + 1, y, color, strength * 0.6 * (1 - k / len) * a, 4);
        }
      };
      const len = Math.round(7 + 6 * near);
      switch (s.kind) {
        case "problem":
          ring(13, ACCENT, 0.42);
          disc(7, ACCENT, 0.9);
          disc(3, SAND, 1, 7);
          streak(ACCENT, len + 2, 0.4);
          break;
        case "note":
          disc(6, FG2, 0.8);
          disc(2.6, FG, 0.95, 7);
          streak(FG2, len, 0.32);
          break;
        case "assumption": {
          // not yet verified: a ring with nothing in it
          const pulse = this.reduced ? 1 : 0.72 + 0.28 * Math.sin(t * 1.3 + s.n);
          ring(6.2, SAND, 0.9 * pulse);
          ring(7.4, SAND, 0.55 * pulse);
          streak(SAND, len - 2, 0.22);
          break;
        }
        case "next": {
          disc(5.6, SAGE, 0.9);
          disc(2.4, FG, 0.7, 7);
          // a small wake behind it: it's going somewhere
          const back = (5.6 * near) / DX;
          for (let k = 1; k < 9; k++) {
            const f = 1 - k / 9;
            this.dot(cx - back - k, cy - k * 0.42, SAGE, 0.5 * f * a, 4);
            this.dot(cx - back - k, cy + k * 0.42, SAGE, 0.5 * f * a, 4);
          }
          streak(SAGE, len - 2, 0.25);
          break;
        }
        case "conclusion": {
          const pulse = this.reduced ? 1 : 0.85 + 0.15 * Math.sin(t * 1.6);
          ring(18, ACCENT, 0.32 * pulse, 4);
          disc(9, ACCENT, 0.95 * pulse);
          disc(4, FG, 1, 7);
          streak(ACCENT, len + 8, 0.5);
          break;
        }
      }
      if (lit) ring(15, FG2, 0.6, 5);
    }
    this.shown = keep;
  }

  /** The duck: a few ovals, shaded like a small engraving, with its reflection broken by the water. */
  private duck(t: number, dt: number) {
    const L = this.L!;
    const s = L.duckLen / 100;
    const g = this.gathered(t);
    const x = this.duckX(t);
    const b = this.reduced ? { y: 0, roll: 0 } : bob(t);
    const cy = L.waterline + (b.y * (1 - 0.5 * g) + hop(t - this.hopAt)) * s;
    const roll = b.roll * (1 - 0.5 * g);

    // which way it faces: the page while someone writes, a splash while it's fresh, otherwise where it drifts
    let target: number;
    if (this.lookX !== null && t < this.lookUntil) target = this.lookX < x ? -1 : 1;
    else if (this.input.writing) target = -1;
    else if (g > 0.5) target = this.facing < 0 ? -1 : 1;
    else target = this.reduced ? -1 : driftHeading(t) < 0 ? -1 : 1;
    if (this.reduced) this.facing = target;
    else this.facing += (target - this.facing) * Math.min(1, dt * 3.2);
    const mirror = this.facing < 0 ? -1 : 1;
    const squeeze = mirror * (0.5 + 0.5 * Math.min(1, Math.abs(this.facing)));

    const wonder = t < this.tiltUntil ? -0.2 : 0;
    this.tilt += (wonder - this.tilt) * (this.reduced ? 1 : Math.min(1, dt * 4));
    const headTurn = this.tilt + nod(t - this.nodAt);
    const hc = Math.cos(-headTurn);
    const hs = Math.sin(-headTurn);
    const shut = !this.reduced && blinking(t, this.input.seed);
    const rc = Math.cos(-roll);
    const rs = Math.sin(-roll);

    const wy = Math.round(L.waterline / DY);
    const x0 = Math.floor((x - L.duckLen * 0.62) / DX);
    const x1 = Math.ceil((x + L.duckLen * 0.62) / DX);
    const y0 = Math.floor((cy - L.duckLen * 0.68) / DY);
    const y1 = Math.ceil((cy + 2 * s) / DY);
    const edgePx = 1.9;
    this.duckDots.length = 0;

    for (let yy = y0; yy <= y1; yy++) {
      for (let xx = x0; xx <= x1; xx++) {
        const px = (xx + 0.5) * DX - x;
        const py = (yy + 0.5) * DY - cy;
        // into the duck's own frame: unroll, then unmirror and unscale
        const rx = px * rc - py * rs;
        const ry = px * rs + py * rc;
        const ux = rx / (s * squeeze);
        const uy = ry / s;
        if (uy > 0.6) continue;
        const wet = uy > -1.6 ? 0.55 : 1;

        // the head, turned about the neck
        const qx = NECK.x + (ux - NECK.x) * hc - (uy - NECK.y) * hs;
        const qy = NECK.y + (ux - NECK.x) * hs + (uy - NECK.y) * hc;

        const eye = Math.hypot(qx - EYE.cx, qy - EYE.cy);
        if (eye < EYE.r) {
          if (shut) {
            if (Math.abs(qy - EYE.cy) < 0.9) this.duckDot(xx, yy, FG3, 0.8, 9);
            else this.duckDot(xx, yy, SAND, 0.85, 8);
          } else if (Math.hypot(qx - EYE.cx - 0.8, qy - EYE.cy + 0.9) < 0.95) this.duckDot(xx, yy, FG, 0.95, 9);
          continue;
        }

        const up = inOval(BEAK_UP, qx, qy);
        const low = inOval(BEAK_LOW, qx, qy);
        if (up.r2 < 1 || low.r2 < 1) {
          const o = up.r2 < 1 ? up : low;
          const l = shade(o.u, o.v, o.r2, mirror);
          const rim = (1 - Math.sqrt(o.r2)) * (up.r2 < 1 ? BEAK_UP.ry : BEAK_LOW.ry) * s < edgePx * 0.8;
          if (rim || dither(xx, yy) < 0.45 + 0.5 * l) this.duckDot(xx, yy, TERRA, 0.7 + 0.3 * l, 8);
          continue;
        }

        // the head is in front of the body; where they meet, a hairline of shadow
        const head = inOval(HEAD, qx, qy);
        let best: { u: number; v: number; r2: number } | null = head.r2 < 1 ? head : null;
        let inBody = false;
        for (const o of BODY) {
          const p = inOval(o, ux, uy);
          if (p.r2 >= 1) continue;
          inBody = true;
          if (head.r2 >= 1 && (!best || p.r2 < best.r2)) best = p;
        }
        if (!best) continue;
        if (head.r2 < 1 && inBody && head.r2 > 0.8 && head.v > 0.25) continue;
        if (head.r2 >= 1) {
          // the wing, cut as a groove in the body
          const w = inOval(WING, ux, uy);
          if (Math.abs(Math.sqrt(w.r2) - 1) < 0.06 && w.u < 0.45) continue;
        }
        const l = shade(best.u, best.v, best.r2, mirror);
        if (this.paper) {
          if (l > 0.93) continue;
          this.duckDot(xx, yy, l > 0.55 ? SAND : l > 0.22 ? ACCENT : TERRA, (0.62 + 0.38 * (1 - l)) * wet, 7);
          continue;
        }
        const color = l > 0.93 ? FG : l > 0.55 ? SAND : l > 0.22 ? ACCENT : TERRA;
        this.duckDot(xx, yy, color, (0.62 + 0.38 * l) * wet, 7);
      }
    }

    // where it meets the water, and its reflection
    const ring = L.duckLen * 0.47;
    for (let k = 0; k < 64; k++) {
      const a = (k / 64) * Math.PI;
      const px = x + Math.cos(a) * ring;
      const py = L.waterline + Math.sin(a) * ring * RING_ASPECT * 0.42 + 1;
      if (dither(k, 3) < 0.7) this.dot(px / DX, py / DY, FG2, 0.42, 6);
    }
    const reach = (L.duckLen * 0.44) / DY;
    for (let i = 0; i < this.duckDots.length; i += 3) {
      const dxx = this.duckDots[i];
      const dyy = this.duckDots[i + 1];
      const c = this.duckDots[i + 2];
      const depth = wy - dyy;
      if (depth < 0 || depth > reach) continue;
      const ry = wy + depth + 1;
      if (ry >= this.Y || (ry & 1) === 1 || dither(dxx, ry) > 0.62) continue;
      const crestHere = this.crestV[Math.min(this.Y - 1, ry) * this.X + Math.max(0, Math.min(this.X - 1, dxx))] || 0;
      const wob = this.reduced ? 0 : Math.sin(ry * 0.7 + t * 2.3) * (0.5 + 3 * crestHere) * (1 - g * 0.8);
      this.dot(dxx + wob, ry, c, 0.3 * (1 - depth / reach), 4);
    }
  }

  private duckDot(x: number, y: number, color: number, a: number, prio: number) {
    this.dot(x, y, color, a, prio);
    this.duckDots.push(x, y, color);
  }

  private render(atlas: Atlas) {
    const ctx = this.ctx;
    const { W, H, perRow, rowsPerColor } = atlas;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        const i = r * this.cols + c;
        const g = this.bits[i];
        if (g === 0) continue;
        const a = this.alpha[i];
        if (a < 0.02) continue;
        ctx.globalAlpha = a;
        ctx.drawImage(atlas.canvas, (g % perRow) * W, (this.color[i] * rowsPerColor + Math.floor(g / perRow)) * H, W, H, c * W, r * H, W, H);
      }
    }
    ctx.globalAlpha = 1;
  }
}

