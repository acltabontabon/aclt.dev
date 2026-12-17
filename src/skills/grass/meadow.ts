import { FramePacer } from "@/frame";
import { moonPhase } from "../lib/moon";
import { airAt, forward, lightFrom, orbs, wrap, type Air, type RGB } from "./day";
import {
  ADVANCE,
  BLADES,
  bladeGlyph,
  FLOWERS,
  flowerAt,
  growTree,
  gustAt,
  hash2,
  inPond,
  meadowRows,
  noise,
  shadowAt,
  smooth,
  TouchField,
  wind,
  type Pond,
  type Row,
} from "./field";
import { FONT, Glyphs, pack, type Sprite } from "./glyphs";
import type { Moment } from "./words";

/**
 * The meadow, drawn. Three canvases, back to front: the sky and the hills;
 * the far field with the tree and the pond; the near field with everything
 * that flies or falls.
 *
 * The mass of it (sky, hills, grass) is stamped in white, each glyph at its
 * own opacity, and then coloured all at once by a small colour field
 * computed from the light: cloud shadows, gusts, drifts of colour, haze,
 * mist. That way the colour can change continuously across the field and
 * through the day without a sprite per shade. Things with colours of their
 * own (flowers, water, the tree, the sun, creatures) are stamped in their
 * colour on top.
 *
 * It draws only while it's on screen in a visible tab: the field at up to
 * 30 frames a second, the sky at 12, fewer if the machine is struggling.
 * Under reduced motion nothing moves by itself; it still answers a hand,
 * and stops again as soon as the grass is still.
 */

export interface MeadowHooks {
  /** Something happened worth a word: where, in CSS pixels over the scene. */
  onMoment?: (moment: Moment, x: number, y: number) => void;
  /** The sun or the moon was pressed. */
  onOrb?: () => void;
  /** For the ambience: what the hand did, and how much. */
  onTouch?: (kind: "brush" | "ripple" | "tree" | "cloud" | "pond" | "breeze", amount: number) => void;
}

// ───────── creatures and other moving things ─────────

interface Fly {
  x: number;
  y: number;
  vx: number;
  vy: number;
  phase: number;
  seed: number;
  colour: RGB;
  /** 0 flying, 1 resting on a flower, 2 resting on the visitor's pointer, 3 leaving. */
  state: 0 | 1 | 2 | 3;
  rest: number;
  /** The flower it's heading for (a cell index), or -1. */
  target: number;
  scared: number;
}

interface Firefly {
  x: number;
  y: number;
  seed: number;
  period: number;
  offset: number;
  fade: number;
  leaving: boolean;
}

interface Bird {
  x: number;
  y: number;
  phase: number;
}

interface Flock {
  dir: number;
  speed: number;
  birds: Bird[];
}

interface Mote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  g: number;
  kind: "puff" | "seed" | "splash";
}

interface Leaf {
  x: number;
  y: number;
  ground: number;
  phase: number;
  life: number;
}

interface Drop {
  x: number;
  y: number;
  vy: number;
  ground: number;
}

interface Ring {
  x: number;
  y: number;
  age: number;
  s: number;
}

interface Cloud {
  x: number;
  y: number;
  w: number;
  h: number;
  speed: number;
  seed: number;
  puffs: { x: number; y: number; r: number }[];
}

interface Hole {
  x: number;
  y: number;
  r: number;
  age: number;
}

const BUTTERFLIES: RGB[] = [
  [244, 238, 216],
  [242, 210, 96],
  [166, 188, 240],
  [236, 168, 92],
];
const FLOWER_COLOURS: RGB[] = [
  [242, 238, 224],
  [242, 206, 80],
  [214, 150, 196],
  [160, 146, 226],
];
const FIREFLY: RGB = [236, 244, 150];

const SKY_DABS = ["-", "-", "·", "~", "-", ".", "-", "_"];
/** Inside a cloud, from its lit top (round marks) to its shaded, flat base. */
const CLOUD_IN = ["·", "·", ".", "·", ":", ".", "-", "_"];
const FAR_HILL = [".", "·", ":", ".", "·", "."];
const NEAR_HILL = [";", ":", ",", ".", ":", "·"];
/** Leaves: small curled marks. Not &, % or @: a crown of those reads as a cartoon swearing. */
const LEAVES = ["’", "‘", "*", "°", "o", "c", "e", "’", "*", "ø", "s", "‘"];
/** The water's marks, calm to lively; the last is a ring passing. */
const WATER = [".", "-", "~", "-", "~", "o"];
const STARS = [".", "·", "+", "*"];

const CHARS = [
  ...new Set([
    ...SKY_DABS,
    ...CLOUD_IN,
    ...FAR_HILL,
    ...NEAR_HILL,
    ...LEAVES,
    ...WATER,
    ...STARS,
    ...FLOWERS.flatMap((f) => f.heads),
    ...BLADES,
    "'",
    ",",
    ".",
    "`",
    "ı",
    ":",
    ";",
    "|",
    "l",
    "!",
    "i",
    "/",
    "\\",
    "_",
    "¡",
    "ж",
    "•",
    "v",
    "^",
    "-",
    "o",
  ]),
];

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

/** Cells of the field are kept in flat arrays: it's thousands of them, every frame. */
interface Cells {
  n: number;
  x: Float32Array;
  y: Float32Array;
  size: Float32Array;
  depth: Float32Array;
  phase: Float32Array;
  tall: Float32Array;
  glyph: Int16Array;
  /** -1 grass, 0–3 a flower's kind. */
  kind: Int8Array;
  head: Int16Array;
  /** Where each row starts, and one past the last. */
  rowStart: Int32Array;
}

interface Piece {
  x: number;
  y: number;
  angle: number;
  /** Height up the tree, 0–1: the higher, the more it sways. */
  up: number;
  g: number;
  size: number;
  shade: number;
}

export class Meadow {
  private root: HTMLElement;
  private cv: HTMLCanvasElement[];
  private cx: CanvasRenderingContext2D[];
  private hooks: MeadowHooks;
  private glyphs = new Glyphs();
  private id: Record<string, number> = {};

  // size
  private W = 0;
  private H = 0;
  private dpr = 1;
  private narrow = false;
  private yh = 0;
  private quality = 0;
  private costs: number[] = [];

  // time
  private t = 0;
  private frame = 0;
  private lastTick = 0;
  private frontPacer = new FramePacer();
  private backPacer = new FramePacer();
  private born = -1;
  private reduced: boolean;
  private visible = true;
  private onScreen = true;
  private resting = false;
  private dead = false;
  private cleanups: (() => void)[] = [];

  // the day
  private hour = 12;
  private from = 12;
  private span = 0;
  private travelAt = 0;
  private travelFor = 0;
  private rain = 0;
  private rainTo = 0;
  private air: Air = airAt(12);
  private airHour = 12;
  private airRain = 0;
  private moon = 0.5;
  private life = 1;
  private paper = false;
  private seed = 1;

  // geometry
  private rows: Row[] = [];
  private cells: Cells | null = null;
  private treeRow = 0;
  private farRidge = new Float32Array(0);
  private nearRidge = new Float32Array(0);
  private pond: Pond = { cx: 0, cy: 0, rx: 1, ry: 1 };
  private water: { x: number; y: number; size: number; h: number }[] = [];
  private treeBase = { x: 0, y: 0, h: 1, size: 9 };
  private bark: Piece[] = [];
  private leaves: Piece[] = [];
  private stars: { x: number; y: number; b: number; g: number }[] = [];
  private ss = 8;

  // the colour field
  private field: HTMLCanvasElement;
  private fctx: CanvasRenderingContext2D;
  private fimg: ImageData | null = null;
  private FS = 6;
  private FW = 0;
  private FH = 0;
  private patch = new Float32Array(0);
  private hue = new Float32Array(0);
  /** How much cloud there is over each cell of the colour field, worked out once a sky frame. */
  private clouded = new Float32Array(0);
  private cloudLit = new Float32Array(0);

  // things that move
  private touch = new TouchField(64, 16);
  private clouds: Cloud[] = [];
  private holes: Hole[] = [];
  private motes: Mote[] = [];
  private flies: Fly[] = [];
  private fireflies: Firefly[] = [];
  private flock: Flock | null = null;
  private nextFlock = 8;
  private falling: Leaf[] = [];
  private nextLeaf = 6;
  private drops: Drop[] = [];
  private rings: Ring[] = [];
  private shiver = 0;
  private heads: {
    x: number;
    y: number;
    angle: number;
    kind: number;
    size: number;
    depth: number;
    g: number;
    far: boolean;
  }[] = [];

  // the hand
  private pointer = { x: -1, y: -1, vx: 0, inside: false, still: 0, lastMove: 0 };
  private press: { x: number; y: number; at: number; moved: boolean; breeze: boolean } | null = null;
  private brushed = 0;
  private perchedAt = -1e9;

  constructor(root: HTMLElement, canvases: HTMLCanvasElement[], hooks: MeadowHooks) {
    this.root = root;
    this.cv = canvases;
    this.cx = canvases.map((c) => c.getContext("2d")!);
    this.hooks = hooks;
    this.field = document.createElement("canvas");
    this.fctx = this.field.getContext("2d", { willReadFrequently: true })!;
    for (const ch of CHARS) this.id[ch] = this.glyphs.id(ch);
    this.seed = 1 + Math.floor(Math.random() * 1000);
    this.moon = moonPhase(Date.now());
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    this.reduced = media.matches;
    if ((navigator.hardwareConcurrency ?? 8) <= 4) this.quality = 1;

    const resize = new ResizeObserver(() => this.layout());
    resize.observe(root);
    const seen = new IntersectionObserver(([entry]) => {
      this.onScreen = entry.isIntersecting;
      this.wake();
    });
    seen.observe(root);
    const theme = new MutationObserver(() => {
      this.readTheme();
      this.wake();
    });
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
    root.addEventListener("pointermove", this.onMove);
    root.addEventListener("pointerdown", this.onDown);
    root.addEventListener("pointerup", this.onUp);
    root.addEventListener("pointercancel", this.onLeave);
    root.addEventListener("pointerleave", this.onLeave);
    this.cleanups.push(
      () => resize.disconnect(),
      () => seen.disconnect(),
      () => theme.disconnect(),
      () => document.removeEventListener("visibilitychange", onVisibility),
      () => media.removeEventListener("change", onMotion),
      () => root.removeEventListener("pointermove", this.onMove),
      () => root.removeEventListener("pointerdown", this.onDown),
      () => root.removeEventListener("pointerup", this.onUp),
      () => root.removeEventListener("pointercancel", this.onLeave),
      () => root.removeEventListener("pointerleave", this.onLeave),
    );
    // the glyphs are drawn in the site's own face: once it has every character, draw them again
    void document.fonts?.load(`16px ${FONT}`, CHARS.join("")).then(() => {
      if (this.dead) return;
      this.glyphs.flush();
      this.wake();
    });
    this.readTheme();
    this.layout();
  }

  destroy() {
    this.dead = true;
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.cleanups.forEach((fn) => fn());
  }

  // ───────── what the view tells it ─────────

  /** Go to an hour: at once, or travelling forward through the day for `seconds`. */
  setHour(hour: number, seconds = 0) {
    const now = performance.now();
    const current = this.currentHour(now);
    if (seconds <= 0 || this.reduced || this.born < 0) {
      this.hour = wrap(hour);
      this.span = 0;
      this.travelFor = 0;
    } else {
      this.from = current;
      this.span = forward(current, hour);
      this.travelAt = now;
      this.travelFor = seconds * 1000;
    }
    this.refreshAir();
    this.wake();
  }

  setRain(on: boolean) {
    this.rainTo = on ? 1 : 0;
    if (this.reduced) this.rain = this.rainTo;
    this.wake();
  }

  /** How much life there is: more butterflies at higher effort. */
  setLife(life: number) {
    this.life = life;
  }

  /** Stops drawing, keeping the last frame: someone went outside. */
  setResting(on: boolean) {
    this.resting = on;
    this.wake();
  }

