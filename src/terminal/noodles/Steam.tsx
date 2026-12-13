import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import { prefersReducedMotion } from "../art/motion";
import n from "./noodles.module.css";

/**
 * Steam over the bowl, drawn live on a canvas: soft puffs leave the broth,
 * rise, widen and thin out, pushed around by a slow invisible draught. The
 * pointer stirs it (steam curls away from a hand), and puff() sends up a
 * burst. It pauses while the tab is hidden and doesn't run at all for anyone
 * who asked for less motion (a few still wisps are drawn instead).
 *
 * The broth's position is given as fractions of the canvas, measured on the
 * renders in public/images/noodles.
 */

export interface SteamHandle {
  /** A burst of steam: someone touched the bowl. */
  puff: (strength?: number) => void;
  /** Rings spreading across the broth from a point (fractions of the frame). */
  ripple: (x: number, y: number) => void;
  /** Held down over the bowl: the steam billows until let go. */
  hold: (on: boolean) => void;
}

interface Ring {
  x: number;
  y: number;
  age: number;
}

interface Puff {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  size: number;
  alpha: number;
  seed: number;
}

/** The broth, as fractions of the frame: centre and radii. */
const BROTH = { x: 0.505, y: 0.52, rx: 0.24, ry: 0.07 };

function sprite(tint: string): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, `${tint}, 0.55)`);
  grad.addColorStop(0.45, `${tint}, 0.18)`);
  grad.addColorStop(1, `${tint}, 0)`);
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  return c;
}

