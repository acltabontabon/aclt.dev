import { FramePacer } from "@/frame";
import { buildAtlas, DOTS, hash2, noise, smooth, type Atlas } from "../greet/art/engine";
import { face, type Countdown, type TimerState } from "./engine";
import { air, blend, lampAt, layerPaint, leftToRight, paintOrder, ranges, ridgeTop, settled, type Air, type Mood } from "./scene";

/**
 * The landscape and the numerals, drawn in braille stipple on one canvas.
 * What is drawn comes from scene.ts; this file only turns it into dots.
 *
 * Every frame is a function of the timer and the clock: the picture reads
 * how far through the phase it is from the stored end time, never the other
 * way round. It draws only as often as something visible changes: about
 * eight frames a second while the mist drifts and the lake moves, a short
 * burst while a digit turns or the air shifts between moods, nothing at all
 * while paused, and only when it's on screen in a visible tab. Under reduced
 * motion it draws a still once a second.
 *
 * What makes it calm is chosen, not decorated (see Science in View.tsx):
 * a far view over still water (scenes with water are rated the most
 * restorative), ridgelines whose roughness sits where natural fractals are
 * found most relaxing, things that drift slowly enough to hold the eye
 * without asking for it, and a light on the water that swells and settles
 * once every ten seconds, the pace of slow, resonant breathing, for anyone
 * who wants something to breathe with.
 */

export interface LandInput {
  seed: number;
  mood: Mood;
  /** The phase running or paused, if any: the picture reads its progress from it, every frame. */
  timer: Pick<TimerState, "status" | "endsAt" | "remainingMs" | "durationMs"> | null;
  /** What the numerals say when nothing is counting. */
  still: { big: string; small: string };
  countdown: Countdown;
  tone: Tone;
}

export type Tone = "fg" | "soft" | "warm" | "dim";

const VARS = ["--fg", "--fg-2", "--fg-3", "--hair", "--sage", "--sand", "--accent", "--terra"] as const;
/** The lake's own colour, made from the theme's sage, cooled towards a grey-blue: the one colour no theme has. */
const WATER = VARS.length;
const FG = 0;
const FG2 = 1;
const FG3 = 2;
const SAGE = 4;
const SAND = 5;
const ACCENT = 6;
const TERRA = 7;
const TONES: Record<Tone, number> = { fg: FG, soft: FG2, warm: SAND, dim: FG3 };

/** Bit for a dot at column (0–1), row (0–3) of a braille cell. */
const BIT: number[][] = [[], []];
DOTS.forEach(([x, y], b) => (BIT[x][y] = 1 << b));

/** Interleaved gradient noise: an even, patternless threshold for dithering tone into dots. */
const dither = (x: number, y: number) => {
  const v = 52.9829189 * ((0.06711056 * x + 0.00583715 * y) % 1);
  return v - Math.floor(v);
};

/** Where the lake's surface lies, as a fraction of the land's height. */
const SHORE = 0.8;
/** One breath of the light on the water, in ms: six a minute, the pace of slow, resonant breathing. */
const BREATH_MS = 10_000;

/** A theme colour, cooled: mixed `t` of the way towards a calm grey-blue (lighter on dark themes, deeper on light ones). */
function cooled(color: string, t: number): string {
  const rgb = parseColor(color);
  if (!rgb) return color;
  const light = (rgb[0] * 299 + rgb[1] * 587 + rgb[2] * 114) / 1000 > 128;
  const blue = light ? [122, 160, 180] : [52, 92, 112];
  const mix = rgb.map((c, i) => Math.round(c + (blue[i] - c) * t));
  return `rgb(${mix[0]}, ${mix[1]}, ${mix[2]})`;
}

function parseColor(color: string): [number, number, number] | null {
  const hex = color.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (hex) {
    const h = hex[1].length === 3 ? [...hex[1]].map((c) => c + c).join("") : hex[1];
    return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
  }
  const rgb = color.match(/^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/i);
  return rgb ? [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])] : null;
}

/** Each ridge, far to near: its ink, how strong, how deep its wash runs (in scene heights). */
const INK = [FG3, FG3, FG2, FG2, FG2];
const STRENGTH = [0.62, 0.7, 0.76, 0.78, 0.8];
const WASH = [0.05, 0.055, 0.058, 0.06, 0.065];

interface Layout {
  cols: number;
  rows: number;
  cw: number;
  ch: number;
  /** Width and height in dots, and one dot's size in CSS pixels. */
  X: number;
  Y: number;
  dw: number;
  dh: number;
}

interface Glyph {
  w: number;
  h: number;
  on: Uint8Array;
}

interface Slot {
  ch: string;
  prev: string;
  t0: number;
}

