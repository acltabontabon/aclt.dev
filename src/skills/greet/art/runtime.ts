import { FramePacer } from "@/frame";
import type { Occasion, Tone } from "../payload";
import { motionOf, paletteOf, sceneOf } from "../look";
import {
  buildAtlas,
  clamp,
  clearLayer,
  createLayer,
  createWorld,
  rasterize,
  render,
  setMask,
  setQuiet,
  settle,
  type Atlas,
  type Layer,
  type Rect,
  type TextSpec,
  type World,
} from "./engine";
import { ODD, SYSTEMS, type System } from "./systems";

/**
 * Runs one greeting's artwork in a canvas: watches the art's box and the name
 * in it, keeps the simulation stepping (about 30 times a second, only while
 * it's on screen and the tab is visible), morphs between artworks when the
 * occasion, look or personality changes, and turns taps into each artwork's
 * own response.
 *
 * The DOM decides the layout. The art region is the element with
 * `data-art-hero`; the name is drawn from the line boxes of `data-art-text`,
 * in its own computed font, so a caret in the field over it sits exactly
 * where the glyphs gather. Elements with `data-quiet` inside the
 * region are given room.
 */

export interface ArtConfig {
  occasion: Occasion;
  variant: number;
  tone: Tone;
  seed: number;
  year: number;
}

interface Running {
  system: System;
  layer: Layer;
  atlas: Atlas;
  age: number;
  key: string;
}

/**
 * What makes one artwork different from another. The year only matters to New
 * Year's: elsewhere it would restart (and morph) an identical artwork when the
 * workshop's first, server-safe year gives way to the real one after mounting.
 */
export const keyOf = (c: ArtConfig) => `${c.occasion}|${c.variant}|${c.tone}|${c.seed}|${c.occasion === "new-year" ? c.year : 0}`;

function cellSize(width: number, dpr: number) {
  const W = Math.max(4, Math.round((width < 640 ? 6.5 : 8) * dpr));
  const H = Math.max(6, Math.round((width < 640 ? 11.5 : 14) * dpr));
  return { W, H, cw: W / dpr, ch: H / dpr };
}

/**
 * The name's lines, as the page lays them out, relative to the art region.
 * The element marked `data-art-text` holds the name as plain text (the
 * visible heading, or a hidden mirror of the field being typed in), so its
 * line boxes say exactly where each line's letters are.
 */
function readName(hero: HTMLElement): TextSpec[] {
  const el = hero.querySelector<HTMLElement>("[data-art-text]");
  const node = el?.firstChild;
  if (!el || !node || node.nodeType !== Node.TEXT_NODE || !node.textContent?.trim()) return [];
  const style = getComputedStyle(el);
  const size = parseFloat(style.fontSize);
  const font = `${style.fontWeight} ${size}px ${style.fontFamily}`;
  const probe = document.createElement("canvas").getContext("2d")!;
  probe.font = font;
  const m = probe.measureText("Mg");
  const ascent = m.fontBoundingBoxAscent ?? size * 0.9;
  const base = hero.getBoundingClientRect();
  const text = node.textContent;
  // group the characters by the line box they land in
  // a line is as wide as its letters, whichever way they run: Arabic and Hebrew start at the right
  const lines: { text: string; left: number; right: number; top: number }[] = [];
  const range = document.createRange();
  for (let i = 0; i < text.length; i++) {
    range.setStart(node, i);
    range.setEnd(node, i + 1);
    const r = range.getClientRects()[0];
    if (!r) continue;
    let last = lines[lines.length - 1];
    if (!last || Math.abs(r.top - last.top) >= size * 0.4) lines.push((last = { text: "", left: Infinity, right: -Infinity, top: r.top }));
    last.text += text[i];
    if (!text[i].trim()) continue;
    last.left = Math.min(last.left, r.left);
    last.right = Math.max(last.right, r.right);
  }
  return lines
    .map((line) => ({ ...line, text: line.text.trim() }))
    .filter((line) => line.text)
    .map((line) => ({ text: line.text, font, size, x: (line.left + line.right) / 2 - base.left, y: line.top - base.top + ascent }));
}