  /** From the keyboard: a ripple in the middle, or a breeze blowing one way. */
  key(kind: "ripple" | "east" | "west") {
    if (!this.cells) return;
    if (kind === "ripple") {
      this.touch.ripple(0.5, 0.55, 1.2);
      this.hooks.onTouch?.("ripple", 1);
      this.hooks.onMoment?.("ripple", this.W * 0.5, this.yh + (this.H - this.yh) * 0.4);
    } else {
      // a breeze leans everything away from where it comes from
      this.touch.breeze(kind === "east" ? 0.02 : 0.98, 0.5, 9, 0.9);
      this.hooks.onTouch?.("breeze", 0.8);
    }
    this.wake();
  }

  /** How much of a gust is passing, for the ambience: 0–1. */
  gust(): number {
    return gustAt(0.5, 0.6, this.t);
  }

  hourNow(): number {
    return this.currentHour(performance.now());
  }

  private currentHour(now: number): number {
    if (this.travelFor <= 0) return this.hour;
    const p = (now - this.travelAt) / this.travelFor;
    if (p >= 1) {
      this.hour = wrap(this.from + this.span);
      this.travelFor = 0;
      return this.hour;
    }
    // light changes slowly at first, then with intent, then settles
    const e = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
    this.hour = wrap(this.from + this.span * e);
    return this.hour;
  }

  /** The air changes only with the hour and the rain: working it out is not something to do on every frame. */
  private refreshAir() {
    if (this.hour === this.airHour && this.rain === this.airRain) return;
    this.airHour = this.hour;
    this.airRain = this.rain;
    this.air = airAt(this.hour, this.rain);
  }

  // ───────── layout ─────────

  private readTheme() {
    const bg = getComputedStyle(this.root).getPropertyValue("--bg").trim();
    const m = /^#?([0-9a-f]{6})$/i.exec(bg);
    if (!m) {
      this.paper = false;
      return;
    }
    const v = parseInt(m[1], 16);
    const l = 0.3 * (v >> 16) + 0.59 * ((v >> 8) & 255) + 0.11 * (v & 255);
    this.paper = l > 140;
  }