export class Landscape {
  private root: HTMLElement;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  /** The figures have a canvas of their own: a second ticking by never redraws the land. */
  private type: HTMLCanvasElement;
  private tctx: CanvasRenderingContext2D;
  private digits = new FramePacer();
  private input: LandInput | null = null;
  private L: Layout | null = null;
  private atlas: Atlas | null = null;
  private sprites: HTMLCanvasElement[] = [];
  private dpr = 1;
  private reduced: boolean;
  private visible = true;
  private onScreen = true;
  private dead = false;
  private frame = 0;
  private timer = 0;
  private landscape = new FramePacer();
  private lastDraw = performance.now();
  /** Scene time in seconds: it only advances while something drifts, so a paused picture stays exactly as it was. */
  private t = 0;
  private air: Air | null = null;
  private cleanups: (() => void)[] = [];
  // geometry, recomputed when the size, the seed or the words over the sky change
  private tops: Float32Array[] = [];
  private hide: Float32Array[] = [];
  /** 1 in the open, 0 on the words, mist between. */
  private soft = new Float32Array(0);
  private order: Float32Array[] = [];
  // per dot of land: its ridge (-1: sky), depth under the rim, ink, the brush's lag there, how much mist gathers
  private layerOf = new Int8Array(0);
  private depth = new Float32Array(0);
  private ink = new Float32Array(0);
  private lag = new Float32Array(0);
  private pool = new Float32Array(0);
  private rnd = new Float32Array(0);
  private mistCell = new Float32Array(0);
  private thresh = new Float32Array(0);
  private numBox: { x: number; y: number; h: number } | null = null;
  /** The lake's surface, in dot rows (the nearest range is water), or -1 when the scene is too small for one. */
  private shore = -1;
  /** Where the moon and the lit window stand, so the water can hold their light. */
  private moonX = -1;
  private lampX = -1;
  private geoKey = "";
  // per-cell buffers
  private bits = new Uint8Array(0);
  private color = new Uint8Array(0);
  private alpha = new Float32Array(0);
  private prio = new Uint8Array(0);
  // numerals
  private glyphs = new Map<string, Glyph>();
  private capRatio = 0.7;
  private big: Slot[] = [];
  private small: Slot[] = [];

  constructor(root: HTMLElement, canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D, type: HTMLCanvasElement, tctx: CanvasRenderingContext2D) {
    this.root = root;
    this.canvas = canvas;
    this.ctx = ctx;
    this.type = type;
    this.tctx = tctx;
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
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    const onVisibility = () => {
      this.visible = document.visibilityState !== "hidden";
      this.wake();
    };
    const onMotion = () => {
      this.reduced = media.matches;
      this.wake();
    };
    document.addEventListener("visibilitychange", onVisibility);
    media.addEventListener("change", onMotion);
    this.cleanups.push(
      () => resize.disconnect(),
      () => seen.disconnect(),
      () => theme.disconnect(),
      () => document.removeEventListener("visibilitychange", onVisibility),
      () => media.removeEventListener("change", onMotion),
    );
    void document.fonts?.ready.then(() => {
      if (this.dead) return;
      this.glyphs.clear();
      this.measureType();
      this.resize();
    });
    this.measureType();
    this.resize();
  }

  destroy() {
    // the font may still arrive after this: nothing may start up again then
    this.dead = true;
    cancelAnimationFrame(this.frame);
    window.clearTimeout(this.timer);
    this.cleanups.forEach((fn) => fn());
  }

  set(input: LandInput) {
    const before = this.input;
    this.input = input;
    if (!before || before.seed !== input.seed) this.geoKey = "";
    // a new scene starts in its own air; a change of mood eases into the new one; a new landscape fades in
    if (!before) this.air = this.target();
    else if (before.seed !== input.seed && this.air && !this.reduced) this.air = { ...this.target(), dim: 0 };
    this.wake();
  }

  /** The words over the sky moved or changed: keep the range and the stars clear of them. */
  measure() {
    if (!this.frame) this.wake();
  }

  // ───────── lifecycle ─────────

  private target(): Air {
    const input = this.input!;
    const p = input.timer ? 1 - (input.timer.status === "paused" ? input.timer.remainingMs : Math.max(0, input.timer.endsAt - Date.now())) / Math.max(1, input.timer.durationMs) : 0;
    return air(input.mood, p, input.timer?.status === "paused");
  }

  private morphing(now: number) {
    return this.big.some((s) => now - s.t0 < 1100) || this.small.some((s) => now - s.t0 < 380);
  }

  /** What the figures should say right now. */
  private shown(): { big: string; small: string } {
    const input = this.input!;
    const t = input.timer;
    return t ? face(t.status === "paused" ? t.remainingMs : Math.max(0, t.endsAt - Date.now()), input.countdown) : input.still;
  }

  private faceChanged(): boolean {
    const { big, small } = this.shown();
    return big !== this.big.map((s) => s.ch).join("") || small !== this.small.map((s) => s.ch).join("");
  }

  /** How long until the land is worth drawing again, in ms; Infinity while nothing in it moves. */
  private interval(): number {
    if (!this.input || !this.air) return Infinity;
    if (!settled(this.air, this.target())) return 1000 / 20;
    // the mist moves a dot a second or so, the lake a little more: more frames than this would draw the same picture
    if (this.air.drift > 0.01) return 1000 / (this.shore > 0 ? 2 + 6 * this.air.drift : 1 + 2.5 * this.air.drift);
    return Infinity;
  }

  private wake() {
    cancelAnimationFrame(this.frame);
    window.clearTimeout(this.timer);
    this.frame = 0;
    if (this.dead || !this.visible || !this.onScreen || !this.L) return;
    this.draw();
    if (this.reduced) {
      // once a second, just after the second turns
      const left = this.input?.timer?.status === "running" ? (this.input.timer.endsAt - Date.now()) % 1000 : 1000;
      this.timer = window.setTimeout(() => this.wake(), (left > 0 ? left : 1000) + 30);
      return;
    }
    this.frame = requestAnimationFrame(this.tick);
  }