export class ArtRuntime {
  private hero: HTMLElement;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private world: World | null = null;
  private dpr = 1;
  private size = { W: 8, H: 14 };
  private config: ArtConfig | null = null;
  private current: Running | null = null;
  private outgoing: Running | null = null;
  private fade = 1;
  private frame = 0;
  private paints = new FramePacer();
  private last = 0;
  private visible = document.visibilityState !== "hidden";
  private onScreen = true;
  /** Covered by something else of the page's own (the full-screen preview), where no observer can tell. */
  private resting = false;
  private dead = false;
  private opening: number;
  private reduced: boolean;
  private observers: { disconnect(): void }[] = [];
  private down: { x: number; y: number; at: number } | null = null;
  private nameKey = "";
  private listeners: [EventTarget, string, EventListener][] = [];

  constructor(hero: HTMLElement, canvas: HTMLCanvasElement, options: { opening: boolean }) {
    this.hero = hero;
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d")!;
    this.reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    this.opening = options.opening && !this.reduced ? 0 : Infinity;
    const resize = new ResizeObserver(() => this.resize());
    resize.observe(hero);
    const seen = new IntersectionObserver(([entry]) => {
      this.onScreen = entry.isIntersecting;
      this.wake();
    });
    seen.observe(hero);
    this.observers.push(resize, seen);
    this.listen(document, "visibilitychange", () => {
      this.visible = document.visibilityState !== "hidden";
      this.wake();
    });
    this.listen(hero, "pointermove", (e) => this.point(e as PointerEvent, true));
    this.listen(hero, "pointerleave", () => this.world && (this.world.pointer.on = false));
    this.listen(hero, "pointerdown", (e) => {
      const p = e as PointerEvent;
      this.down = { x: p.clientX, y: p.clientY, at: performance.now() };
    });
    this.listen(hero, "pointerup", (e) => this.tap(e as PointerEvent));
    void document.fonts?.ready.then(() => {
      if (this.dead) return;
      this.rebuildAtlases();
      this.nameKey = "";
      this.layout();
      if (this.reduced) this.still();
    });
    this.resize();
    this.wake();
  }

  private wake() {
    cancelAnimationFrame(this.frame);
    if (this.dead || this.reduced || this.resting || !this.visible || !this.onScreen) return;
    this.last = performance.now();
    this.frame = requestAnimationFrame(this.tick);
  }

  private listen(target: EventTarget, type: string, fn: EventListener) {
    target.addEventListener(type, fn);
    this.listeners.push([target, type, fn]);
  }

  destroy() {
    this.dead = true;
    cancelAnimationFrame(this.frame);
    this.observers.forEach((o) => o.disconnect());
    this.listeners.forEach(([t, type, fn]) => t.removeEventListener(type, fn));
  }

  /** Stops drawing while the art is hidden behind something else on the page, and picks up again after. */
  rest(on: boolean) {
    if (this.resting === on) return;
    this.resting = on;
    this.wake();
  }

  /** Occasion, look, personality: a change morphs one artwork into the next. */
  configure(config: ArtConfig) {
    const key = keyOf(config);
    if (this.config && keyOf(this.config) === key) return;
    const toneOnly = this.config && this.config.occasion === config.occasion && this.config.variant === config.variant && this.config.seed === config.seed;
    this.config = config;
    if (!this.world) return;
    this.world.motion = motionOf(config.tone);
    const next = this.start(config);
    if (this.current && !this.reduced) {
      this.outgoing = this.current;
      this.fade = 0;
      // a new personality keeps the artwork's time, so it changes character without starting over
      if (toneOnly) next.age = this.current.age;
    }
    this.current = next;
    if (this.reduced) this.still();
  }

