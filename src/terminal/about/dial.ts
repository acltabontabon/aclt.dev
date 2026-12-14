import { parseFootprint } from "@/github/footprint";
import { prefersReducedMotion } from "../art/motion";
import { commitsOn, dialFor, nearest, pointsOf, polar, ringOf, angleOf, unpolar, type Dial as Geometry, type Points } from "./fingerprint-core";

/**
 * The fingerprint: a year of public commits as dots on a dial, one canvas,
 * drawn in the same ink as the portrait beside it. Every dot is a commit at
 * the minute it was authored; amber ones are releases. It grows out from the
 * centre when it first comes into view (oldest day first), then stands still:
 * nothing is drawn unless something changes. Pointing at it lights up one
 * repository's year and says what is there.
 */

export async function loadPoints(): Promise<{ points: Points; since: string }> {
  const { default: json } = await import("../../../generated/footprint.json");
  const fp = parseFootprint(json);
  return { points: pointsOf(fp), since: fp.since };
}

export interface Pointed {
  day: number;
  minute: number;
  /** The repository of the commit nearest the pointer, if one is near. */
  repo?: string;
  /** Commits that repository has on that day. */
  commits: number;
}

const GROW_MS = 1500;
const DOT = 1.2;

export class Dial {
  private root: HTMLElement;
  private canvas: HTMLCanvasElement;
  private points: Points;
  private onPoint: (pointed: Pointed | null) => void;
  private ctx: CanvasRenderingContext2D;
  private dial!: Geometry;
  private dpr = 1;
  private size = 0;
  private ink = { dot: "#999", focus: "#fff", release: "#d8b878", bg: "#000", hair: "#333" };
  private light = false;

  private progress = 1;
  private startAt = 0;
  private started = false;
  /** The repository lit up from outside (a row of Lately), or by pointing. */
  private held: number | null = null;
  private pointed: number | null = null;
  private pointerDay: number | null = null;
  private raf = 0;
  private dead = false;
  private onScreen = false;
  private get inView() {
    return this.onScreen && document.visibilityState !== "hidden";
  }
  private observers: (() => void)[] = [];
  private reduced = prefersReducedMotion();
  /** Each commit's small offset inside its ring, so a busy hour reads as texture rather than one blot. */
  private nudge: Float32Array;

  constructor(root: HTMLElement, canvas: HTMLCanvasElement, points: Points, onPoint: (pointed: Pointed | null) => void) {
    this.root = root;
    this.canvas = canvas;
    this.points = points;
    this.onPoint = onPoint;
    this.ctx = canvas.getContext("2d")!;
    this.nudge = Float32Array.from(points.day, (_, i) => {
      const h = Math.sin(i * 12.9898 + points.minute[i] * 78.233) * 43758.5453;
      return h - Math.floor(h) - 0.5;
    });
    this.progress = this.reduced ? 1 : 0;
    this.layout();
    this.listen();
  }

  /** Lights up one repository ("owner/name"), or none. */
  hold(repo: string | null) {
    const i = repo ? this.points.repos.findIndex((r) => r.toLowerCase() === repo.toLowerCase()) : -1;
    const next = i >= 0 ? i : null;
    if (next === this.held) return;
    this.held = next;
    this.schedule();
  }

  destroy() {
    this.dead = true;
    cancelAnimationFrame(this.raf);
    this.observers.forEach((off) => off());
    this.observers = [];
  }

  private layout() {
    const css = this.root.clientWidth;
    if (css < 8) return;
    this.dpr = Math.min(window.devicePixelRatio || 1, 3);
    this.size = css;
    this.canvas.width = Math.round(css * this.dpr);
    this.canvas.height = Math.round(css * this.dpr);
    this.dial = dialFor(css);
    this.light = document.documentElement.dataset.theme === "paper";
    const style = getComputedStyle(document.documentElement);
    const v = (name: string, fallback: string) => style.getPropertyValue(name).trim() || fallback;
    this.ink = { dot: v("--fg-2", "#999"), focus: v("--fg", "#fff"), release: v("--accent", "#d8b878"), bg: v("--bg", "#000"), hair: v("--hair", "#333") };
  }

  private focus(): number | null {
    return this.pointed ?? this.held;
  }

  private draw() {
    const { ctx, dial, points, dpr } = this;
    if (!dial) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, this.size, this.size);
    const days = Math.round(this.progress * 365);
    const focus = this.focus();
    const band = (dial.outer - dial.inner) / 365;

    // the day being pointed at: one faint ring
    if (this.pointerDay !== null) {
      ctx.strokeStyle = this.ink.hair;
      ctx.lineWidth = Math.max(0.6, band);
      ctx.beginPath();
      ctx.arc(dial.cx, dial.cy, ringOf(dial, this.pointerDay), 0, Math.PI * 2);
      ctx.stroke();
    }

