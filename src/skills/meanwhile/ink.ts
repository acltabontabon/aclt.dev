import { buildAtlas, DOTS, type Atlas } from "../greet/art/engine";

/**
 * The inks the map and the threads share, resolved from the theme: warm sand
 * for daylight, terracotta for the low sun, a cool slate for the night side,
 * brass for the sun and for overlaps. The daylight inks are set in
 * meanwhile.module.css (slate isn't a theme token: it is mixed from the
 * theme's grey and a blue, darker on paper) and read back here as colours a
 * canvas understands.
 */
const INKS = {
  day: "var(--mw-day)",
  low: "var(--mw-low)",
  dusk: "var(--mw-dusk)",
  night: "var(--mw-night)",
  brass: "var(--accent)",
  grid: "var(--hair)",
  text: "var(--fg-2)",
  faint: "var(--fg-3)",
} as const;

export type Ink = keyof typeof INKS;
const INK_NAMES = Object.keys(INKS) as Ink[];
export const INK = Object.fromEntries(INK_NAMES.map((name, i) => [name, i])) as Record<Ink, number>;

export function resolveInks(root: HTMLElement): string[] {
  const probe = document.createElement("span");
  probe.style.position = "absolute";
  probe.style.visibility = "hidden";
  root.appendChild(probe);
  const out = INK_NAMES.map((name) => {
    probe.style.color = "";
    probe.style.color = INKS[name];
    // a browser without color-mix keeps the previous value; fall back to the grey
    if (!probe.style.color) probe.style.color = "var(--fg-3)";
    return getComputedStyle(probe).color || "#888";
  });
  probe.remove();
  return out;
}

/** Bit for a dot at column (0–1), row (0–3) of a braille cell. */
export const BIT: number[][] = [[], []];
DOTS.forEach(([x, y], b) => (BIT[x][y] = 1 << b));

/** The 4×4 Bayer matrix, 0–15: an even, orderly threshold for halftones. */
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
export const bayer = (x: number, y: number) => (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16;

/** Interleaved gradient noise: a patternless threshold, for coastlines. */
export const ign = (x: number, y: number) => {
  const v = 52.9829189 * ((0.06711056 * x + 0.00583715 * y) % 1);
  return v - Math.floor(v);
};

export interface Grid {
  cols: number;
  rows: number;
  /** One cell in CSS pixels. */
  cw: number;
  ch: number;
}

/** A canvas of braille cells drawn from one glyph atlas, per layer: bits, ink and opacity per cell. */
export class Cells {
  atlas: Atlas | null = null;
  bits: Uint8Array[] = [];
  ink: Uint8Array[] = [];
  alpha: Float32Array[] = [];
  dpr = 1;

  readonly canvas: HTMLCanvasElement;
  readonly ctx: CanvasRenderingContext2D;
  readonly layers: number;

  constructor(canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D, layers: number) {
    this.canvas = canvas;
    this.ctx = ctx;
    this.layers = layers;
  }

  size(grid: Grid, inks: string[]) {
    const n = grid.cols * grid.rows;
    this.bits = Array.from({ length: this.layers }, () => new Uint8Array(n));
    this.ink = Array.from({ length: this.layers }, () => new Uint8Array(n));
    this.alpha = Array.from({ length: this.layers }, () => new Float32Array(n));
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = Math.max(2, Math.round(grid.cw * this.dpr));
    const H = Math.max(4, Math.round(grid.ch * this.dpr));
    this.canvas.width = grid.cols * W;
    this.canvas.height = grid.rows * H;
    this.canvas.style.width = `${grid.cols * grid.cw}px`;
    this.canvas.style.height = `${grid.rows * grid.ch}px`;
    this.atlas = buildAtlas([], inks, W, H);
  }

  clear() {
    for (let l = 0; l < this.layers; l++) {
      this.bits[l].fill(0);
      this.alpha[l].fill(0);
    }
  }

  render(grid: Grid) {
    const atlas = this.atlas;
    if (!atlas) return;
    const { W, H, perRow, rowsPerColor } = atlas;
    const ctx = this.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    for (let l = 0; l < this.layers; l++) {
      const bits = this.bits[l];
      const ink = this.ink[l];
      const alpha = this.alpha[l];
      for (let r = 0; r < grid.rows; r++) {
        for (let c = 0; c < grid.cols; c++) {
          const i = r * grid.cols + c;
          const g = bits[i];
          if (g === 0) continue;
          const a = alpha[i];
          if (a < 0.02) continue;
          ctx.globalAlpha = a > 1 ? 1 : a;
          ctx.drawImage(atlas.canvas, (g % perRow) * W, (ink[i] * rowsPerColor + Math.floor(g / perRow)) * H, W, H, c * W, r * H, W, H);
        }
      }
    }
    ctx.globalAlpha = 1;
  }
}
