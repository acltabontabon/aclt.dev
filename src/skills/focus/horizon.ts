import { FramePacer } from "@/frame";
import { clamp, hash2, smooth } from "../greet/art/engine";
import type { TimerState } from "./engine";
import { blend, lampAt, light, ranges, ridgeTop, settled, sunPath, type Light, type Mood } from "./scene";

/**
 * The view a session looks out on: layered mountains going back into haze,
 * a still lake that holds them upside down, and a sun that crosses the sky
 * over the session along a path you can see. What's left of the path is
 * what's left of the time; at the end the sun sets behind the ridge. Rests
 * happen in the same place: a short one in the afterglow, a long one at
 * night, under stars and a climbing moon.
 *
 * Everything is drawn in the theme's own colours, as solid shapes and soft
 * gradients, so it reads at a glance. What makes it calm is chosen, not
 * decorated (see Science in View.tsx): a far view over water, ridgelines as
 * rough as the natural fractals people find most restful, slow movement that
 * holds the eye without asking for it, and light on the water that swells
 * and settles once every ten seconds, the pace of slow, resonant breathing.
 *
 * It draws only while something moves (about twelve frames a second while a
 * session runs, fewer otherwise), nothing while paused, and only on screen in
 * a visible tab. Under reduced motion it draws a still, then again when the
 * time has moved the sun.
 */

export interface LandInput {
  seed: number;
  mood: Mood;
  /** The phase running or paused, if any: the picture reads its progress from it, every frame. */
  timer: Pick<TimerState, "status" | "endsAt" | "remainingMs" | "durationMs"> | null;
}

type RGB = [number, number, number];

const VARS = { bg: "--bg", fg: "--fg", sage: "--sage", sand: "--sand", accent: "--accent", terra: "--terra", plum: "--plum" } as const;
type Palette = Record<keyof typeof VARS, RGB>;

/** Mountain layers, far to near. */
const LAYERS = 4;
/** One breath of the light on the water: six a minute, the pace of slow, resonant breathing. */
const BREATH_MS = 10_000;
/** Horizontal resolution of a ridgeline, in CSS pixels. */
const STEP = 3;

const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const rgba = (c: RGB, alpha = 1) => `rgba(${Math.round(c[0])}, ${Math.round(c[1])}, ${Math.round(c[2])}, ${alpha})`;
const luma = (c: RGB) => (c[0] * 0.299 + c[1] * 0.587 + c[2] * 0.114) / 255;

function parseColor(color: string): RGB | null {
  const hex = color.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (hex) {
    const h = hex[1].length === 3 ? [...hex[1]].map((c) => c + c).join("") : hex[1];
    return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as RGB;
  }
  const rgb = color.match(/^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/i);
  return rgb ? [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])] : null;
}

interface Geometry {
  W: number;
  H: number;
  /** The lake's surface. */
  shore: number;
  /** Each layer's ridgeline, one y per STEP pixels, far to near. */
  ridges: Float32Array[];
  /** The sky the sun crosses. */
  sky: { left: number; right: number; top: number; startY: number; endY: number };
  stars: { x: number; y: number; size: number; phase: number }[];
  /** Glints on the water: where each sits, and how long it is. */
  glints: { x: number; y: number; len: number; phase: number }[];
  lamp: { x: number; y: number };
}

export class Horizon {
  private root: HTMLElement;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  /** What the sky and the mountains look like this frame, for the lake to hold. */
  private mirror = document.createElement("canvas");
  private input: LandInput | null = null;
  private geo: Geometry | null = null;
  private geoKey = "";
  private palette: Palette | null = null;
  private dark = true;
  private dpr = 1;
  private reduced: boolean;
  private visible = true;
  private onScreen = true;
  private dead = false;
  private frame = 0;
  private timer = 0;
  private pacer = new FramePacer();
  private lastDraw = performance.now();
  /** Scene time in seconds: it only advances while something drifts, so a paused picture stays exactly as it was. */
  private t = 0;
  private light: Light | null = null;
  private cleanups: (() => void)[] = [];