    // every day with a commit is a faint ring of its own: the year's growth rings
    ctx.strokeStyle = this.ink.dot;
    ctx.lineWidth = Math.max(0.5, band * 0.9);
    ctx.globalAlpha = focus === null ? (this.light ? 0.07 : 0.06) : 0.03;
    ctx.beginPath();
    let ringed = -1;
    for (let i = 0; i < points.day.length; i++) {
      const day = points.day[i];
      if (day >= days) break;
      if (day === ringed) continue;
      ringed = day;
      const r = ringOf(dial, day);
      ctx.moveTo(dial.cx + r, dial.cy);
      ctx.arc(dial.cx, dial.cy, r, 0, Math.PI * 2);
    }
    ctx.stroke();

    // commits: the quiet ones first, the lit repository over them
    const quiet = focus === null ? (this.light ? 0.6 : 0.55) : this.light ? 0.16 : 0.14;
    for (const pass of focus === null ? [0] : [0, 1]) {
      ctx.fillStyle = pass === 1 ? this.ink.focus : this.ink.dot;
      ctx.globalAlpha = pass === 1 ? 0.95 : quiet;
      ctx.beginPath();
      for (let i = 0; i < points.day.length; i++) {
        const day = points.day[i];
        if (day >= days) break;
        if (pass === 1 && points.repo[i] !== focus) continue;
        if (pass === 0 && focus !== null && points.repo[i] === focus) continue;
        const p = polar(dial, day, points.minute[i], this.nudge[i] * band * 1.6);
        ctx.moveTo(p.x + DOT, p.y);
        ctx.arc(p.x, p.y, DOT, 0, Math.PI * 2);
      }
      ctx.fill();
    }

    // releases: amber, cut out of whatever is under them
    ctx.globalAlpha = 1;
    for (const r of points.releases) {
      if (r.day >= days) continue;
      const lit = focus === null || r.repo === focus;
      const p = polar(dial, r.day, r.minute);
      const size = r.prerelease ? 1.15 : 1.9;
      ctx.fillStyle = this.ink.bg;
      ctx.beginPath();
      ctx.arc(p.x, p.y, size + 0.9, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = lit ? (r.prerelease ? 0.75 : 1) : 0.25;
      ctx.fillStyle = this.ink.release;
      ctx.beginPath();
      if (r.prerelease) {
        ctx.lineWidth = 1;
        ctx.strokeStyle = this.ink.release;
        ctx.arc(p.x, p.y, size, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.arc(p.x, p.y, size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    // where the year has got to while it grows: a hand sweeping out
    if (this.progress < 1) {
      ctx.strokeStyle = this.ink.release;
      ctx.globalAlpha = 0.5;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(dial.cx, dial.cy, ringOf(dial, days), angleOf(0), angleOf(0) + Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }

  private schedule() {
    if (this.raf || this.dead || !this.inView) return;
    this.raf = requestAnimationFrame(this.tick);
  }

  private tick = (now: number) => {
    this.raf = 0;
    if (this.dead) return;
    if (!this.started) {
      this.started = true;
      this.startAt = now;
    }
    if (this.progress < 1) {
      const t = Math.min(1, (now - this.startAt) / GROW_MS);
      // eased: the early, sparse year passes quickly, the recent one settles
      this.progress = 1 - (1 - t) ** 2.2;
    }
    this.draw();
    if (this.progress < 1) this.schedule();
  };

  private listen() {
    const root = this.root;
    const onMove = (event: PointerEvent) => {
      const box = root.getBoundingClientRect();
      const x = event.clientX - box.left;
      const y = event.clientY - box.top;
      const at = unpolar(this.dial, x, y);
      if (!at) return onLeave();
      const i = nearest(this.points, this.dial, x, y, event.pointerType === "mouse" ? 10 : 18);
      const repo = i >= 0 ? this.points.repo[i] : null;
      const day = i >= 0 ? this.points.day[i] : at.day;
      const minute = i >= 0 ? this.points.minute[i] : at.minute;
      if (repo !== this.pointed || day !== this.pointerDay) {
        this.pointed = repo;
        this.pointerDay = day;
        this.schedule();
      }
      this.onPoint({ day, minute, repo: repo === null ? undefined : this.points.repos[repo], commits: repo === null ? 0 : commitsOn(this.points, day, repo) });
    };
    const onLeave = () => {
      if (this.pointed === null && this.pointerDay === null) return;
      this.pointed = null;
      this.pointerDay = null;
      this.onPoint(null);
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
      this.schedule();
    };
    const resize = new ResizeObserver(redo);
    resize.observe(root);
    this.observers.push(() => resize.disconnect());
    const theme = new MutationObserver(redo);
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    this.observers.push(() => theme.disconnect());

    // it grows the first time it is seen, and is drawn only while it can be
    const see = new IntersectionObserver(
      ([entry]) => {
        this.onScreen = entry.isIntersecting;
        this.schedule();
      },
      { threshold: 0.25 },
    );
    see.observe(root);
    const onVisibility = () => this.schedule();
    document.addEventListener("visibilitychange", onVisibility);
    this.observers.push(() => {
      see.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
    });
  }
}
