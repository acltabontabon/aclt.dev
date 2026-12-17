import { hash2 } from "@/skills/greet/art/engine";
import { EYES, GLINTS, PORTRAIT_COLS, PORTRAIT_ROWS } from "../art/portrait";
import { prefersReducedMotion } from "../art/motion";
import mapUrl from "./portrait.webp?url";
import { arrival, density, develop, gridFor, kindOfAlpha, lensWeight, level, LEVELS, HAIR, placement, radius, type Grid, type Kind, type Placement } from "./portrait-core";

/**
 * The self-portrait: the profile photo as a small halftone engraving, on one
 * canvas.
 *
 * The photo's tone map (portrait.webp, made by scripts/portrait.mjs) is laid
 * over a lattice of round dots, every other row shifted half a step; each dot
 * is as large as the photo is bright where it sits, so tone is the size of the
 * dot and nothing is noise. It comes up like a print in a tray, eyes first.
 * The pointer is a lantern: whatever it is over is a little brighter. Frames
 * are drawn only while something is changing, so a still page costs nothing.
 */

export interface PortraitMap {
  w: number;
  h: number;
  /** Tone 0–255 per pixel. */
  tone: Uint8Array;
  /** What each pixel is: wall, hair or face. */
  kind: Uint8Array;
}

export async function loadMap(): Promise<PortraitMap> {
  const img = new Image();
  img.decoding = "async";
  img.src = mapUrl;
  await img.decode();
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0);
  const { data } = ctx.getImageData(0, 0, w, h);
  const tone = new Uint8Array(w * h);
  const kind = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    tone[i] = data[i * 4];
    kind[i] = kindOfAlpha(data[i * 4 + 3]);
  }
  return { w, h, tone, kind };
}

const VARS = ["--fg-2", "--fg-3", "--accent"] as const;
/** Dot sprites come in these inks. */
const INK_SKIN = 0;
const INK_HAIR = 1;
const INK_GLINT = 2;

const DEVELOP_MS = 2400;

export interface EngravingOptions {
  /** How much closer than the whole photo the print is cut (a tighter crop on a small screen). */
  zoom?: number;
}

export class Engraving {
  private ctx: CanvasRenderingContext2D;
  private root: HTMLElement;
  private canvas: HTMLCanvasElement;
  private map: PortraitMap;

  private grid!: Grid;
  private place!: Placement;
  private sprites!: HTMLCanvasElement;
  private spriteSize = 0;
  private light = false;
  private dpr = 1;
  private dotD!: Float32Array;
  private dotHair!: Uint8Array;
  private dotAt!: Float32Array;
  private glintDot!: Uint8Array;

  private progress = 1;
  private startAt = 0;
  private bias = 0;
  private biasNow = 0;
  private pointer = { x: -1e5, y: -1e5, on: false };
  private lens = 0;
  private needDraw = true;
  private raf = 0;
  private last = 0;
  private inView = true;
  private dead = false;
  private observers: (() => void)[] = [];
  private reduced = prefersReducedMotion();

  constructor(root: HTMLElement, canvas: HTMLCanvasElement, map: PortraitMap) {
    this.root = root;
    this.canvas = canvas;
    this.map = map;
    this.ctx = canvas.getContext("2d")!;
    this.progress = this.reduced ? 1 : 0;
    this.startAt = performance.now();
    this.layout();
    this.draw();
    this.needDraw = false;
    this.listen();
    this.schedule();
  }

  setBias(bias: number) {
    this.bias = bias;
    if (this.reduced) this.biasNow = bias;
    this.needDraw = true;
    this.schedule();
  }

  destroy() {
    this.dead = true;
    cancelAnimationFrame(this.raf);
    this.observers.forEach((off) => off());
    this.observers = [];
  }

  // ───────── layout ─────────

  /** Sizes the canvas to its box and sizes every dot for it. Runs on resize and on a theme change. */
  private layout() {
    const cssW = this.root.clientWidth;
    const cssH = this.root.clientHeight;
    if (cssW < 8 || cssH < 8) return;
    this.dpr = Math.min(window.devicePixelRatio || 1, 3);
    this.light = document.documentElement.dataset.theme === "paper";
    const grid = gridFor(cssW, cssH, this.dpr);
    this.grid = grid;
    this.canvas.width = grid.width;
    this.canvas.height = grid.height;
    const zoom = parseFloat(getComputedStyle(this.root).getPropertyValue("--zoom")) || 1;
    this.place = placement(grid, this.map.w, this.map.h, zoom);
    const style = getComputedStyle(document.documentElement);
    const [skin, hair, glint] = VARS.map((v) => style.getPropertyValue(v).trim() || "#999999");
    this.makeSprites([skin, this.light ? skin : hair, glint], grid.half);
    this.cut();
  }

