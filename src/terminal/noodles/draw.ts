import { MOUTH, surface, type Bowl, type Piece, type Strand } from "./sim";
import type { Variety } from "./varieties";

/**
 * The bowl, as a cartoon: everything drawn on one canvas with thick ink
 * outlines and flat, glossy colour, like a sticker. A white bowl with a
 * navy band, cream noodles, toppings, curly steam, a starry navy sky
 * behind it. No images: paths and gradients only.
 */

export const FONT = 'ui-rounded, "SF Pro Rounded", "Nunito", "Varela Round", system-ui, sans-serif';

export interface View {
  w: number;
  h: number;
  /** Centre of the broth on screen, its radius in px, and how much depth is squashed. */
  cx: number;
  cy: number;
  S: number;
  k: number;
  /** Base size for lines and details. */
  fs: number;
}

export function layout(w: number, h: number): View {
  // a phone held upright has room below the bowl, not beside it
  const S = Math.max(90, Math.min(w * (w < 560 ? 0.36 : 0.3), h * 0.28, 260));
  return { w, h, cx: w / 2, cy: h * 0.56, S, k: 0.42, fs: Math.max(8, S * 0.055) };
}

export const project = (v: View, x: number, z: number, y: number): [number, number] => [v.cx + x * v.S, v.cy + z * v.k * v.S - y * v.S];

/** The broth point under a screen point. */
export const unproject = (v: View, sx: number, sy: number): [number, number] => [(sx - v.cx) / v.S, (sy - v.cy) / (v.k * v.S)];

// ——— colour ———

const hex = (c: string) => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
export function mix(a: string, b: string, t: number): string {
  if (t <= 0) return a;
  if (t >= 1) return b;
  const [r1, g1, b1] = hex(a);
  const [r2, g2, b2] = hex(b);
  const c = (x: number, y: number) => Math.round(x + (y - x) * t).toString(16).padStart(2, "0");
  return `#${c(r1, r2)}${c(g1, g2)}${c(b1, b2)}`;
}
const rgba = (c: string, a: number) => {
  const [r, g, b] = hex(c);
  return `rgba(${r},${g},${b},${Math.max(0, Math.min(1, a))})`;
};

/** A variety's colours, eased from the last one when it changes. */
export interface Palette {
  broth: [string, string];
  oil: string;
  noodle: [string, string, string];
}
export const palette = (from: Variety, to: Variety, t: number): Palette => ({
  broth: [mix(from.broth[0], to.broth[0], t), mix(from.broth[1], to.broth[1], t)],
  oil: mix(from.oil, to.oil, t),
  noodle: [mix(from.noodle[0], to.noodle[0], t), mix(from.noodle[1], to.noodle[1], t), mix(from.noodle[2], to.noodle[2], t)],
});

const INK = "#131a2c";
const WHITE = "#f7f9fc";

// ——— what only the drawing keeps: steam, drips, the sky, the cat ———

interface Wisp {
  x: number;
  y: number;
  life: number;
  max: number;
  size: number;
  phase: number;
}

interface Drip {
  x: number;
  y: number;
  vy: number;
  floor: number;
}

export interface Air {
  wisps: Wisp[];
  drips: Drip[];
  /** Sparkles in the sky: x, y (0–1 of the screen), kind (dot or plus), phase. */
  stars: [number, number, number, number][];
  /** The cat: when it came, and how long it stays. */
  cat: { at: number; stay: number } | null;
  /** Steam briefly writing something. */
  word: { text: string; at: number } | null;
}

export function createAir(random = Math.random): Air {
  return {
    wisps: [],
    drips: [],
    stars: Array.from({ length: 34 }, () => [random(), random(), random() < 0.3 ? 1 : 0, random() * 6]),
    cat: null,
    word: null,
  };
}

// ——— little helpers for the cartoon line ———