  constructor(root: HTMLElement, canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D) {
    this.root = root;
    this.canvas = canvas;
    this.ctx = ctx;
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    this.reduced = media.matches;
    const resize = new ResizeObserver(() => this.resize());
    resize.observe(root);
    const seen = new IntersectionObserver(([entry]) => {
      this.onScreen = entry.isIntersecting;
      this.wake();
    });
    seen.observe(root);
    const theme = new MutationObserver(() => this.colors());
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
    this.colors();
    this.resize();
  }

  destroy() {
    this.dead = true;
    cancelAnimationFrame(this.frame);
    window.clearTimeout(this.timer);
    this.cleanups.forEach((fn) => fn());
  }

  set(input: LandInput) {
    const before = this.input;
    this.input = input;
    if (!before || before.seed !== input.seed) this.geoKey = "";
    if (!before || this.reduced) this.light = this.target();
    this.wake();
  }

  /** The words over the sky may have moved: the view looks again. */
  measure() {
    if (!this.frame) this.wake();
  }

  // ───────── lifecycle ─────────

  private progress(): number {
    const t = this.input?.timer;
    if (!t) return 0;
    const left = t.status === "paused" ? t.remainingMs : Math.max(0, t.endsAt - Date.now());
    return 1 - left / Math.max(1, t.durationMs);
  }

  private target(): Light {
    const input = this.input!;
    return light(input.mood, this.progress(), input.timer?.status === "paused");
  }

  /** How long until the view is worth drawing again, in ms; Infinity while nothing in it moves. */
  private interval(): number {
    if (!this.input || !this.light) return Infinity;
    if (!settled(this.light, this.target())) return 1000 / 30;
    if (this.light.drift > 0.01) return 1000 / (4 + 8 * this.light.drift);
    return Infinity;
  }

  private wake() {
    cancelAnimationFrame(this.frame);
    window.clearTimeout(this.timer);
    this.frame = 0;
    if (this.dead || !this.visible || !this.onScreen || !this.geoReady()) return;
    this.draw();
    if (this.reduced) {
      // a still, again whenever the sun has moved a little
      if (this.input?.timer?.status === "running") this.timer = window.setTimeout(() => this.wake(), 15_000);
      return;
    }
    this.frame = requestAnimationFrame(this.tick);
  }

  private tick = (ts: number) => {
    if (!this.input) return;
    const every = this.interval();
    if (every === Infinity) {
      this.frame = 0;
      return;
    }
    this.frame = requestAnimationFrame(this.tick);
    if (this.pacer.due(ts, every)) this.draw();
  };

  private resize() {
    const width = this.root.clientWidth;
    const height = this.root.clientHeight;
    if (width === 0 || height === 0) return;
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(width * this.dpr);
    this.canvas.height = Math.round(height * this.dpr);
    this.canvas.style.width = `${width}px`;
    this.canvas.style.height = `${height}px`;
    this.mirror.width = this.canvas.width;
    this.mirror.height = this.canvas.height;
    this.geoKey = "";
    this.wake();
  }

  private colors() {
    const style = getComputedStyle(this.root);
    const out = {} as Palette;
    for (const [name, v] of Object.entries(VARS) as [keyof Palette, string][]) out[name] = parseColor(style.getPropertyValue(v).trim()) ?? [128, 128, 128];
    this.palette = out;
    this.dark = luma(out.bg) < 0.5;
    this.wake();
  }

  private geoReady(): boolean {
    if (!this.input || this.canvas.width === 0) return false;
    this.geometry();
    return this.geo !== null;
  }

  /** The words over the sky, and the mountains, lake and sky laid out around them. */
  private geometry() {
    const input = this.input!;
    const W = this.canvas.width / this.dpr;
    const H = this.canvas.height / this.dpr;
    const box = this.canvas.getBoundingClientRect();
    let wordsRight = 0;
    let wordsBottom = 0;
    this.root.querySelectorAll<HTMLElement>("[data-quiet]").forEach((el) => {
      if (el.offsetParent === null) return;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) return;
      wordsRight = Math.max(wordsRight, r.right - box.left);
      wordsBottom = Math.max(wordsBottom, r.bottom - box.top);
    });
    const key = `${input.seed}|${Math.round(W)}|${Math.round(H)}|${Math.round(wordsRight / 8)}|${Math.round(wordsBottom / 8)}`;
    if (key === this.geoKey && this.geo) return;
    this.geoKey = key;