  /** Every size of dot, in every ink, drawn once: opaque, so drawing one over another changes nothing. */
  private makeSprites(inks: string[], half: number) {
    const S = Math.ceil(radius(LEVELS) * half * 2) + 2;
    this.spriteSize = S;
    const sheet = document.createElement("canvas");
    sheet.width = S * (LEVELS + 1);
    sheet.height = S * inks.length;
    const ctx = sheet.getContext("2d")!;
    inks.forEach((ink, row) => {
      ctx.fillStyle = ink;
      for (let l = 1; l <= LEVELS; l++) {
        ctx.beginPath();
        ctx.arc(l * S + S / 2, row * S + S / 2, Math.max(0.5, radius(l) * half), 0, Math.PI * 2);
        ctx.fill();
      }
    });
    this.sprites = sheet;
  }

  private cut() {
    const { grid, place, map, light } = this;
    const { cols, rows, half, width } = grid;
    const dotD = new Float32Array(cols * rows);
    const dotHair = new Uint8Array(cols * rows);
    const dotAt = new Float32Array(cols * rows);
    const glintDot = new Uint8Array(cols * rows);
    const eyes = EYES.map((e) => ({
      x: place.left + ((e.left + e.right) / 2 / PORTRAIT_COLS) * map.w * place.scale,
      y: place.top + ((e.top + e.bottom) / 2 / PORTRAIT_ROWS) * map.h * place.scale,
    }));

    for (let R = 0; R < rows; R++) {
      const py = (R + 0.5) * half;
      const my = (py - place.top) / place.scale;
      for (let C = 0; C < cols; C++) {
        // every other row is shifted half a step
        const px = (C + 0.5 + (R & 1 ? 0.5 : 0)) * half;
        const mx = (px - place.left) / place.scale;
        const j = R * cols + C;
        if (my >= 0 && my < map.h && mx >= 0 && mx < map.w) {
          // bilinear tone, nearest kind
          const x0 = Math.min(map.w - 1, Math.max(0, Math.floor(mx - 0.5)));
          const y0 = Math.min(map.h - 2, Math.max(0, Math.floor(my - 0.5)));
          const fx = Math.min(1, Math.max(0, mx - 0.5 - x0));
          const fy = Math.min(1, Math.max(0, my - 0.5 - y0));
          const i = y0 * map.w + x0;
          const x1 = Math.min(map.w - 1, x0 + 1) - x0;
          const t =
            map.tone[i] * (1 - fx) * (1 - fy) +
            map.tone[i + x1] * fx * (1 - fy) +
            map.tone[i + map.w] * (1 - fx) * fy +
            map.tone[i + map.w + x1] * fx * fy;
          const ni = Math.min(map.h - 1, Math.floor(my)) * map.w + Math.min(map.w - 1, Math.floor(mx));
          const kind = map.kind[ni] as Kind;
          dotD[j] = density(t, kind, light);
          dotHair[j] = kind === HAIR ? 1 : 0;
        }
        const near = Math.min(...eyes.map((e) => Math.hypot((px - e.x) / width, ((py - e.y) / width) * 0.9)));
        dotAt[j] = arrival(near, hash2(C, R, 3));
      }
    }

    // glints: the catchlights, kept as single dots
    for (const g of GLINTS) {
      const px = place.left + g.x * map.w * place.scale;
      const py = place.top + g.y * map.h * place.scale;
      const R = Math.floor(py / half);
      const C = Math.round(px / half - 0.5 - (R & 1 ? 0.5 : 0));
      if (C >= 0 && C < cols && R >= 0 && R < rows) glintDot[R * cols + C] = 1;
    }
    this.dotD = dotD;
    this.dotHair = dotHair;
    this.dotAt = dotAt;
    this.glintDot = glintDot;
  }

  // ───────── drawing ─────────

  private lensRadius(): number {
    return Math.max(70, (this.grid.width / this.dpr) * 0.55) * this.dpr;
  }

