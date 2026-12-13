import { useEffect, useRef } from "react";
import c from "./noodles.module.css";

/**
 * The weather, on a canvas over the drawing: streaks at two depths, and
 * rings where they land on the pavement. It thickens and thins on its own,
 * redraws about thirty times a second, and stops while the tab is hidden.
 */

interface Drop {
  x: number;
  y: number;
  len: number;
  speed: number;
  alpha: number;
}

interface Ring {
  x: number;
  y: number;
  r: number;
  max: number;
}

export default function Rain({ amount, frame, still }: { amount: number; frame: readonly number[]; still: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const target = useRef(amount);
  target.current = amount;
  const view = useRef(frame);
  view.current = frame;

  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx) return;

    let width = 0;
    let height = 0;
    let ground = 0;
    let scale = 1;
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      width = el.clientWidth;
      height = el.clientHeight;
      el.width = Math.round(width * dpr);
      el.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const [, fy, fw, fh] = view.current;
      scale = Math.min(width / fw, height / fh);
      ground = (height - fh * scale) / 2 + (690 - fy) * scale;
    };
    resize();
    const watcher = new ResizeObserver(resize);
    watcher.observe(el);

    const drops: Drop[] = [];
    const rings: Ring[] = [];
    const fresh = (anywhere: boolean): Drop => {
      const near = Math.random() < 0.3;
      return {
        x: Math.random() * (width + 200) - 60,
        y: anywhere ? Math.random() * height : -40,
        len: (near ? 26 : 14) + Math.random() * 14,
        speed: (near ? 1050 : 760) + Math.random() * 260,
        alpha: near ? 0.26 : 0.13,
      };
    };

    let now = 0;
    let level = target.current;
    let raf = 0;
    let last = 0;
    const paint = (dt: number) => {
      // the rain has moods: it never falls at one rate for long
      const mood = 1 + 0.22 * Math.sin(now / 17000) + 0.14 * Math.sin(now / 5300 + 1.7);
      level += (target.current - level) * Math.min(1, dt * 0.4);
      const wanted = Math.round(((width * height) / 9000) * level * mood);
      while (drops.length < wanted) drops.push(fresh(true));
      if (drops.length > wanted) drops.length = Math.max(wanted, 0);

      ctx.clearRect(0, 0, width, height);
      ctx.lineCap = "round";
      ctx.lineWidth = 1;
      for (const drop of drops) {
        drop.y += drop.speed * dt;
        drop.x -= drop.speed * dt * 0.12;
        if (drop.y > height + 30) {
          if (drop.y > ground && rings.length < 60 && Math.random() < 0.3) rings.push({ x: drop.x, y: ground + Math.random() * (height - ground), r: 1, max: 7 + Math.random() * 9 });
          Object.assign(drop, fresh(false));
        }
        ctx.strokeStyle = `rgb(200 220 255 / ${drop.alpha})`;
        ctx.beginPath();
        ctx.moveTo(drop.x, drop.y);
        ctx.lineTo(drop.x + drop.len * 0.12, drop.y - drop.len);
        ctx.stroke();
      }
      for (let i = rings.length - 1; i >= 0; i--) {
        const ring = rings[i];
        ring.r += dt * 16;
        if (ring.r > ring.max) {
          rings.splice(i, 1);
          continue;
        }
        ctx.strokeStyle = `rgb(205 225 255 / ${0.3 * (1 - ring.r / ring.max)})`;
        ctx.beginPath();
        ctx.ellipse(ring.x, ring.y, ring.r * scale * 1.6, ring.r * scale * 0.42, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    };

    if (still) {
      // a still picture of rain, for anyone who asked for less motion
      paint(0.016);
      return () => watcher.disconnect();
    }

    const loop = (time: number) => {
      raf = requestAnimationFrame(loop);
      if (time - last < 31) return;
      const dt = Math.min(0.06, (time - last) / 1000);
      last = time;
      now = time;
      paint(dt);
    };
    const onVisibility = () => {
      cancelAnimationFrame(raf);
      if (document.visibilityState === "visible") {
        last = performance.now();
        raf = requestAnimationFrame(loop);
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      watcher.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [still]);

  return <canvas ref={canvas} className={c.rain} aria-hidden="true" />;
}