  private tick = (ts: number) => {
    if (!this.input) return;
    const now = performance.now();
    const every = this.interval();
    const typing = this.morphing(now) || this.faceChanged();
    if (every === Infinity && !typing) {
      this.frame = 0;
      return;
    }
    this.frame = requestAnimationFrame(this.tick);
    if (every !== Infinity && this.landscape.due(ts, every)) this.drawLand();
    if (typing && this.digits.due(ts, 1000 / 30)) this.drawType();
  };

  private resize() {
    const width = this.root.clientWidth;
    const height = this.root.clientHeight;
    if (width === 0 || height === 0) return;
    const narrow = width < 640;
    const cw = narrow ? 6 : 7;
    const ch = narrow ? 11 : 12.5;
    const cols = Math.max(24, Math.floor(width / cw));
    const rows = Math.max(16, Math.floor(height / ch));
    const n = cols * rows;
    this.L = { cols, rows, cw, ch, X: cols * 2, Y: rows * 4, dw: cw / 2, dh: ch / 4 };
    this.bits = new Uint8Array(n);
    this.color = new Uint8Array(n);
    this.alpha = new Float32Array(n);
    this.prio = new Uint8Array(n);
    const X = cols * 2;
    const Y = rows * 4;
    this.thresh = new Float32Array(X * Y);
    this.rnd = new Float32Array(X * Y);
    this.mistCell = new Float32Array(n * 2);
    for (let y = 0; y < Y; y++) {
      for (let x = 0; x < X; x++) {
        this.rnd[y * X + x] = hash2(x, y, 4);
        // a threshold with grain in it, like ink taken up by paper
        const grain = 0.8 + 0.4 * noise(x * 0.11, y * 0.09, 5);
        this.thresh[y * X + x] = dither(x, y) / grain;
      }
    }
    this.geoKey = "";
    this.paint();
  }

  /** Canvas size and glyph atlas, from the current theme. */
  private paint() {
    const L = this.L;
    if (!L) return;
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = Math.round(L.cw * this.dpr);
    const H = Math.round(L.ch * this.dpr);
    this.canvas.width = L.cols * W;
    this.canvas.height = L.rows * H;
    this.canvas.style.width = `${L.cols * L.cw}px`;
    this.canvas.style.height = `${L.rows * L.ch}px`;
    this.type.width = this.canvas.width;
    this.type.height = this.canvas.height;
    this.type.style.width = this.canvas.style.width;
    this.type.style.height = this.canvas.style.height;
    const style = getComputedStyle(this.root);
    const colors = VARS.map((v) => style.getPropertyValue(v).trim() || "#999");
    colors.push(cooled(colors[SAGE], 0.45));
    this.atlas = buildAtlas([], colors, W, H);
    // the numerals' dots: a little fuller than the landscape's, so they read from across a room
    const r = Math.max(0.8, Math.min(W * 0.19, H * 0.1));
    const size = Math.ceil(r * 2 + 2);
    this.sprites = colors.map((color) => {
      const c = document.createElement("canvas");
      c.width = size;
      c.height = size;
      const g = c.getContext("2d")!;
      g.fillStyle = color;
      g.beginPath();
      g.arc(size / 2, size / 2, r, 0, Math.PI * 2);
      g.fill();
      return c;
    });
    this.wake();
  }

