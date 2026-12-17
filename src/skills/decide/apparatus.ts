import { FramePacer } from "@/frame";
import { buildAtlas, DOTS, hash2, type Atlas } from "../greet/art/engine";
import type { Draw, Mode } from "./draw";
import {
  arrangement,
  CELL,
  DOT,
  glances,
  labelRoom,
  layout,
  LINE,
  onOrbit,
  phaseAt,
  shorten,
  slotAngle,
  timeline,
  total,
  turn,
  verdictAt,
  type Layout,
  type NameSet,
  type Phase,
  type Timeline,
} from "./scene";

/**
 * The Accountability Delegation Engine, drawn in braille stipple on one
 * canvas: an instrument plate with registration marks, the candidates as
 * seats on an orbit, a filament from each seat to the aperture, and in the
 * aperture an interference chamber where every seat's waves meet, so each
 * group of candidates makes its own pattern.
 *
 * Delegating plays a short sequence over a draw that has already been made:
 * the seats send their waves in, the chamber deliberates (glancing at seats
 * from its own seed, not from the draw), every seat but the chosen falls
 * silent, and the chosen one's waves condense into its name, set in dots
 * across the plate. Councils light their members, an order moves the seats
 * round into their new order, and teams sit together in their colours.
 *
 * Geometry and time come from scene.ts. This file only draws: about 30
 * times a second while something moves, 15 while idle, nothing off screen
 * or in a hidden tab, and one still frame per change under reduced motion.
 */

export interface Seat {
  id: number;
  label: string;
}

export interface Run {
  id: number;
  draw: Draw;
  mode: Mode;
  seed: number;
  appeals: number;
}

export interface MachineInput {
  seats: Seat[];
  /** Implicit seats (yes and no), drawn fainter while idle. */
  ghost: boolean;
  run: Run | null;
  name: NameSet | null;
  highlight: number | null;
  sealed: boolean;
}

export interface MachineEvents {
  onHover: (id: number | null) => void;
  onPhase: (phase: Phase) => void;
  /** The verdict is ready to be read: words may appear. Once per run. */
  onSettle: (run: number) => void;
}

const VARS = ["--fg", "--fg-2", "--fg-3", "--hair", "--accent", "--sage", "--sand", "--terra", "--plum"] as const;
const FG = 0;
const FG2 = 1;
const FG3 = 2;
const HAIR = 3;
const ACCENT = 4;
const SAGE = 5;
const SAND = 6;
const TERRA = 7;
const PLUM = 8;
/** Team colours, in order. */
const TEAM = [SAGE, SAND, TERRA, PLUM, ACCENT, FG2, SAGE, SAND];

const CW = CELL.w;
const CH = CELL.h;
const FONT = '"Geist Mono Variable", ui-monospace, "SF Mono", Menlo, monospace';

/** Bit for a dot at column (0–1), row (0–3) of a braille cell. */
const BIT: number[][] = [[], []];
DOTS.forEach(([x, y], b) => (BIT[x][y] = 1 << b));

/** Interleaved gradient noise: an even, patternless threshold. */
const dither = (x: number, y: number) => {
  const v = 52.9829189 * ((0.06711056 * x + 0.00583715 * y) % 1);
  return v - Math.floor(v);
};

