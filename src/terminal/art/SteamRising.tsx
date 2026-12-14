import { useEffect, useRef } from "react";
import type { EffortId } from "../types";
import { prefersReducedMotion } from "./motion";
import {
  createField,
  createSteam,
  HEATS,
  puff,
  settle,
  simmer,
  splat,
  step,
  threshold,
  type Breath,
  type Field,
  type Source,
  type Steam,
} from "./steam";

/**
 * The welcome's signature: a few threads of steam rising off the prompt,
 * drawn in braille-like stipple on one canvas behind the words. It drifts
 * behind them, thinning to almost nothing right around the letters (anything
 * marked `data-quiet` in the same parent) so they stay clean. The prompt is
 * the bowl: what is typed into it lets off a little more steam where it was
 * typed, a hand moving through the steam parts it, and a new noodle effort
 * changes the broth.
 *
 * Left alone, it cools: after a while nothing new rises and the canvas stops
 * drawing until someone comes back. Nothing runs off screen, in a hidden tab,
 * or before the page is live; under reduced motion it is one still picture.
 */

const FPS = 30;
/** Seconds of nobody before the bowl starts to cool, and before it is cold. */
const COOLING = 35;
const COLD = 150;

interface Colors {
  cool: string;
  warm: string;
  /** Ink on paper reads heavier than light on black: lighter on light themes. */
  weight: number;
}

function colorsOf(el: HTMLElement): Colors {
  const style = getComputedStyle(el);
  return {
    cool: style.getPropertyValue("--fg-3").trim() || "#918a7a",
    warm: style.getPropertyValue("--tint").trim() || "#abc89f",
    weight: getComputedStyle(document.documentElement).colorScheme === "light" ? 0.7 : 1,
  };
}

function warmthAfter(idle: number): number {
  if (idle < COOLING) return 1;
  if (idle > COLD) return 0;
  return (1 - (idle - COOLING) / (COLD - COOLING)) ** 2;
}