  /** Re-reads the name, its position and the text the art should leave room for. */
  layout() {
    const world = this.world;
    if (!world) return;
    const name = readName(this.hero);
    const key = name.map((l) => `${l.text}|${l.font}|${Math.round(l.x)}|${Math.round(l.y)}`).join("/");
    const base = this.hero.getBoundingClientRect();
    const quiet: Rect[] = [...this.hero.querySelectorAll<HTMLElement>("[data-quiet]")].map((el) => {
      const r = el.getBoundingClientRect();
      return { x: r.left - base.left, y: r.top - base.top, w: r.width, h: r.height };
    });
    setQuiet(world, quiet.filter((r) => r.w > 0 && r.h > 0));
    if (key === this.nameKey) return;
    this.nameKey = key;
    setMask(world, name.length ? rasterize(world, name) : null, name[0]?.size);
    if (this.reduced) this.still();
  }

  /** Plays the opening again: the name gathers from nothing, each artwork does its entrance. */
  replay() {
    if (!this.world || !this.config) return;
    this.world.presence.fill(0);
    this.opening = this.reduced ? Infinity : 0;
    this.current = this.start(this.config);
    this.outgoing = null;
    this.fade = 1;
    if (this.reduced) this.still();
  }

  /** Jumps to the end of the opening. */
  skip() {
    if (!this.world || !this.current) return;
    settle(this.world, 1, true);
    this.world.speed = 1;
    this.opening = Infinity;
    if (this.current.age < 8) this.current.age += 8;
  }

  private start(config: ArtConfig): Running {
    const world = this.world!;
    const spec = SYSTEMS[sceneOf(config.occasion, config.variant)];
    const palette = paletteOf(config.occasion, config.variant, config.tone);
    const glyphs = [...spec.glyphs, ...ODD];
    const system = spec.create(world, { seed: config.seed, year: config.year, odd: 256 + spec.glyphs.length });
    return { system, layer: createLayer(world), atlas: buildAtlas(glyphs, palette.colors, this.size.W, this.size.H), age: 0, key: keyOf(config) };
  }

  private rebuildAtlases() {
    if (!this.config || !this.current) return;
    for (const run of [this.current, this.outgoing]) {
      if (!run) continue;
      const [occasion, variant, tone] = run.key.split("|");
      const spec = SYSTEMS[sceneOf(occasion as Occasion, Number(variant))];
      run.atlas = buildAtlas([...spec.glyphs, ...ODD], paletteOf(occasion as Occasion, Number(variant), tone as Tone).colors, this.size.W, this.size.H);
    }
  }

  private resize() {
    const rect = this.hero.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const { W, H, cw, ch } = cellSize(rect.width, dpr);
    const same = this.world && Math.abs(this.world.w - rect.width) < 1 && Math.abs(this.world.h - rect.height) < 1 && this.dpr === dpr;
    if (same) {
      this.layout();
      return;
    }
    this.dpr = dpr;
    this.size = { W, H };
    this.canvas.width = Math.round(rect.width * dpr);
    this.canvas.height = Math.round(rect.height * dpr);
    const fresh = !this.world;
    this.world = createWorld(rect.width, rect.height, cw, ch, motionOf(this.config?.tone ?? "witty"));
    this.world.hero = { x: 0, y: 0, w: rect.width, h: rect.height };
    this.nameKey = "";
    this.layout();
    // after a resize the name is simply there; only the first opening gathers it
    if (!fresh || this.opening === Infinity) settle(this.world, 1, true);
    if (this.config) {
      this.current = this.start(this.config);
      this.outgoing = null;
      this.fade = 1;
    }
    if (this.reduced) this.still();
  }

  private point(e: PointerEvent, on: boolean) {
    if (!this.world) return;
    const base = this.hero.getBoundingClientRect();
    this.world.pointer = { x: e.clientX - base.left, y: e.clientY - base.top, on: on && e.pointerType !== "touch" };
  }