const clamp = (v: number, lo = 0, hi = 1) => (v < lo ? lo : v > hi ? hi : v);
const ease = (t: number) => {
  const x = clamp(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
};
const easeOut = (t: number) => 1 - Math.pow(1 - clamp(t), 3);

interface SeatState {
  id: number;
  label: string;
  angle: number;
  born: number;
  /** When it left the docket, if it did. */
  gone: number | null;
}

interface Ripple {
  x: number;
  y: number;
  at: number;
  color: number;
  /** How far it travels, in CSS pixels, and for how long. */
  reach: number;
  life: number;
}

interface Active {
  run: Run;
  start: number;
  tl: Timeline;
  /** Seat indices that won, for one, exec and a council. */
  chosen: Set<number>;
  team: Map<number, number>;
  rank: Map<number, number>;
  glances: number[];
  glanceAt: number[];
  settled: boolean;
}

export class MachineArt {
  private root: HTMLElement;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private events: MachineEvents;
  private input: MachineInput = { seats: [], ghost: false, run: null, name: null, highlight: null, sealed: false };
  private L: Layout | null = null;
  private cols = 0;
  private rows = 0;
  private X = 0;
  private Y = 0;
  private atlas: Atlas | null = null;
  private colors: string[] = [];
  private dpr = 1;
  private reduced: boolean;
  private visible = true;
  private onScreen = true;
  private frame = 0;
  private paints = new FramePacer();
  private lastT = 0;
  private born = performance.now();
  private cleanups: (() => void)[] = [];

  private seats = new Map<number, SeatState>();
  private order: number[] = [];
  private ripples: Ripple[] = [];
  private active: Active | null = null;
  private phase: Phase = "done";
  private hover: number | null = null;
  private sealedAt: number | null = null;
  /** Seats given before the first frame take their places quietly; later ones arrive. */
  private primed = false;

  /** The name, as dots: index into the dot grid, and when each one arrives. */
  private mask: { i: number; at: number; h: number }[] = [];
  private maskKey = "";
  private near = new Uint8Array(0);
  /** While the name holds the plate, nothing else is drawn on or right around it. */
  private hush = false;

  private bits = new Uint8Array(0);
  private color = new Uint8Array(0);
  private alpha = new Float32Array(0);
  private prio = new Uint8Array(0);

  constructor(root: HTMLElement, canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D, events: MachineEvents) {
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
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "data-effort"] });
    const onVisibility = () => {
      this.visible = document.visibilityState !== "hidden";
      this.wake();
    };
    const onMotion = () => {
      this.reduced = media.matches;
      this.wake();
    };
    const onMove = (e: PointerEvent) => this.point(e);
    const onLeave = () => this.setHover(null);
    document.addEventListener("visibilitychange", onVisibility);
    media.addEventListener("change", onMotion);
    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointerleave", onLeave);
    this.cleanups.push(
      () => resize.disconnect(),
      () => seen.disconnect(),
      () => theme.disconnect(),
      () => document.removeEventListener("visibilitychange", onVisibility),
      () => media.removeEventListener("change", onMotion),
      () => canvas.removeEventListener("pointermove", onMove),
      () => canvas.removeEventListener("pointerleave", onLeave),
    );
    void document.fonts?.ready.then(() => {
      this.maskKey = "";
      this.paint();
    });
    this.resize();
  }

  destroy() {
    cancelAnimationFrame(this.frame);
    this.cleanups.forEach((fn) => fn());
  }

  // ───────── what the page tells it ─────────

  set(input: MachineInput) {
    const t = this.now();
    // seats: new ones arrive with a ring where they will sit, departed ones fade
    const ids = new Set(input.seats.map((s) => s.id));
    const n = input.seats.length;
    input.seats.forEach((seat, i) => {
      const old = this.seats.get(seat.id);
      if (old && old.gone === null) {
        old.label = seat.label;
        return;
      }
      const angle = slotAngle(i, n);
      this.seats.set(seat.id, { id: seat.id, label: seat.label, angle, born: this.primed ? t : -10, gone: null });
      if (this.L && this.primed && !this.reduced && seat.id >= 0) {
        const p = onOrbit(this.L, angle);
        this.ripples.push({ x: p.x, y: p.y, at: t, color: ACCENT, reach: 34, life: 0.9 });
      }
    });
    for (const s of this.seats.values()) if (!ids.has(s.id) && s.gone === null) s.gone = t;
    this.order = input.seats.map((s) => s.id);
    this.primed = true;

    // a new delegation
    if (input.run && input.run.id !== this.active?.run.id) this.begin(input.run, t);
    if (!input.run) this.active = null;
    if (input.sealed && !this.input.sealed) {
      this.sealedAt = t;
      if (this.L && !this.reduced) this.ripples.push({ x: this.L.cx, y: this.L.cy, at: t, color: ACCENT, reach: Math.max(this.L.w, this.L.h) * 0.7, life: 1.6 });
    }
    if (!input.sealed) this.sealedAt = null;
    this.input = input;
    this.buildMask();
    this.wake();
    if (this.reduced) this.draw();
  }

  /** Jump to the verdict. */
  skip() {
    const a = this.active;
    if (!a) return;
    const t = this.now();
    const end = total(a.tl);
    if (t - a.start < end) a.start = t - end;
    this.draw();
  }

  get size(): { w: number; h: number } | null {
    return this.L ? { w: this.L.w, h: this.L.h } : null;
  }

  private begin(run: Run, t: number) {
    const draw = run.draw;
    const chosen = new Set<number>();
    const team = new Map<number, number>();
    const rank = new Map<number, number>();
    if (draw.kind === "one") chosen.add(draw.index);
    else if (draw.kind === "exec") chosen.add(draw.yes ? 0 : 1);
    else if (draw.kind === "council") draw.indices.forEach((i) => chosen.add(i));
    else if (draw.kind === "order") draw.order.forEach((index, r) => rank.set(index, r));
    else draw.teams.forEach((members, k) => members.forEach((index) => team.set(index, k)));
    const tl = timeline(run.appeals);
    const n = Math.max(1, this.input.seats.length || 2);
    const count = 6 + Math.min(n, 6);
    // the glances quicken: long looks first, then darting
    const glanceAt = Array.from({ length: count }, (_, j) => tl.intake + tl.deliberate * (1 - Math.pow(1 - j / count, 1.7)));
    this.active = { run, start: this.reduced ? t - total(tl) - 1 : t, tl, chosen, team, rank, glances: glances(run.seed, n, count), glanceAt, settled: false };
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

  private tick = (ts: number) => {
    this.frame = requestAnimationFrame(this.tick);
    const busy = this.busy();
    if (!this.paints.due(ts, busy ? 1000 / 30 : 1000 / 15)) return;
    this.draw();
  };

  /** Something is moving that deserves full frames. */
  private busy(): boolean {
    const t = this.now();
    const a = this.active;
    if (a && t - a.start < total(a.tl) + 0.4) return true;
    if (this.ripples.length) return true;
    for (const s of this.seats.values()) if (s.gone !== null || t - s.born < 1) return true;
    return this.sealedAt !== null && t - this.sealedAt < 2;
  }

  private resize() {
    const w = this.root.clientWidth;
    const h = this.root.clientHeight;
    if (w === 0 || h === 0) return;
    this.cols = Math.floor(w / CW);
    this.rows = Math.floor(h / CH);
    this.X = this.cols * 2;
    this.Y = this.rows * 4;
    this.L = layout(this.cols * CW, this.rows * CH);
    const n = this.cols * this.rows;
    this.bits = new Uint8Array(n);
    this.color = new Uint8Array(n);
    this.alpha = new Float32Array(n);
    this.prio = new Uint8Array(n);
    this.near = new Uint8Array(this.X * this.Y);
    // seats jump to their places on a new plate rather than sweeping across it
    const count = this.order.length;
    this.order.forEach((id, i) => {
      const s = this.seats.get(id);
      if (s) s.angle = slotAngle(i, count);
    });
    this.maskKey = "";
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
    this.colors = VARS.map((v) => style.getPropertyValue(v).trim() || "#999");
    this.atlas = buildAtlas([], this.colors, W, H);
    this.buildMask();
    this.draw();
  }

  // ───────── pointer ─────────

  private point(e: PointerEvent) {
    const L = this.L;
    if (!L) return;
    const r = this.canvas.getBoundingClientRect();
    const x = e.clientX - r.left;
    const y = e.clientY - r.top;
    let best: number | null = null;
    let bestD = 16;
    for (const id of this.order) {
      const s = this.seats.get(id);
      if (!s || id < 0) continue;
      const p = onOrbit(L, s.angle);
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < bestD) {
        bestD = d;
        best = id;
      }
    }
    this.setHover(best);
  }

  private setHover(id: number | null) {
    if (id === this.hover) return;
    this.hover = id;
    this.events.onHover(id);
    if (this.reduced) this.draw();
  }

  // ───────── the name, as dots ─────────

  private buildMask() {
    const L = this.L;
    const name = this.input.name;
    const a = this.active;
    const key = name && a && L ? `${a.run.id}|${name.lines.join("\n")}|${name.size}|${this.X}x${this.Y}` : "";
    if (key === this.maskKey) return;
    this.maskKey = key;
    this.mask = [];
    this.near.fill(0);
    if (!key || !name || name.plain || !L || !a || typeof document === "undefined") return;
    const { X, Y } = this;
    const off = document.createElement("canvas");
    off.width = X;
    off.height = Y;
    const g = off.getContext("2d", { willReadFrequently: true });
    if (!g) return;
    g.scale(1 / DOT, 1 / DOT);
    g.fillStyle = "#fff";
    g.textAlign = "center";
    g.textBaseline = "alphabetic";
    g.font = `800 ${name.size}px ${FONT}`;
    const lines = name.lines;
    lines.forEach((line, j) => {
      const mid = L.cy + (j - (lines.length - 1) / 2) * name.size * LINE;
      // capitals are about 0.7 of the size: centre them on the line
      g.fillText(line, L.cx, mid + name.size * 0.35);
    });
    const data = g.getImageData(0, 0, X, Y).data;
    // where the chosen seat is: the name condenses outwards from it
    const chosen = [...a.chosen][0] ?? 0;
    const seat = this.seats.get(this.order[chosen] ?? -1);
    const from = seat ? onOrbit(L, seat.angle) : { x: L.cx, y: L.cy };
    const far = Math.hypot(L.w, L.h);
    for (let y = 0; y < Y; y++) {
      for (let x = 0; x < X; x++) {
        const i = y * X + x;
        if (data[i * 4 + 3] < 120) continue;
        const d = Math.hypot(x * DOT - from.x, y * DOT - from.y) / far;
        this.mask.push({ i, at: d * 0.75 + hash2(x, y, 3) * 0.22, h: hash2(x, y, 11) });
        // keep the chamber's texture off the letters and a little around them
        for (let yy = Math.max(0, y - 2); yy <= Math.min(Y - 1, y + 2); yy++) for (let xx = Math.max(0, x - 2); xx <= Math.min(X - 1, x + 2); xx++) this.near[yy * X + xx] = 1;
      }
    }
  }

  // ───────── drawing ─────────

  private dot(x: number, y: number, color: number, a: number, prio: number) {
    if (a <= 0.03) return;
    x = Math.round(x);
    y = Math.round(y);
    if (x < 0 || y < 0 || x >= this.X || y >= this.Y) return;
    if (this.hush && prio < 6 && this.near[y * this.X + x]) return;
    const cell = (y >> 2) * this.cols + (x >> 1);
    this.bits[cell] |= BIT[x & 1][y & 3];
    if (prio > this.prio[cell] || (prio === this.prio[cell] && a > this.alpha[cell])) {
      this.prio[cell] = prio;
      this.color[cell] = color;
      this.alpha[cell] = Math.min(1, a);
    }
  }

  /** A dot at a CSS-pixel position. */
  private at(px: number, py: number, color: number, a: number, prio: number) {
    this.dot(px / DOT - 0.5, py / DOT - 0.5, color, a, prio);
  }

  draw() {
    const L = this.L;
    const A = this.atlas;
    if (!L || !A) return;
    const t = this.reduced ? 7.5 : this.now();
    const dt = Math.min(0.1, Math.max(0, t - this.lastT));
    this.lastT = t;
    this.bits.fill(0);
    this.prio.fill(0);
    this.alpha.fill(0);

    // where the delegation is
    const a = this.active;
    const elapsed = a ? (this.reduced ? 1e3 : t - a.start) : 0;
    const { phase, p } = a ? phaseAt(elapsed, a.tl) : { phase: "done" as Phase, p: 1 };
    if (a && phase !== this.phase) {
      this.phase = phase;
      this.events.onPhase(phase);
    }
    if (a && !a.settled && elapsed >= verdictAt(a.tl)) {
      a.settled = true;
      const id = a.run.id;
      queueMicrotask(() => this.events.onSettle(id));
    }

    this.hush = this.mask.length > 0 && (phase === "form" || phase === "done");
    this.moveSeats(t, dt, a, phase);
    this.plate(t);
    this.orbit(t, a, phase, p, elapsed);
    this.chamber(t, a, phase, p, elapsed);
    this.filaments(t, a, phase, p, elapsed);
    this.orderPath(a, phase, p);
    this.seatMarks(t, a, phase, elapsed);
    this.ripplesAt(t);
    this.name(t, a, phase, p, elapsed);
    this.render(A);
    this.labels(t, a, phase, p);
  }

  /** Each seat glides towards its slot; departed seats fade. */
  private moveSeats(t: number, dt: number, a: Active | null, phase: Phase) {
    const n = this.order.length;
    const reorganised = a && (a.run.draw.kind === "order" || a.run.draw.kind === "teams") && (phase === "collapse" || phase === "form" || phase === "done");
    const { pos, total: slots } = arrangement(n, reorganised ? a!.run.draw : null);
    const k = this.reduced ? 1 : 1 - Math.exp(-dt * (reorganised ? 3.2 : 6));
    this.order.forEach((id, i) => {
      const s = this.seats.get(id);
      if (!s) return;
      const target = slotAngle(pos[i], slots);
      s.angle += turn(s.angle, target) * k;
    });
    for (const [id, s] of this.seats) if (s.gone !== null && (this.reduced || t - s.gone > 0.5)) this.seats.delete(id);
  }

  /** Registration marks on the plate outside the orbit: an instrument, calibrated. */
  private plate(t: number) {
    const L = this.L!;
    const step = 16;
    const settle = this.sealedAt !== null ? 0.5 : 1;
    for (let y = step / 2; y < this.Y; y += step) {
      for (let x = step / 2; x < this.X; x += step) {
        const px = x * DOT;
        const py = y * DOT;
        const e = ((px - L.cx) / (L.rx + 26)) ** 2 + ((py - L.cy) / (L.ry + 26)) ** 2;
        if (e < 1) continue;
        const a = 0.22 * clamp((e - 1) * 1.6) * settle * (0.8 + 0.2 * Math.sin(t * 0.3 + x * 0.05));
        this.dot(x, y, HAIR, a, 1);
        this.dot(x - 1, y, HAIR, a * 0.6, 1);
        this.dot(x + 1, y, HAIR, a * 0.6, 1);
        this.dot(x, y - 1, HAIR, a * 0.6, 1);
        this.dot(x, y + 1, HAIR, a * 0.6, 1);
      }
    }
    // corner brackets
    const m = 2;
    const arm = 7;
    for (const [cx, cy, sx, sy] of [
      [m, m, 1, 1],
      [this.X - 1 - m, m, -1, 1],
      [m, this.Y - 1 - m, 1, -1],
      [this.X - 1 - m, this.Y - 1 - m, -1, -1],
    ]) {
      for (let k = 0; k < arm; k++) {
        this.dot(cx + sx * k, cy, FG3, 0.55, 2);
        this.dot(cx, cy + sy * k, FG3, 0.55, 2);
      }
    }
  }

  /** The orbit: a fine dotted ellipse that shimmers while the machine works. */
  private orbit(t: number, a: Active | null, phase: Phase, p: number, elapsed: number) {
    const L = this.L!;
    const perimeter = Math.PI * (3 * (L.rx + L.ry) - Math.sqrt((3 * L.rx + L.ry) * (L.rx + 3 * L.ry)));
    const steps = Math.floor(perimeter / 9);
    const working = a && (phase === "intake" || phase === "deliberate");
    const sweep = working ? elapsed * 5.5 : t * 0.25;
    for (let i = 0; i < steps; i++) {
      const th = (i / steps) * Math.PI * 2;
      const q = onOrbit(L, th);
      let alpha = 0.3;
      if (working) {
        const wave = Math.cos(th * 3 - sweep);
        alpha = 0.3 + 0.35 * Math.max(0, wave) * (phase === "intake" ? p : 1);
      }
      if (this.sealedAt !== null) alpha = 0.22;
      this.at(q.x, q.y, working && alpha > 0.5 ? FG2 : FG3, alpha, 2);
    }
  }

  /** The chamber: every seat's waves, interfering inside the aperture. */
  private chamber(t: number, a: Active | null, phase: Phase, p: number, elapsed: number) {
    const L = this.L!;
    const { X } = this;
    const R = L.R;
    const kind = a?.run.draw.kind;
    const sealed = this.sealedAt !== null;

    // the rim, with registration crosshairs at the four quarters
    const rimSteps = Math.floor((Math.PI * 2 * R) / 3.2);
    for (let i = 0; i < rimSteps; i++) {
      const th = (i / rimSteps) * Math.PI * 2;
      const x = L.cx + Math.cos(th) * R;
      const y = L.cy + Math.sin(th) * R;
      this.at(x, y, sealed ? ACCENT : FG2, sealed ? 0.75 : 0.5, 3);
    }
    for (let q = 0; q < 4; q++) {
      const th = (q * Math.PI) / 2;
      for (let d = 6; d <= 15; d += 3) this.at(L.cx + Math.cos(th) * (R + d), L.cy + Math.sin(th) * (R + d), FG3, 0.6, 3);
    }

    // the sources: seats, with how loudly each is heard
    const n = this.order.length;
    type Source = { x: number; y: number; w: number; ph: number; team: number };
    let sources: Source[] = [];
    if (n === 0) {
      // nobody on the docket: the chamber listens to two absences, drifting
      for (let k = 0; k < 2; k++) {
        const th = t * 0.07 + k * Math.PI;
        sources.push({ x: L.cx + Math.cos(th) * L.rx, y: L.cy + Math.sin(th) * L.ry, w: 1, ph: k * 1.7, team: 0 });
      }
    } else {
      const glance = this.glanceNow(a, elapsed);
      this.order.forEach((id, i) => {
        const s = this.seats.get(id);
        if (!s) return;
        const q = onOrbit(L, s.angle);
        // idle: the chamber listens to a few seats at a time, drifting between them
        let w = 0.2 + 0.8 * Math.max(0, Math.sin(t * 0.33 + i * 2.39)) ** 2;
        if (a) {
          const chosen = a.chosen.has(i);
          if (phase === "intake") w = 0.5 + 0.5 * w;
          else if (phase === "deliberate") w = i === glance ? 1 : 0.28;
          else if (kind === "order" || kind === "teams") w = 0.6 + 0.4 * w;
          else if (phase === "collapse") w = chosen ? 1 : 0.4 * (1 - ease(p));
          else w = chosen ? 1 : 0;
        }
        sources.push({ x: q.x, y: q.y, w, ph: hash2(id, 7) * Math.PI * 2, team: a?.team.get(i) ?? 0 });
      });
      // the loudest few: more and the pattern dissolves into noise
      if (sources.length > 6) sources = sources.sort((x, y) => y.w - x.w).slice(0, 6);
    }
    const weight = sources.reduce((s, q) => s + q.w, 0);
    if (weight <= 0.001) return;

    // how the chamber behaves in this moment
    let amp = 0.6;
    let omega = 0.9;
    let lambda = 30;
    let density = 0.7;
    let fade = 1;
    if (a) {
      if (phase === "intake") {
        amp = 0.55 + 0.35 * p;
        omega = 0.9 + 4 * p;
      } else if (phase === "deliberate") {
        amp = 0.95;
        omega = 5.5 + 2 * Math.sin(elapsed * 3);
        lambda = 30 - 11 * Math.sin(elapsed * 2.1) ** 2;
        density = 0.85;
      } else if (phase === "collapse") {
        amp = 0.95;
        omega = 5 - 3 * p;
        lambda = 22 + 14 * p;
        density = 0.8;
      } else {
        const named = kind === "one" || kind === "exec";
        const q = phase === "form" ? p : 1;
        amp = 0.8;
        omega = 1.2;
        lambda = 36;
        density = 0.7;
        fade = named ? 1 - 0.8 * ease(q) : 1;
      }
    }
    if (sealed) fade *= 0.35;
    if (this.reduced) omega = 0;
    const k = (Math.PI * 2) / lambda;
    const teams = kind === "teams";

    const r = R / DOT;
    const x0 = Math.max(0, Math.floor((L.cx - R) / DOT));
    const x1 = Math.min(this.X - 1, Math.ceil((L.cx + R) / DOT));
    const y0 = Math.max(0, Math.floor((L.cy - R) / DOT));
    const y1 = Math.min(this.Y - 1, Math.ceil((L.cy + R) / DOT));
    const teamSum = new Float32Array(8);
    for (let y = y0; y <= y1; y++) {
      const py = (y + 0.5) * DOT;
      for (let x = x0; x <= x1; x++) {
        const px = (x + 0.5) * DOT;
        const dc = Math.hypot(px - L.cx, py - L.cy) / DOT;
        if (dc > r - 1.2) continue;
        if (this.near[y * X + x] && fade < 0.9) continue;
        let s = 0;
        if (teams) teamSum.fill(0);
        for (const q of sources) {
          if (q.w < 0.02) continue;
          const v = q.w * Math.cos(k * Math.hypot(px - q.x, py - q.y) - omega * t + q.ph);
          s += v;
          if (teams) teamSum[q.team] += v;
        }
        s /= weight;
        const edge = clamp((r - 1.2 - dc) / (r * 0.22));
        // a contrast curve: the bands read as bands rather than grain
        const v = clamp(0.5 + 0.9 * s * amp) * edge;
        if (v * density < dither(x, y)) continue;
        let color = v > 0.82 ? FG : FG2;
        if (teams) {
          let best = 0;
          for (let j = 1; j < 8; j++) if (teamSum[j] > teamSum[best]) best = j;
          color = TEAM[best];
        } else if (a && (kind === "one" || kind === "exec" || kind === "council") && (phase === "collapse" || phase === "form" || phase === "done")) {
          color = v > 0.8 ? ACCENT : FG2;
        }
        this.dot(x, y, color, (0.35 + 0.6 * v) * fade, 2);
      }
    }
  }

  /** Which seat the deliberation is looking at now, if it is deliberating. */
  private glanceNow(a: Active | null, elapsed: number): number {
    if (!a) return -1;
    let g = -1;
    for (let j = 0; j < a.glanceAt.length; j++) if (elapsed >= a.glanceAt[j]) g = a.glances[j];
    return g;
  }

  /** From each seat to the aperture: a thread of dots, and the pulses that travel it. */
  private filaments(t: number, a: Active | null, phase: Phase, p: number, elapsed: number) {
    const L = this.L!;
    const n = this.order.length;
    const glance = this.glanceNow(a, elapsed);
    this.order.forEach((id, i) => {
      const s = this.seats.get(id);
      if (!s) return;
      const q = onOrbit(L, s.angle);
      const dx = L.cx - q.x;
      const dy = L.cy - q.y;
      const len = Math.hypot(dx, dy);
      const span = len - L.R - 6;
      if (span < 8) return;
      const ux = dx / len;
      const uy = dy / len;
      const chosen = a?.chosen.has(i) ?? false;
      const after = a && (phase === "collapse" || phase === "form" || phase === "done");
      let base = this.input.ghost && !a ? 0.1 : 0.16;
      let color = FG3;
      if (id === this.input.highlight || id === this.hover) {
        base = 0.55;
        color = ACCENT;
      }
      if (after && a!.chosen.size) {
        base = chosen ? 0.55 : 0.05;
        color = chosen ? ACCENT : FG3;
      }
      if (after && a!.run.draw.kind === "teams") {
        base = 0.4;
        color = TEAM[a!.team.get(i) ?? 0];
      }
      if (this.sealedAt !== null && !chosen) base *= 0.4;
      // where the pulse is, 0 at the seat and 1 at the rim
      let pulse = -1;
      if (a && phase === "intake") pulse = clamp((p - (i / Math.max(1, n)) * 0.45) / 0.55);
      else if (a && phase === "deliberate" && i === glance) pulse = 1 - ((elapsed * 2.6) % 1);
      else if (!a) pulse = ((t * 0.16 + i * 0.37) % 1) * 3 - 1; // a slow pulse now and then
      for (let d = 10; d < span; d += 6) {
        const f = d / span;
        let alpha = base * (0.6 + 0.4 * Math.sin(f * Math.PI));
        let c = color;
        if (pulse >= 0 && pulse <= 1) {
          const near = Math.abs(f - pulse);
          if (near < 0.08) {
            alpha = Math.max(alpha, (a ? 0.9 : 0.4) * (1 - near / 0.08));
            c = a ? (phase === "deliberate" ? SAND : FG) : FG2;
          }
        }
        this.at(q.x + ux * d, q.y + uy * d, c, alpha, 3);
      }
    });
  }

  /** An order, drawn as the line through the seats in their new order. */
  private orderPath(a: Active | null, phase: Phase, p: number) {
    if (!a || a.run.draw.kind !== "order" || (phase !== "form" && phase !== "done")) return;
    const L = this.L!;
    const order = a.run.draw.order;
    const shown = phase === "form" ? ease(p) * (order.length - 1) : order.length - 1;
    for (let r = 0; r < order.length - 1 && r < shown; r++) {
      const s1 = this.seats.get(this.order[order[r]]);
      const s2 = this.seats.get(this.order[order[r + 1]]);
      if (!s1 || !s2) continue;
      const q1 = onOrbit(L, s1.angle);
      const q2 = onOrbit(L, s2.angle);
      const part = Math.min(1, shown - r);
      const len = Math.hypot(q2.x - q1.x, q2.y - q1.y);
      for (let d = 8; d < len * part - 6; d += 5) {
        const f = d / len;
        this.at(q1.x + (q2.x - q1.x) * f, q1.y + (q2.y - q1.y) * f, ACCENT, 0.3 + 0.25 * (1 - r / order.length), 4);
      }
    }
  }

  /** The seats themselves: small rings, lit by attention, glances and the verdict. */
  private seatMarks(t: number, a: Active | null, phase: Phase, elapsed: number) {
    const L = this.L!;
    const glance = this.glanceNow(a, elapsed);
    const after = a && (phase === "collapse" || phase === "form" || phase === "done");
    // rings drawn on whole dots around a whole-dot centre, so every seat is the same symmetric mark
    const draw = (q: { x: number; y: number }, radius: number, color: number, alpha: number, fill: boolean) => {
      const cx = Math.round(q.x / DOT - 0.5);
      const cy = Math.round(q.y / DOT - 0.5);
      const r = radius / DOT;
      const span = Math.ceil(r + 1);
      for (let dy = -span; dy <= span; dy++) {
        for (let dx = -span; dx <= span; dx++) {
          const d = Math.hypot(dx, dy);
          const ring = Math.abs(d - r) < 0.5;
          if (ring || (fill && d < r) || (dx === 0 && dy === 0)) this.dot(cx + dx, cy + dy, color, fill && !ring ? alpha * 0.85 : alpha, 5);
        }
      }
    };
    const departed = [...this.seats.values()].filter((s) => s.gone !== null);
    for (const s of departed) draw(onOrbit(L, s.angle), 6, FG3, 0.6 * (1 - (t - s.gone!) / 0.5), false);
    this.order.forEach((id, i) => {
      const s = this.seats.get(id);
      if (!s) return;
      const q = onOrbit(L, s.angle);
      const grow = easeOut((t - s.born) / 0.45);
      let radius = 6 * grow;
      let color = FG2;
      let alpha = this.input.ghost && !a ? 0.5 : 0.85;
      let fill = false;
      if (id === this.input.highlight || id === this.hover) {
        color = ACCENT;
        alpha = 1;
      }
      if (a && phase === "deliberate" && i === glance) {
        color = SAND;
        alpha = 1;
        radius = 8;
      }
      if (after) {
        const kind = a!.run.draw.kind;
        if (a!.chosen.size) {
          const chosen = a!.chosen.has(i);
          color = chosen ? ACCENT : FG3;
          alpha = chosen ? 1 : 0.4;
          radius = chosen ? 9 : 5;
          fill = chosen;
        } else if (kind === "teams") {
          color = TEAM[a!.team.get(i) ?? 0];
          alpha = 1;
          fill = true;
        } else if (kind === "order" && a!.rank.get(i) === 0) {
          color = ACCENT;
          radius = 9;
          fill = true;
        }
      }
      if (this.sealedAt !== null && !(a?.chosen.has(i) ?? false)) alpha *= 0.5;
      if (radius >= 1) draw(q, radius, color, alpha, fill);
    });
  }

  private ripplesAt(t: number) {
    this.ripples = this.ripples.filter((r) => t - r.at < r.life);
    for (const r of this.ripples) {
      const f = (t - r.at) / r.life;
      const radius = 4 + r.reach * easeOut(f);
      const steps = Math.max(10, Math.floor((Math.PI * 2 * radius) / 5));
      const alpha = 0.7 * (1 - f) ** 1.5;
      for (let j = 0; j < steps; j++) {
        const th = (j / steps) * Math.PI * 2;
        this.at(r.x + Math.cos(th) * radius, r.y + Math.sin(th) * radius, r.color, alpha, 4);
      }
    }
  }

  /** The verdict, condensing out of the chosen seat's wave, then holding. */
  private name(t: number, a: Active | null, phase: Phase, p: number, elapsed: number) {
    if (!a || !this.mask.length) return;
    if (phase !== "form" && phase !== "done") return;
    const L = this.L!;
    const since = phase === "form" ? p * a.tl.form : a.tl.form + (elapsed - total(a.tl));
    const span = a.tl.form;
    // the wavefront that carries it, as a ring from the chosen seat
    if (phase === "form" && !this.reduced) {
      const seat = this.seats.get(this.order[[...a.chosen][0] ?? 0] ?? -1);
      if (seat) {
        const q = onOrbit(L, seat.angle);
        const far = Math.hypot(L.w, L.h);
        const radius = (since / span / 0.75) * far;
        const steps = Math.floor((Math.PI * 2 * radius) / 7);
        for (let j = 0; j < steps; j++) {
          const th = (j / steps) * Math.PI * 2;
          this.at(q.x + Math.cos(th) * radius, q.y + Math.sin(th) * radius, ACCENT, 0.35 * (1 - p), 3);
        }
      }
    }
    const X = this.X;
    for (const m of this.mask) {
      const local = since / span - m.at;
      if (local < 0) continue;
      // a brief flicker as it arrives, then solid; once formed, a very occasional twinkle
      let alpha = 1;
      if (local < 0.16) {
        if (hash2(m.i, Math.floor(t * 30), 5) > local / 0.16) continue;
        alpha = 0.7;
      } else if (phase === "done" && !this.reduced && m.h < 0.025 && Math.sin(t * 1.3 + m.h * 400) > 0.93) continue;
      const x = m.i % X;
      const y = (m.i - x) / X;
      this.dot(x, y, ACCENT, alpha, 6);
    }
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
        if (a < 0.03) continue;
        ctx.globalAlpha = a;
        ctx.drawImage(atlas.canvas, (g % perRow) * W, (this.color[i] * rowsPerColor + Math.floor(g / perRow)) * H, W, H, c * W, r * H, W, H);
      }
    }
    ctx.globalAlpha = 1;
  }

  /** Names beside their seats, set in the terminal's face, outside the orbit. */
  private labels(t: number, a: Active | null, phase: Phase, p: number) {
    const L = this.L!;
    const ctx = this.ctx;
    const n = this.order.length;
    const after = a && (phase === "collapse" || phase === "form" || phase === "done");
    const named = a && (a.run.draw.kind === "one" || a.run.draw.kind === "exec") && this.mask.length > 0;
    // while a name holds the plate, the labels step back
    const recede = named && after ? (phase === "collapse" ? 1 - 0.85 * ease(p) : 0.15) : 1;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.font = `500 12px ${FONT}`;
    ctx.textBaseline = "middle";
    this.order.forEach((id, i) => {
      const s = this.seats.get(id);
      if (!s) return;
      const lit = id === this.input.highlight || id === this.hover;
      let room = labelRoom(L, s.angle, n);
      if (!room && !lit) return;
      if (!room) room = 24;
      const q = onOrbit(L, s.angle);
      const c = Math.cos(s.angle);
      const sn = Math.sin(s.angle);
      const gap = 15;
      let x = q.x + c * gap;
      let y = q.y + sn * gap * 0.9;
      ctx.textAlign = c > 0.35 ? "left" : c < -0.35 ? "right" : "center";
      if (Math.abs(c) <= 0.35) y = q.y + Math.sign(sn || 1) * 18;
      let prefix = "";
      let color = this.colors[FG2];
      let alpha = (this.input.ghost && !a ? 0.6 : 0.9) * clamp((t - s.born) / 0.4);
      if (lit) {
        color = this.colors[ACCENT];
        alpha = 1;
      }
      if (after) {
        const kind = a!.run.draw.kind;
        if (kind === "order") {
          const r = a!.rank.get(i) ?? 0;
          prefix = `${String(r + 1).padStart(2, "0")} `;
          color = this.colors[r === 0 ? ACCENT : FG2];
        } else if (kind === "teams") color = this.colors[TEAM[a!.team.get(i) ?? 0]];
        else if (a!.chosen.size) {
          const chosen = a!.chosen.has(i);
          color = this.colors[chosen ? ACCENT : FG3];
          if (!chosen) alpha *= 0.55;
        }
      }
      if (this.sealedAt !== null && !(a?.chosen.has(i) ?? false)) alpha *= 0.5;
      ctx.globalAlpha = clamp(alpha * recede);
      ctx.fillStyle = color;
      // keep labels on the plate
      x = Math.min(L.w - 4, Math.max(4, x));
      ctx.fillText(prefix + shorten(s.label, Math.max(3, room - prefix.length)), x, y);
    });
    ctx.globalAlpha = 1;
  }
}