const Steam = forwardRef<SteamHandle, { intensity: number; tint?: string }>(function Steam({ intensity, tint = "rgba(255, 246, 232" }, ref) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const bursts = useRef(0);
  const rings = useRef<Ring[]>([]);
  const held = useRef(false);
  const level = useRef(intensity);
  level.current = intensity;

  useImperativeHandle(ref, () => ({
    puff: (strength = 1) => {
      bursts.current += Math.round(10 * strength);
    },
    ripple: (x, y) => {
      // only on the broth itself, and kept inside it
      const dx = (x - BROTH.x) / BROTH.rx;
      const dy = (y - BROTH.y) / BROTH.ry;
      if (dx * dx + dy * dy > 1.1) return;
      rings.current.push({ x, y, age: 0 });
    },
    hold: (on) => {
      held.current = on;
    },
  }));

  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const ctx = el.getContext("2d");
    if (!ctx) return;
    const blob = sprite(tint);
    let w = 0;
    let h = 0;
    const resize = () => {
      const dpr = Math.min(1.5, window.devicePixelRatio || 1);
      w = el.clientWidth;
      h = el.clientHeight;
      el.width = Math.round(w * dpr);
      el.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(el);

    const spawn = (burst: boolean): Puff => {
      const a = Math.random() * Math.PI * 2;
      // spread across the whole surface, so a burst never piles up in one place
      const r = 0.25 + Math.sqrt(Math.random()) * 0.7;
      return {
        x: (BROTH.x + Math.cos(a) * BROTH.rx * r) * w,
        y: (BROTH.y + Math.sin(a) * BROTH.ry * r) * h,
        vx: (Math.random() - 0.5) * 6,
        vy: -(burst ? 26 + Math.random() * 30 : 10 + Math.random() * 14),
        age: 0,
        life: burst ? 3 + Math.random() * 2 : 5 + Math.random() * 4,
        size: (burst ? 0.07 : 0.05 + Math.random() * 0.04) * w,
        alpha: burst ? 0.2 : 0.14 + Math.random() * 0.12,
        seed: Math.random() * 1000,
      };
    };

    if (prefersReducedMotion()) {
      // still: a few wisps where steam would be, and nothing moves
      for (let i = 0; i < 14; i++) {
        const p = spawn(false);
        p.y -= h * (0.05 + Math.random() * 0.25);
        const s = p.size * (1.5 + Math.random());
        ctx.globalAlpha = 0.14;
        ctx.drawImage(blob, p.x - s / 2, p.y - s, s, s * 1.8);
      }
      return () => observer.disconnect();
    }

    const pointer = { x: -1e4, y: -1e4, vx: 0, vy: 0 };
    const onMove = (event: PointerEvent) => {
      const box = el.getBoundingClientRect();
      const x = event.clientX - box.left;
      const y = event.clientY - box.top;
      pointer.vx = x - pointer.x;
      pointer.vy = y - pointer.y;
      pointer.x = x;
      pointer.y = y;
    };
    const onLeave = () => {
      pointer.x = pointer.y = -1e4;
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerleave", onLeave);

    const puffs: Puff[] = [];
    let last = performance.now();
    let carry = 0;
    let frame = 0;
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      // a steady supply, more with intensity, plus whatever bursts were asked for
      carry += dt * 9 * level.current * (held.current ? 3.2 : 1);
      while (carry > 1) {
        puffs.push(spawn(false));
        carry -= 1;
      }
      while (bursts.current > 0) {
        puffs.push(spawn(true));
        bursts.current--;
      }

      ctx.clearRect(0, 0, w, h);

      // ripples: thin bright rings, squashed to lie on the broth, fading as they spread
      ctx.globalCompositeOperation = "source-over";
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(BROTH.x * w, BROTH.y * h, BROTH.rx * w * 0.97, BROTH.ry * h * 1.9, 0, 0, Math.PI * 2);
      ctx.clip();
      for (let i = rings.current.length - 1; i >= 0; i--) {
        const ring = rings.current[i];
        ring.age += dt;
        if (ring.age > 2.4) {
          rings.current.splice(i, 1);
          continue;
        }
        for (let k = 0; k < 3; k++) {
          const age = ring.age - k * 0.22;
          if (age <= 0) continue;
          const r = age * w * 0.07;
          ctx.globalAlpha = Math.max(0, 0.35 * (1 - age / 2.2)) * (1 - k * 0.25);
          ctx.strokeStyle = "rgb(255, 240, 215)";
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.ellipse(ring.x * w, ring.y * h, r, r * 0.34, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
      ctx.restore();

      // screen, not add: overlapping puffs thicken into fog instead of burning white
      ctx.globalCompositeOperation = "screen";
      const reach = w * 0.12;
      for (let i = puffs.length - 1; i >= 0; i--) {
        const p = puffs[i];
        p.age += dt;
        if (p.age > p.life || p.y < -p.size) {
          puffs.splice(i, 1);
          continue;
        }
        // a slow draught: two crossing sine fields, so the steam leans and curls
        const t = now / 1000;
        const sway = Math.sin(p.y * 0.012 + t * 0.6 + p.seed) * 10 + Math.sin(p.x * 0.02 - t * 0.4) * 6;
        p.vx += (sway - p.vx) * dt * 0.8;
        // steam keeps rising, but slows as it cools
        p.vy *= 1 - dt * 0.12;
        // a hand nearby pushes it away, and drags it a little the way it moves
        const dx = p.x - pointer.x;
        const dy = p.y - pointer.y;
        const d = Math.hypot(dx, dy);
        if (d < reach) {
          const f = (1 - d / reach) * 220 * dt;
          p.vx += (dx / (d || 1)) * f + pointer.vx * 0.04;
          p.vy += (dy / (d || 1)) * f * 0.6 + pointer.vy * 0.02;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        const k = p.age / p.life;
        // in, then a long fade
        const fade = k < 0.15 ? k / 0.15 : 1 - (k - 0.15) / 0.85;
        const size = p.size * (1 + k * 2.6);
        ctx.globalAlpha = Math.max(0, p.alpha * fade * 0.5);
        ctx.drawImage(blob, p.x - size / 2, p.y - size * 0.9, size, size * 1.8);
      }
      pointer.vx *= 0.8;
      pointer.vy *= 0.8;
      frame = requestAnimationFrame(tick);
    };

    const onVisibility = () => {
      cancelAnimationFrame(frame);
      if (document.visibilityState === "visible") {
        last = performance.now();
        frame = requestAnimationFrame(tick);
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerleave", onLeave);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [tint]);

  return <canvas ref={canvas} className={n.steamCanvas} aria-hidden="true" />;
});

export default Steam;