    // beside the words when there's room (the high ground leans away from them), under them when there isn't
    const beside = W - wordsRight > W * 0.4;
    // under the words: the sun's sky starts below them, then the mountains, then the lake
    const skyTop = beside ? H * 0.12 : wordsBottom + H * 0.05;
    const crest = beside ? H * 0.3 : skyTop + H * 0.13;
    const shore = Math.round(Math.min(H * 0.92, Math.max(H * (beside ? 0.76 : 0.8), crest + H * 0.18)));
    const rs = ranges(input.seed).slice(0, LAYERS);
    const n = Math.ceil(W / STEP) + 1;
    const ridges = rs.map((r) => {
      const ys = new Float32Array(n);
      // ridgeTop runs from about 0.08 (the far peaks) to 0.8 (the near foothills): fit that between the crest and the shore
      for (let i = 0; i < n; i++) ys[i] = crest + ((ridgeTop(r, (i * STEP) / W) - 0.08) / 0.74) * (shore - crest);
      return ys;
    });
    // beside the words, the land on their side settles lower, keeping its shape, and rises again past them
    if (beside) {
      const under = Math.min(wordsBottom + 18, shore - H * 0.08);
      const edge = wordsRight + 24;
      const fall = W * 0.22;
      for (const ys of ridges) {
        for (let i = 0; i < n; i++) {
          const x = i * STEP;
          const w = x <= edge ? 1 : 1 - smooth(0, fall, x - edge);
          if (w <= 0) continue;
          // squeeze the profile between `under` and the shore instead of cutting it off
          const low = under + ((ys[i] - crest) / Math.max(1, shore - crest)) * (shore - under);
          ys[i] = Math.max(ys[i], ys[i] + (low - ys[i]) * w);
        }
      }
    }
    const at = (ys: Float32Array, x: number) => ys[Math.max(0, Math.min(n - 1, Math.round(x / STEP)))];
    const left = beside ? wordsRight + W * 0.05 : W * 0.08;
    const right = W * 0.95;
    const sky = {
      left,
      right,
      top: skyTop,
      // the path starts and ends just behind the far ridge, so the sun rises from it and sets into it
      startY: at(ridges[0], left) + 10,
      endY: at(ridges[0], right) + 10,
    };
    const stars: Geometry["stars"] = [];
    for (let i = 0; i < 90; i++) {
      const x = hash2(i, input.seed, 51) * W;
      const y = hash2(i, input.seed, 52) * (H * 0.62);
      if (y > at(ridges[0], x) - 8) continue;
      stars.push({ x, y, size: 0.6 + 1.1 * hash2(i, input.seed, 53) ** 3, phase: hash2(i, input.seed, 54) * Math.PI * 2 });
    }
    const glints: Geometry["glints"] = [];
    for (let i = 0; i < 46; i++) {
      const y = shore + 4 + (H - shore - 6) * hash2(i, input.seed, 61) ** 1.3;
      glints.push({ x: hash2(i, input.seed, 62) * W, y, len: 6 + 26 * hash2(i, input.seed, 63) * (0.5 + (y - shore) / (H - shore)), phase: hash2(i, input.seed, 64) * Math.PI * 2 });
    }
    // the window: on the nearest hillside, on the side the range leans, a little under its crest
    const near = ridges[LAYERS - 1];
    let lx = lampAt(input.seed) * W;
    if (beside && lx < wordsRight + 30) lx = wordsRight + 30 + (W - wordsRight) * 0.3;
    const ly = Math.min(shore - 8, at(near, lx) + Math.max(8, (shore - at(near, lx)) * 0.35));
    this.geo = { W, H, shore, ridges, sky, stars, glints, lamp: { x: lx, y: ly } };
  }

  // ───────── drawing ─────────

  private draw() {
    const geo = this.geo;
    const P = this.palette;
    if (!geo || !P || !this.input) return;
    const clock = performance.now();
    const dt = Math.min(0.5, (clock - this.lastDraw) / 1000);
    this.lastDraw = clock;
    const goal = this.target();
    const l = (this.light = !this.light || this.reduced ? goal : blend(this.light, goal, 1 - Math.exp(-dt * 1.4)));
    // the sun is exactly where the time is: it never eases
    if (goal.sun >= 0) l.sun = goal.sun;
    if (!this.reduced) this.t += dt * l.drift;
    const breath = this.reduced || l.drift < 0.01 ? 0.5 : 0.5 - 0.5 * Math.cos((2 * Math.PI * Date.now()) / BREATH_MS);

    const { W, H, shore } = geo;
    const ctx = this.ctx;
    const dark = this.dark;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    // ── the light of the moment ──
    let horizon = mix(P.bg, P.sage, dark ? 0.16 : 0.13);
    horizon = mix(horizon, mix(P.bg, P.sand, dark ? 0.3 : 0.26), l.dawn);
    horizon = mix(horizon, mix(P.bg, P.terra, dark ? 0.38 : 0.28), l.dusk);
    horizon = mix(horizon, mix(P.bg, P.plum, dark ? 0.16 : 0.1), l.night * (1 - 0.5 * l.dusk));
    // paused, everything recedes a little towards the page
    horizon = mix(P.bg, horizon, 0.45 + 0.55 * l.dim);
    const zenith = mix(P.bg, horizon, dark ? 0.1 : 0.22);

    // ── sky ──
    const sky = ctx.createLinearGradient(0, 0, 0, shore);
    sky.addColorStop(0, rgba(zenith));
    sky.addColorStop(1, rgba(horizon));
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, shore);

    // afterglow, low over the place the sun went down
    if (l.dusk > 0.02) {
      const sx = geo.sky.right;
      const g = ctx.createRadialGradient(sx, shore, 0, sx, shore, W * 0.7);
      g.addColorStop(0, rgba(mix(P.terra, P.sand, 0.35), 0.32 * l.dusk * l.dim));
      g.addColorStop(1, rgba(P.terra, 0));
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, shore);
    }

    // stars, each coming out on its own
    if (l.night > 0.02) {
      ctx.fillStyle = rgba(mix(P.fg, horizon, 0.2));
      for (const s of geo.stars) {
        const out = smooth(s.phase / 7, s.phase / 7 + 0.25, l.night);
        const tw = this.reduced ? 1 : 0.65 + 0.35 * Math.sin(this.t * 0.7 + s.phase);
        const a = out * tw * l.dim * 0.85;
        if (a < 0.04) continue;
        ctx.globalAlpha = a;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    // ── the sun, and the path still ahead of it ──
    if (l.sun >= 0 && l.day > 0.02) {
      const pathColor = rgba(mix(horizon, P.fg, 0.55));
      const steps = Math.max(24, Math.round((geo.sky.right - geo.sky.left) / 13));
      ctx.fillStyle = pathColor;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const p = sunPath(t, geo.sky);
        // the path ahead is the time left: it reads clearly; what's behind is only a trace
        ctx.globalAlpha = (t >= l.sun ? 0.42 : 0.1) * l.day * l.dim;
        ctx.beginPath();
        ctx.arc(p.x, p.y, t >= l.sun ? 1.3 : 1, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      const sun = sunPath(l.sun, geo.sky);
      const R = clamp(W * 0.018, 9, 20);
      const core = this.sunColor(P, l);
      const glow = ctx.createRadialGradient(sun.x, sun.y, R * 0.6, sun.x, sun.y, R * (5 + 1.2 * breath));
      glow.addColorStop(0, rgba(core, 0.32 * l.day * l.dim));
      glow.addColorStop(1, rgba(core, 0));
      ctx.fillStyle = glow;
      ctx.fillRect(sun.x - R * 7, sun.y - R * 7, R * 14, R * 14);
      ctx.fillStyle = rgba(core, l.dim);
      ctx.globalAlpha = Math.min(1, 0.4 + l.day);
      ctx.beginPath();
      ctx.arc(sun.x, sun.y, R, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    // ── the moon, climbing through a long rest ──
    if (l.moon > 0.01 && l.night > 0.2) {
      const m = smooth(0, 1, l.moon);
      const mx = geo.sky.right - (geo.sky.right - geo.sky.left) * 0.35 * m;
      const my = geo.sky.endY - (geo.sky.endY - geo.sky.top) * 0.85 * m;
      const R = clamp(W * 0.014, 7, 15);
      const a = smooth(0.2, 0.55, l.night) * l.dim;
      const glow = ctx.createRadialGradient(mx, my, R, mx, my, R * 6);
      glow.addColorStop(0, rgba(P.fg, 0.14 * a));
      glow.addColorStop(1, rgba(P.fg, 0));
      ctx.fillStyle = glow;
      ctx.fillRect(mx - R * 6, my - R * 6, R * 12, R * 12);
      ctx.fillStyle = rgba(dark ? mix(P.fg, P.sand, 0.15) : mix(P.bg, P.fg, 0.3), a);
      ctx.beginPath();
      ctx.arc(mx, my, R, 0, Math.PI * 2);
      ctx.fill();
      // the shadow that makes it a crescent: the sky's own colour at that height
      ctx.fillStyle = rgba(mix(zenith, horizon, my / shore));
      ctx.beginPath();
      ctx.arc(mx - R * 0.45, my - R * 0.15, R * 0.92, 0, Math.PI * 2);
      ctx.fill();
    }

    // ── the mountains, far to near, with mist settling between them ──
    const near = dark ? mix(P.bg, P.fg, 0.04) : mix(P.bg, P.fg, 0.32);
    const far = mix(horizon, P.fg, dark ? 0.12 : 0.07);
    for (let k = 0; k < LAYERS; k++) {
      const ys = geo.ridges[k];
      const depth = k / (LAYERS - 1);
      let color = mix(far, near, 0.2 + 0.8 * depth);
      color = mix(color, P.bg, l.night * (dark ? 0.35 : 0.15));
      color = mix(P.bg, color, 0.55 + 0.45 * l.dim);
      let top = Infinity;
      for (const y of ys) top = Math.min(top, y);
      // each range fades into the haze at its foot, so the one behind it shows through the valleys
      const fill = ctx.createLinearGradient(0, top, 0, shore);
      fill.addColorStop(0, rgba(color));
      fill.addColorStop(1, rgba(mix(color, horizon, 0.35 * (1 - depth))));
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.moveTo(0, shore);
      for (let i = 0; i < ys.length; i++) ctx.lineTo(i * STEP, ys[i]);
      ctx.lineTo(W, shore);
      ctx.closePath();
      ctx.fill();
      if (k < LAYERS - 1) this.mist(ctx, geo, k, horizon, l);
    }

    // the lit window on the near hillside
    if (l.lamp > 0.02) {
      const { x, y } = geo.lamp;
      const v = l.lamp * l.dim * (this.reduced ? 1 : 0.88 + 0.12 * Math.sin(this.t * 0.8));
      const glow = ctx.createRadialGradient(x, y, 1, x, y, 26);
      glow.addColorStop(0, rgba(P.accent, 0.35 * v));
      glow.addColorStop(1, rgba(P.accent, 0));
      ctx.fillStyle = glow;
      ctx.fillRect(x - 26, y - 26, 52, 52);
      ctx.fillStyle = rgba(P.accent, v);
      ctx.fillRect(Math.round(x - 2), Math.round(y - 3), 4, 5);
    }

    // ── the lake: everything above it, upside down, moving a little ──
    const m = this.mirror.getContext("2d");
    if (m) {
      m.setTransform(1, 0, 0, 1, 0, 0);
      m.clearRect(0, 0, this.mirror.width, this.mirror.height);
      m.drawImage(this.canvas, 0, 0);
      ctx.fillStyle = rgba(P.bg);
      ctx.fillRect(0, shore, W, H - shore);
      const d = this.dpr;
      const strip = 2;
      for (let y = shore; y < H; y += strip) {
        const depth = (y - shore) / Math.max(1, H - shore);
        const src = 2 * shore - y - strip;
        if (src < 0) break;
        // ripples: rows sway sideways, barely by the shore, wider towards the viewer
        const sway = this.reduced ? 0 : Math.sin(y * 0.11 + this.t * 1.1) * (0.4 + 5 * depth) + Math.sin(y * 0.031 - this.t * 0.6) * 2 * depth;
        ctx.drawImage(this.mirror, 0, src * d, W * d, strip * d, sway, y, W, strip);
      }
      // the water darkens the reflection, more so in the foreground
      const water = ctx.createLinearGradient(0, shore, 0, H);
      water.addColorStop(0, rgba(mix(P.bg, horizon, 0.3), dark ? 0.35 : 0.3));
      water.addColorStop(1, rgba(P.bg, dark ? 0.72 : 0.55));
      ctx.fillStyle = water;
      ctx.fillRect(0, shore, W, H - shore);
    }

    // the shoreline, and light lying on the water
    ctx.fillStyle = rgba(mix(horizon, P.fg, 0.3), 0.5 * l.dim);
    ctx.fillRect(0, shore, W, 1);
    const shine = mix(horizon, P.fg, 0.6);
    for (const g of geo.glints) {
      const drift = this.reduced ? 0 : Math.sin(this.t * 0.25 + g.phase) * 14;
      // the breath: they swell and settle together, each a little out of step
      const a = (0.12 + 0.22 * breath) * (0.6 + 0.4 * Math.sin(this.t * 0.5 + g.phase)) * l.dim;
      ctx.fillStyle = rgba(shine, Math.max(0, a));
      ctx.fillRect(g.x + drift, g.y, g.len, 1);
    }
    // a path of light under the sun, and under the moon
    const path = (x: number, color: RGB, strength: number) => {
      for (let y = shore + 3; y < H; y += 4) {
        const depth = (y - shore) / Math.max(1, H - shore);
        const spread = 6 + 34 * depth;
        const wob = this.reduced ? 0 : Math.sin(y * 0.4 + this.t * 2) * spread * 0.3;
        const len = spread * (0.5 + 0.5 * Math.abs(Math.sin(y * 1.7 + this.t)));
        ctx.fillStyle = rgba(color, strength * (1 - 0.6 * depth) * (0.75 + 0.25 * breath));
        ctx.fillRect(x - len / 2 + wob, y, len, 1.2);
      }
    };
    if (l.sun >= 0 && l.day > 0.02) {
      const sun = sunPath(l.sun, geo.sky);
      path(sun.x, this.sunColor(P, l), (dark ? 0.5 : 0.7) * l.day * l.dim);
    }
    if (l.moon > 0.01 && l.night > 0.2) {
      const mx = geo.sky.right - (geo.sky.right - geo.sky.left) * 0.35 * smooth(0, 1, l.moon);
      path(mx, P.fg, 0.35 * smooth(0.2, 0.55, l.night) * l.dim);
    }
    if (l.lamp > 0.02) path(geo.lamp.x, P.accent, 0.4 * l.lamp * l.dim);
  }

  /**
   * The sun's colour: pale and warm, going gold as it nears the ridge. On a
   * dark theme that is a light disc; on a light one the theme's inks are
   * dark, so it is made from the page's own colour warmed towards brass.
   */
  private sunColor(P: Palette, l: Light): RGB {
    const day = this.dark ? mix(P.sand, P.fg, 0.45) : mix(P.bg, mix(P.sand, P.accent, 0.5), 0.55);
    const gold = this.dark ? mix(P.accent, P.terra, 0.3) : mix(P.bg, mix(P.accent, P.terra, 0.4), 0.7);
    return mix(day, gold, l.dusk);
  }

  /** A bank of mist lying along the foot of a range, drifting slowly. */
  private mist(ctx: CanvasRenderingContext2D, geo: Geometry, k: number, horizon: RGB, l: Light) {
    const ys = geo.ridges[k + 1];
    let foot = 0;
    for (const y of ys) foot = Math.max(foot, y);
    const y = Math.min(geo.shore, foot) - (geo.shore - foot) * 0.2 - 6;
    const span = geo.W * 0.5;
    ctx.save();
    ctx.globalAlpha = (0.22 - 0.05 * k) * l.dim;
    for (let i = 0; i < 4; i++) {
      // each bank drifts at its own pace, wrapping round
      const x = ((hash2(i, k, 71) * geo.W + this.t * (5 + 3 * k)) % (geo.W + span)) - span / 2;
      const g = ctx.createRadialGradient(x, y, 0, x, y, span / 2);
      g.addColorStop(0, rgba(horizon, 0.9));
      g.addColorStop(1, rgba(horizon, 0));
      ctx.fillStyle = g;
      ctx.setTransform(this.dpr, 0, 0, this.dpr * 0.14, 0, y * this.dpr * (1 - 0.14));
      ctx.fillRect(x - span / 2, y - span / 2, span, span);
    }
    ctx.restore();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }
}