  /** Where the words sit over the canvas, and the geometry of the ranges under them. */
  private geometry() {
    const L = this.L!;
    const input = this.input!;
    const { X, Y, cols, rows } = L;
    const box = this.canvas.getBoundingClientRect();
    const rects: DOMRect[] = [];
    this.root.querySelectorAll<HTMLElement>("[data-quiet]").forEach((el) => {
      if (el.offsetParent === null) return;
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) rects.push(r);
    });
    const num = this.root.querySelector<HTMLElement>("[data-numerals]");
    const nr = num && num.offsetParent !== null ? num.getBoundingClientRect() : null;
    this.numBox = nr && nr.height > 0 ? { x: nr.left - box.left, y: nr.top - box.top, h: nr.height } : null;
    const key = `${input.seed}|${X}|${Y}|${rects.map((r) => `${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.right)},${Math.round(r.bottom)}`).join(";")}`;
    if (key === this.geoKey) return;
    this.geoKey = key;

    // around the words the land dissolves into mist, the way a painter leaves paper bare
    const fall = Math.max(36, Math.min(110, box.width * 0.07));
    const soft = new Float32Array(cols * rows).fill(1);
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const px = (col + 0.5) * L.cw;
        const py = (row + 0.5) * L.ch;
        let near = Infinity;
        for (const r of rects) {
          const left = r.left - box.left - 6;
          const right = r.right - box.left + 6;
          const top = r.top - box.top - 4;
          const bottom = r.bottom - box.top + 4;
          const dx = px < left ? left - px : px > right ? px - right : 0;
          const dy = py < top ? top - py : py > bottom ? py - bottom : 0;
          // the mist spreads further sideways than down
          near = Math.min(near, Math.hypot(dx * 0.7, dy * 1.6));
        }
        soft[row * cols + col] = smooth(0, fall, near);
      }
    }
    this.soft = soft;

    // when the words leave little open sky beside them, the whole range settles below them, evenly
    let wordsRight = 0;
    let wordsBottom = 0;
    for (const r of rects) {
      wordsRight = Math.max(wordsRight, r.right - box.left);
      wordsBottom = Math.max(wordsBottom, r.bottom - box.top);
    }
    const open = 1 - wordsRight / Math.max(1, box.width);
    const below = smooth(0.48, 0.3, open) * Math.min(Y * 0.55, (wordsBottom + 14) / L.dh - Y * 0.12);
    const land = Math.max(0, below);
    const ridges = ranges(input.seed);
    this.tops = ridges.map((r) => {
      const top = new Float32Array(X);
      // the ridges' footings move down into the space left; their peaks keep most of their height
      for (let x = 0; x < X; x++) top[x] = land + (Y - land) * r.base - (r.base - ridgeTop(r, x / (X - 1))) * (Y - land * 0.55);
      return top;
    });
    // the nearest range is a still lake at the foot of the others, when there's room for one
    const shore = Math.round(land + (Y - land) * SHORE);
    this.shore = Y - shore >= 14 && this.tops.length > 2 ? shore : -1;
    if (this.shore > 0) this.tops[this.tops.length - 1] = new Float32Array(X).fill(this.shore);
    // what hides each ridge: the highest of the ridges in front of it
    this.hide = this.tops.map((_, k) => {
      const h = new Float32Array(X).fill(Y + 1);
      for (let j = k + 1; j < this.tops.length; j++) for (let x = 0; x < X; x++) h[x] = Math.min(h[x], this.tops[j][x]);
      return h;
    });
    // the brush spends the session only where its ridge can be seen
    this.order = this.tops.map((top, k) => {
      const seen = new Float32Array(X);
      for (let x = 0; x < X; x++) {
        const y = top[x];
        if (y >= this.hide[k][x] - 1 || y < 0 || y >= Y) continue;
        seen[x] = soft[(Math.floor(y) >> 2) * cols + (x >> 1)];
      }
      return paintOrder(seen, leftToRight(k));
    });
    this.lampX = this.lampSpot(input.seed);
    this.texture();
  }

  /** Where the lit window goes: on the nearest hillside, not lost behind what's in front of it. */
  private lampSpot(seed: number): number {
    const L = this.L!;
    if (this.tops.length < 2) return -1;
    const k = this.tops.length - 2;
    const top = this.tops[k];
    let x = Math.round(lampAt(seed) * (L.X - 1));
    for (let tries = 0; tries < 40 && top[x] + 6 >= this.hide[k][x]; tries++) x = (x + 7) % L.X;
    return x;
  }

  /**
   * Everything about each dot of land that doesn't change while the scene
   * stands still: which ridge it belongs to, how deep under the rim it is,
   * its ink without the mist, the brush's ragged edge there. A frame then
   * only has to apply the time and the air.
   */
  private texture() {
    const L = this.L!;
    const { X, Y } = L;
    const N = X * Y;
    this.layerOf = new Int8Array(N).fill(-1);
    this.depth = new Float32Array(N);
    this.ink = new Float32Array(N);
    this.lag = new Float32Array(N);
    this.pool = new Float32Array(N);
    const n = this.tops.length;
    for (let k = 0; k < n; k++) {
      const top = this.tops[k];
      const hide = this.hide[k];
      const wash = (WASH[k] ?? 0.08) * Y;
      if (k === n - 1 && this.shore > 0) {
        // the lake: it has no ink of its own, only what it reflects (see water())
        for (let y = this.shore; y < Y; y++) for (let x = 0; x < X; x++) {
          this.layerOf[y * X + x] = k;
          this.depth[y * X + x] = y - this.shore;
        }
        continue;
      }
      for (let x = 0; x < X; x++) {
        const y0 = top[x];
        const stop = Math.min(hide[x], Y);
        // light from the upper left: slopes that face it catch more ink
        const slope = (top[Math.min(X - 1, x + 2)] - top[Math.max(0, x - 2)]) / 4;
        const lit = Math.min(1.4, Math.max(0.35, 0.8 + slope * 0.9));
        const rim = 0.75 + 0.35 * lit * noise(x * 0.3, k, 37);
        for (let y = Math.max(0, Math.ceil(y0)); y < stop; y++) {
          const i = y * X + x;
          const d = y - y0;
          this.layerOf[i] = k;
          this.depth[i] = d;
          // a crisp rim, a short wash under it, and texture strokes down the faces
          this.ink[i] =
            d < 1.2 ? rim : 0.62 * lit * Math.exp(-d / (wash * 0.45)) + 0.28 * lit * smooth(0.6, 0.88, noise(x * 0.24, y * 0.03 + k * 7, 31)) * Math.exp(-d / wash);
          // the brush lays the rim ahead of the wash under it, with a ragged edge
          this.lag[i] = 0.07 * Math.min(1, d / (wash * 1.5)) + (noise(y * 0.18, x * 0.03, 3) - 0.5) * 0.025;
          // mist pools at the foot of every ridge, just above the one in front of it
          this.pool[i] = Math.exp(-((k === n - 1 ? Y : hide[x]) - y) / (wash * 0.8));
        }
      }
    }
  }

  // ───────── drawing ─────────

  private dot(x: number, y: number, color: number, a: number, prio: number) {
    const L = this.L!;
    if (x < 0 || y < 0 || x >= L.X || y >= L.Y || a <= 0.02) return;
    x |= 0;
    y |= 0;
    const cell = (y >> 2) * L.cols + (x >> 1);
    this.bits[cell] |= BIT[x & 1][y & 3];
    if (prio > this.prio[cell] || (prio === this.prio[cell] && a > this.alpha[cell])) {
      this.prio[cell] = prio;
      this.color[cell] = color;
      this.alpha[cell] = a;
    }
  }

  draw() {
    this.drawLand();
    this.drawType();
  }

  private drawLand() {
    const L = this.L;
    const A = this.atlas;
    const input = this.input;
    if (!L || !A || !input) return;
    const clock = performance.now();
    const dt = Math.min(0.5, (clock - this.lastDraw) / 1000);
    this.lastDraw = clock;
    const goal = this.target();
    this.air = !this.air || this.reduced ? goal : blend(this.air, goal, 1 - Math.exp(-dt * 1.6));
    // the painting is the time itself: it never eases, it is exactly where the session is
    this.air.paint = goal.paint;
    const a = this.air;
    if (!this.reduced) this.t += dt * a.drift;
    this.geometry();

    this.bits.fill(0);
    this.prio.fill(0);
    this.alpha.fill(0);
    // the light on the water swells and settles once every ten seconds; it holds still when the scene does
    const breath = this.reduced || a.drift < 0.01 ? 0.5 : 0.5 - 0.5 * Math.cos((2 * Math.PI * Date.now()) / BREATH_MS);
    this.sky(a);
    this.land(a, input.seed, breath);
    this.lamp(a);
    this.render(A);
  }

  private drawType() {
    if (!this.L || !this.input) return;
    this.tctx.setTransform(1, 0, 0, 1, 0, 0);
    this.tctx.clearRect(0, 0, this.type.width, this.type.height);
    this.numerals(this.input, performance.now());
  }

  /** Stars by night, the moon over the range, and the dusk's glow behind it. */
  private sky(a: Air) {
    const L = this.L!;
    const far = this.tops[0];
    if (!far) return;
    const { cols, rows, X } = L;
    if (a.night > 0.02) {
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const h = hash2(c, r, 71);
          if (h > 0.045) continue;
          const y = r * 4 + 2;
          const x = c * 2;
          if (y > far[x] - 6) continue;
          const b = hash2(c, r, 72);
          // each star has its own night: they come out one by one
          const out = smooth(b * 0.85, b * 0.85 + 0.15, a.night);
          const tw = this.reduced ? 1 : 0.6 + 0.4 * Math.sin(this.t * (0.6 + b * 1.4) + h * 500);
          const v = out * (0.25 + 0.65 * b) * tw * this.soft[r * cols + c] * a.dim;
          if (v < 0.05) continue;
          this.dot(x + (b > 0.5 ? 1 : 0), r * 4 + Math.floor(h * 80), b > 0.93 ? FG : FG2, v, 1);
          if (b > 0.97) this.dot(x + (b > 0.5 ? 1 : 0), r * 4 + Math.floor(h * 80) + 1, FG, v * 0.6, 1);
        }
      }
    }
    this.moonX = -1;
    if (a.moon > 0.01 && a.night > 0.2) this.moon(a);
    if (a.warm > 0.02) {
      // hatched light behind the far range: strokes on rows that crowd towards the ridge
      const drift = this.t * 1.5;
      for (let k = 1; k < 40; k++) {
        const lift = Math.round(1.2 * k ** 1.45);
        for (let x = 0; x < X; x++) {
          const y = Math.round(far[x]) - 1 - lift;
          if (y < 0) continue;
          const h = lift / (L.Y * 0.35);
          const v = a.warm * 0.85 * Math.exp(-h * 2.6);
          if (v < 0.05) continue;
          const n = noise((x + drift * (k % 2 ? 1 : -0.7)) * 0.06, k * 3.1, 19);
          if (n > v * 1.15) continue;
          const q = this.soft[(y >> 2) * cols + (x >> 1)];
          this.dot(x, y, h < 0.12 ? TERRA : SAND, (0.25 + 0.5 * v) * q * a.dim, 1);
        }
      }
    }
  }

  /** A waxing crescent, rising over the range through a long break. */
  private moon(a: Air) {
    const L = this.L!;
    const far = this.tops[0];
    // it rises where the range is lowest on the open side, so it has somewhere to climb from
    let cx = Math.round(L.X * 0.85);
    for (let x = Math.round(L.X * 0.72); x < L.X * 0.94; x++) if (far[x] > far[cx]) cx = x;
    cx -= Math.round(L.X * 0.06 * a.moon);
    this.moonX = cx;
    const horizon = far[Math.round(cx)] ?? L.Y * 0.5;
    const cy = horizon + 8 - smooth(0, 1, a.moon) * (horizon + 8 - L.Y * 0.1);
    const rx = L.cw < 7 ? 6 : 8;
    const ry = rx * (L.dw / L.dh);
    const v = smooth(0.2, 0.5, a.night) * a.dim;
    for (let y = Math.floor(cy - ry * 2); y <= cy + ry * 2; y++) {
      for (let x = Math.floor(cx - rx * 2); x <= cx + rx * 2; x++) {
        if (y >= (far[x] ?? 0) - 1) continue;
        const u = (x - cx) / rx;
        const w = (y - cy) / ry;
        const r = Math.sqrt(u * u + w * w);
        if (r <= 1) {
          const u2 = (x - cx + rx * 0.55) / rx;
          if (u2 * u2 + w * w > 1) this.dot(x, y, FG, 0.9 * v, 6);
          else if (hash2(x, y, 9) < 0.18) this.dot(x, y, FG3, 0.3 * v, 5);
        } else if (r < 1.8 && hash2(x, y, 10) < 0.12 * ((1.8 - r) / 0.8) ** 2) this.dot(x, y, FG2, 0.35 * v, 5);
      }
    }
  }

  /**
   * The ranges, farthest first. Each is a rim and a wash that fades into the
   * mist below it; the part the session hasn't reached yet is only a dotted
   * pencil line. Ridges in front hide the ones behind.
   */
  private land(a: Air, seed: number, breath: number) {
    const L = this.L!;
    const { X, Y, cols, rows } = L;
    // the session paints the ranges; the lake only ever holds what they show
    const lake = this.shore > 0;
    const n = lake ? this.tops.length - 1 : this.tops.length;
    const mistT = this.t * 0.025;
    // the ridge being painted, and where on it the brush is
    const current = a.paint > 0 && a.paint < 1 ? Math.min(n - 1, Math.floor(a.paint * n)) : -1;
    const amounts = this.tops.map((_, k) => layerPaint(a.paint, k, n));
    let tipX = -1;
    if (current >= 0) {
      let best = Infinity;
      const order = this.order[current];
      for (let x = 0; x < X; x++) {
        const gap = Math.abs(order[x] - amounts[current]);
        if (gap < best && this.tops[current][x] < this.hide[current][x] - 1) {
          best = gap;
          tipX = x;
        }
      }
    }
    // the mist moves by the cell, not by the dot
    const mist = a.mist > 0.02;
    if (mist) {
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const k = Math.max(0, this.layerOf[(r * 4 + 2) * X + c * 2]);
          this.mistCell[(r * cols + c) * 2] = smooth(0.3, 0.8, noise(c * 0.04 + mistT, r * 0.2 + k * 3, 23 + k));
          this.mistCell[(r * cols + c) * 2 + 1] = smooth(0.35, 0.75, noise(c * 0.05 + mistT, r * 0.3 + k * 5, 29));
        }
      }
    }
    const dim = a.dim;
    const night = 1 - 0.3 * a.night;
    for (let y = 0; y < Y; y++) {
      const row = (y >> 2) * cols;
      for (let x = 0; x < X; x++) {
        const i = y * X + x;
        const k = this.layerOf[i];
        if (k < 0) continue;
        const c = row + (x >> 1);
        const open = this.soft[c];
        if (open < 0.02) continue;
        const th = this.thresh[i];
        if (k === n && lake) {
          this.water(a, x, y, th, open, amounts, breath);
          continue;
        }
        const d = this.depth[i];
        const wash = (WASH[k] ?? 0.08) * Y;
        if (mist && (y & 1) === 0 && th < a.mist * (0.88 + 0.24 * breath) * this.pool[i] * this.mistCell[c * 2] * 0.3 * open) this.dot(x, y, FG3, 0.28 * dim * open, 1);
        if (d > wash * 3.5) continue;
        const amount = amounts[k];
        const done = amount >= 1 || (amount > 0 && this.order[k][x] <= amount - this.lag[i]);
        if (!done) {
          // the underdrawing: a dotted rim, a few strokes of shading under it
          if (a.sketch < 0.02) continue;
          if (d < 1 && (x + k) % 2 === 0) this.dot(x, y, FG3, 0.55 * a.sketch * dim * open, 2);
          else if (d > 1 && (y & 1) === 0 && th < 0.1 * this.ink[i]) this.dot(x, y, FG3, 0.3 * a.sketch * dim * open, 2);
          continue;
        }
        let tone = this.ink[i];
        if (mist && d >= 1.2) tone -= a.mist * 0.5 * this.mistCell[c * 2 + 1] * Math.min(1, d / wash);
        if (th >= tone * open) continue;
        let color = INK[k] ?? FG;
        const alpha = (STRENGTH[k] ?? 0.8) * dim * night * (d < 1.2 ? 1 : 0.5 + 0.5 * Math.exp(-d / (wash * 1.5)));
        const h = this.rnd[i];
        // fresh ink, just behind the brush
        if (k === current && d < wash * 1.5) {
          const behind = (amount - this.order[k][x]) * X;
          if (behind < 30 && h * 30 > behind) color = SAGE;
        }
        const warmRim = a.warm * (1 - k / n);
        if (warmRim > 0.05 && d < 2 + 5 * warmRim && h < warmRim) {
          this.dot(x, y, k === 0 ? TERRA : SAND, Math.max(alpha, 0.5 + 0.4 * warmRim), 2 + k);
          continue;
        }
        this.dot(x, y, color, alpha, 2 + k);
      }
    }
    // the brush's tip: one small light moving along the ridge it is painting
    if (current >= 0 && tipX >= 0) {
      const x = tipX;
      const y = this.tops[current][x];
      const glow = (this.reduced ? 0.85 : 0.75 + 0.25 * Math.sin(this.t * 1.7)) * a.dim;
      for (let dy = -1; dy <= 0; dy++) for (let dx = -1; dx <= 1; dx++) this.dot(x + dx, Math.round(y) + dy, SAGE, glow, 9);
      for (let i = 0; i < 24; i++) {
        const ang = hash2(i, seed, 8) * Math.PI * 2;
        const r = 2 + hash2(i, seed, 9) * 6;
        this.dot(x + Math.cos(ang) * r, y + Math.sin(ang) * r * 0.8, SAGE, 0.3 * glow * (1 - r / 9), 9);
      }
    }
  }

  /**
   * One dot of the lake. It has no ink of its own: it holds the ranges
   * upside down, broken into horizontal strokes that wander slowly sideways
   * (more so nearer the viewer), a few glints that swell and settle with the
   * ten-second breath, and whatever light the sky has: the dusk's glow, a
   * path under the moon, the lit window's long reflection.
   */
  private water(a: Air, x: number, y: number, th: number, open: number, amounts: number[], breath: number) {
    const L = this.L!;
    const { X, Y } = L;
    const d = y - this.shore;
    const far = d / Math.max(1, Y - this.shore);
    const dim = a.dim * open;
    // the shoreline: a fine broken line where land meets water
    if (d === 0) {
      if (hash2(x, y, 81) < 0.55) this.dot(x, y, FG3, 0.5 * dim, 6);
      return;
    }
    // ripples move each row sideways, slowly: barely by the shore, wider towards the viewer
    const wob = (noise(y * 0.42, this.t * 0.3, 61) - 0.5) * (1 + 8 * far);
    const sx = Math.round(x + wob);
    const sy = this.shore - 1 - d;
    // reflections break into strokes along the water, and the strokes drift
    const streak = noise(x * 0.06 + this.t * 0.08, y * 0.85, 67);
    if (sx >= 0 && sx < X && sy >= 0) {
      const j = sy * X + sx;
      const ks = this.layerOf[j];
      if (ks >= 0 && ks < amounts.length) {
        const am = amounts[ks];
        const painted = am >= 1 || (am > 0 && this.order[ks][sx] <= am - this.lag[j]);
        // the ridgelines hold their shape upside down; the washes under them only shimmer
        const rim = this.depth[j] < 1.2;
        const tone = painted ? (rim ? 1 : this.ink[j] * 0.55) : rim && (sx + ks) % 2 === 0 ? 0.6 * a.sketch : 0;
        if (streak > (rim ? 0.2 : 0.38) && th < tone * (1 - 0.5 * far)) {
          this.dot(x, y, painted ? WATER : FG3, (painted ? (rim ? 0.66 : 0.42) : 0.3) * (1 - 0.4 * far) * dim, 2);
          return;
        }
      }
    }
    if ((y & 1) === 1) return;
    // light from the sky, laid on the water as glints
    const glint = noise(x * 0.045 - this.t * 0.22, y * 0.5, 71);
    const pathOf = (cx: number, width: number) => (cx < 0 ? 0 : Math.max(0, 1 - Math.abs(x - cx) / (width + d * 0.35)));
    const moon = a.moon > 0.01 ? pathOf(this.moonX, 3) * smooth(0.2, 0.5, a.night) : 0;
    const lamp = a.lamp > 0.02 ? pathOf(this.lampX + 1, 1.5) * a.lamp : 0;
    if (moon > 0 && glint > 0.55 - 0.25 * moon) {
      this.dot(x, y, FG, (0.35 + 0.45 * moon) * dim, 7);
      return;
    }
    if (lamp > 0 && glint > 0.6 - 0.3 * lamp && d < (Y - this.shore) * 0.8) {
      this.dot(x, y, ACCENT, (0.3 + 0.4 * lamp) * dim, 7);
      return;
    }
    // the breath: a few more glints, a little brighter, then fewer
    if (glint > 0.84 - 0.07 * breath && th < 0.5) {
      const warm = a.warm > 0.2 && far < 0.55;
      this.dot(x, y, warm ? SAND : WATER, (0.16 + 0.2 * breath) * (warm ? 0.6 + 0.6 * a.warm : 1) * dim, 3);
    }
  }

  /** The light at the end: one lit window, somewhere on a near hillside. */
  private lamp(a: Air) {
    if (a.lamp < 0.02 || this.lampX < 0) return;
    const k = this.tops.length - 2;
    const x = this.lampX;
    const y = Math.round(this.tops[k][x]) + 5;
    const breathe = this.reduced ? 1 : 0.88 + 0.12 * Math.sin(this.t * 0.8);
    const v = a.lamp * breathe * a.dim;
    // the window itself: two cells wide, a little taller than it is wide
    for (let dy = 0; dy <= 3; dy++) for (let dx = 0; dx <= 3; dx++) this.dot(x + dx, y + dy, ACCENT, 0.95 * v, 14);
    // its glow, thinning out across the hillside, and a little light spilling down the slope
    for (let dy = -9; dy <= 14; dy++) {
      for (let dx = -16; dx <= 19; dx++) {
        const r = Math.hypot((dx - 1.5) / 1.6, (dy - 1.5) * (dy > 0 ? 0.8 : 1));
        if (r < 2.8 || r > 11) continue;
        if (hash2(x + dx, y + dy, 13) < 0.42 * (1 - r / 11) ** 1.4 * v) this.dot(x + dx, y + dy, ACCENT, 0.5 * v, 13);
      }
    }
  }

  private render(atlas: Atlas) {
    const L = this.L!;
    const ctx = this.ctx;
    const { W, H, perRow, rowsPerColor } = atlas;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    for (let r = 0; r < L.rows; r++) {
      for (let c = 0; c < L.cols; c++) {
        const i = r * L.cols + c;
        const g = this.bits[i];
        if (g === 0) continue;
        const a = Math.min(1, this.alpha[i]);
        if (a < 0.02) continue;
        ctx.globalAlpha = a;
        ctx.drawImage(atlas.canvas, (g % perRow) * W, (this.color[i] * rowsPerColor + Math.floor(g / perRow)) * H, W, H, c * W, r * H, W, H);
      }
    }
    ctx.globalAlpha = 1;
  }

  // ───────── numerals ─────────

  /** How tall the type's figures are for its size, measured once the font is in. */
  private measureType() {
    const c = document.createElement("canvas").getContext("2d");
    if (!c) return;
    c.font = `300 100px ${FONT}`;
    const m = c.measureText("0");
    if (m.actualBoundingBoxAscent > 20) this.capRatio = m.actualBoundingBoxAscent / 100;
  }

  /** A figure as dots at the canvas's dot pitch, `cap` CSS pixels tall. */
  private glyph(ch: string, cap: number, weight: number): Glyph {
    const L = this.L!;
    const key = `${ch}|${cap.toFixed(1)}|${weight}|${L.dw}`;
    const hit = this.glyphs.get(key);
    if (hit) return hit;
    const size = cap / this.capRatio;
    const c = document.createElement("canvas");
    const g = c.getContext("2d", { willReadFrequently: true })!;
    g.font = `${weight} ${size}px ${FONT}`;
    const adv = g.measureText("0").width;
    const S = 3;
    c.width = Math.ceil(adv * S) + 2;
    c.height = Math.ceil(cap * S) + 2;
    g.scale(S, S);
    g.font = `${weight} ${size}px ${FONT}`;
    g.fillStyle = "#fff";
    g.textBaseline = "alphabetic";
    // the font's zero is slashed, which in dots reads as Ø: a clock wants a plain oval
    g.fillText(ch === "0" ? "O" : ch, 0, cap);
    const data = g.getImageData(0, 0, c.width, c.height).data;
    const w = Math.max(1, Math.round(adv / L.dw));
    const h = Math.max(1, Math.round(cap / L.dh));
    const on = new Uint8Array(w * h);
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) {
        // coverage over the dot's own footprint
        let sum = 0;
        let count = 0;
        for (let sy = 0; sy < 3; sy++) {
          for (let sx = 0; sx < 3; sx++) {
            const px = Math.floor(((i + (sx + 0.5) / 3) * L.dw) * S);
            const py = Math.floor(((j + (sy + 0.5) / 3) * L.dh) * S);
            sum += data[(py * c.width + px) * 4 + 3] ?? 0;
            count++;
          }
        }
        on[j * w + i] = sum / count > 0.36 * 255 ? 1 : 0;
      }
    }
    const glyph = { w, h, on };
    this.glyphs.set(key, glyph);
    return glyph;
  }

  private turn(slots: Slot[], text: string, now: number, instant: boolean) {
    const chars = [...text];
    while (slots.length < chars.length) slots.push({ ch: "", prev: "", t0: -1e9 });
    for (let i = 0; i < slots.length; i++) {
      const ch = chars[i] ?? "";
      if (slots[i].ch === ch) continue;
      slots[i] = { ch, prev: instant ? ch : slots[i].ch, t0: instant ? -1e9 : now };
    }
    if (slots.length > chars.length && slots.slice(chars.length).every((s) => s.ch === "" && now - s.t0 > 1200)) slots.length = chars.length;
  }

  private numerals(input: LandInput, now: number) {
    const L = this.L!;
    const box = this.numBox;
    const shown = this.shown();
    const instant = this.reduced || this.big.length === 0;
    this.turn(this.big, shown.big, now, instant);
    this.turn(this.small, shown.small, now, instant);
    if (!box || this.sprites.length === 0) return;
    const ctx = this.tctx;
    const sprite = this.sprites[TONES[input.tone]];
    const half = sprite.width / 2;
    const dpr = this.dpr;
    const draw = (slots: Slot[], x0: number, y0: number, cap: number, weight: number, dur: number, strength: number) => {
      let x = x0;
      const adv = this.glyph("0", cap, weight).w;
      slots.forEach((slot, i) => {
        const g = slot.ch ? this.glyph(slot.ch, cap, weight) : null;
        const p = slot.prev && slot.prev !== slot.ch ? this.glyph(slot.prev, cap, weight) : null;
        const k = Math.min(1, (now - slot.t0) / dur);
        const w = Math.max(g?.w ?? 0, p?.w ?? 0);
        const h = Math.max(g?.h ?? 0, p?.h ?? 0);
        for (let j = 0; j < h; j++) {
          for (let ii = 0; ii < w; ii++) {
            const inNew = g !== null && ii < g.w && j < g.h && g.on[j * g.w + ii] === 1;
            const inOld = k < 1 && p !== null && ii < p.w && j < p.h && p.on[j * p.w + ii] === 1;
            if (!inNew && !inOld) continue;
            let alpha = 1;
            let fall = 0;
            if (k < 1 && inNew !== inOld) {
              // each dot turns at its own moment: the new figure settles in as the old one sinks away
              const h0 = hash2(ii + i * 31, j, 77) * 0.6;
              const e = smooth(h0, h0 + 0.4, k);
              alpha = inNew ? e : 1 - e;
              fall = inNew ? -(1 - e) * 1.5 : e * 1.2;
            }
            if (alpha < 0.03) continue;
            const cx = (x + (ii + 0.5) * L.dw) * dpr;
            const cy = (y0 + (j + 0.5 + fall) * L.dh) * dpr;
            ctx.globalAlpha = alpha * strength;
            ctx.drawImage(sprite, cx - half, cy - half);
          }
        }
        x += adv * L.dw;
      });
      return x;
    };
    const cap = Math.max(L.dh * 7, box.h);
    const strength = input.timer?.status === "paused" ? 0.7 : 1;
    const end = draw(this.big, box.x, box.y, cap, 300, 1000, strength);
    if (this.small.length) draw(this.small, end + L.dw * 5, box.y, Math.max(L.dh * 10, cap * 0.36), 400, 360, strength * 0.72);
    ctx.globalAlpha = 1;
  }
}

const FONT = '"Geist Mono Variable", ui-monospace, "SF Mono", Menlo, monospace';