/** Fill, then a thick ink outline, so every shape sits like a sticker. */
function inked(ctx: CanvasRenderingContext2D, v: View, fill: string | CanvasGradient, weight = 1) {
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = v.fs * 0.36 * weight;
  ctx.strokeStyle = INK;
  ctx.lineJoin = "round";
  ctx.stroke();
}

function ellipse(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, rot = 0) {
  ctx.beginPath();
  ctx.ellipse(x, y, Math.max(0.5, rx), Math.max(0.5, ry), rot, 0, Math.PI * 2);
}

// ——— the sky ———

function sky(ctx: CanvasRenderingContext2D, v: View, air: Air, t: number, lift: number) {
  const bg = ctx.createRadialGradient(v.cx, v.cy * 0.9, 0, v.cx, v.cy, Math.max(v.w, v.h) * 0.75);
  bg.addColorStop(0, lift ? "#2a2160" : "#22406e");
  bg.addColorStop(0.55, lift ? "#171238" : "#152846");
  bg.addColorStop(1, lift ? "#0b0820" : "#0b1426");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, v.w, v.h);
  // a big faint ring round the bowl
  ctx.beginPath();
  ctx.arc(v.cx, v.cy - v.S * 0.15, v.S * 2.15, 0, Math.PI * 2);
  ctx.strokeStyle = "rgba(190,215,255,0.16)";
  ctx.lineWidth = v.fs * 0.25;
  ctx.stroke();
  // dots and little plus signs, twinkling slowly
  for (const [x, y, kind, phase] of air.stars) {
    const sx = x * v.w;
    const sy = y * v.h;
    const a = 0.25 + 0.25 * Math.sin(t * 0.6 + phase);
    ctx.fillStyle = `rgba(200,220,255,${a})`;
    ctx.strokeStyle = `rgba(200,220,255,${a})`;
    if (kind) {
      const r = v.fs * 0.45;
      ctx.lineWidth = v.fs * 0.14;
      ctx.beginPath();
      ctx.moveTo(sx - r, sy);
      ctx.lineTo(sx + r, sy);
      ctx.moveTo(sx, sy - r);
      ctx.lineTo(sx, sy + r);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(sx, sy, v.fs * (0.12 + (phase % 1) * 0.16), 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

// ——— the bowl ———

function bodyPath(ctx: CanvasRenderingContext2D, v: View) {
  const { cx, cy, S, k } = v;
  const RX = S * 1.16;
  const rimY = cy - S * 0.04;
  const footY = cy + S * 0.9;
  const footX = S * 0.46;
  ctx.beginPath();
  ctx.moveTo(cx - RX, rimY);
  ctx.bezierCurveTo(cx - RX, rimY + S * 0.55, cx - S * 0.9, footY - S * 0.04, cx - footX, footY);
  ctx.lineTo(cx + footX, footY);
  ctx.bezierCurveTo(cx + S * 0.9, footY - S * 0.04, cx + RX, rimY + S * 0.55, cx + RX, rimY);
  ctx.ellipse(cx, rimY, RX, RX * k, 0, 0, Math.PI, false);
  ctx.closePath();
}

function bowlBack(ctx: CanvasRenderingContext2D, v: View) {
  const { cx, cy, S, k } = v;
  const RX = S * 1.16;
  const rimY = cy - S * 0.04;
  // the shadow on the table
  ellipse(ctx, cx, cy + S * 1.0, S * 1.05, S * 0.16);
  ctx.fillStyle = "rgba(4,8,20,0.45)";
  ctx.fill();
  // the foot
  const footY = cy + S * 0.9;
  ctx.beginPath();
  ctx.moveTo(cx - S * 0.44, footY - S * 0.02);
  ctx.lineTo(cx - S * 0.4, footY + S * 0.08);
  ctx.ellipse(cx, footY + S * 0.08, S * 0.4, S * 0.4 * k * 0.45, 0, Math.PI, 0, true);
  ctx.lineTo(cx + S * 0.44, footY - S * 0.02);
  ctx.closePath();
  inked(ctx, v, "#aeb8c9");
  // the inside of the bowl, behind the broth
  ellipse(ctx, cx, rimY, RX, RX * k);
  const inner = ctx.createLinearGradient(0, rimY - RX * k, 0, rimY + RX * k);
  inner.addColorStop(0, "#cfd7e4");
  inner.addColorStop(1, "#f3f6fa");
  ctx.fillStyle = inner;
  ctx.fill();
}

function bowlFront(ctx: CanvasRenderingContext2D, v: View, t: number) {
  const { cx, cy, S, k, fs } = v;
  const RX = S * 1.16;
  const rimY = cy - S * 0.04;
  // the outside: glossy white going to silver, like a sticker
  bodyPath(ctx, v);
  const glaze = ctx.createLinearGradient(0, rimY, 0, cy + S * 0.95);
  glaze.addColorStop(0, WHITE);
  glaze.addColorStop(0.55, "#dfe5ee");
  glaze.addColorStop(1, "#97a3b7");
  inked(ctx, v, glaze, 1.1);
  // a navy band round it, with little white swirls riding round
  ctx.save();
  bodyPath(ctx, v);
  ctx.clip();
  const bandTop = rimY + S * 0.13;
  const bandH = S * 0.17;
  ctx.beginPath();
  ctx.ellipse(cx, bandTop, RX * 1.02, RX * k, 0, 0, Math.PI);
  ctx.ellipse(cx, bandTop + bandH, RX * 0.98, RX * k * 0.96, 0, Math.PI, 0, true);
  ctx.closePath();
  ctx.fillStyle = "#24457e";
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = fs * 0.18;
  ctx.stroke();
  ctx.strokeStyle = "rgba(240,246,255,0.9)";
  ctx.lineWidth = fs * 0.18;
  ctx.lineCap = "round";
  const count = 9;
  for (let i = 0; i < count; i++) {
    const a = -Math.PI / 2 + ((i + 0.5) / count) * Math.PI + Math.sin(t * 0.05) * 0.02;
    const u = Math.sin(a);
    const depth = Math.cos(a);
    const x = cx + u * RX * 0.97;
    const y = bandTop + bandH * 0.5 + depth * RX * k * 0.98;
    const r = bandH * 0.24 * Math.max(0.3, depth);
    ctx.beginPath();
    ctx.arc(x, y, r, Math.PI, Math.PI * 2.6);
    ctx.stroke();
  }
  // a shine down the left of the bowl
  ctx.beginPath();
  ctx.ellipse(cx - RX * 0.62, cy + S * 0.42, S * 0.07, S * 0.26, -0.5, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(255,255,255,0.75)";
  ctx.fill();
  ctx.restore();
  // the rim, thick, all the way round
  ellipse(ctx, cx, rimY, RX, RX * k);
  ctx.strokeStyle = INK;
  ctx.lineWidth = fs * 0.42;
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(cx, rimY, RX * 0.94, RX * k * 0.86, 0, Math.PI * 1.1, Math.PI * 1.45);
  ctx.strokeStyle = "rgba(255,255,255,0.9)";
  ctx.lineWidth = fs * 0.2;
  ctx.stroke();
}

// ——— broth ———

function broth(ctx: CanvasRenderingContext2D, v: View, bowl: Bowl, pal: Palette, t: number, calm: boolean) {
  const { cx, cy, S, k, fs } = v;
  ellipse(ctx, cx, cy, S, S * k);
  const base = ctx.createRadialGradient(cx - S * 0.3, cy - S * k * 0.4, 0, cx, cy, S * 1.05);
  // a cartoon broth: the variety's colour, warmed and brightened
  base.addColorStop(0, mix(mix(pal.broth[1], "#ffb35c", 0.3), "#ffffff", 0.12));
  base.addColorStop(1, mix(pal.broth[0], "#c87a2c", 0.25));
  ctx.fillStyle = base;
  ctx.fill();
  ctx.lineWidth = fs * 0.22;
  ctx.strokeStyle = mix(pal.broth[0], INK, 0.5);
  ctx.stroke();
  ctx.save();
  ellipse(ctx, cx, cy, S, S * k);
  ctx.clip();
  // a cartoon shine on the broth
  ellipse(ctx, cx - S * 0.42, cy - S * k * 0.46, S * 0.22, S * k * 0.12, -0.15);
  ctx.fillStyle = "rgba(255,255,255,0.28)";
  ctx.fill();
  // rings where it was touched: drawn from the ripple field
  if (!calm) {
    ctx.strokeStyle = "rgba(255,255,255,0.35)";
    ctx.lineWidth = fs * 0.14;
    for (let gz = -0.9; gz <= 0.9; gz += 0.22) {
      for (let gx = -0.9; gx <= 0.9; gx += 0.16) {
        if (gx * gx + gz * gz > 0.85) continue;
        const h = surface(bowl, gx, gz);
        if (h < 0.025) continue;
        const [x, y] = project(v, gx, gz, 0);
        ctx.beginPath();
        ctx.ellipse(x, y, fs * (0.5 + h * 8), fs * (0.5 + h * 8) * k, 0, 0, Math.PI * 2);
        ctx.globalAlpha = Math.min(1, h * 10);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }
  // little oil circles, drifting with the broth
  for (let i = 0; i < 9; i++) {
    const a = i * 2.39 + t * 0.04;
    const d = 0.25 + ((i * 0.37) % 0.6);
    const [x, y] = project(v, Math.cos(a) * d, Math.sin(a) * d, 0);
    ellipse(ctx, x, y, fs * (0.35 + (i % 3) * 0.15), fs * (0.35 + (i % 3) * 0.15) * k * 1.4);
    ctx.fillStyle = rgba(pal.oil, 0.5);
    ctx.fill();
  }
  ctx.restore();
}

// ——— noodles ———

function points(v: View, s: Strand, wave: number) {
  const out: { x: number; y: number; h: number }[] = [];
  for (let i = 0; i < s.n; i++) {
    const [x, y] = project(v, s.x[i], s.z[i], s.y[i]);
    out.push({ x, y, h: s.y[i] });
  }
  if (wave > 0) {
    for (let j = 1; j < out.length - 1; j++) {
      const dx = out[j + 1].x - out[j - 1].x;
      const dy = out[j + 1].y - out[j - 1].y;
      const d = Math.hypot(dx, dy) || 1;
      const off = Math.sin(j * 2.1 + s.seed) * v.fs * 0.45 * wave;
      out[j].x += (-dy / d) * off;
      out[j].y += (dx / d) * off;
    }
  }
  return out;
}

/** A smooth path through the points (midpoint curves). */
function curve(ctx: CanvasRenderingContext2D, pts: { x: number; y: number }[], dy = 0) {
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y + dy);
  for (let i = 1; i < pts.length - 1; i++) {
    const mx = (pts[i].x + pts[i + 1].x) / 2;
    const my = (pts[i].y + pts[i + 1].y) / 2 + dy;
    ctx.quadraticCurveTo(pts[i].x, pts[i].y + dy, mx, my);
  }
  const last = pts[pts.length - 1];
  ctx.lineTo(last.x, last.y + dy);
}

function noodle(ctx: CanvasRenderingContext2D, v: View, s: Strand, pal: Palette, va: Variety, lifted: boolean) {
  const all = points(v, s, va.wave);
  // only the part in the broth, or only the part in the air
  const runs: (typeof all)[] = [];
  let run: typeof all = [];
  for (const q of all) {
    if (lifted === q.h > 0.1) run.push(q);
    else if (run.length) {
      run.push(q);
      runs.push(run);
      run = [];
    }
  }
  if (run.length > 1) runs.push(run);
  const fade = s.eaten !== undefined ? 1 - s.eaten : 1;
  const w = v.fs * 0.9;
  const body = mix(pal.noodle[0], "#ffdf6e", 0.5);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.globalAlpha = fade;
  for (const r of runs) {
    if (r.length < 2) continue;
    curve(ctx, r);
    ctx.strokeStyle = INK;
    ctx.lineWidth = w + v.fs * 0.42;
    ctx.stroke();
    curve(ctx, r);
    ctx.strokeStyle = body;
    ctx.lineWidth = w;
    ctx.stroke();
    curve(ctx, r, -w * 0.18);
    ctx.strokeStyle = "rgba(255,255,255,0.75)";
    ctx.lineWidth = Math.max(1, w * 0.24);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

// ——— toppings ———

function pieceShape(ctx: CanvasRenderingContext2D, v: View, p: Piece, t: number) {
  const [x, y] = project(v, p.x, p.z, p.y);
  const R = p.r * v.S;
  const ry = R * v.k * 1.5;
  const fade = p.eaten !== undefined ? 1 - p.eaten : 1;
  ctx.save();
  ctx.globalAlpha = fade;
  ctx.translate(x, y + (p.y <= 0 ? Math.sin(t * 1.3 + p.id) * v.fs * 0.08 : 0));
  switch (p.kind) {
    case "egg": {
      ctx.rotate(p.angle * 0.6);
      ellipse(ctx, 0, 0, R, ry);
      inked(ctx, v, WHITE);
      ellipse(ctx, R * 0.04, 0, R * 0.55, ry * 0.58);
      const yolk = ctx.createRadialGradient(-R * 0.1, -ry * 0.15, 0, 0, 0, R * 0.6);
      yolk.addColorStop(0, "#ffb347");
      yolk.addColorStop(1, "#f08a1c");
      inked(ctx, v, yolk, 0.6);
      ellipse(ctx, -R * 0.15, -ry * 0.18, R * 0.14, ry * 0.1);
      ctx.fillStyle = "rgba(255,255,255,0.85)";
      ctx.fill();
      break;
    }
    case "nori": {
      ctx.rotate(-0.1 + p.angle * 0.1);
      const w = R * 0.85;
      const top = -R * 1.15;
      ctx.beginPath();
      ctx.moveTo(-w, ry * 0.2);
      ctx.quadraticCurveTo(0, ry * 0.45, w, ry * 0.2);
      ctx.lineTo(w * 0.92, top);
      ctx.quadraticCurveTo(0, top - ry * 0.15, -w * 0.95, top + R * 0.05);
      ctx.closePath();
      inked(ctx, v, "#1f3a2a");
      ctx.strokeStyle = "rgba(140,200,150,0.35)";
      ctx.lineWidth = v.fs * 0.12;
      for (let i = 1; i < 4; i++) {
        ctx.beginPath();
        ctx.moveTo(-w * 0.7, top * (i / 4.2));
        ctx.lineTo(w * 0.7, top * (i / 4.2));
        ctx.stroke();
      }
      break;
    }
    case "negi": {
      for (const [bx, bz] of p.bits ?? []) {
        const c = Math.cos(p.angle);
        const sn = Math.sin(p.angle);
        const sx = (bx * c - bz * sn) * v.S;
        const sy = (bx * sn + bz * c) * v.S * v.k;
        ellipse(ctx, sx, sy, v.fs * 0.55, v.fs * 0.42);
        inked(ctx, v, "#8fd16a", 0.45);
        ellipse(ctx, sx, sy, v.fs * 0.2, v.fs * 0.15);
        ctx.fillStyle = "#e8f8c8";
        ctx.fill();
      }
      break;
    }
    case "chili": {
      for (const [bx, bz] of p.bits ?? []) {
        ctx.save();
        ctx.translate(bx * v.S, bz * v.S * v.k);
        ctx.rotate(bx * 9);
        ctx.beginPath();
        ctx.rect(-v.fs * 0.3, -v.fs * 0.14, v.fs * 0.6, v.fs * 0.28);
        inked(ctx, v, bz > 0 ? "#ff4a32" : "#d82e1c", 0.35);
        ctx.restore();
      }
      break;
    }
    case "chashu": {
      ctx.rotate(p.angle * 0.5);
      ellipse(ctx, 0, 0, R, ry);
      inked(ctx, v, "#f3d2b0");
      ellipse(ctx, 0, 0, R * 0.8, ry * 0.8);
      ctx.fillStyle = "#c56d55";
      ctx.fill();
      ctx.strokeStyle = "#f6dcc4";
      ctx.lineWidth = v.fs * 0.2;
      ctx.beginPath();
      for (let a = 0; a < Math.PI * 4; a += 0.2) {
        const rr = (a / (Math.PI * 4)) * R * 0.62;
        if (a === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr * (ry / R));
        else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr * (ry / R));
      }
      ctx.stroke();
      break;
    }
    case "naruto": {
      ctx.beginPath();
      const teeth = 14;
      for (let j = 0; j <= teeth * 2; j++) {
        const a = (j / (teeth * 2)) * Math.PI * 2;
        const rr = j % 2 ? 1 : 0.88;
        if (j === 0) ctx.moveTo(Math.cos(a) * R * rr, Math.sin(a) * ry * rr);
        else ctx.lineTo(Math.cos(a) * R * rr, Math.sin(a) * ry * rr);
      }
      inked(ctx, v, WHITE);
      ctx.strokeStyle = "#ff5c8a";
      ctx.lineWidth = v.fs * 0.28;
      ctx.lineCap = "round";
      ctx.beginPath();
      for (let a = 0; a < Math.PI * 3.6; a += 0.15) {
        const rr = (a / (Math.PI * 3.6)) * R * 0.66;
        const px = Math.cos(a + t * 0.2) * rr;
        const py = Math.sin(a + t * 0.2) * rr * (ry / R);
        if (a === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
      break;
    }
    case "duck": {
      ellipse(ctx, 0, 0, R, R * 0.6);
      inked(ctx, v, "#ffd23f");
      ctx.beginPath();
      ctx.arc(R * 0.55, -R * 0.72, R * 0.42, 0, Math.PI * 2);
      inked(ctx, v, "#ffd23f");
      ellipse(ctx, R * 1.02, -R * 0.62, R * 0.24, R * 0.12, 0.15);
      inked(ctx, v, "#ff8a1f", 0.5);
      ctx.beginPath();
      ctx.arc(R * 0.7, -R * 0.82, R * 0.07, 0, Math.PI * 2);
      ctx.fillStyle = INK;
      ctx.fill();
      break;
    }
  }
  ctx.restore();
}

// ——— hands ———

export interface Hand {
  x: number;
  y: number;
  /** Shown at all (the pointer is over the bowl, or a finger is down). */
  on: number;
  holding: boolean;
}

function chopsticks(ctx: CanvasRenderingContext2D, v: View, hand: Hand) {
  if (hand.on <= 0.01) return;
  const L = v.S * 1.9;
  const gap = hand.holding ? v.fs * 0.1 : v.fs * 0.7;
  ctx.save();
  ctx.globalAlpha = hand.on;
  ctx.lineCap = "round";
  for (const [da, off] of [
    [-0.03, -gap],
    [0.05, gap],
  ]) {
    const a = -Math.PI * 0.3 + da;
    const tx = hand.x + off * 0.5;
    const ty = hand.y + off * 0.3;
    const ex = tx + Math.cos(a) * L;
    const ey = ty + Math.sin(a) * L;
    for (const [width, colour] of [
      [v.fs * 1.15, INK],
      [v.fs * 0.62, "#e3b072"],
    ] as const) {
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(ex, ey);
      ctx.strokeStyle = colour;
      ctx.lineWidth = width;
      ctx.stroke();
    }
    // lacquered ends
    ctx.beginPath();
    ctx.moveTo(tx + (ex - tx) * 0.7, ty + (ey - ty) * 0.7);
    ctx.lineTo(ex, ey);
    ctx.strokeStyle = "#d8443a";
    ctx.lineWidth = v.fs * 0.62;
    ctx.stroke();
  }
  ctx.restore();
}

/** A cat comes up behind the bowl, has a look, blinks, and goes. */
function cat(ctx: CanvasRenderingContext2D, v: View, air: Air, t: number) {
  if (!air.cat) return;
  const age = t - air.cat.at;
  if (age > air.cat.stay) {
    air.cat = null;
    return;
  }
  const rise = Math.min(1, age / 2, (air.cat.stay - age) / 2);
  const e = rise * rise * (3 - 2 * rise);
  const R = v.S * 0.24;
  const x = v.cx + v.S * 0.78;
  const y = v.cy - v.S * 0.04 - v.S * v.k * 0.75 + (1 - e) * R * 2.2;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(x + side * R * 0.85, y - R * 0.3);
    ctx.lineTo(x + side * R * 0.75, y - R * 1.15);
    ctx.lineTo(x + side * R * 0.2, y - R * 0.75);
    ctx.closePath();
    inked(ctx, v, "#ffb35c");
  }
  ellipse(ctx, x, y, R, R * 0.85);
  inked(ctx, v, "#ffb35c");
  const blink = Math.sin(age * 1.6) > 0.95;
  for (const side of [-1, 1]) {
    if (blink) {
      ctx.beginPath();
      ctx.moveTo(x + side * R * 0.45 - R * 0.12, y - R * 0.05);
      ctx.lineTo(x + side * R * 0.45 + R * 0.12, y - R * 0.05);
      ctx.strokeStyle = INK;
      ctx.lineWidth = v.fs * 0.22;
      ctx.stroke();
    } else {
      ellipse(ctx, x + side * R * 0.45, y - R * 0.05, R * 0.11, R * 0.16);
      ctx.fillStyle = INK;
      ctx.fill();
    }
  }
  ctx.beginPath();
  ctx.arc(x, y + R * 0.2, R * 0.08, 0, Math.PI * 2);
  ctx.fillStyle = "#ff7a8a";
  ctx.fill();
}

// ——— steam ———

function steam(ctx: CanvasRenderingContext2D, v: View, va: Variety, air: Air, dt: number, t: number, random: () => number, calm: boolean) {
  if (calm && !air.wisps.length) {
    for (let i = 0; i < 3; i++) air.wisps.push({ x: v.cx + (i - 1) * v.S * 0.35, y: v.cy - v.S * 0.75, life: 2.5, max: 6, size: v.fs * 2.4, phase: i });
  }
  if (calm) dt = 0;
  if (!calm && air.wisps.length < 7 && random() < dt * 0.9 * va.steam) {
    const [x, y] = project(v, (random() - 0.5) * 1.2, (random() - 0.5) * 0.6, 0.15);
    air.wisps.push({ x, y, life: 0, max: 5 + random() * 2.5, size: v.fs * (2 + random() * 1.4), phase: random() * 6 });
  }
  air.wisps = air.wisps.filter((w) => {
    w.life += dt;
    w.y -= dt * v.S * 0.09 * va.pace;
    if (w.life > w.max) return false;
    const k = w.life / w.max;
    const alpha = Math.sin(Math.PI * k) * 0.55;
    // a curl of steam: a soft S, swaying
    const sway = Math.sin(t * 0.9 + w.phase) * w.size * 0.25;
    ctx.beginPath();
    ctx.moveTo(w.x + sway, w.y + w.size);
    ctx.bezierCurveTo(w.x - w.size * 0.6 + sway, w.y + w.size * 0.4, w.x + w.size * 0.6 + sway, w.y - w.size * 0.2, w.x + sway * 0.5, w.y - w.size);
    ctx.strokeStyle = va.lift ? `rgba(210,190,255,${alpha})` : `rgba(255,255,255,${alpha})`;
    ctx.lineWidth = v.fs * 0.42;
    ctx.lineCap = "round";
    ctx.stroke();
    return true;
  });
  // now and then, the steam writes something
  if (air.word) {
    const age = t - air.word.at;
    if (age > 8) air.word = null;
    else {
      const a = Math.min(1, age / 1.5, (8 - age) / 2);
      ctx.save();
      ctx.globalAlpha = a * 0.9;
      ctx.font = `900 ${Math.round(v.fs * 3.2)}px ${FONT}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const y = v.cy - v.S * 1.1 - age * v.S * 0.03;
      ctx.lineWidth = v.fs * 0.5;
      ctx.strokeStyle = "rgba(19,26,44,0.6)";
      ctx.strokeText(air.word.text, v.cx, y);
      ctx.fillStyle = "#ffffff";
      ctx.fillText(air.word.text, v.cx, y);
      ctx.restore();
    }
  }
}

// ——— the frame ———

export function draw(ctx: CanvasRenderingContext2D, v: View, dpr: number, bowl: Bowl, va: Variety, pal: Palette, air: Air, hand: Hand, dt: number, calm: boolean) {
  const t = bowl.time;
  void dpr;
  ctx.clearRect(0, 0, v.w, v.h);
  sky(ctx, v, air, t, va.lift);
  cat(ctx, v, air, t);
  bowlBack(ctx, v);
  broth(ctx, v, bowl, pal, t, calm);

  // the noodles in the broth, the toppings on them
  ctx.save();
  ellipse(ctx, v.cx, v.cy, v.S, v.S * v.k);
  ctx.clip();
  for (const s of bowl.strands) noodle(ctx, v, s, pal, va, false);
  for (const p of bowl.pieces) if (p.y <= 0.02 && p.kind !== "nori") pieceShape(ctx, v, p, t);
  ctx.restore();
  for (const p of bowl.pieces) if (p.y <= 0.02 && p.kind === "nori") pieceShape(ctx, v, p, t);

  bowlFront(ctx, v, t);

  // what's lifted: noodles in the air, things falling in, drips
  for (const s of bowl.strands) noodle(ctx, v, s, pal, va, true);
  for (const p of bowl.pieces) if (p.y > 0.02) pieceShape(ctx, v, p, t);
  if (!calm) {
    for (const s of bowl.strands) {
      for (let i = 0; i < s.n; i += 6) {
        if (s.y[i] > 0.25 && bowl.random() < dt * 0.6) {
          const [x, y] = project(v, s.x[i], s.z[i], s.y[i]);
          const [, floor] = project(v, s.x[i], s.z[i], 0);
          air.drips.push({ x, y, vy: 0, floor });
        }
      }
    }
  }
  air.drips = air.drips.filter((d) => {
    d.vy += v.S * 3.4 * dt;
    d.y += d.vy * dt;
    ellipse(ctx, d.x, d.y, v.fs * 0.28, v.fs * 0.38);
    inked(ctx, v, mix(pal.broth[1], "#ffffff", 0.3), 0.4);
    return d.y < d.floor;
  });

  steam(ctx, v, va, air, dt, t, bowl.random, calm);

  // where a mouth would be: lift a noodle up to here
  if (bowl.hold) {
    const [, my] = project(v, 0, 0, MOUTH);
    const near = Math.max(0, 1 - Math.abs(hand.y - my) / (v.S * 0.6));
    if (near > 0) {
      ctx.save();
      ctx.setLineDash([v.fs * 0.4, v.fs * 0.9]);
      ctx.lineCap = "round";
      ctx.strokeStyle = `rgba(255,255,255,${near * 0.55})`;
      ctx.lineWidth = v.fs * 0.25;
      ctx.beginPath();
      ctx.moveTo(v.cx - v.S * 0.5, my);
      ctx.lineTo(v.cx + v.S * 0.5, my);
      ctx.stroke();
      ctx.restore();
    }
  }
  chopsticks(ctx, v, hand);
}