  private draw() {
    const { ctx, grid, sprites } = this;
    if (!grid) return;
    const { cols, rows, half } = grid;
    ctx.clearRect(0, 0, grid.width, grid.height);
    const S = this.spriteSize;
    const bias = this.biasNow;
    const p = this.progress;
    const lens = this.lens > 0.01;
    const R0 = this.lensRadius();
    const px0 = this.pointer.x * this.dpr;
    const py0 = this.pointer.y * this.dpr;
    for (let R = 0; R < rows; R++) {
      const y = (R + 0.5) * half;
      for (let C = 0; C < cols; C++) {
        const j = R * cols + C;
        const x = (C + 0.5 + (R & 1 ? 0.5 : 0)) * half;
        let l: number;
        let ink: number;
        if (this.glintDot[j]) {
          l = LEVELS;
          ink = INK_GLINT;
        } else {
          let d = this.dotD[j];
          if (d <= 0) continue;
          ink = this.dotHair[j] ? INK_HAIR : INK_SKIN;
          // the pointer is a lantern, and moods lift or lower the whole print
          if (lens && ink === INK_SKIN) d += lensWeight(Math.hypot(x - px0, y - py0), R0) * this.lens * 0.2;
          if (ink === INK_SKIN) d += bias;
          l = level(d);
        }
        if (p < 1) l = Math.round(l * develop(p, this.dotAt[j]));
        if (l < 1) continue;
        ctx.drawImage(sprites, l * S, ink * S, S, S, Math.round(x - S / 2), Math.round(y - S / 2), S, S);
      }
    }
  }

  // ───────── time ─────────

  private schedule() {
    if (this.raf || this.dead) return;
    this.raf = requestAnimationFrame(this.tick);
  }

  private tick = (now: number) => {
    this.raf = 0;
    if (this.dead) return;
    const dt = Math.min(0.1, (now - (this.last || now)) / 1000);
    this.last = now;
    let moving = false;
    if (this.progress < 1) {
      this.progress = Math.min(1, (now - this.startAt) / DEVELOP_MS);
      moving = true;
    }
    if (Math.abs(this.biasNow - this.bias) > 0.002) {
      this.biasNow += (this.bias - this.biasNow) * Math.min(1, dt * 3);
      moving = true;
    } else if (this.biasNow !== this.bias) {
      this.biasNow = this.bias;
      this.needDraw = true;
    }
    const target = this.pointer.on ? 1 : 0;
    if (Math.abs(this.lens - target) > 0.005) {
      this.lens += (target - this.lens) * Math.min(1, dt * (target ? 9 : 3.5));
      moving = true;
    } else if (this.lens !== target) {
      this.lens = target;
      this.needDraw = true;
    }
    if (this.inView && (moving || this.needDraw)) {
      this.draw();
      this.needDraw = false;
    }
    // keep going only while something is moving; stand still otherwise
    if (this.inView && moving) this.schedule();
  };

  // ───────── listening ─────────

  private listen() {
    const root = this.root;
    const onMove = (event: PointerEvent) => {
      const box = root.getBoundingClientRect();
      this.pointer.x = event.clientX - box.left;
      this.pointer.y = event.clientY - box.top;
      this.pointer.on = true;
      this.needDraw = true;
      this.schedule();
    };
    const onLeave = () => {
      this.pointer.on = false;
      this.schedule();
    };
    const onUp = (event: PointerEvent) => event.pointerType !== "mouse" && onLeave();
    root.addEventListener("pointermove", onMove, { passive: true });
    root.addEventListener("pointerdown", onMove, { passive: true });
    root.addEventListener("pointerleave", onLeave);
    root.addEventListener("pointerup", onUp);
    root.addEventListener("pointercancel", onLeave);
    this.observers.push(() => {
      root.removeEventListener("pointermove", onMove);
      root.removeEventListener("pointerdown", onMove);
      root.removeEventListener("pointerleave", onLeave);
      root.removeEventListener("pointerup", onUp);
      root.removeEventListener("pointercancel", onLeave);
    });

    const redo = () => {
      this.layout();
      this.needDraw = true;
      this.schedule();
    };
    const resize = new ResizeObserver(redo);
    resize.observe(root);
    this.observers.push(() => resize.disconnect());

    // a theme change flips the ink: cut again in the new colours
    const theme = new MutationObserver(redo);
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    this.observers.push(() => theme.disconnect());

    // nothing is drawn while nobody can see it
    const visible = () => document.visibilityState !== "hidden";
    const wake = () => {
      if (!this.inView) return;
      this.needDraw = true;
      this.schedule();
    };
    // the tab coming back says nothing about whether the print is on screen: keep the two apart
    let intersecting = true;
    const see = new IntersectionObserver(([entry]) => {
      intersecting = entry.isIntersecting;
      this.inView = intersecting && visible();
      wake();
    });
    see.observe(root);
    const onVisibility = () => {
      this.inView = intersecting && visible();
      wake();
    };
    document.addEventListener("visibilitychange", onVisibility);
    this.observers.push(() => {
      see.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
    });
  }
}
