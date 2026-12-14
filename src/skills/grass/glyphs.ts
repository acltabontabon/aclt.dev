/**
 * Characters, pre-drawn. Every glyph the meadow stamps comes from one atlas
 * canvas, rendered once per character, size and colour, and then copied
 * with drawImage, which is far cheaper than drawing text. Each sprite's
 * anchor is the middle of its baseline: a blade turns about its root.
 *
 * Most of the field is stamped in white and coloured afterwards, in one
 * go, by the colour field (see meadow.ts), so the atlas stays small; only
 * things with colours of their own (flowers, water, the tree, creatures)
 * ask for a tint, quantised so a slow change of light reuses sprites.
 */

export const FONT = '"Geist Mono Variable", ui-monospace, "SF Mono", Menlo, monospace';

export interface Sprite {
  sx: number;
  sy: number;
  w: number;
  h: number;
  /** The anchor (middle of the baseline) inside the sprite. */
  ax: number;
  ay: number;
}

const SIZE = 2048;

/** Light for grass, regular, and a little heavier for what should stand out. */
export type Weight = 0 | 1 | 2;
const WEIGHTS = [250, 400, 560];

export class Glyphs {
  readonly canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private map = new Map<number, Sprite>();
  private ids = new Map<string, number>();
  private chars: string[] = [];
  private x = 0;
  private y = 0;
  private shelf = 0;

  constructor() {
    this.canvas = document.createElement("canvas");
    this.canvas.width = SIZE;
    this.canvas.height = SIZE;
    this.ctx = this.canvas.getContext("2d")!;
  }

  /** Forget every sprite: after the font arrives, or when the atlas is full. */
  flush() {
    this.map.clear();
    this.ctx.clearRect(0, 0, SIZE, SIZE);
    this.x = 0;
    this.y = 0;
    this.shelf = 0;
  }

  id(ch: string): number {
    let id = this.ids.get(ch);
    if (id === undefined) {
      id = this.chars.length;
      this.chars.push(ch);
      this.ids.set(ch, id);
    }
    return id;
  }

  /**
   * A character at a size in device pixels, in a colour packed as 0xRGB
   * (4 bits a channel; 0xfff is white).
   */
  get(id: number, px: number, rgb = 0xfff, weight: Weight = 1): Sprite {
    const size = Math.max(4, Math.min(120, Math.round(px)));
    const key = ((id * 128 + size) * 4096 + rgb) * 3 + weight;
    const hit = this.map.get(key);
    if (hit) return hit;
    const w = Math.ceil(size * 0.66) + 4;
    const h = Math.ceil(size * 1.32) + 4;
    if (this.x + w > SIZE) {
      this.x = 0;
      this.y += this.shelf + 1;
      this.shelf = 0;
    }
    if (this.y + h > SIZE) this.flush();
    const sprite: Sprite = { sx: this.x, sy: this.y, w, h, ax: w / 2, ay: 2 + Math.round(size * 1.0) };
    const g = this.ctx;
    g.font = `${WEIGHTS[weight]} ${size}px ${FONT}`;
    g.textAlign = "center";
    g.textBaseline = "alphabetic";
    const r = (rgb >> 8) & 15;
    const gg = (rgb >> 4) & 15;
    const b = rgb & 15;
    g.fillStyle = `rgb(${r * 17},${gg * 17},${b * 17})`;
    g.save();
    g.beginPath();
    g.rect(sprite.sx, sprite.sy, w, h);
    g.clip();
    g.fillText(this.chars[id], sprite.sx + sprite.ax, sprite.sy + sprite.ay);
    g.restore();
    this.x += w + 1;
    this.shelf = Math.max(this.shelf, h);
    this.map.set(key, sprite);
    return sprite;
  }
}

/** A colour as 0xRGB, four bits a channel. */
export const pack = (c: readonly number[]) =>
  (Math.max(0, Math.min(15, Math.round(c[0] / 17))) << 8) |
  (Math.max(0, Math.min(15, Math.round(c[1] / 17))) << 4) |
  Math.max(0, Math.min(15, Math.round(c[2] / 17)));