  private tap(e: PointerEvent) {
    const down = this.down;
    this.down = null;
    if (!down || !this.world || !this.current || this.reduced) return;
    if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 10 || performance.now() - down.at > 600) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest("input, textarea, button, a, [role=listbox], [contenteditable]")) return;
    const base = this.hero.getBoundingClientRect();
    this.current.system.touch?.(this.world, e.clientX - base.left, e.clientY - base.top, this.current.age);
    this.hero.dispatchEvent(new CustomEvent("arttouch", { bubbles: true }));
  }

  private step(dt: number) {
    const world = this.world!;
    world.time += dt;
    if (this.opening < Infinity) {
      this.opening += dt;
      world.speed = this.opening < 2.6 ? 0.38 : 1;
      if (this.opening > 2.6) this.opening = Infinity;
    }
    settle(world, dt);
    for (const run of [this.current, this.outgoing]) {
      if (!run) continue;
      clearLayer(run.layer);
      run.system.step(world, run.layer, dt, run.age);
      run.age += dt;
    }
    if (this.outgoing) {
      this.fade = Math.min(1, this.fade + dt / 0.9);
      if (this.fade >= 1) this.outgoing = null;
    }
  }

  private draw() {
    const world = this.world!;
    const ctx = this.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    if (!this.current) return;
    render(
      ctx,
      world,
      this.current.layer,
      this.current.atlas,
      [0, world.rows - 1],
      0,
      this.dpr,
      this.outgoing ? { layer: this.outgoing.layer, atlas: this.outgoing.atlas, progress: clamp(this.fade * 1.16 - 0.08, -0.1, 1.1) } : undefined,
    );
  }

  /** Reduced motion: the finished picture, drawn once. */
  private still() {
    if (!this.world || !this.current) return;
    settle(this.world, 1, true);
    this.current.age = Math.max(this.current.age, 9);
    for (let n = 0; n < 45; n++) {
      clearLayer(this.current.layer);
      this.current.system.step(this.world, this.current.layer, 1 / 30, this.current.age);
      this.current.age += 1 / 30;
    }
    this.draw();
  }

  private tick = (now: number) => {
    this.frame = requestAnimationFrame(this.tick);
    if (!this.world || !this.paints.due(now, 1000 / 30)) return;
    const dt = Math.max(0, Math.min(0.05, (now - this.last) / 1000));
    this.last = now;
    this.step(dt);
    this.draw();
  };
}

/** The artwork as a still picture, for the image export: the same artwork, at any size. */
export function stillArt(
  width: number,
  height: number,
  config: ArtConfig,
  name: TextSpec[],
  scale = 2,
): HTMLCanvasElement {
  const { W, H, cw, ch } = cellSize(width, scale);
  const world = createWorld(width, height, cw, ch, motionOf(config.tone));
  world.hero = { x: 0, y: 0, w: width, h: height };
  setMask(world, name.length ? rasterize(world, name) : null, name[0]?.size);
  settle(world, 1, true);
  const spec = SYSTEMS[sceneOf(config.occasion, config.variant)];
  const palette = paletteOf(config.occasion, config.variant, config.tone);
  const system = spec.create(world, { seed: config.seed, year: config.year, odd: 256 + spec.glyphs.length });
  const layer = createLayer(world);
  world.motion = { ...world.motion, jitter: 0 };
  let age = 9;
  for (let n = 0; n < 150; n++) {
    world.time += 1 / 30;
    clearLayer(layer);
    system.step(world, layer, 1 / 30, age);
    age += 1 / 30;
  }
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const ctx = canvas.getContext("2d")!;
  render(ctx, world, layer, buildAtlas([...spec.glyphs, ...ODD], palette.colors, W, H), [0, world.rows - 1], 0, scale);
  return canvas;
}
