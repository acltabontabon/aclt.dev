import { FramePacer } from "@/frame";
import { useEffect, useRef } from "react";
import type { EffortId, ModelId } from "../types";
import { ASPECT, broth, COLS, DOT, GAP, H, ROLES, ROWS, SIMMERS, simmerFor, STEAM_SOURCE, steamMask, svgPaths, vessel, W, type Drawing, type Role } from "./bowl";
import { prefersReducedMotion } from "./motion";
import { createField, createSteam, heatFor, puff, settle, simmer, splat, step, threshold, type Breath, type Source, type Steam } from "./steam";

/**
 * After Hours' signature: a bowl of noodles in stipple, the steam rising off
 * it. The bowl is prerendered as an SVG, so it is there before any script;
 * once the page is live a canvas takes over, dot for dot, and the broth
 * simmers: the steam rises and leans on the room's draught, the noodles
 * shift now and then, a bubble comes up. Typing in the prompt stirs the
 * noodles and lets off a puff, a hand moving through the steam parts it, and
 * each noodle effort is a different broth (its colour, its steam). The
 * personality is the cook's temper: the Architect's pot is orderly,
 * Unhinged's can't sit still. Choosing either gets a small reaction.
 *
 * Left alone it cools: the steam thins, then the canvas stops drawing until
 * someone comes back. Nothing runs off screen or in a hidden tab; under
 * reduced motion it is one still picture.
 */

const FPS = 30;
/** Seconds of nobody before the bowl starts to cool, and before it is cold. */
const COOLING = 35;
const COLD = 150;

/** What colours each part: the ceramic, its band, the broth (the effort's tint), the noodles, the chopsticks. */
const PAINT: Record<Role, string> = {
  rim: "--fg-2",
  wall: "--fg-2",
  shade: "--fg-3",
  band: "--accent",
  broth: "--tint",
  noodle: "--fg",
  stick: "--sand",
};
const TONES = [0.42, 0.7, 0.95];
const STEAM_TONES = [0.3, 0.5, 0.72];

// the prerendered picture: the same every time, so the server and the first render agree
const STILL = svgPaths(merge(broth(0, SIMMERS.aldente, 0, 0.6), vessel()));

function merge(...drawings: Drawing[]): Drawing {
  return { strokes: drawings.flatMap((d) => d.strokes), specks: drawings.flatMap((d) => d.specks) };
}

interface Ink {
  role: Role;
  tone: number;
  lines: Path2D;
  dots: Path2D;
}

function warmthAfter(idle: number): number {
  if (idle < COOLING) return 1;
  if (idle > COLD) return 0;
  return (1 - (idle - COOLING) / (COLD - COOLING)) ** 2;
}

/** What a new setting does to the pot, the moment it's chosen. */
type Kick = { effort: EffortId } | { model: ModelId };

