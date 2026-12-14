import { BRAILLE, buildAtlas, hash2, noise, type Atlas } from "@/skills/greet/art/engine";
import { EYES, GLINTS, PORTRAIT_COLS, PORTRAIT_ROWS } from "../art/portrait";
import { prefersReducedMotion } from "../art/motion";
import mapUrl from "./portrait.webp?url";
import {
  arrival,
  density,
  edgeFade,
  erode,
  FACE,
  gridFor,
  HAIR,
  inkOf,
  kindOfAlpha,
  lensWeight,
  level,
  LEVELS,
  phaseOf,
  placement,
  radius,
  RAMP,
  rampGlyph,
  STREAM,
  SYMBOLS,
  wordsFor,
  type Grid,
  type Kind,
  type Medium,
  type Placement,
} from "./portrait-core";

/**
 * The self-portrait: the profile photo as a halftone engraving, on one canvas.
 *
 * The photo's tone map (portrait.webp, made by scripts/portrait.mjs) is laid
 * over a lattice of round dots, every other row shifted half a step; each dot
 * is as large as the photo is bright where it sits, so tone is the size of
 * the dot and nothing is noise. Below the eyes the face comes apart. The same
 * cells can be drawn in other media: the glyph ramp the portrait was first
 * made with, or the page's own motto set in letters. Resolving, medium changes
 * and the pointer's lens are per-cell decisions made at draw time, so nothing
 * keeps state per dot, and the lens redraws only the cells it touches. Frames
 * are drawn only while something is changing; left alone the picture is still.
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
  // the characters are drawn in the site's own face: have it before they are cut into the atlas
  await Promise.all([img.decode(), document.fonts?.load('500 18px "Geist Mono Variable"').catch(() => [])]);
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

const GLYPHS = [...new Set(RAMP + SYMBOLS + "abcdefghijklmnopqrstuvwxyz.")].filter((c) => c !== " ");
const GLYPH_AT = new Map(GLYPHS.map((c, i) => [c, BRAILLE + i]));
const VARS = ["--fg", "--fg-2", "--fg-3", "--accent", "--sage"] as const;
const FG = 0;
const FG2 = 1;
const FG3 = 2;
const ACCENT = 3;
/** Dot sprites come in these inks. */
const INK_FG = 0;
const INK_HAIR = 1;
const INK_ACCENT = 2;

const ASSEMBLE_MS = 2600;
const MORPH_MS = 800;

interface Region {
  c0: number;
  c1: number;
  r0: number;
  r1: number;
}

export interface EngravingOptions {
  /** A click on the portrait. */
  onCycle?: () => void;
}

export class Engraving {
  private ctx: CanvasRenderingContext2D;
  private root: HTMLElement;
  private canvas: HTMLCanvasElement;
  private map: PortraitMap;
  private options: EngravingOptions;

  private grid!: Grid;
  private place!: Placement;
  private atlas!: Atlas;
  private sprites!: HTMLCanvasElement;
  private spriteSize = 0;
  private light = false;
  private dpr = 1;
  private dotCols = 0;
  private dotD!: Float32Array;
  private glintDot!: Uint8Array;
  private cellM!: Float32Array;
  private cellKind!: Uint8Array;
  private cellGlint!: Uint8Array;
  private hash!: Float32Array;
  private at!: Float32Array;
  private wordCh!: Int8Array;
  private wordAct!: Uint8Array;

  private medium: Medium = "dots";
  private from: Medium = "dots";
  private mixAt = -1e9;
  private mix = 1;
  private progress = 1;
  private startAt = 0;
  private bias = 0;
  private biasNow = 0;
  private pointer = { x: -1e5, y: -1e5, on: false };
  private lens = 0;
  private lensBox: Region | null = null;
  private needFull = true;
  private needLens = false;
  private raf = 0;
  private last = 0;
  private inView = true;
  private dead = false;
  private observers: (() => void)[] = [];
  private reduced = prefersReducedMotion();

  constructor(root: HTMLElement, canvas: HTMLCanvasElement, map: PortraitMap, options: EngravingOptions = {}, resolve = true) {
    this.root = root;
    this.canvas = canvas;
    this.map = map;
    this.options = options;
    this.ctx = canvas.getContext("2d")!;
    this.progress = resolve && !this.reduced ? 0 : 1;
    this.startAt = performance.now();
    this.layout();
    this.draw(performance.now());
    this.needFull = false;
    this.listen();
    this.schedule();
  }