  /** On paper, light colours become inks of the same hue. */
  private ink(c: RGB): RGB {
    if (!this.paper) return c;
    const l = 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2];
    const k = l > 96 ? (96 / l) * 0.92 : 0.92;
    return [c[0] * k, c[1] * k, c[2] * k];
  }

  private layout() {
    const W = this.root.clientWidth;
    const H = this.root.clientHeight;
    if (W < 40 || H < 40) return;
    const caps = [2, 1.5, 1.25, 1];
    this.dpr = Math.min(caps[this.quality] ?? 1, window.devicePixelRatio || 1);
    this.W = W;
    this.H = H;
    this.narrow = W < 640;
    for (const c of this.cv) {
      c.width = Math.round(W * this.dpr);
      c.height = Math.round(H * this.dpr);
      c.style.width = `${W}px`;
      c.style.height = `${H}px`;
    }
    const yh = Math.round(H * (this.narrow ? 0.44 : 0.46));
    this.yh = yh;
    this.ss = this.narrow ? 7 : 8;

    // the hills: a far range and a near one, low and rolling
    const s = this.seed;
    this.farRidge = new Float32Array(W + 2);
    this.nearRidge = new Float32Array(W + 2);
    // rolling hills: a few rounded ones overlapping, a little unevenness on top
    const bumps = (n: number, salt: number, lo: number, hi: number) =>
      Array.from({ length: n }, (_, i) => ({
        c: (i + 0.2 + 0.6 * hash2(i, s, salt)) / n,
        w: 0.16 + 0.2 * hash2(i, s, salt + 1),
        h: lo + (hi - lo) * hash2(i, s, salt + 2),
      }));
    const far = bumps(4, 81, 0.05, 0.12);
    const near = bumps(3, 85, 0.025, 0.06);
    const rise = (list: { c: number; w: number; h: number }[], u: number) =>
      list.reduce((m, b) => Math.max(m, b.h * Math.exp(-(((u - b.c) / b.w) ** 2))), 0);
    for (let x = 0; x <= W + 1; x++) {
      const u = x / W;
      this.farRidge[x] = yh - H * (0.03 + rise(far, u) + 0.008 * noise(u * 14 + s, 1.5, 82));
      this.nearRidge[x] = yh - H * (0.008 + rise(near, u) + 0.005 * noise(u * 18, 3.5, 84));
    }

    // the field, row by row
    const small = this.narrow ? 5.5 : 6;
    const large = this.narrow ? 19 : Math.min(26, 18 + W / 220);
    this.rows = meadowRows(yh, H, small, large, 0.8);
    // a budget of blades, whatever the size of the screen: past it, the field is set a little looser
    const looseness = (d: number) => 1.7 - 0.75 * Math.min(1, d * 1.4);
    const wanted = this.rows.reduce((n, row) => n + W / (row.size * ADVANCE * looseness(row.depth)), 0);
    const budget = [3600, 3000, 2400, 1800][this.quality] ?? 1800;
    const loosen = Math.max(1, wanted / budget);
    const treeX = W * (this.narrow ? 0.74 : 0.77 + (hash2(s, 1, 3) - 0.5) * 0.04);
    const treeDepth = 0.15;
    this.treeRow = this.rows.findIndex((r) => r.depth >= treeDepth);
    const tr = this.rows[Math.max(0, this.treeRow)];
    const pondDepth = 0.4;
    const pondY = yh + (H - yh) * pondDepth;
    const prx = W * (this.narrow ? 0.2 : 0.13);
    this.pond = { cx: W * (this.narrow ? 0.3 : 0.27), cy: pondY, rx: prx, ry: Math.max(16, prx * 0.23) };
    this.water = [];

    const xs: number[] = [];
    const ys: number[] = [];
    const sizes: number[] = [];
    const depths: number[] = [];
    const phases: number[] = [];
    const talls: number[] = [];
    const glyphs: number[] = [];
    const kinds: number[] = [];
    const headsG: number[] = [];
    const rowStart: number[] = [];
    this.rows.forEach((row, r) => {
      rowStart.push(xs.length);
      // far rows are set looser: at that size a blade is texture, and too much of it is a grey slab
      const spread = looseness(row.depth) * loosen;
      const cw = row.size * ADVANCE * spread;
      const cols = Math.ceil(W / cw) + 1;
      for (let c = 0; c < cols; c++) {
        const h = hash2(c, r, 7 + s);
        // nearer rows are scattered more, so the field doesn't read as lines of text
        const x = (c + 0.5 + (hash2(c, r, 8) - 0.5) * (0.5 + 0.45 * row.depth)) * cw;
        const y = row.y + (hash2(c, r, 9) - 0.5) * row.size * (0.16 + 0.5 * row.depth);
        const wet = inPond(this.pond, x, y);
        if (wet < 1) continue;
        const flower = flowerAt(x / W, row.depth, hash2(c, r, 10), s);
        const shore = wet < 1.22 ? 1.35 : 1;
        xs.push(x);
        ys.push(y);
        sizes.push(row.size);
        depths.push(row.depth);
        phases.push(hash2(c, r, 11));
        kinds.push(flower);
        if (flower >= 0) {
          const f = FLOWERS[flower];
          talls.push(f.tall * (0.85 + 0.3 * hash2(c, r, 12)));
          glyphs.push(this.id[hash2(c, r, 13) < 0.5 ? "│" : "|"]);
          headsG.push(this.id[f.heads[Math.floor(hash2(c, r, 14) * f.heads.length)]]);
        } else {
          talls.push((0.62 + 0.9 * Math.pow(hash2(c, r, 12), 1.5)) * shore);
          glyphs.push(this.id[bladeGlyph(h, row.depth)]);
          headsG.push(0);
        }
      }
    });
    rowStart.push(xs.length);
    // the water has a lattice of its own, closer than the grass: a surface, not a field
    const p = this.pond;
    for (let y = p.cy - p.ry, j = 0; y <= p.cy + p.ry; j++) {
      const depth = (y - yh) / (H - yh);
      const size = small + (large - small) * Math.pow(Math.max(0, depth), 1.35);
      for (let x = p.cx - p.rx; x <= p.cx + p.rx; x += size * 0.5) {
        const xx = x + (j & 1 ? size * 0.25 : 0);
        if (inPond(p, xx, y) < 0.98) this.water.push({ x: xx, y, size, h: hash2(Math.round(xx), j, 15) });
      }
      y += size * 0.42;
    }
    this.cells = {
      n: xs.length,
      x: Float32Array.from(xs),
      y: Float32Array.from(ys),
      size: Float32Array.from(sizes),
      depth: Float32Array.from(depths),
      phase: Float32Array.from(phases),
      tall: Float32Array.from(talls),
      glyph: Int16Array.from(glyphs),
      kind: Int8Array.from(kinds),
      head: Int16Array.from(headsG),
      rowStart: Int32Array.from(rowStart),
    };

    this.layoutTree(treeX, tr ? tr.y : yh + 20);
    this.layoutSky();

    // the colour field, and the parts of it that never change
    this.FS = this.narrow ? 5 : 6;
    this.FW = Math.ceil(W / this.FS);
    this.FH = Math.ceil(H / this.FS);
    this.field.width = this.FW;
    this.field.height = this.FH;
    this.fimg = this.fctx.createImageData(this.FW, this.FH);
    this.patch = new Float32Array(this.FW * this.FH);
    this.hue = new Float32Array(this.FW * this.FH);
    this.clouded = new Float32Array(this.FW * this.FH);
    this.cloudLit = new Float32Array(this.FW * this.FH);
    for (let fy = 0; fy < this.FH; fy++) {
      const y = (fy + 0.5) * this.FS;
      const d = Math.max(0, (y - yh) / (H - yh));
      for (let fx = 0; fx < this.FW; fx++) {
        const u = ((fx + 0.5) * this.FS) / W;
        const i = fy * this.FW + fx;
        // drifts of light and dark, and of colour, larger nearer: a painter's patches
        this.patch[i] = noise(u * 3.4 + s, d * 2.8 + s, 51) * 0.75 + noise(u * 11, d * 9, 52) * 0.25;
        this.hue[i] = noise(u * 6.5 + s * 2, d * 5, 53);
      }
    }
    this.touch = new TouchField(this.narrow ? 40 : 72, this.narrow ? 14 : 16);
    this.glyphs.flush();
    this.backPacer = new FramePacer();
    this.frontPacer = new FramePacer();
    this.wake();
  }

  private layoutTree(bx: number, by: number) {
    const H = this.H;
    const th = Math.min(H * (this.narrow ? 0.44 : 0.52), this.W * 0.38, by - H * 0.07);
    const size = Math.max(7.5, Math.min(12, th * 0.034));
    this.treeBase = { x: bx, y: by, h: th, size };
    const tree = growTree(this.seed);
    this.bark = [];
    for (const b of tree.branches) {
      const dx = (b.x1 - b.x0) * th;
      const dy = (b.y1 - b.y0) * th;
      const len = Math.hypot(dx, dy);
      const steps = Math.max(1, Math.round(len / (size * 0.62)));
      const thick = b.w * th;
      const strands = Math.max(1, Math.min(5, Math.round(thick / (size * 0.36))));
      const angle = Math.atan2(dx, dy);
      const nx = Math.cos(angle);
      const ny = Math.sin(angle);
      for (let s = 0; s < strands; s++) {
        const off = (s - (strands - 1) / 2) * size * 0.38;
        for (let i = 0; i < steps; i++) {
          const f = (i + 0.5) / steps;
          // the trunk narrows as it goes up
          const taper = 1 - f * 0.35;
          const x = b.x0 * th + dx * f + off * nx * taper;
          const y = -(b.y0 * th + dy * f) + off * ny * taper;
          this.bark.push({
            x,
            y: y + size * 0.4,
            angle,
            up: -y / th,
            g: this.id[b.depth >= 2 ? "|" : "│"],
            size: size * (b.depth === 0 ? 1.05 : 0.95),
            shade: strands > 1 ? (s - (strands - 1) / 2) / strands : 0,
          });
        }
      }
    }
    // leaves on a lattice, so where clumps overlap the crown doesn't thicken
    const sx = size * 0.68;
    const sy = size * 0.84;
    const taken = new Set<number>();
    this.leaves = [];
    let cxSum = 0;
    let cySum = 0;
    for (const c of tree.clumps) {
      cxSum += c.x;
      cySum += c.y;
    }
    const ccx = (cxSum / Math.max(1, tree.clumps.length)) * th;
    const ccy = -(cySum / Math.max(1, tree.clumps.length)) * th;
    for (const c of tree.clumps) {
      const x0 = c.x * th;
      const y0 = -c.y * th;
      const r = c.r * th;
      for (let j = Math.floor((y0 - r) / sy); j <= Math.ceil((y0 + r) / sy); j++) {
        for (let i = Math.floor((x0 - r) / sx); i <= Math.ceil((x0 + r) / sx); i++) {
          const key = (j + 512) * 2048 + (i + 1024);
          if (taken.has(key)) continue;
          const jx = (hash2(i, j, 31) - 0.5) * sx * 0.7;
          const jy = (hash2(i, j, 32) - 0.5) * sy * 0.6;
          const x = i * sx + jx;
          const y = j * sy + jy;
          const d = Math.hypot(x - x0, (y - y0) * 1.1) / r;
          const edge = 0.78 + 0.34 * noise(x * 0.05, y * 0.05, 33);
          if (d > edge) continue;
          // gaps in the crown, where the sky shows through
          if (noise(x * 0.06 + 3, y * 0.07, 34) < 0.22) continue;
          taken.add(key);
          const h = hash2(i, j, 35);
          // lit from above and from the sun's side (decided per frame), darker underneath and inside
          const ny = (y - ccy) / (th * 0.3);
          const inner = 1 - Math.min(1, Math.hypot(x - ccx, y - ccy) / (th * 0.38));
          this.leaves.push({
            x,
            y,
            angle: (x - ccx) / (th * 0.4),
            up: -y / th,
            g: this.id[LEAVES[Math.floor(h * LEAVES.length)]],
            size: size * (0.88 + 0.24 * hash2(i, j, 36)),
            shade: clamp01(0.62 - 0.32 * ny - 0.3 * inner + (h - 0.5) * 0.25),
          });
        }
      }
    }
  }

  private layoutSky() {
    const { W, yh } = this;
    const s = this.seed;
    this.stars = [];
    const sw = this.ss * ADVANCE * 1.3;
    const sh = this.ss * 1.2;
    for (let r = 0; r * sh < yh * 0.86; r++) {
      for (let c = 0; c * sw < W; c++) {
        const h = hash2(c, r, 71 + s);
        if (h > 0.026) continue;
        const b = hash2(c, r, 72);
        this.stars.push({
          x: (c + hash2(c, r, 73)) * sw,
          y: (r + hash2(c, r, 74)) * sh,
          b,
          g: this.id[STARS[b > 0.96 ? 3 : b > 0.85 ? 2 : b > 0.4 ? 1 : 0]],
        });
      }
    }
    // clouds: a handful, spread across the sky; how many show depends on the air
    this.clouds = [];
    const count = Math.max(4, Math.min(9, Math.round(W / 150)));
    for (let i = 0; i < count; i++) {
      const w = (this.narrow ? 70 : 100) + hash2(i, s, 41) * (this.narrow ? 90 : 150);
      const puffs = [];
      const n = 4 + Math.floor(hash2(i, s, 42) * 3);
      for (let p = 0; p < n; p++) {
        const px = (p / (n - 1) - 0.5) * 1.3 + (hash2(i, p, 43) - 0.5) * 0.2;
        puffs.push({
          x: px,
          y: -0.1 - (1 - Math.abs(px)) * 0.55 * hash2(i, p, 44),
          r: 0.32 + (1 - Math.abs(px)) * 0.34 * (0.6 + 0.4 * hash2(i, p, 45)),
        });
      }
      this.clouds.push({
        x: ((i + hash2(i, s, 46) * 0.8) / count) * (W + 300) - 150,
        y: yh * (0.3 + 0.42 * hash2(i, s, 47)),
        w,
        h: w * (0.42 + 0.14 * hash2(i, s, 48)),
        speed: 4 + hash2(i, s, 49) * 5,
        seed: i * 13.7 + s,
        puffs,
      });
    }
  }

  // ───────── the loop ─────────

  private wake() {
    if (this.frame || this.dead) return;
    if (!this.visible || !this.onScreen || !this.cells || this.W === 0) return;
    this.lastTick = performance.now();
    this.frame = requestAnimationFrame(this.tick);
  }

  private moving(now: number): boolean {
    if (this.resting) return false;
    if (this.born < 0 || now - this.born < 3200) return true;
    if (!this.reduced) return true;
    return (
      this.touch.awake ||
      this.travelFor > 0 ||
      Math.abs(this.rain - this.rainTo) > 0.001 ||
      this.motes.length > 0 ||
      this.rings.length > 0 ||
      this.shiver > 0.01 ||
      this.holes.some((h) => h.age < 30)
    );
  }

  private tick = () => {
    this.frame = 0;
    if (this.dead || !this.visible || !this.onScreen || !this.cells) return;
    const now = performance.now();
    if (this.born < 0) this.born = this.reduced ? now - 10_000 : now;
    const dt = Math.min(0.1, (now - this.lastTick) / 1000);
    this.lastTick = now;
    this.advance(dt, now);
    // smooth while a hand is in the grass; calmer, and cheaper, when it's only being looked at
    const touching = now - this.pointer.lastMove < 4000 || this.press !== null;
    const fps = this.quality >= 2 ? 15 : touching ? 30 : 20;
    // the sky and the colour of everything at 12 frames a second; faster while the light is travelling
    if (this.backPacer.due(now, 1000 / (this.travelFor > 0 ? 30 : 12))) {
      this.computeField(0);
      this.drawBack(now);
    }
    if (this.frontPacer.due(now, 1000 / fps)) {
      const start = performance.now();
      this.drawFront(now);
      this.measure(performance.now() - start);
    }
    // drawing smaller (see measure) wakes the loop itself: never start a second one beside it
    if (this.moving(now)) {
      if (!this.frame) this.frame = requestAnimationFrame(this.tick);
    } else {
      // one last frame, so a resting scene is exactly where it stopped
      this.computeField(0);
      this.drawBack(now);
      this.drawFront(now);
    }
  };

  /** If drawing takes too long, draw less often and at a lower resolution. */
  private measure(ms: number) {
    this.costs.push(ms);
    if (this.costs.length < 40) return;
    const avg = this.costs.reduce((a, b) => a + b, 0) / this.costs.length;
    this.costs = [];
    if (avg > 13 && this.quality < 3) {
      this.quality++;
      this.layout();
    }
  }

  private advance(dt: number, now: number) {
    this.currentHour(now);
    if (this.rain !== this.rainTo) {
      const step = dt / 6;
      this.rain =
        this.rain < this.rainTo
          ? Math.min(this.rainTo, this.rain + step)
          : Math.max(this.rainTo, this.rain - step);
    }
    this.refreshAir();
    if (!this.reduced) this.t += dt;
    this.touch.step(dt);
    this.shiver *= Math.exp(-dt * 2.2);
    for (const h of this.holes) h.age += dt;
    this.holes = this.holes.filter((h) => h.age < 40);
    if (!this.reduced)
      for (const c of this.clouds) {
        c.x += c.speed * dt * (1 + this.rain * 0.6);
        if (c.x - c.w * 1.4 > this.W) c.x = -c.w * 1.4;
      }
    // a breeze, while the hand is held still on the field
    const p = this.press;
    if (p && !p.moved && now - p.at > 450 && p.y > this.yh) {
      if (!p.breeze) {
        p.breeze = true;
        this.hooks.onMoment?.("breeze", p.x, p.y);
      }
      const ramp = Math.min(1, (now - p.at - 450) / 1500);
      this.touch.breeze(p.x / this.W, (p.y - this.yh) / (this.H - this.yh), 4 * ramp * dt * 10);
      this.hooks.onTouch?.("breeze", ramp);
      if (Math.random() < dt * 14 * ramp)
        this.motes.push({
          x: p.x + (Math.random() - 0.5) * 20,
          y: p.y - 8,
          vx: (Math.random() - 0.5) * 120,
          vy: -20 - Math.random() * 40,
          life: 0,
          max: 1.6,
          g: this.id["'"],
          kind: "seed",
        });
    }
    for (const m of this.motes) {
      m.life += dt;
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      m.vx *= Math.exp(-dt * 0.8);
      if (m.kind === "splash") m.vy += 200 * dt;
    }
    this.motes = this.motes.filter((m) => m.life < m.max);
    for (const r of this.rings) r.age += dt;
    this.rings = this.rings.filter((r) => r.age < 2.6);
    if (this.pointer.inside) this.pointer.still += dt;
    if (!this.reduced && this.born >= 0 && now - this.born > 2200) this.creatures(dt, now);
    else if (this.reduced) {
      // still rain: the drops stand where they are
      const want = Math.round(this.rain * (this.narrow ? 70 : 150));
      while (this.drops.length < want)
        this.drops.push({ x: Math.random() * this.W, y: Math.random() * this.H, vy: 450, ground: this.H });
      if (this.drops.length > want) this.drops.length = want;
    }
  }

  // ───────── creatures ─────────

  private creatures(dt: number, now: number) {
    const { W, H, yh, air } = this;
    const t = this.t;
    // butterflies
    const want = Math.round(air.butterflies * (1.4 + this.life * 0.8));
    const flying = this.flies.filter((f) => f.state !== 3);
    if (flying.length < want && Math.random() < dt * 0.3) {
      const left = Math.random() < 0.5;
      this.flies.push({
        x: left ? -12 : W + 12,
        y: yh + (H - yh) * (0.1 + Math.random() * 0.5),
        vx: left ? 40 : -40,
        vy: 0,
        phase: Math.random() * 6,
        seed: Math.random() * 100,
        colour: BUTTERFLIES[Math.floor(Math.random() * BUTTERFLIES.length)],
        state: 0,
        rest: 0,
        target: -1,
        scared: 0,
      });
    } else if (flying.length > want) flying[0].state = 3;
    const P = this.pointer;
    for (const f of this.flies) {
      f.phase += dt * (f.state === 1 || f.state === 2 ? 2.2 : 16);
      f.scared = Math.max(0, f.scared - dt);
      if (f.state === 1 || f.state === 2) {
        f.rest -= dt;
        if (f.state === 2) {
          // resting on the pointer: it leaves as soon as the hand moves
          if (!P.inside || Math.hypot(P.x - f.x, P.y - 6 - f.y) > 10) this.startle(f, P.x, P.y);
        } else {
          const c = this.cells!;
          const head = this.headOf(f.target);
          if (head) {
            f.x = head.x;
            f.y = head.y - c.size[f.target] * 0.25;
          }
          if (f.rest <= 0) {
            f.state = 0;
            f.target = -1;
            f.vy = -30;
          }
        }
        if (P.inside && Math.hypot(P.x - f.x, P.y - f.y) < 50 && Math.abs(P.vx) > 260)
          this.startle(f, P.x, P.y);
        continue;
      }
      // flying: wander, sometimes to a flower, sometimes to a still hand
      const a = noise(f.seed, t * 0.35, 21) * Math.PI * 4;
      let ax = Math.cos(a) * 60;
      let ay = Math.sin(a) * 45 + Math.sin(f.phase * 0.5) * 30;
      if (f.state === 3) {
        ax += (f.x < W / 2 ? -1 : 1) * 120;
        ay -= 40;
      } else if (f.target === -2) {
        // heading for the pointer
        if (!P.inside) f.target = -1;
        else {
          const dx = P.x - f.x;
          const dy = P.y - 6 - f.y;
          const d = Math.hypot(dx, dy);
          if (d < 6) {
            f.state = 2;
            f.x = P.x;
            f.y = P.y - 6;
            f.vx = f.vy = 0;
            this.perchedAt = now;
            this.hooks.onMoment?.("butterfly", f.x, f.y);
            continue;
          }
          ax += (dx / d) * 160;
          ay += (dy / d) * 160;
        }
      } else if (f.target >= 0) {
        const head = this.headOf(f.target);
        if (!head) f.target = -1;
        else {
          const dx = head.x - f.x;
          const dy = head.y - f.y;
          const d = Math.hypot(dx, dy);
          if (d < 5) {
            f.state = 1;
            f.rest = 3 + Math.random() * 7;
            f.vx = f.vy = 0;
            continue;
          }
          ax += (dx / d) * 110;
          ay += (dy / d) * 110;
        }
      } else if (f.scared <= 0) {
        if (
          P.inside &&
          P.still > 3 &&
          P.y > yh &&
          now - this.perchedAt > 25_000 &&
          !this.flies.some((o) => o.target === -2 || o.state === 2)
        )
          f.target = -2;
        else if (Math.random() < dt * 0.12) f.target = this.nearFlower(f.x, f.y);
      }
      // keep to the meadow's air
      if (f.state !== 3) {
        if (f.y < yh - (H - yh) * 0.25) ay += 80;
        if (f.y > H - 20) ay -= 120;
        if (f.x < 20) ax += 80;
        if (f.x > W - 20) ax -= 80;
      }
      f.vx += ax * dt;
      f.vy += ay * dt;
      const sp = Math.hypot(f.vx, f.vy);
      const max = f.scared > 0 ? 150 : 55;
      if (sp > max) {
        f.vx *= max / sp;
        f.vy *= max / sp;
      }
      f.x += f.vx * dt;
      f.y += f.vy * dt;
    }
    this.flies = this.flies.filter((f) => !(f.state === 3 && (f.x < -40 || f.x > W + 40 || f.y < -40)));

    // fireflies
    const glow = Math.round(air.fireflies * (9 + this.life * 3));
    const lit = this.fireflies.filter((f) => !f.leaving);
    if (lit.length < glow && Math.random() < dt * 2)
      this.fireflies.push({
        x: Math.random() * W,
        y: yh + (H - yh) * (0.1 + Math.random() * 0.8),
        seed: Math.random() * 100,
        period: 3 + Math.random() * 4,
        offset: Math.random() * 10,
        fade: 0,
        leaving: false,
      });
    else if (lit.length > glow) lit[0].leaving = true;
    for (const f of this.fireflies) {
      f.fade = Math.max(0, Math.min(1, f.fade + (f.leaving ? -dt * 0.5 : dt * 0.5)));
      const a = noise(f.seed, t * 0.2, 25) * Math.PI * 4;
      f.x += Math.cos(a) * 9 * dt;
      f.y += Math.sin(a) * 6 * dt;
      if (P.inside && Math.hypot(P.x - f.x, P.y - f.y) < 90) {
        // curious, but not too close
        const d = Math.hypot(P.x - f.x, P.y - f.y);
        const pull = d > 40 ? 6 : -14;
        f.x += ((P.x - f.x) / d) * pull * dt;
        f.y += ((P.y - f.y) / d) * pull * dt;
      }
    }
    this.fireflies = this.fireflies.filter((f) => !(f.leaving && f.fade <= 0));

    // birds, now and then
    if (!this.flock && air.birds > 0.15 && t > this.nextFlock) {
      const dir = Math.random() < 0.5 ? 1 : -1;
      const n = 2 + Math.floor(Math.random() * 4);
      const y0 = yh * (0.18 + Math.random() * 0.4);
      const birds: Bird[] = [];
      for (let i = 0; i < n; i++)
        birds.push({
          x: (dir > 0 ? -20 : W + 20) - dir * i * 13,
          y: y0 + Math.ceil(i / 2) * 6 * (i % 2 ? 1 : -1) * 0.8 + (Math.random() - 0.5) * 4,
          phase: Math.random() * 6,
        });
      this.flock = { dir, speed: 38 + Math.random() * 26, birds };
    }
    if (this.flock) {
      const fl = this.flock;
      for (const b of fl.birds) {
        b.x += fl.dir * fl.speed * dt;
        b.y += Math.sin(t * 0.7 + b.phase) * 3 * dt;
        b.phase += dt * 7;
      }
      if (fl.birds.every((b) => b.x < -40 || b.x > W + 40)) {
        this.flock = null;
        this.nextFlock = t + (22 + Math.random() * 40) / Math.max(0.3, air.birds);
      }
    }

    // a leaf, now and then, more of them as the light gets low
    if (this.leaves.length && t > this.nextLeaf && air.light > 0.6) {
      this.dropLeaf();
      this.nextLeaf = t + 7 + Math.random() * 14 - air.warm * 4;
    }
    const breeze = wind(0.7, 0.2, t, 0.5, 0);
    for (const l of this.falling) {
      if (l.y < l.ground) {
        l.y += (15 + Math.sin(l.phase) * 7) * dt;
        l.x += (Math.sin(t * 1.6 + l.phase) * 20 + breeze * 22) * dt;
        l.phase += dt * 2.4;
      } else l.life += dt;
    }
    this.falling = this.falling.filter((l) => l.life < 8);

    // rain
    const want2 = Math.round(this.rain * (this.narrow ? 70 : 150));
    while (this.drops.length < want2)
      this.drops.push({
        x: Math.random() * (W + 60) - 30,
        y: -Math.random() * H * 0.6,
        vy: 380 + Math.random() * 160,
        ground: yh + Math.pow(Math.random(), 0.8) * (H - yh),
      });
    const slant = 40 + 30 * this.rain;
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const d = this.drops[i];
      d.y += d.vy * dt;
      d.x += slant * dt;
      if (d.y < d.ground) continue;
      if (inPond(this.pond, d.x, d.y) < 1) this.rings.push({ x: d.x, y: d.y, age: 0, s: 0.45 });
      else if (Math.random() < 0.6)
        for (let k = 0; k < 2; k++)
          this.motes.push({
            x: d.x,
            y: d.y,
            vx: (Math.random() - 0.5) * 40,
            vy: -30 - Math.random() * 30,
            life: 0,
            max: 0.22,
            g: this.id["."],
            kind: "splash",
          });
      if (this.drops.length > want2) this.drops.splice(i, 1);
      else {
        d.x = Math.random() * (W + 60) - 60;
        d.y = -10 - Math.random() * 40;
        d.ground = yh + Math.pow(Math.random(), 0.8) * (H - yh);
      }
    }
  }

  private startle(f: Fly, x: number, y: number) {
    const dx = f.x - x;
    const dy = f.y - y;
    const d = Math.hypot(dx, dy) || 1;
    f.state = 0;
    f.target = -1;
    f.scared = 1.6;
    f.vx = (dx / d) * 140;
    f.vy = (dy / d) * 140 - 40;
  }

  /** A flower near a point, as a cell index, or -1. */
  private nearFlower(x: number, y: number): number {
    const c = this.cells!;
    let best = -1;
    let bd = 260;
    for (let k = 0; k < 40; k++) {
      const i = Math.floor(Math.random() * c.n);
      if (c.kind[i] < 0 || c.depth[i] < 0.3) continue;
      const d = Math.hypot(c.x[i] - x, c.y[i] - y);
      if (d < bd) {
        bd = d;
        best = i;
      }
    }
    return best;
  }

  /** Where a flower's head is right now. */
  private headOf(i: number): { x: number; y: number } | null {
    const c = this.cells!;
    if (i < 0 || i >= c.n || c.kind[i] < 0) return null;
    const angle = this.bendOf(i) * (0.35 + 0.3 * c.depth[i]);
    const len = c.size[i] * c.tall[i] * 0.86;
    return { x: c.x[i] + Math.sin(angle) * len, y: c.y[i] - Math.cos(angle) * len };
  }

  private bendOf(i: number): number {
    const c = this.cells!;
    const u = c.x[i] / this.W;
    const v = (c.y[i] - this.yh) / (this.H - this.yh);
    const strength = 0.5 - 0.18 * this.air.fog + 0.35 * this.rain;
    let b =
      wind(u, c.depth[i], this.t, strength, c.phase[i]) * (0.65 + 0.35 * c.tall[i]) +
      this.touch.at(u, v) * (c.kind[i] >= 0 ? 1.3 : 1);
    if (b > 1.4) b = 1.4;
    else if (b < -1.4) b = -1.4;
    return b;
  }

  private dropLeaf() {
    const l = this.leaves[Math.floor(Math.random() * this.leaves.length)];
    const { x, y } = this.treeBase;
    this.falling.push({
      x: x + l.x,
      y: y + l.y,
      ground: y + 4 + Math.random() * (this.H - y) * 0.25,
      phase: Math.random() * 6,
      life: 0,
    });
  }

  // ───────── the hand ─────────

  private local(e: PointerEvent) {
    const r = this.root.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  private onMove = (e: PointerEvent) => {
    if (this.resting || !this.cells) return;
    const { x, y } = this.local(e);
    const P = this.pointer;
    const now = performance.now();
    const dt = Math.max(0.008, (now - (P.lastMove || now - 16)) / 1000);
    const dx = P.inside ? x - P.x : 0;
    const dy = P.inside ? y - P.y : 0;
    P.vx = P.vx * 0.5 + (dx / dt) * 0.5;
    P.lastMove = now;
    if (Math.hypot(dx, dy) > 1.5) P.still = 0;
    P.x = x;
    P.y = y;
    P.inside = true;
    if (this.press && Math.hypot(x - this.press.x, y - this.press.y) > 6) this.press.moved = true;
    if (y > this.yh - 6 && Math.abs(dx) + Math.abs(dy) > 0.5) {
      const u = x / this.W;
      const v = Math.max(0, (y - this.yh) / (this.H - this.yh));
      // the brush is wider nearer, as the blades are
      this.touch.brush(u, v, dx / dt / this.W, 0.035 + 0.03 * v);
      const moved = Math.hypot(dx, dy);
      this.brushed += moved;
      this.hooks.onTouch?.("brush", Math.min(1, moved / 30));
      if (this.brushed > 700) {
        this.brushed = -1e9;
        this.hooks.onMoment?.("brush", x, y);
      }
    }
    // the tree feels a hand passing through its crown
    if (this.inCrown(x, y) && Math.hypot(dx, dy) > 3) this.shiver = Math.min(1, this.shiver + 0.04);
    for (const f of this.flies)
      if (f.state !== 2 && Math.hypot(f.x - x, f.y - y) < 70 && Math.abs(P.vx) > 300) this.startle(f, x, y);
    this.wake();
  };

  private onDown = (e: PointerEvent) => {
    if (this.resting || !this.cells) return;
    const { x, y } = this.local(e);
    this.pointer.x = x;
    this.pointer.y = y;
    this.pointer.inside = true;
    this.press = { x, y, at: performance.now(), moved: false, breeze: false };
    this.wake();
  };

  private onUp = (e: PointerEvent) => {
    const p = this.press;
    this.press = null;
    // a finger lifted is not a hand resting over the field
    if (e.pointerType !== "mouse") this.pointer.inside = false;
    if (!p || this.resting || p.moved || p.breeze) return;
    const { x, y } = this.local(e);
    this.click(x, y);
  };

  private onLeave = () => {
    this.pointer.inside = false;
    this.press = null;
  };

  private inCrown(x: number, y: number): boolean {
    const b = this.treeBase;
    const lx = x - b.x;
    const ly = y - b.y;
    if (ly > 0 || ly < -b.h * 1.05 || Math.abs(lx) > b.h * 0.6) return false;
    const r2 = (b.size * 1.1) ** 2;
    for (const l of this.leaves) if ((l.x - lx) ** 2 + (l.y - ly) ** 2 < r2) return true;
    for (const p of this.bark) if ((p.x - lx) ** 2 + (p.y - ly) ** 2 < r2) return true;
    return false;
  }

  private click(x: number, y: number) {
    // the sun or the moon
    for (const o of this.orbPlaces()) {
      if (Math.hypot(x - o.x, y - o.y) < o.r * 1.8 + 6) {
        this.hooks.onOrb?.();
        return;
      }
    }
    if (this.inCrown(x, y)) {
      this.shiver = 1;
      for (let i = 0; i < 2 + Math.floor(Math.random() * 3); i++) this.dropLeaf();
      this.hooks.onTouch?.("tree", 1);
      this.hooks.onMoment?.("tree", x, y);
      this.wake();
      return;
    }
    if (y < this.yh) {
      const { d } = this.cloudAt(x, y);
      if (d > 0.12) {
        this.holes.push({ x, y, r: 34 + Math.random() * 16, age: 0 });
        for (let i = 0; i < 18; i++) {
          const a = Math.random() * Math.PI * 2;
          const s = 10 + Math.random() * 30;
          this.motes.push({
            x,
            y,
            vx: Math.cos(a) * s,
            vy: Math.sin(a) * s * 0.6 - 6,
            life: 0,
            max: 1.8 + Math.random() * 1.4,
            g: this.id[Math.random() < 0.5 ? "·" : "-"],
            kind: "puff",
          });
        }
        this.hooks.onTouch?.("cloud", 1);
        this.hooks.onMoment?.("cloud", x, y);
        this.wake();
      }
      return;
    }
    if (inPond(this.pond, x, y) < 1.05) {
      this.rings.push({ x, y, age: 0, s: 1 });
      this.hooks.onTouch?.("pond", 1);
      this.hooks.onMoment?.("pond", x, y);
    } else {
      this.touch.ripple(x / this.W, (y - this.yh) / (this.H - this.yh), 1);
      this.hooks.onTouch?.("ripple", 1);
      this.hooks.onMoment?.("ripple", x, y);
    }
    this.wake();
  }

  // ───────── the sky's shapes ─────────

  /** The cloud at a point, from the colour field's last sky frame: cheap enough for every cell of the sky. */
  private cloudHere(x: number, y: number): { d: number; lit: number } {
    const fx = Math.max(0, Math.min(this.FW - 1, Math.floor(x / this.FS)));
    const fy = Math.max(0, Math.min(this.FH - 1, Math.floor(y / this.FS)));
    const i = fy * this.FW + fx;
    return { d: this.clouded[i], lit: this.cloudLit[i] };
  }

  /** How much cloud is at a point (0–1), and how lit it is there. */
  private cloudAt(x: number, y: number): { d: number; lit: number } {
    const a = this.air;
    const active = Math.round(this.clouds.length * Math.min(1, 0.15 + a.cover));
    let best = 0;
    let lit = 0.5;
    const t = this.t;
    for (let k = 0; k < active; k++) {
      const c = this.clouds[k];
      const stretch = 1 + this.rain * 0.9;
      const u = (x - c.x) / (c.w * stretch);
      const v = (y - c.y) / (c.h * (1 - this.rain * 0.3));
      if (u < -1.3 || u > 1.3 || v < -1.4 || v > 0.7) continue;
      let d = 0;
      for (const p of c.puffs) {
        const q = 1 - Math.hypot(u - p.x, (v - p.y) * 1.15) / p.r;
        if (q > d) d = q;
      }
      if (d <= 0) continue;
      // a flatter base, and edges that move
      d *= smooth(0.45, 0.05, v);
      d += (noise(x * 0.045 + c.seed, y * 0.07 + t * 0.06, 17) - 0.5) * 0.45 * Math.min(1, d * 3);
      if (d > best) {
        best = d;
        lit = clamp01(0.85 - (v + 0.35) * 0.9);
      }
    }
    // in rain the sky closes over
    if (this.rain > 0.01 && y < this.yh) {
      const o =
        this.rain *
        smooth(0.3, 0.75, noise(x * 0.006 - t * 0.02, y * 0.012, 18)) *
        (0.4 + 0.6 * (1 - y / this.yh));
      if (o > best) {
        best = o;
        lit = 0.35;
      }
    }
    for (const h of this.holes) {
      const dist = Math.hypot(x - h.x, (y - h.y) * 1.4);
      if (dist < h.r) best -= (1 - dist / h.r) * 1.2 * Math.exp(-h.age / 14) * Math.min(1, h.age * 3 + 0.4);
    }
    return { d: best, lit };
  }

  private orbPlaces(): { kind: "sun" | "moon"; x: number; y: number; r: number; alt: number }[] {
    const { W, yh, H } = this;
    const low = lightFrom(this.hour).low;
    return orbs(this.hour)
      .filter((o) => o.alt > -0.08)
      .map((o) => ({
        kind: o.kind,
        x: o.x * W,
        y: yh - o.alt * (yh - H * 0.17),
        r: o.kind === "sun" ? (this.narrow ? 14 : 18) * (1 + 0.35 * low) : this.narrow ? 12 : 16,
        alt: o.alt,
      }));
  }

  // ───────── the colour field ─────────

  /** Fills the colour field from row `from` down; sky rows only when they're asked for. */
  private computeField(from: number) {
    const img = this.fimg;
    if (!img) return;
    const data = img.data;
    const { FW, FH, FS, W, H, yh } = this;
    const a = this.air;
    const t = this.t;
    const ink = this.paper;
    const day = smooth(0.55, 0.9, a.light);
    const { side, low } = lightFrom(this.hour);
    const sun = this.orbPlaces().find((o) => o.kind === "sun" && o.alt > 0);
    const b = this.treeBase;
    // the tree's shadow, thrown away from the light, longer when it is low
    const shX = b.x - side * b.h * (0.12 + 0.75 * low);
    const shRx = b.h * (0.22 + 0.55 * low);
    const shRy = Math.max(6, shRx * 0.14);
    const shY = b.y + shRy * 0.5;
    const fogC: RGB = [a.haze[0] * 0.6 + 232 * 0.4, a.haze[1] * 0.6 + 232 * 0.4, a.haze[2] * 0.6 + 226 * 0.4];
    for (let fy = Math.max(0, from); fy < FH; fy++) {
      const y = (fy + 0.5) * FS;
      const depth = (y - yh) / (H - yh);
      const fogBand = a.fog * smooth(yh - H * 0.17, yh - H * 0.02, y) * smooth(yh + (H - yh) * 0.5, yh, y);
      for (let fx = 0; fx < FW; fx++) {
        const x = (fx + 0.5) * FS;
        const i = fy * FW + fx;
        const xi = Math.min(W, Math.max(0, Math.round(x)));
        let r: number;
        let g: number;
        let bl: number;
        if (y < this.farRidge[xi]) {
          // sky
          const k = Math.pow(Math.max(0, y / yh), 1.5);
          r = a.skyHi[0] + (a.skyLo[0] - a.skyHi[0]) * k;
          g = a.skyHi[1] + (a.skyLo[1] - a.skyHi[1]) * k;
          bl = a.skyHi[2] + (a.skyLo[2] - a.skyHi[2]) * k;
          const c = this.cloudAt(x, y);
          this.clouded[i] = c.d;
          this.cloudLit[i] = c.lit;
          if (c.d > 0.02) {
            const m = smooth(0.02, 0.3, c.d);
            const cr = a.cloudShade[0] + (a.cloud[0] - a.cloudShade[0]) * c.lit;
            const cg = a.cloudShade[1] + (a.cloud[1] - a.cloudShade[1]) * c.lit;
            const cb = a.cloudShade[2] + (a.cloud[2] - a.cloudShade[2]) * c.lit;
            r += (cr - r) * m;
            g += (cg - g) * m;
            bl += (cb - bl) * m;
          }
          if (sun) {
            const warmth =
              Math.exp(-Math.hypot(x - sun.x, (y - sun.y) * 1.3) / (sun.r * (5 + 8 * low))) * 0.55;
            r += (a.orb[0] - r) * warmth;
            g += (a.orb[1] - g) * warmth;
            bl += (a.orb[2] - bl) * warmth;
          }
        } else if (y < yh) {
          // the hills: the far range takes the haze, the near one keeps some of its green
          const near = y >= this.nearRidge[xi];
          const c = near ? a.hillNear : a.hillFar;
          const hz = near ? 0.12 + 0.35 * a.fog : 0.3 + 0.45 * a.fog;
          const slope =
            ((near ? this.nearRidge : this.farRidge)[Math.min(W, xi + 3)] -
              (near ? this.nearRidge : this.farRidge)[Math.max(0, xi - 3)]) *
            0.15;
          const lit = 1 + Math.max(-0.2, Math.min(0.2, -slope * side)) * (0.4 + low);
          r = (c[0] + (a.haze[0] - c[0]) * hz) * lit;
          g = (c[1] + (a.haze[1] - c[1]) * hz) * lit;
          bl = (c[2] + (a.haze[2] - c[2]) * hz) * lit;
        } else {
          // the field
          const u = x / W;
          const sh = shadowAt(u, depth, t, a.cover) * day;
          const gu = gustAt(u, depth, t);
          const tx = (x - shX) / shRx;
          const ty = (y - shY) / shRy;
          const ts = smooth(1, 0.35, tx * tx + ty * ty) * 0.6 * day;
          const hue = this.hue[i];
          const speck = hash2(fx, fy, 57) - 0.5;
          const L = clamp01(0.18 + 0.62 * this.patch[i] + 0.22 * gu - 0.36 * sh - 0.55 * ts + speck * 0.2);
          r = a.grassLo[0] + (a.grassHi[0] - a.grassLo[0]) * L;
          g = a.grassLo[1] + (a.grassHi[1] - a.grassLo[1]) * L;
          bl = a.grassLo[2] + (a.grassHi[2] - a.grassLo[2]) * L;
          const k = 0.32 * gu + 0.3 * a.warm * hue;
          r += (a.tip[0] - r) * k;
          g += (a.tip[1] - g) * k;
          bl += (a.tip[2] - bl) * k;
          // cool drifts, where the grass is greener and bluer
          const cool = smooth(0.32, 0.08, hue) * 0.3 * day;
          r += (a.grassLo[0] * 0.6 - r) * cool;
          g += (a.grassHi[1] * 0.75 - g) * cool;
          bl += (a.grassHi[2] * 0.6 + 50 - bl) * cool;
          // drifts of dry grass, more in the warm light
          const dry = smooth(0.62, 0.9, hue) * (0.18 + 0.12 * a.warm) * day;
          r += (a.grassHi[0] * 0.45 + 190 * 0.55 - r) * dry;
          g += (a.grassHi[1] * 0.45 + 158 * 0.55 - g) * dry;
          bl += (a.grassHi[2] * 0.45 + 92 * 0.55 - bl) * dry;
          const hz = Math.pow(1 - Math.min(1, depth), 2.4) * (0.25 + 0.55 * a.fog);
          r += (a.haze[0] - r) * hz;
          g += (a.haze[1] - g) * hz;
          bl += (a.haze[2] - bl) * hz;
        }
        if (fogBand > 0.02) {
          const f = fogBand * smooth(0.35, 0.75, noise(x * 0.007 - t * 0.012, y * 0.03, 29)) * 0.5;
          r += (fogC[0] - r) * f;
          g += (fogC[1] - g) * f;
          bl += (fogC[2] - bl) * f;
        }
        if (ink) {
          const l = 0.3 * r + 0.59 * g + 0.11 * bl;
          const k = l > 96 ? (96 / l) * 0.92 : 0.92;
          r *= k;
          g *= k;
          bl *= k;
        }
        const o = i * 4;
        data[o] = r;
        data[o + 1] = g;
        data[o + 2] = bl;
        data[o + 3] = 255;
      }
    }
    const top = Math.max(0, from);
    this.fctx.putImageData(img, 0, 0, 0, top, FW, FH - top);
  }

  /**
   * Where a point on the water looks to in the sky. A mirror about the
   * horizon, squeezed towards it, so a small pond shows the bright low sky
   * rather than the dark top of the scene.
   */
  private mirror(y: number): number {
    return this.yh - (y - this.yh) * 0.4;
  }

  /** A colour from the field, for reflections. */
  private sample(x: number, y: number): RGB {
    const img = this.fimg!;
    const fx = Math.max(0, Math.min(this.FW - 1, Math.floor(x / this.FS)));
    const fy = Math.max(0, Math.min(this.FH - 1, Math.floor(y / this.FS)));
    const o = (fy * this.FW + fx) * 4;
    return [img.data[o], img.data[o + 1], img.data[o + 2]];
  }

  // ───────── drawing ─────────

  private xf: CanvasRenderingContext2D | null = null;

  private stamp(
    ctx: CanvasRenderingContext2D,
    s: Sprite,
    x: number,
    y: number,
    alpha: number,
    angle = 0,
    sy = 1,
    sx = 1,
  ) {
    if (alpha < 0.025) return;
    const d = this.dpr;
    ctx.globalAlpha = alpha > 1 ? 1 : alpha;
    if (angle === 0 && sy === 1 && sx === 1) {
      if (this.xf === ctx) {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        this.xf = null;
      }
      ctx.drawImage(this.glyphs.canvas, s.sx, s.sy, s.w, s.h, x * d - s.ax, y * d - s.ay, s.w, s.h);
      return;
    }
    const c = Math.cos(angle);
    const n = Math.sin(angle);
    ctx.setTransform(c * sx, n * sx, -n * sy, c * sy, x * d, y * d);
    this.xf = ctx;
    ctx.drawImage(this.glyphs.canvas, s.sx, s.sy, s.w, s.h, -s.ax, -s.ay, s.w, s.h);
  }

  private begin(ctx: CanvasRenderingContext2D) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.xf = null;
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  }

  /** The edges of the world dissolve into the page: nothing here is a picture in a box. */
  private fade(ctx: CanvasRenderingContext2D) {
    const d = this.dpr;
    const w = this.W * d;
    const h = this.H * d;
    const side = Math.min(90, this.W * 0.06) * d;
    const top = this.H * 0.1 * d;
    const bottom = this.H * 0.07 * d;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.xf = null;
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "destination-out";
    const edge = (x0: number, y0: number, x1: number, y1: number) => {
      const g = ctx.createLinearGradient(x0, y0, x1, y1);
      g.addColorStop(0, "rgba(0,0,0,1)");
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g;
      ctx.fillRect(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0) || w, Math.abs(y1 - y0) || h);
    };
    edge(0, 0, side, 0);
    edge(w, 0, w - side, 0);
    edge(0, 0, 0, top);
    edge(0, h, 0, h - bottom);
    ctx.globalCompositeOperation = "source-over";
  }

  /** Colours everything stamped so far in white by the colour field. */
  private colour(ctx: CanvasRenderingContext2D) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.xf = null;
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-in";
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(
      this.field,
      0,
      0,
      this.FW,
      this.FH,
      0,
      0,
      this.FW * this.FS * this.dpr,
      this.FH * this.FS * this.dpr,
    );
    ctx.globalCompositeOperation = "source-over";
  }

  private age(now: number) {
    return (now - this.born) / 1000;
  }

  private drawBack(now: number) {
    const ctx = this.cx[0];
    this.begin(ctx);
    const { W, yh, H, air: a } = this;
    const t = this.t;
    const age = this.age(now);
    const G = this.glyphs;
    const px = this.ss * this.dpr;
    const sw = this.ss * ADVANCE * 1.3;
    const sh = this.ss * 1.2;
    const skyIn = smooth(0, 1.4, age);
    // the air itself: a faint wash of the sky's colour, strongest at the horizon
    const d = this.dpr;
    // it runs on a little past the horizon, as haze over the far field, so there is no seam
    const below = yh + (H - yh) * 0.16;
    const wash = ctx.createLinearGradient(0, below * d, 0, 0);
    const k = below / yh - 1;
    const at = (f: number) => k / (1 + k) + f / (1 + k);
    wash.addColorStop(0, "rgba(255,255,255,0)");
    wash.addColorStop(at(0), `rgba(255,255,255,${(a.washA * 1.1 * skyIn).toFixed(3)})`);
    wash.addColorStop(at(0.55), `rgba(255,255,255,${(a.washA * 0.45 * skyIn).toFixed(3)})`);
    wash.addColorStop(1, `rgba(255,255,255,${(a.washA * 0.15 * skyIn).toFixed(3)})`);
    ctx.fillStyle = wash;
    ctx.fillRect(0, 0, W * d, below * d);
    // the hills as shapes, under their texture: far ones paler
    const hill = (ridge: Float32Array, alpha: number, base: number) => {
      let top = yh;
      for (let x = 0; x <= W; x += 8) top = Math.min(top, ridge[x]);
      ctx.beginPath();
      ctx.moveTo(0, yh * d + 2);
      for (let x = 0; x <= W; x += 4) ctx.lineTo(x * d, ridge[x] * d);
      ctx.lineTo(W * d, ridge[W] * d);
      ctx.lineTo(W * d, yh * d + 2);
      ctx.closePath();
      // lightest along the ridge, fading into the mist at its foot
      const g = ctx.createLinearGradient(0, top * d, 0, yh * d);
      g.addColorStop(0, `rgba(255,255,255,${(alpha * skyIn).toFixed(3)})`);
      g.addColorStop(1, `rgba(255,255,255,${(alpha * base * skyIn).toFixed(3)})`);
      ctx.fillStyle = g;
      ctx.fill();
    };
    hill(this.farRidge, 0.08 + 0.05 * a.light, 0);
    hill(this.nearRidge, 0.12 + 0.06 * a.light, 0.15);
    // clouds have a body too, under their stipple: soft puffs of light
    const active = Math.round(this.clouds.length * Math.min(1, 0.15 + a.cover));
    for (let k = 0; k < active; k++) {
      const c = this.clouds[k];
      const stretch = 1 + this.rain * 0.9;
      for (const p of c.puffs) {
        const px = (c.x + p.x * c.w * stretch) * d;
        const py = (c.y + p.y * c.h) * d;
        const pr = p.r * c.w * stretch * 0.75 * d;
        const g = ctx.createRadialGradient(px, py, 0, px, py, pr);
        g.addColorStop(0, `rgba(255,255,255,${(0.13 * skyIn).toFixed(3)})`);
        g.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = g;
        ctx.fillRect(px - pr, py - pr, pr * 2, pr * 2);
      }
    }

    for (let r = 0; ; r++) {
      const y0 = (r + 1) * sh;
      if (y0 > yh + 2) break;
      for (let c = 0; c * sw < W + sw; c++) {
        const h = hash2(c, r, 3 + this.seed);
        const x = (c + 0.5 + (hash2(c, r, 4) - 0.5) * 0.4) * sw;
        // jittered well off the rows, so the sky doesn't read as lines of text
        const y = y0 + (hash2(c, r, 5) - 0.5) * sh * 0.85;
        const xi = Math.min(W, Math.max(0, Math.round(x)));
        if (y > yh + 1) continue;
        if (y >= this.farRidge[xi]) {
          // the hills
          const near = y >= this.nearRidge[xi];
          const reveal = smooth(0.15 + (x / W) * 0.7, 0.55 + (x / W) * 0.7, age);
          const rim = y - (near ? this.nearRidge[xi] : this.farRidge[xi]) < sh;
          const set = near ? NEAR_HILL : FAR_HILL;
          // the near hills thin out at their foot, where the field begins
          const dens =
            (rim ? 1 : near ? 0.92 : 0.8) * (near ? 0.25 + 0.75 * smooth(yh, yh - sh * 2.5, y) : 1);
          if (h < dens) {
            const ch = rim
              ? near
                ? "-"
                : hash2(c, r, 6) < 0.5
                  ? "-"
                  : "."
              : set[Math.floor(hash2(c, r, 6) * set.length)];
            const al = (near ? 0.75 : 0.55) * (0.55 + 0.45 * a.light) * reveal * (rim ? 1.15 : 0.5 + 0.5 * h);
            this.stamp(ctx, G.get(this.id[ch], px), x, y, al);
          }
          // a hedge or a far tree, here and there along the near hills
          if (near && !rim && hash2(c, r, 7) < 0.04 * smooth(0.55, 0.75, noise(x * 0.02, 1, 87)))
            this.stamp(ctx, G.get(this.id["o"], px), x, y, 0.5 * reveal * (0.5 + 0.5 * a.light));
        } else {
          const cl = this.cloudHere(x, y);
          if (cl.d > 0.06) {
            const cin = smooth(0.3, 1.6, age);
            // thin at the edges, full in the body: round marks where the light falls, flat ones underneath
            if (h < 0.12 + 0.68 * smooth(0.06, 0.5, cl.d)) {
              const k = Math.min(CLOUD_IN.length - 1, Math.floor((1 - cl.lit) * CLOUD_IN.length * 0.999));
              this.stamp(
                ctx,
                G.get(this.id[CLOUD_IN[k]], px),
                x,
                y,
                (0.3 + 0.6 * smooth(0.06, 0.6, cl.d)) * cin,
              );
            }
          } else {
            const fy = y / yh;
            // the sky is set in type too: faint dabs, closer together towards the horizon
            const p = a.dust * (0.22 + 0.78 * Math.pow(fy, 1.6));
            if (h < p) {
              const shimmer = 0.6 + 0.4 * noise(c * 0.3, r * 0.5 + t * 0.12, 9);
              this.stamp(
                ctx,
                G.get(this.id[SKY_DABS[Math.floor(hash2(c, r, 8) * SKY_DABS.length)]], px),
                x,
                y,
                (0.2 + 0.4 * fy) * shimmer * skyIn,
              );
            }
          }
        }
        // mist lying in the valleys
        if (a.fog > 0.08 && y > yh - H * 0.16) {
          const f =
            a.fog *
            smooth(0.45, 0.8, noise(x * 0.007 - t * 0.012, y * 0.03, 29)) *
            smooth(yh - H * 0.16, yh - H * 0.04, y);
          if (hash2(c, r, 11) < f * 0.32)
            this.stamp(
              ctx,
              G.get(this.id[hash2(c, r, 12) < 0.6 ? "~" : "-"], px, 0xfff, 0),
              x + Math.sin(t * 0.2 + r) * 3,
              y - sh * 0.4,
              0.14 + 0.22 * f,
            );
        }
      }
    }
    this.colour(ctx);

    // stars, where there is no cloud
    if (a.stars > 0.02) {
      const spx = Math.round(this.ss * 0.95 * this.dpr);
      for (const s of this.stars) {
        if (s.y > this.farRidge[Math.min(W, Math.max(0, Math.round(s.x)))] - 4) continue;
        const out = smooth(s.b * 0.8, s.b * 0.8 + 0.2, a.stars);
        if (out < 0.02) continue;
        if (this.cloudHere(s.x, s.y).d > 0.1) continue;
        const tw = this.reduced ? 1 : 0.55 + 0.45 * Math.sin(t * (0.5 + s.b * 1.7) + s.x);
        this.stamp(
          ctx,
          G.get(s.g, spx, pack(this.ink([236, 236, 246]))),
          s.x,
          s.y,
          out * (0.25 + 0.6 * s.b) * tw * skyIn,
        );
      }
    }
    this.drawOrbs(ctx, age);
    // the tree moves slowly enough to be drawn with the sky, in front of the sun
    this.drawTree(ctx, age);
    this.fade(ctx);
  }

  private drawOrbs(ctx: CanvasRenderingContext2D, age: number) {
    const a = this.air;
    const G = this.glyphs;
    const t = this.t;
    const show = smooth(0.4, 1.6, age);
    const col = pack(this.ink(a.orb));
    const dim = pack(this.ink([a.orb[0] * 0.55, a.orb[1] * 0.55, a.orb[2] * 0.62]));
    const size = (this.narrow ? 7 : 8) * this.dpr;
    for (const o of this.orbPlaces()) {
      const veil = 1 - 0.8 * smooth(0.1, 0.6, this.cloudAt(o.x, o.y).d);
      const fade = smooth(-0.08, 0.06, o.alt) * show * veil;
      if (fade < 0.02) continue;
      const lh = (this.narrow ? 7 : 8) * 0.85;
      const R = o.r;
      // a soft light around it, in its own colour
      const glow = ctx.createRadialGradient(
        o.x * this.dpr,
        o.y * this.dpr,
        0,
        o.x * this.dpr,
        o.y * this.dpr,
        R * (o.kind === "sun" ? 5 + 3 * a.warm : 4) * this.dpr,
      );
      const oc = this.ink(a.orb);
      // light can't be drawn in ink: on paper the sun and moon are only their type
      const ga = this.paper ? 0 : (o.kind === "sun" ? 0.2 : 0.12) * fade;
      glow.addColorStop(0, `rgba(${oc[0] | 0},${oc[1] | 0},${oc[2] | 0},${ga.toFixed(3)})`);
      glow.addColorStop(1, `rgba(${oc[0] | 0},${oc[1] | 0},${oc[2] | 0},0)`);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      this.xf = null;
      ctx.globalAlpha = 1;
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, this.W * this.dpr, this.yh * this.dpr);
      if (o.kind === "sun") {
        // the sun is set in fine points, like the moon but full and warm, over a soft light of its own
        // it goes down behind the hills, not in front of them
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(0, 0);
        for (let x = 0; x <= this.W; x += 4) ctx.lineTo(x * this.dpr, this.farRidge[x] * this.dpr);
        ctx.lineTo(this.W * this.dpr, 0);
        ctx.closePath();
        ctx.clip();
        const core = ctx.createRadialGradient(
          o.x * this.dpr,
          o.y * this.dpr,
          0,
          o.x * this.dpr,
          o.y * this.dpr,
          R * 1.15 * this.dpr,
        );
        const cf = this.paper ? 0 : fade;
        core.addColorStop(0, `rgba(${oc[0] | 0},${oc[1] | 0},${oc[2] | 0},${(0.5 * cf).toFixed(3)})`);
        core.addColorStop(0.8, `rgba(${oc[0] | 0},${oc[1] | 0},${oc[2] | 0},${(0.22 * cf).toFixed(3)})`);
        core.addColorStop(1, `rgba(${oc[0] | 0},${oc[1] | 0},${oc[2] | 0},0)`);
        ctx.fillStyle = core;
        ctx.fillRect(
          (o.x - R * 1.2) * this.dpr,
          (o.y - R * 1.2) * this.dpr,
          R * 2.4 * this.dpr,
          R * 2.4 * this.dpr,
        );
        const fine = Math.max(2.2, R / 6.5);
        const dot = G.get(this.id["•"], fine * 2.4 * this.dpr, col, 1);
        for (let y = -R; y <= R; y += fine) {
          const row = Math.round(y / fine);
          for (let x = -R; x <= R; x += fine) {
            const xx = x + (row & 1 ? fine / 2 : 0);
            const r2 = (xx * xx + y * y) / (R * R);
            if (r2 > 1) continue;
            // a little darker towards the limb, as the real one is
            this.stamp(ctx, dot, o.x + xx, o.y + y + fine * 0.8, fade * (1 - 0.35 * r2));
          }
        }
        ctx.restore();
        this.xf = null;
        const halo = 30 + Math.round(24 * a.warm);
        for (let i = 0; i < halo; i++) {
          const ang = hash2(i, 5, 63) * Math.PI * 2 + t * 0.01;
          const rr = R * (1.35 + Math.pow(hash2(i, 6, 64), 1.8) * (1.6 + 1.2 * a.warm));
          const X = o.x + Math.cos(ang) * rr;
          const Y = o.y + Math.sin(ang) * rr * 0.9 + lh * 0.4;
          if (Y > this.farRidge[Math.min(this.W, Math.max(0, Math.round(X)))]) continue;
          const flick = this.reduced ? 1 : 0.65 + 0.35 * Math.sin(t * 0.9 + i * 2.3);
          this.stamp(ctx, G.get(this.id["·"], size, col), X, Y, fade * flick * 0.6 * (1.4 - rr / (R * 4)));
        }
      } else {
        // the moon, in its real phase tonight: lit from one side, the rest a faint earthshine
        const p = this.moon;
        const tc = Math.cos(p * Math.PI * 2);
        // set in fine points, so even a thin crescent keeps its shape
        const fine = Math.max(2.2, R / 6);
        const dot = G.get(this.id["•"], fine * 2.4 * this.dpr, col, 1);
        const shade = G.get(this.id["·"], fine * 2.6 * this.dpr, dim);
        for (let y = -R; y <= R; y += fine) {
          const row = Math.round(y / fine);
          for (let x = -R; x <= R; x += fine) {
            const xx = x + (row & 1 ? fine / 2 : 0);
            const nx = xx / R;
            const ny = y / R;
            const r2 = nx * nx + ny * ny;
            if (r2 > 1) continue;
            const w = Math.sqrt(1 - ny * ny);
            // waxing, it is lit on the side the sun went down (the right, here), from the terminator to the limb
            const lit = p < 0.5 ? nx > tc * w : nx < -tc * w;
            const X = o.x + xx;
            const Y = o.y + y + fine * 0.8;
            if (Y > this.farRidge[Math.min(this.W, Math.max(0, Math.round(X)))]) continue;
            if (lit) this.stamp(ctx, dot, X, Y, fade * (0.95 - 0.25 * r2));
            else if ((row + Math.round(xx / fine)) % 2 === 0) this.stamp(ctx, shade, X, Y, fade * 0.3);
          }
        }
        for (let i = 0; i < 22; i++) {
          const ang = hash2(i, 3, 61) * Math.PI * 2;
          const rr = R * (1.5 + hash2(i, 4, 62) * 0.9);
          this.stamp(
            ctx,
            G.get(this.id["·"], size * 0.9, dim),
            o.x + Math.cos(ang) * rr,
            o.y + Math.sin(ang) * rr + lh * 0.4,
            fade * 0.3,
          );
        }
      }
    }
  }

  private drawFront(now: number) {
    const [, mid, near] = this.cx;
    const c = this.cells!;
    const { W, H, yh, air: a } = this;
    const t = this.t;
    const age = this.age(now);
    const G = this.glyphs;
    const dpr = this.dpr;
    this.begin(mid);
    this.begin(near);
    this.heads.length = 0;
    const strength = 0.5 - 0.18 * a.fog + 0.35 * this.rain;
    const light = 0.45 + 0.55 * a.light;
    // the ground between the blades: just enough body that the field is a surface, with the cloud shadows on it
    const ground = mid.createLinearGradient(0, yh * dpr, 0, H * dpr);
    const g0 = light * smooth(0.2, 1.4, age);
    ground.addColorStop(0, `rgba(255,255,255,${(0.04 * g0).toFixed(3)})`);
    ground.addColorStop(0.12, `rgba(255,255,255,${(0.12 * g0).toFixed(3)})`);
    ground.addColorStop(1, `rgba(255,255,255,${(0.16 * g0).toFixed(3)})`);
    mid.fillStyle = ground;
    mid.fillRect(0, yh * dpr, W * dpr, (H - yh) * dpr);
    const tilde = this.id["~"];
    for (let r = 0; r < this.rows.length; r++) {
      const ctx = r < this.treeRow ? mid : near;
      const far = r < this.treeRow;
      const s0 = c.rowStart[r];
      const s1 = c.rowStart[r + 1];
      if (s0 === s1) continue;
      const size = c.size[s0];
      const px = size * dpr;
      const depth = c.depth[s0];
      const v = (c.y[s0] - yh) / (H - yh);
      const base = (0.36 + 0.6 * Math.pow(depth, 0.7)) * light;
      // small type needs weight to carry; so does the grass right in front
      const weight = depth > 0.72 || depth < 0.22 ? 2 : 1;
      const lean = 0.35 + 0.3 * depth;
      for (let i = s0; i < s1; i++) {
        const x = c.x[i];
        const ph = c.phase[i];
        const grow = smooth(0.1 + depth * 0.9 + ph * 0.35, 0.9 + depth * 0.9 + ph * 0.35, age);
        if (grow <= 0.01) continue;
        const u = x / W;
        let b = wind(u, depth, t, strength, ph) * (0.65 + 0.35 * c.tall[i]);
        // a blade pushed over shows its paler side, so a hand or a ring leaves a trace of light
        let sheen = 1;
        if (this.touch.awake) {
          const tb = this.touch.at(u, v);
          b += tb * (c.kind[i] >= 0 ? 1.3 : 1);
          sheen += Math.min(0.45, Math.abs(tb) * 0.4);
        }
        if (b > 1.4) b = 1.4;
        else if (b < -1.4) b = -1.4;
        const angle = b * lean;
        const tall = c.tall[i] * grow;
        this.stamp(
          ctx,
          G.get(c.glyph[i], px, 0xfff, weight),
          x,
          c.y[i],
          base * (0.7 + 0.3 * ph) * sheen,
          angle,
          tall,
        );
        if (c.kind[i] >= 0) {
          const len = size * c.tall[i] * 0.86 * grow;
          this.heads.push({
            x: x + Math.sin(angle) * len,
            y: c.y[i] - Math.cos(angle) * len,
            angle,
            kind: c.kind[i],
            size,
            depth,
            g: c.head[i],
            far,
          });
        }
        // mist over the far field
        if (a.fog > 0.08 && depth < 0.4 && ph < 0.5) {
          const f =
            a.fog * smooth(0.45, 0.8, noise(x * 0.007 - t * 0.012, c.y[i] * 0.03, 29)) * (1 - depth / 0.4);
          if (ph < f * 0.18)
            this.stamp(
              ctx,
              G.get(tilde, px * 1.2, 0xfff, 0),
              x + Math.sin(t * 0.25 + i) * 2,
              c.y[i] - size * 0.5,
              0.12 + 0.22 * f,
            );
        }
      }
    }
    this.colour(mid);
    this.colour(near);

    // the far side: the water, and the flowers behind the tree
    this.drawWater(mid, now);
    this.drawHeads(mid, true, age);
    // the near side, and everything that moves through the air
    this.drawHeads(near, false, age);
    this.drawAir(near);
    this.fade(mid);
    this.fade(near);
  }

  private drawHeads(ctx: CanvasRenderingContext2D, far: boolean, age: number) {
    const a = this.air;
    const G = this.glyphs;
    const lit = 0.5 + 0.5 * a.light;
    for (const h of this.heads) {
      if (h.far !== far) continue;
      const open = smooth(1.2 + h.depth * 0.8, 1.9 + h.depth * 0.8, age);
      if (open < 0.02) continue;
      const base = FLOWER_COLOURS[h.kind];
      const hz = Math.pow(1 - h.depth, 2.2) * (0.3 + 0.5 * a.fog);
      let col: RGB = [base[0] * lit, base[1] * lit, base[2] * lit];
      // by night the colours go and only the pale ones stay
      const night = 1 - smooth(0.5, 0.85, a.light);
      const l = 0.3 * col[0] + 0.59 * col[1] + 0.11 * col[2];
      col = [
        col[0] + (l * 0.85 - col[0]) * night * 0.8,
        col[1] + (l * 0.9 - col[1]) * night * 0.8,
        col[2] + (l * 1.05 - col[2]) * night * 0.8,
      ];
      col = [
        col[0] + (a.haze[0] - col[0]) * hz,
        col[1] + (a.haze[1] - col[1]) * hz,
        col[2] + (a.haze[2] - col[2]) * hz,
      ];
      const px = h.size * this.dpr * (h.kind === 3 ? 0.85 : h.kind === 1 ? 0.8 : 1);
      const s = G.get(h.g, px, pack(this.ink(col)));
      const alpha = (0.7 + 0.3 * h.depth) * open;
      // the head sits over the tip, a little above the baseline it is drawn from
      const lift = h.kind === 0 ? 0.1 : h.kind === 2 ? 0.32 : 0.28;
      this.stamp(ctx, s, h.x, h.y + h.size * lift, alpha, h.angle * 0.6);
      if (h.kind === 3)
        this.stamp(
          ctx,
          s,
          h.x - Math.sin(h.angle) * h.size * 0.4,
          h.y + h.size * 0.62,
          alpha * 0.8,
          h.angle * 0.6,
        );
    }
  }

  private drawWater(ctx: CanvasRenderingContext2D, now: number) {
    const a = this.air;
    const G = this.glyphs;
    const t = this.t;
    const age = this.age(now);
    const { yh, pond } = this;
    const fade = smooth(0.5, 1.6, age);
    const sun = this.orbPlaces().find((o) => o.alt > 0);
    // the body of the water: the sky it reflects, laid under its ripples
    if (this.water.length) {
      const top = this.sample(pond.cx, this.mirror(pond.cy - pond.ry));
      const bot = this.sample(pond.cx, this.mirror(pond.cy + pond.ry));
      const d = this.dpr;
      const k = this.paper ? 0.5 : 0.62;
      const tint = (c: RGB) =>
        this.ink([
          a.water[0] * (1 - k) + c[0] * k,
          a.water[1] * (1 - k) + c[1] * k,
          a.water[2] * (1 - k) + c[2] * k,
        ]);
      const c0 = tint(top);
      const c1 = tint(bot);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      this.xf = null;
      ctx.save();
      ctx.beginPath();
      for (let i = 0; i <= 48; i++) {
        const ang = (i / 48) * Math.PI * 2;
        const wob = 1 + 0.08 * Math.sin(ang * 3 + 1.3) + 0.05 * Math.sin(ang * 5 + 0.4);
        const X = (pond.cx + Math.cos(ang) * pond.rx * wob * 0.97) * d;
        const Y = (pond.cy + Math.sin(ang) * pond.ry * wob * 0.97) * d;
        if (i === 0) ctx.moveTo(X, Y);
        else ctx.lineTo(X, Y);
      }
      ctx.closePath();
      const g = ctx.createLinearGradient(0, (pond.cy - pond.ry) * d, 0, (pond.cy + pond.ry) * d);
      g.addColorStop(0, `rgba(${c0[0] | 0},${c0[1] | 0},${c0[2] | 0},${(0.42 * fade).toFixed(3)})`);
      g.addColorStop(1, `rgba(${c1[0] | 0},${c1[1] | 0},${c1[2] | 0},${(0.22 * fade).toFixed(3)})`);
      // the grass's ground stops at the shore
      ctx.globalCompositeOperation = "destination-out";
      ctx.fillStyle = "#000";
      ctx.globalAlpha = 0.6;
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";
      ctx.fillStyle = g;
      ctx.fill();
      ctx.restore();
    }
    for (const w of this.water) {
      // what the water shows: the sky, mirrored about the horizon
      const ref = this.sample(w.x, this.mirror(w.y));
      const dark = this.paper ? 0.5 : 0.62;
      let r = a.water[0] * (1 - dark) + ref[0] * dark;
      let g = a.water[1] * (1 - dark) + ref[1] * dark;
      let b = a.water[2] * (1 - dark) + ref[2] * dark;
      let boost = 0;
      if (sun) {
        const gl =
          Math.exp(-(((w.x - sun.x) / (pond.rx * 0.22)) ** 2)) *
          Math.exp(-(((w.y - (yh + (yh - sun.y) / 0.4)) / (this.H * 0.3)) ** 2));
        const flick = this.reduced ? 0.7 : 0.4 + 0.6 * Math.max(0, Math.sin(t * 2.6 + w.h * 40));
        const k = gl * flick * 0.85;
        r += (a.orb[0] - r) * k;
        g += (a.orb[1] - g) * k;
        b += (a.orb[2] - b) * k;
        boost += k * 0.5;
      }
      for (const ring of this.rings) {
        const d = Math.hypot(w.x - ring.x, (w.y - ring.y) * (pond.rx / pond.ry) * 0.55);
        const k = Math.exp(-(((d - ring.age * 46) / 7) ** 2)) * (1 - ring.age / 2.6) * ring.s;
        boost += k;
      }
      const n = noise(w.x * 0.035 + t * 0.22, w.y * 0.25, 5);
      // the surface glints here and there, never in stripes
      const glint = noise(w.x * 0.06 - t * 0.15, w.y * 0.4 + t * 0.1, 6);
      if (boost < 0.2 && glint < 0.42) continue;
      const idx = boost > 0.45 ? 5 : Math.min(4, Math.floor(n * 5.2));
      const ch = WATER[idx];
      const shift = Math.sin(t * 0.9 + w.y * 0.4) * 1.5 + (w.h - 0.5) * w.size * 0.4;
      const col = this.ink([
        r + (255 - r) * Math.min(0.5, boost * 0.4),
        g + (255 - g) * Math.min(0.5, boost * 0.4),
        b + (255 - b) * Math.min(0.5, boost * 0.4),
      ]);
      this.stamp(
        ctx,
        G.get(this.id[ch], w.size * this.dpr, pack(col)),
        w.x + shift,
        w.y,
        (0.5 + 0.4 * n + boost * 0.6) * fade,
      );
    }
  }

  private drawTree(ctx: CanvasRenderingContext2D, age: number) {
    const a = this.air;
    const G = this.glyphs;
    const t = this.t;
    const { x: bx, y: by, h: th } = this.treeBase;
    // which side of the tree the light is on; and, with the sun low behind it, a darker crown
    const lit0 = this.orbPlaces().find((o) => o.alt > 0.02);
    const side = lit0 ? Math.max(-1, Math.min(1, (lit0.x - bx) / (this.W * 0.3))) : 0;
    const backlit =
      lit0 && lit0.kind === "sun"
        ? lightFrom(this.hour).low * Math.exp(-(((lit0.x - bx) / (this.W * 0.18)) ** 2))
        : 0;
    const sway = (wind(0.75, 0.15, t, 0.5 - 0.18 * a.fog + 0.35 * this.rain, 0.3) - 0.1) * th * 0.025;
    const haze = 0.12 + 0.3 * a.fog;
    const mixHaze = (c: RGB): RGB => [
      c[0] + (a.haze[0] - c[0]) * haze,
      c[1] + (a.haze[1] - c[1]) * haze,
      c[2] + (a.haze[2] - c[2]) * haze,
    ];
    const light = 0.6 + 0.4 * a.light;
    for (const p of this.bark) {
      const show = smooth(0.4 + p.up * 0.9, 0.7 + p.up * 0.9, age);
      if (show < 0.02) continue;
      const lit = clamp01(0.5 + p.shade * side * 1.2);
      const c = mixHaze([
        a.bark[0] * (0.7 + 0.6 * lit),
        a.bark[1] * (0.7 + 0.6 * lit),
        a.bark[2] * (0.7 + 0.6 * lit),
      ]);
      const dx = sway * Math.pow(p.up, 1.6);
      this.stamp(
        ctx,
        G.get(p.g, p.size * this.dpr, pack(this.ink(c))),
        bx + p.x + dx,
        by + p.y,
        0.85 * light * show,
        p.angle + dx * 0.004,
      );
    }
    const shiver = this.shiver;
    for (let i = 0; i < this.leaves.length; i++) {
      const l = this.leaves[i];
      const show = smooth(1 + l.up * 0.8, 1.35 + l.up * 0.8, age);
      if (show < 0.02) continue;
      const lit = clamp01(l.shade + l.angle * side * 0.3 + 0.12 * a.warm * Math.max(0, l.angle * side));
      const q = Math.round(lit * (1 - 0.5 * backlit) * 9) / 9;
      let c: RGB = [
        a.leafLo[0] + (a.leafHi[0] - a.leafLo[0]) * q,
        a.leafLo[1] + (a.leafHi[1] - a.leafLo[1]) * q,
        a.leafLo[2] + (a.leafHi[2] - a.leafLo[2]) * q,
      ];
      c = mixHaze(c);
      const flutter = this.reduced
        ? 0
        : Math.sin(t * 2.2 + i * 1.7) * 0.6 + shiver * Math.sin(t * 31 + i) * 2.5;
      const dx = sway * Math.pow(Math.max(0, l.up), 1.6) + flutter;
      this.stamp(
        ctx,
        G.get(l.g, l.size * this.dpr, pack(this.ink(c))),
        bx + l.x + dx,
        by + l.y + l.size * 0.35,
        (0.62 + 0.3 * q) * light * show,
      );
    }
  }

  /** Butterflies, fireflies, birds, falling leaves, rain, and the little things a hand stirs up. */
  private drawAir(ctx: CanvasRenderingContext2D) {
    const a = this.air;
    const G = this.glyphs;
    const t = this.t;
    const dpr = this.dpr;
    const ink = (c: RGB) => pack(this.ink(c));
    for (const f of this.flies) {
      const open =
        f.state === 1 || f.state === 2
          ? 0.35 + 0.65 * Math.abs(Math.cos(f.phase * 0.5))
          : 0.15 + 0.85 * Math.abs(Math.sin(f.phase));
      const lit = 0.6 + 0.4 * a.light;
      const s = G.get(
        this.id["ж"],
        (this.narrow ? 10 : 12) * dpr,
        ink([f.colour[0] * lit, f.colour[1] * lit, f.colour[2] * lit]),
      );
      this.stamp(ctx, s, f.x, f.y + 4, 0.92, Math.max(-0.4, Math.min(0.4, f.vx * 0.004)), 1, open);
    }
    for (const f of this.fireflies) {
      const p = ((t + f.offset) % f.period) / f.period;
      const b = p < 0.35 ? Math.sin((p / 0.35) * Math.PI) : 0;
      const v = (0.15 + 0.85 * b) * f.fade;
      this.stamp(ctx, G.get(this.id["•"], 9 * dpr, ink(FIREFLY)), f.x, f.y, v);
      if (b > 0.05) this.stamp(ctx, G.get(this.id["•"], 30 * dpr, ink(FIREFLY)), f.x, f.y + 7, v * 0.12);
    }
    if (this.flock) {
      const c = ink([
        a.skyHi[0] * 0.45 + a.orb[0] * 0.35,
        a.skyHi[1] * 0.45 + a.orb[1] * 0.35,
        a.skyHi[2] * 0.45 + a.orb[2] * 0.35,
      ]);
      for (const b of this.flock.birds) {
        const w = Math.sin(b.phase);
        const ch = w > 0.35 ? "v" : w < -0.35 ? "^" : "-";
        this.stamp(ctx, G.get(this.id[ch], 10 * dpr, c), b.x, b.y, 0.75);
      }
    }
    const leafC = ink([a.leafHi[0] * 0.7 + 200 * 0.3 * a.warm, a.leafHi[1] * 0.8, a.leafHi[2] * 0.6]);
    for (const l of this.falling) {
      const ch = [",", "'", "`", "~"][Math.floor(l.phase) % 4];
      this.stamp(ctx, G.get(this.id[ch], this.treeBase.size * dpr, leafC), l.x, l.y, 0.8 * (1 - l.life / 8));
    }
    if (this.drops.length) {
      const rc = ink([a.skyLo[0] * 0.6 + 100, a.skyLo[1] * 0.6 + 100, a.skyLo[2] * 0.6 + 110]);
      const s = G.get(this.id["|"], 9 * dpr, rc);
      const slant = 40 + 30 * this.rain;
      for (const d of this.drops)
        this.stamp(ctx, s, d.x, d.y, 0.3 * Math.min(1, this.rain * 2), -Math.atan2(slant, d.vy), 1.7);
    }
    for (const m of this.motes) {
      const fade = 1 - m.life / m.max;
      const c =
        m.kind === "puff"
          ? ink(a.cloud)
          : m.kind === "seed"
            ? ink(a.tip)
            : ink([a.skyLo[0] * 0.5 + 120, a.skyLo[1] * 0.5 + 120, a.skyLo[2] * 0.5 + 125]);
      this.stamp(
        ctx,
        G.get(m.g, (m.kind === "puff" ? this.ss : 8) * dpr, c),
        m.x,
        m.y,
        fade * (m.kind === "splash" ? 0.5 : 0.7),
      );
    }
  }
}