export default function SteamRising({ effort, className }: { effort: EffortId; className?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  // the live effort, read by the loop; changing it lets off a puff
  const heat = useRef(HEATS[effort]);
  const kick = useRef<(() => void) | null>(null);

  useEffect(() => {
    heat.current = HEATS[effort];
    kick.current?.();
  }, [effort]);

  useEffect(() => {
    const el = canvas.current;
    const host = el?.parentElement;
    const ctx = el?.getContext("2d");
    if (!el || !host || !ctx) return;

    const still = prefersReducedMotion();
    const steam: Steam = createSteam(0x5eed);
    let field: Field = createField(0, 0, 1, 1);
    let mask = new Float32Array(0);
    let source: Source = { x: 0, y: 0, spread: 100 };
    let colors = colorsOf(el);
    let width = 0;
    let height = 0;
    let dpr = 1;
    let dot = 1.5;

    let frame = 0;
    let last = 0;
    let visible = true;
    let onScreen = true;
    let active = 0; // performance.now() of the last sign of life
    let breath: Breath | null = null;
    let breathAt = 0;

    /** Where things are, in the canvas's own pixels. */
    const measure = () => {
      const box = el.getBoundingClientRect();
      width = box.width;
      height = box.height;
      dpr = Math.min(2, window.devicePixelRatio || 1);
      el.width = Math.round(width * dpr);
      el.height = Math.round(height * dpr);
      const size = parseFloat(getComputedStyle(el).fontSize) || 14;
      // two dots to a character, four to a line: the stipple the other skills are drawn in
      const pitchX = size * 0.3;
      const pitchY = size * 0.34;
      dot = Math.max(1.1, size * 0.115);
      field = createField(Math.ceil(width / pitchX) + 1, Math.ceil(height / pitchY) + 1, pitchX, pitchY);

      // the bowl: the top of the prompt, when it is there
      const prompt = document.getElementById("prompt")?.closest("form")?.getBoundingClientRect();
      const y = prompt ? Math.min(height, prompt.top - box.top) : height;
      const cx = prompt ? prompt.left + prompt.width / 2 - box.left : width / 2;
      source = { x: cx, y: y > 0 ? y : height, spread: Math.min(340, width * 0.32) };

      // the words keep a little clear air of their own
      const quiet = Array.from(host.querySelectorAll<HTMLElement>("[data-quiet]")).map((node) => {
        const r = node.getBoundingClientRect();
        return { x0: r.left - box.left, y0: r.top - box.top, x1: r.right - box.left, y1: r.bottom - box.top };
      });
      const { cols, rows } = field;
      mask = new Float32Array(cols * rows);
      const top = height * 0.5;
      for (let j = 0; j < rows; j++) {
        const py = j * pitchY;
        // thinning out to nothing towards the top, as steam does
        const climb = Math.min(1, Math.max(0, py / top)) ** 1.4;
        for (let i = 0; i < cols; i++) {
          const px = i * pitchX;
          let near = Infinity;
          for (const q of quiet) {
            const dx = px < q.x0 ? q.x0 - px : px > q.x1 ? px - q.x1 : 0;
            const dy = py < q.y0 ? q.y0 - py : py > q.y1 ? py - q.y1 : 0;
            near = Math.min(near, Math.hypot(dx, dy));
          }
          const clear = near === Infinity ? 1 : 0.05 + 0.95 * Math.min(1, Math.max(0, (near - 2) / 10)) ** 2;
          mask[j * cols + i] = climb * clear;
        }
      }
    };

    const draw = () => {
      splat(steam, field);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);
      const { cols, rows, pitchX, pitchY, value, fresh } = field;
      // three strengths in two colours: six paths, one fill each
      const paths = [new Path2D(), new Path2D(), new Path2D(), new Path2D(), new Path2D(), new Path2D()];
      const half = dot / 2;
      for (let j = 0; j < rows; j++) {
        for (let i = 0; i < cols; i++) {
          const k = j * cols + i;
          const v = value[k] * mask[k];
          if (v <= 0.06) continue;
          const t = threshold(i, j);
          if (v < t) continue;
          const strength = v > t + 0.45 ? 2 : v > t + 0.18 ? 1 : 0;
          const warm = fresh[k] > value[k] * 0.42 ? 3 : 0;
          paths[warm + strength].rect(i * pitchX - half, j * pitchY - half, dot, dot);
        }
      }
      const alphas = [0.3, 0.5, 0.72];
      for (let p = 0; p < 6; p++) {
        ctx.globalAlpha = alphas[p % 3] * colors.weight;
        ctx.fillStyle = p < 3 ? colors.cool : colors.warm;
        ctx.fill(paths[p]);
      }
      ctx.globalAlpha = 1;
    };

    const picture = () => {
      measure();
      steam.wisps = [];
      steam.seed = 0x5eed;
      settle(steam, 7, source, heat.current);
      draw();
    };

    const tick = (now: number) => {
      frame = 0;
      if (!visible || !onScreen) return;
      const elapsed = now - last;
      if (elapsed < 1000 / FPS - 2) {
        frame = requestAnimationFrame(tick);
        return;
      }
      const dt = Math.min(0.06, elapsed / 1000);
      last = now;
      if (breath && now - breathAt > 120) breath = null;
      const warmth = warmthAfter((now - active) / 1000);
      simmer(steam, dt, source, heat.current, warmth);
      step(steam, dt, heat.current, breath);
      draw();
      // cold and clear: rest until someone comes back
      if (warmth === 0 && steam.wisps.length === 0) return;
      frame = requestAnimationFrame(tick);
    };

    const wake = () => {
      active = performance.now();
      if (still || frame || !visible || !onScreen) return;
      last = performance.now();
      frame = requestAnimationFrame(tick);
    };

    if (still) {
      picture();
      const redraw = () => picture();
      const observer = new ResizeObserver(redraw);
      observer.observe(host);
      const theme = new MutationObserver(() => {
        colors = colorsOf(el);
        draw();
      });
      theme.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
      kick.current = () => {
        colors = colorsOf(el);
        picture();
      };
      return () => {
        observer.disconnect();
        theme.disconnect();
        kick.current = null;
      };
    }

    measure();
    // it has been simmering a moment already when the page opens
    settle(steam, 4, source, heat.current);
    active = performance.now();

    const resize = new ResizeObserver(() => {
      measure();
      if (!frame) draw();
    });
    resize.observe(host);
    // the prompt moves when the fonts arrive and when the page settles
    void document.fonts?.ready.then(() => measure());

    const seen = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
      if (onScreen) wake();
    });
    seen.observe(el);

    const onVisibility = () => {
      visible = document.visibilityState !== "hidden";
      if (visible) wake();
    };
    document.addEventListener("visibilitychange", onVisibility);

    const theme = new MutationObserver(() => {
      colors = colorsOf(el);
    });
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

    let px = 0;
    let py = 0;
    let pt = 0;
    const onMove = (event: PointerEvent) => {
      const box = el.getBoundingClientRect();
      const x = event.clientX - box.left;
      const y = event.clientY - box.top;
      const now = performance.now();
      const dt = Math.max(8, now - pt) / 1000;
      if (pt && now - pt < 200 && x > -40 && x < width + 40 && y > -40 && y < height + 40) {
        breath = { x, y, vx: Math.max(-2400, Math.min(2400, (x - px) / dt)), vy: Math.max(-2400, Math.min(2400, (y - py) / dt)), radius: 70 };
        breathAt = now;
      }
      px = x;
      py = y;
      pt = now;
      wake();
    };

    /** A keystroke in the prompt: a little steam right where it was typed. */
    const onInput = (event: Event) => {
      const input = event.target as HTMLInputElement | null;
      if (!input || input.id !== "prompt") return;
      wake();
      const box = el.getBoundingClientRect();
      const line = input.getBoundingClientRect();
      const char = parseFloat(getComputedStyle(input).fontSize) * 0.6;
      const at = (input.selectionStart ?? input.value.length) * char - input.scrollLeft;
      const x = Math.min(line.right - 8, line.left + Math.max(0, at)) - box.left;
      puff(steam, x, source.y, input.value.length ? 3 : 1, heat.current, 0.6);
    };

    const onTap = (event: PointerEvent) => {
      const box = el.getBoundingClientRect();
      const x = event.clientX - box.left;
      const y = event.clientY - box.top;
      if (x < 0 || y < 0 || x > width || y > height) return;
      // tapping the air over the bowl stirs it
      puff(steam, Math.max(0, Math.min(width, x)), source.y, 4, heat.current, 0.8);
      wake();
    };

    kick.current = () => {
      colors = colorsOf(el);
      puff(steam, source.x + source.spread * 0.2, source.y, 7, heat.current, 0.8);
      wake();
    };

    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerdown", onTap, { passive: true });
    window.addEventListener("keydown", wake);
    document.addEventListener("input", onInput);
    wake();

    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      seen.disconnect();
      theme.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerdown", onTap);
      window.removeEventListener("keydown", wake);
      document.removeEventListener("input", onInput);
      kick.current = null;
    };
  }, []);

  return <canvas ref={canvas} className={className} data-effort={effort} aria-hidden="true" />;
}