  setMedium(next: Medium) {
    if (next === this.medium || this.dead) return;
    this.from = this.medium;
    this.medium = next;
    this.mixAt = performance.now();
    this.mix = this.reduced ? 1 : 0;
    this.needFull = true;
    this.schedule();
  }

  setBias(bias: number) {
    this.bias = bias;
    if (this.reduced) this.biasNow = bias;
    this.needFull = true;
    this.schedule();
  }

  destroy() {
    this.dead = true;
    cancelAnimationFrame(this.raf);
    this.observers.forEach((off) => off());
    this.observers = [];
  }

  // ───────── layout ─────────

  private palette(): string[] {
    const style = getComputedStyle(document.documentElement);
    return VARS.map((v) => style.getPropertyValue(v).trim() || "#999999");
  }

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
    this.place = placement(grid, this.map.w, this.map.h, cssW);
    const colors = this.palette();
    this.atlas = buildAtlas(GLYPHS, colors, grid.W, grid.H);
    this.makeSprites([colors[FG2], this.light ? colors[FG2] : colors[FG3], colors[ACCENT]], grid.half);
    this.cut();
  }

  /** Every size of dot, in every ink, drawn once: opaque, so drawing one over another changes nothing. */
  private makeSprites(inks: string[], half: number) {
    const rMax = radius(LEVELS) * half;
    const S = Math.ceil(rMax * 2) + 2;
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
    const { cols, rows, half, width, height } = grid;
    const dotCols = cols * 2;
    const dotRows = rows * 4;
    this.dotCols = dotCols;
    const dotD = new Float32Array(dotCols * dotRows);
    const dotKind = new Uint8Array(dotCols * dotRows);
    const cells = cols * rows;
    const style = getComputedStyle(this.root);
    const edges = {
      left: parseFloat(style.getPropertyValue("--fade-left")) || 0,
      right: parseFloat(style.getPropertyValue("--fade-right")) || 0,
      top: parseFloat(style.getPropertyValue("--fade-top")) || 0,
    };

    // where the dust starts: the average of the photo's last few rows, per column
    const bottomD = new Float32Array(map.w);
    for (let x = 0; x < map.w; x++) {
      let sum = 0;
      for (let k = 1; k <= 6; k++) {
        const i = (map.h - k) * map.w + x;
        sum += density(map.tone[i], map.kind[i] as Kind, light);
      }
      bottomD[x] = (sum / 6) * 0.9;
    }

    // from the lower lids to the end of the dust, the face erodes
    const lids = Math.max(...EYES.map((e) => e.bottom)) / PORTRAIT_ROWS;
    const fadeFrom = Math.min(0.97, lids - 0.02) * map.h;
    const yStart = place.top + fadeFrom * place.scale;
    const yEnd = place.bottom + place.trail;

    for (let R = 0; R < dotRows; R++) {
      const py = (R + 0.5) * half;
      const my = (py - place.top) / place.scale;
      for (let C = 0; C < dotCols; C++) {
        // every other row is shifted half a step
        const px = (C + 0.5 + (R & 1 ? 0.5 : 0)) * half;
        const mx = (px - place.left) / place.scale;
        const j = R * dotCols + C;
        let d = 0;
        let kind: Kind = 0;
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
          kind = map.kind[ni] as Kind;
          d = density(t, kind, light);
        } else if (my >= map.h && place.trail > 0 && mx >= 0 && mx < map.w) {
          // the rest of the face, which was never in the photo
          d = bottomD[Math.floor(mx)];
          kind = d > 0 ? FACE : 0;
        }
        if (d > 0 && py > yStart) {
          const e = (py - yStart) / (yEnd - yStart);
          const n = 0.55 * noise(C * 0.035, R * 0.035, 6) + 0.45 * hash2(C, R, 7);
          d *= erode(Math.min(1, e), Math.min(1, Math.max(0, (n - 0.5) * 1.6 + 0.5)));
        }
        dotD[j] = d * edgeFade(px, py, width, height, edges, noise(C * 0.035, R * 0.035, 8));
        dotKind[j] = kind;
      }
    }

    // glints: the catchlights, kept as single dots
    const glintDot = new Uint8Array(dotCols * dotRows);
    for (const g of GLINTS) {
      const px = place.left + g.x * map.w * place.scale;
      const py = place.top + g.y * map.h * place.scale;
      const R = Math.floor(py / half);
      const C = Math.round(px / half - 0.5 - (R & 1 ? 0.5 : 0));
      if (C >= 0 && C < dotCols && R >= 0 && R < dotRows) glintDot[R * dotCols + C] = 1;
    }
    this.glintDot = glintDot;
    this.dotD = dotD;

    // per cell: mean density, what it is, a fixed random number, when it arrives
    const cellM = new Float32Array(cells);
    const cellKind = new Uint8Array(cells);
    const cellGlint = new Uint8Array(cells);
    const hash = new Float32Array(cells);
    const at = new Float32Array(cells);
    const eyes = EYES.map((e) => ({
      x: place.left + ((e.left + e.right) / 2 / PORTRAIT_COLS) * map.w * place.scale,
      y: place.top + ((e.top + e.bottom) / 2 / PORTRAIT_ROWS) * map.h * place.scale,
    }));
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const i = r * cols + c;
        let sum = 0;
        const votes = [0, 0, 0];
        for (let k = 0; k < 8; k++) {
          const j = (r * 4 + (k >> 1)) * dotCols + c * 2 + (k & 1);
          sum += dotD[j];
          votes[dotKind[j]]++;
          if (glintDot[j]) cellGlint[i] = 1;
        }
        cellM[i] = sum / 8;
        cellKind[i] = votes[HAIR] > votes[FACE] ? HAIR : FACE;
        hash[i] = hash2(c, r, 3);
        const cx = (c + 0.5) * grid.W;
        const cy = (r + 0.5) * grid.H;
        const near = Math.min(...eyes.map((e) => Math.hypot((cx - e.x) / width, ((cy - e.y) / width) * 0.9)));
        at[i] = arrival(near, 0, hash[i]);
      }
    }
    this.cellM = cellM;
    this.cellKind = cellKind;
    this.cellGlint = cellGlint;
    this.hash = hash;
    this.at = at;
    const words = wordsFor(cellM);
    this.wordCh = words.ch;
    this.wordAct = words.act;
  }

  // ───────── drawing ─────────

  private lensRadius(): number {
    return Math.min(260, Math.max(110, (this.grid.width / this.dpr) * 0.34)) * this.dpr;
  }

  /** The cells a lens at the pointer touches, or null when it is not there. */
  private lensRegion(): Region | null {
    if (this.lens < 0.01 || !this.grid) return null;
    const { W, H, cols, rows } = this.grid;
    const R = this.lensRadius();
    const px = this.pointer.x * this.dpr;
    const py = this.pointer.y * this.dpr;
    return {
      c0: Math.max(0, Math.floor((px - R) / W)),
      c1: Math.min(cols - 1, Math.floor((px + R) / W)),
      r0: Math.max(0, Math.floor((py - R) / H)),
      r1: Math.min(rows - 1, Math.floor((py + R) / H)),
    };
  }

  /** Draws everything, or only the cells in `region` (clearing them first). */
  private draw(now: number, region?: Region) {
    const { ctx, grid } = this;
    if (!grid) return;
    const { cols, rows, W, H } = grid;
    const c0 = region ? region.c0 : 0;
    const c1 = region ? region.c1 : cols - 1;
    const r0 = region ? region.r0 : 0;
    const r1 = region ? region.r1 : rows - 1;
    if (region) ctx.clearRect(c0 * W, r0 * H, (c1 - c0 + 1) * W, (r1 - r0 + 1) * H);
    else ctx.clearRect(0, 0, grid.width, grid.height);
    const flick = Math.floor(now / 70);
    // a dot half a step to the right of its cell spills into the next: redraw the cell before the region too
    for (let r = r0; r <= r1; r++) {
      for (let c = Math.max(0, c0 - 1); c <= c1; c++) this.paint(c, r, flick, c < c0);
    }
    ctx.globalAlpha = 1;
  }

  private stampGlyph(g: number, color: number, a: number, c: number, r: number) {
    if (a < 0.02) return;
    const { atlas, grid, ctx } = this;
    const { W, H } = grid;
    ctx.globalAlpha = a > 1 ? 1 : a;
    ctx.drawImage(atlas.canvas, (g % atlas.perRow) * W, (color * atlas.rowsPerColor + Math.floor(g / atlas.perRow)) * H, W, H, c * W, r * H, W, H);
  }

  private stampDot(l: number, ink: number, x: number, y: number) {
    if (l < 1) return;
    const S = this.spriteSize;
    this.ctx.globalAlpha = 1;
    this.ctx.drawImage(this.sprites, l * S, ink * S, S, S, Math.round(x - S / 2), Math.round(y - S / 2), S, S);
  }

  /** One cell, in whatever it is at this moment. `spill` only redraws the dots that reach into the next cell. */
  private paint(c: number, r: number, flick: number, spill: boolean) {
    const { cols, W, H, half } = this.grid;
    const i = r * cols + c;
    const glint = this.cellGlint[i] === 1;
    let m = this.cellM[i];
    if (m < 0.004 && !glint) return;
    const kind = this.cellKind[i];
    const p = this.progress;
    let phase = "done";
    if (p < 1) {
      phase = phaseOf(p, this.at[i]);
      if (phase === "waiting") {
        if (!spill && hash2(c, r, 9 + Math.floor(p * 30)) < 0.012) {
          this.stampGlyph(GLYPH_AT.get(SYMBOLS[Math.floor(this.hash[i] * SYMBOLS.length)])!, FG3, 0.5, c, r);
        }
        return;
      }
      if (phase === "symbol") {
        if (!spill) this.stampGlyph(GLYPH_AT.get(SYMBOLS[Math.floor(hash2(c, r, flick) * SYMBOLS.length)])!, FG3, 0.8, c, r);
        return;
      }
    }

    let medium: Medium = this.medium;
    let scramble = false;
    if (this.mix < 1) {
      const edge = this.hash[i] - this.mix * 1.12 + 0.06;
      if (edge >= 0.06) medium = this.from;
      else if (edge >= -0.06) scramble = true;
    }
    // the pointer is a lantern: whatever it is over is a little brighter
    let lift = 0;
    if (this.lens > 0.01) {
      lift =
        lensWeight(Math.hypot((c + 0.5) * W - this.pointer.x * this.dpr, (r + 0.5) * H - this.pointer.y * this.dpr), this.lensRadius()) *
        this.lens *
        0.18;
    }
    if (phase === "ramp") medium = "characters";

    if (scramble) {
      if (!spill) this.stampGlyph(GLYPH_AT.get(SYMBOLS[Math.floor(hash2(c, r, flick + 5) * SYMBOLS.length)])!, FG3, 0.55, c, r);
      return;
    }
    if (spill && medium !== "dots") return;

    const bias = this.biasNow + lift;
    if (kind !== HAIR) m = Math.min(1, Math.max(0, m + bias));
    const color = glint ? ACCENT : kind === HAIR ? (this.light ? FG : FG3) : m > (this.light ? 0.28 : 0.5) ? FG : FG2;

    if (medium === "dots") {
      for (let k = 0; k < 8; k++) {
        const C = c * 2 + (k & 1);
        const R = r * 4 + (k >> 1);
        const j = R * this.dotCols + C;
        const x = (C + 0.5 + (R & 1 ? 0.5 : 0)) * half;
        const y = (R + 0.5) * half;
        if (this.glintDot[j]) {
          this.stampDot(LEVELS, INK_ACCENT, x, y);
          continue;
        }
        let d = this.dotD[j];
        if (d <= 0) continue;
        d += kind === HAIR ? lift * 0.6 : bias;
        this.stampDot(level(d), kind === HAIR ? INK_HAIR : INK_FG, x, y);
      }
    } else if (medium === "characters") {
      const ink = inkOf(m);
      const ch = rampGlyph(ink);
      if (ch !== " ") this.stampGlyph(GLYPH_AT.get(ch)!, ink > 0.35 && kind !== HAIR ? FG : color, (0.45 + 0.55 * ink) * (kind === HAIR ? 0.8 : 1), c, r);
      else if (glint) this.stampGlyph(GLYPH_AT.get("*")!, ACCENT, 1, c, r);
    } else {
      const k = this.wordCh[i];
      if (k >= 0) {
        const letter = STREAM[k];
        if (letter !== " ") {
          const ink = inkOf(m);
          this.stampGlyph(GLYPH_AT.get(letter)!, this.wordAct[i] ? ACCENT : ink > 0.5 && kind !== HAIR ? FG : color, (0.38 + 0.62 * ink) * (kind === HAIR ? 0.8 : 1), c, r);
        }
      } else if (glint) this.stampGlyph(GLYPH_AT.get("*")!, ACCENT, 1, c, r);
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
      this.progress = Math.min(1, (now - this.startAt) / ASSEMBLE_MS);
      moving = true;
    }
    if (this.mix < 1) {
      this.mix = Math.min(1, (now - this.mixAt) / MORPH_MS);
      moving = true;
    }
    if (Math.abs(this.biasNow - this.bias) > 0.002) {
      this.biasNow += (this.bias - this.biasNow) * Math.min(1, dt * 3);
      moving = true;
    } else if (this.biasNow !== this.bias) {
      this.biasNow = this.bias;
      this.needFull = true;
    }
    const target = this.pointer.on ? 1 : 0;
    let lensMoving = false;
    if (Math.abs(this.lens - target) > 0.005) {
      this.lens += (target - this.lens) * Math.min(1, dt * (target ? 9 : 3.5));
      lensMoving = true;
    } else if (this.lens !== target) {
      this.lens = target;
      lensMoving = true;
    }

    if (this.inView) {
      if (moving || this.needFull) {
        this.draw(now);
        this.lensBox = this.lensRegion();
        this.needFull = false;
        this.needLens = false;
      } else if (lensMoving || this.needLens) {
        // only the cells the lens was over and is over now
        const here = this.lensRegion();
        const was = this.lensBox;
        const box =
          here && was
            ? { c0: Math.min(here.c0, was.c0), c1: Math.max(here.c1, was.c1), r0: Math.min(here.r0, was.r0), r1: Math.max(here.r1, was.r1) }
            : (here ?? was);
        if (box) this.draw(now, box);
        this.lensBox = here;
        this.needLens = false;
      }
    }
    // keep going only while something is moving; stand still otherwise
    if (this.inView && (moving || lensMoving)) this.schedule();
  };

  // ───────── listening ─────────

  private listen() {
    const root = this.root;
    const onMove = (event: PointerEvent) => {
      const box = root.getBoundingClientRect();
      this.pointer.x = event.clientX - box.left;
      this.pointer.y = event.clientY - box.top;
      this.pointer.on = true;
      this.needLens = true;
      this.schedule();
    };
    const onLeave = () => {
      this.pointer.on = false;
      this.schedule();
    };
    const onUp = (event: PointerEvent) => event.pointerType !== "mouse" && onLeave();
    const onClick = () => this.options.onCycle?.();
    root.addEventListener("pointermove", onMove, { passive: true });
    root.addEventListener("pointerdown", onMove, { passive: true });
    root.addEventListener("pointerleave", onLeave);
    root.addEventListener("pointerup", onUp);
    root.addEventListener("pointercancel", onLeave);
    root.addEventListener("click", onClick);
    this.observers.push(() => {
      root.removeEventListener("pointermove", onMove);
      root.removeEventListener("pointerdown", onMove);
      root.removeEventListener("pointerleave", onLeave);
      root.removeEventListener("pointerup", onUp);
      root.removeEventListener("pointercancel", onLeave);
      root.removeEventListener("click", onClick);
    });

    const redo = () => {
      this.layout();
      this.lensBox = null;
      this.needFull = true;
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
    const see = new IntersectionObserver(([entry]) => {
      this.inView = entry.isIntersecting && visible();
      if (this.inView) {
        this.needFull = true;
        this.schedule();
      }
    });
    see.observe(root);
    const onVisibility = () => {
      this.inView = visible();
      if (this.inView) {
        this.needFull = true;
        this.schedule();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    this.observers.push(() => {
      see.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
    });
  }
}