export default function Signature({ effort, model = "crisgpt", className }: { effort: EffortId; model?: ModelId; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  // the live settings, read by the loop; changing one gets a reaction
  const cook = useRef({ effort, model });
  const kick = useRef<((why: Kick) => void) | null>(null);

  useEffect(() => {
    if (cook.current.effort === effort) return;
    cook.current = { ...cook.current, effort };
    kick.current?.({ effort });
  }, [effort]);
  useEffect(() => {
    if (cook.current.model === model) return;
    cook.current = { ...cook.current, model };
    kick.current?.({ model });
  }, [model]);

  useEffect(() => {
    const el = canvas.current;
    const host = box.current;
    const ctx = el?.getContext("2d");
    if (!el || !host || !ctx) return;

    const still = prefersReducedMotion();
    const heat = () => heatFor(cook.current.effort, cook.current.model);
    const steam: Steam = createSteam(0x5eed);
    const mask = steamMask();
    let field = createField(COLS, ROWS, 1, 1);
    let source: Source = { x: 0, y: 0, spread: 1 };
    let width = 0;
    let height = 0;
    let dpr = 1;
    let unit = 1; // px per unit of the drawing
    let side = 1;
    let paint: Record<Role, string> = { ...PAINT };
    let weight = 1;
    let fixed: Ink[] = [];

    let frame = 0;
    const paints = new FramePacer();
    let last = 0;
    let visible = document.visibilityState !== "hidden";
    let onScreen = true;
    let active = 0; // performance.now() of the last sign of life
    let t = 0; // the broth's own time: it stands still while the bowl is cold
    let stir = 0;
    let breath: Breath | null = null;
    let breathAt = 0;

    const colours = () => {
      const style = getComputedStyle(el);
      paint = Object.fromEntries(ROLES.map((role) => [role, style.getPropertyValue(PAINT[role]).trim() || "#999"])) as Record<Role, string>;
      // ink on paper reads heavier than light on black
      weight = getComputedStyle(document.documentElement).colorScheme === "light" ? 0.78 : 1;
    };

    /** A drawing as paths, one pair per role and tone: its dotted lines and its loose dots. */
    const inkOf = (drawing: Drawing): Ink[] => {
      const out = new Map<string, Ink>();
      const of = (role: Role, tone: number) => {
        const key = `${role}${tone}`;
        let ink = out.get(key);
        if (!ink) {
          ink = { role, tone, lines: new Path2D(), dots: new Path2D() };
          out.set(key, ink);
        }
        return ink;
      };
      for (const { role, tone, points } of drawing.strokes) {
        const { lines } = of(role, tone);
        lines.moveTo(points[0] * unit, points[1] * unit);
        for (let k = 2; k < points.length; k += 2) lines.lineTo(points[k] * unit, points[k + 1] * unit);
      }
      const r = side / 2;
      for (const { role, tone, x, y } of drawing.specks) {
        const { dots } = of(role, tone);
        dots.moveTo(x * unit + r, y * unit);
        dots.arc(x * unit, y * unit, r, 0, Math.PI * 2);
      }
      return [...out.values()];
    };

    const measure = () => {
      const rect = el.getBoundingClientRect();
      width = rect.width;
      height = rect.height;
      dpr = Math.min(2, window.devicePixelRatio || 1);
      el.width = Math.round(width * dpr);
      el.height = Math.round(height * dpr);
      unit = width / W;
      side = Math.max(1, unit * DOT);
      field = createField(COLS, ROWS, unit, unit * ASPECT);
      source = { x: STEAM_SOURCE.i * unit, y: STEAM_SOURCE.j * unit * ASPECT, spread: STEAM_SOURCE.spread * unit };
      fixed = inkOf(vessel());
    };

    const ink = (entries: Ink[]) => {
      // every line a row of round dots: a dash of nothing with round ends
      ctx.lineCap = "round";
      ctx.lineWidth = side;
      ctx.setLineDash([0, GAP * unit]);
      for (const { lines, dots, role, tone } of entries) {
        ctx.globalAlpha = TONES[tone] * weight;
        ctx.strokeStyle = paint[role];
        ctx.fillStyle = paint[role];
        ctx.stroke(lines);
        ctx.fill(dots);
      }
      ctx.setLineDash([]);
    };

    const draw = () => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      // the steam first, behind the chopsticks
      splat(steam, field);
      const { value, fresh } = field;
      const puffs = [new Path2D(), new Path2D(), new Path2D(), new Path2D(), new Path2D(), new Path2D()];
      const half = side / 2;
      for (let j = 0; j < ROWS; j++) {
        for (let i = 0; i < COLS; i++) {
          const k = j * COLS + i;
          const v = value[k] * mask[k];
          if (v <= 0.06) continue;
          const th = threshold(i, j);
          if (v < th) continue;
          const strength = v > th + 0.45 ? 2 : v > th + 0.18 ? 1 : 0;
          const warm = fresh[k] > value[k] * 0.42 ? 3 : 0;
          puffs[warm + strength].rect(i * unit - half, j * unit * ASPECT - half, side, side);
        }
      }
      for (let p = 0; p < 6; p++) {
        ctx.globalAlpha = STEAM_TONES[p % 3] * weight;
        ctx.fillStyle = p < 3 ? paint.shade : paint.broth;
        ctx.fill(puffs[p]);
      }

      ink(inkOf(broth(t, simmerFor(cook.current.effort, cook.current.model), stir)));
      ink(fixed);
      ctx.globalAlpha = 1;
      // the canvas has the picture from here; said once, not every frame
      if (!("live" in host.dataset)) host.dataset.live = "";
    };

    // a ResizeObserver reports the size it starts with too: only a real change is worth measuring again
    const resized = () => {
      const rect = el.getBoundingClientRect();
      return rect.width !== width || rect.height !== height;
    };

    const picture = () => {
      measure();
      steam.wisps = [];
      steam.seed = 0x5eed;
      settle(steam, 7, source, heat());
      draw();
    };

    const tick = (now: number) => {
      frame = 0;
      if (!visible || !onScreen) return;
      const elapsed = now - last;
      if (elapsed <= 0 || !paints.due(now, 1000 / FPS)) {
        frame = requestAnimationFrame(tick);
        return;
      }
      const dt = Math.min(0.06, elapsed / 1000);
      last = now;
      if (breath && now - breathAt > 120) breath = null;
      const warmth = warmthAfter((now - active) / 1000);
      t += dt * warmth;
      stir = Math.max(0, stir - dt * 0.9);
      simmer(steam, dt, source, heat(), warmth);
      step(steam, dt, heat(), breath);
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

    colours();
    const theme = new MutationObserver(() => {
      colours();
      if (still || !frame) draw();
    });
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

    if (still) {
      picture();
      const resize = new ResizeObserver(() => {
        if (resized()) picture();
      });
      resize.observe(host);
      kick.current = () => {
        colours();
        picture();
      };
      return () => {
        resize.disconnect();
        theme.disconnect();
        kick.current = null;
      };
    }

    measure();
    // it has been simmering a moment already when the page opens
    settle(steam, 4, source, heat());
    active = performance.now();

    const resize = new ResizeObserver(() => {
      if (!resized()) return;
      measure();
      if (!frame) draw();
    });
    resize.observe(host);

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

    let px = 0;
    let py = 0;
    let pt = 0;
    const onMove = (event: PointerEvent) => {
      // nobody can see the steam: no layout read for every move of the mouse
      if (!onScreen || !visible) return;
      const rect = el.getBoundingClientRect();
      const x = event.clientX - rect.left;
      const y = event.clientY - rect.top;
      const now = performance.now();
      const dt = Math.max(8, now - pt) / 1000;
      if (pt && now - pt < 200 && x > -40 && x < width + 40 && y > -40 && y < height + 40) {
        breath = { x, y, vx: Math.max(-2400, Math.min(2400, (x - px) / dt)), vy: Math.max(-2400, Math.min(2400, (y - py) / dt)), radius: 46 };
        breathAt = now;
      }
      px = x;
      py = y;
      pt = now;
      wake();
    };

    /** A keystroke in the prompt stirs the noodles and lets off a little steam, over where it was typed. */
    const onInput = (event: Event) => {
      const input = event.target as HTMLInputElement | null;
      if (!input || input.id !== "prompt") return;
      // typing with the bowl scrolled away (after the first answer) mustn't save up puffs that all rise at once when it's back
      if (!onScreen || !visible) return;
      wake();
      const line = input.getBoundingClientRect();
      const char = parseFloat(getComputedStyle(input).fontSize) * 0.6;
      const at = (input.selectionStart ?? input.value.length) * char - input.scrollLeft;
      const share = Math.max(0, Math.min(1, at / Math.max(1, line.width)));
      stir = Math.min(1, stir + 0.3);
      puff(steam, source.x + (share * 2 - 1) * source.spread, source.y, input.value.length ? 2 : 1, heat(), 0.6);
    };

    const onTap = (event: PointerEvent) => {
      if (!onScreen || !visible) return;
      const rect = el.getBoundingClientRect();
      const x = event.clientX - rect.left;
      const y = event.clientY - rect.top;
      if (x < 0 || y < 0 || x > width || y > height) return;
      stir = 1;
      puff(steam, Math.max(source.x - source.spread, Math.min(source.x + source.spread, x)), source.y, 5, heat(), 0.9);
      wake();
    };

    /** Along the broth, -1 (left) to 1 (right). */
    const at = (share: number) => source.x + share * source.spread;
    kick.current = (why) => {
      colours();
      if ("effort" in why) {
        // instant: one brief wisp; al dente: the usual puff; slow-cooked: the whole pot breathes out
        if (why.effort === "instant") {
          stir = Math.max(stir, 0.3);
          puff(steam, at(0.1), source.y, 1, heat(), 0.4);
        } else if (why.effort === "aldente") {
          stir = 1;
          puff(steam, at(0.3), source.y, 7, heat(), 0.8);
        } else {
          stir = 1;
          for (const share of [-0.7, -0.1, 0.5, 0.95]) puff(steam, at(share), source.y, 4, heat(), 1);
        }
      } else if (why.model === "architect") {
        // evenly spaced, evenly sized: someone has drawn a grid
        stir = Math.max(stir, 0.2);
        for (const share of [-0.8, -0.4, 0, 0.4, 0.8]) puff(steam, at(share), source.y, 2, heat(), 0.7);
      } else if (why.model === "unhinged") {
        stir = 1;
        for (let i = 0; i < 18; i++) puff(steam, at(Math.sin(i * 2.4)), source.y, 1, heat(), 1);
      } else {
        stir = Math.max(stir, 0.6);
        puff(steam, at(0.2), source.y, 6, heat(), 0.8);
      }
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

  return (
    <div ref={box} className={className} data-effort={effort} aria-hidden="true">
      <svg viewBox={`0 0 ${W} ${H}`} focusable="false" strokeWidth={DOT} strokeLinecap="round" fill="none">
        {STILL.map(({ role, tone, lines, dots }) => (
          <g key={`${role}${tone}`} data-role={role} data-tone={tone}>
            {lines && <path d={lines} strokeDasharray={`0 ${GAP}`} />}
            {dots && <path d={dots} />}
          </g>
        ))}
      </svg>
      <canvas ref={canvas} />
    </div>
  );
}
