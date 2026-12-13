import { MOUTH, surface, type Bowl, type Piece, type Strand } from "./sim";
import type { Variety } from "./varieties";

/**
 * The bowl, as type. Everything is drawn on one canvas from characters and
 * a few vector strokes: the ceramic shaded in characters with a meander
 * band of box-drawing glyphs round it, the broth a field of dots lit by its
 * ripples, the noodles soft golden strokes written over with glyphs, the
 * steam rising as glyphs too. No images.
 */

export const FONT = '"Geist Mono Variable", ui-monospace, "SF Mono", Menlo, monospace';

export interface View {
  w: number;
  h: number;
  /** Centre of the broth on screen, its radius in px, and how much depth is squashed. */
  cx: number;
  cy: number;
  S: number;
  k: number;
  /** Base glyph size. */
  fs: number;
}

export function layout(w: number, h: number): View {
  // a phone held upright has width to spare below the bowl, not beside it
  const S = Math.max(90, Math.min(w * (w < 560 ? 0.38 : 0.32), h * 0.3, 270));
  return { w, h, cx: w / 2, cy: h * 0.5, S, k: 0.36, fs: Math.max(8, Math.round(S * 0.055)) };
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

const IVORY = "#efe6d2";
const GOLD = "#d4ad62";
const MUTED = "#8c7446";

// ——— what only the drawing keeps: steam, drips, specks, the cat ———

interface Wisp {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  glyph: string;
  size: number;
  /** Steam drawing a shape: where it wants to be. */
  tx?: number;
  ty?: number;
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
  /** Oil on the broth: angle, distance from the centre, size. */
  oil: [number, number, number][];
  specks: [number, number, string][];
  /** The cat: when it came, and how long it stays. */
  cat: { at: number; stay: number } | null;
  /** Steam briefly writing something. */
  word: { text: string; at: number } | null;
  /** The bowl body, drawn once per size and variety. */
  body?: { key: string; canvas: HTMLCanvasElement };
}

export function createAir(random = Math.random): Air {
  return {
    wisps: [],
    drips: [],
    oil: Array.from({ length: 14 }, () => [random() * Math.PI * 2, Math.sqrt(random()) * 0.85, 0.5 + random()]),
    specks: Array.from({ length: 26 }, () => [random() * Math.PI * 2, Math.sqrt(random()) * 0.88, "·"]),
    cat: null,
    word: null,
  };
}

// ——— the ceramic ———

/** The bowl's outside, below the rim: its outline. */
function bodyPath(ctx: CanvasRenderingContext2D, v: View) {
  const { cx, cy, S, k } = v;
  const RX = S * 1.14;
  const rimY = cy - S * 0.05;
  const footY = cy + S * 0.86;
  const footX = S * 0.46;
  ctx.beginPath();
  ctx.moveTo(cx - RX, rimY);
  ctx.bezierCurveTo(cx - RX, rimY + S * 0.5, cx - S * 0.86, footY - S * 0.06, cx - footX, footY - S * 0.02);
  ctx.lineTo(cx - footX * 0.96, footY + S * 0.08);
  ctx.ellipse(cx, footY + S * 0.08, footX * 0.96, footX * 0.96 * k * 0.5, 0, Math.PI, 0, true);
  ctx.lineTo(cx + footX, footY - S * 0.02);
  ctx.bezierCurveTo(cx + S * 0.86, footY - S * 0.06, cx + RX, rimY + S * 0.5, cx + RX, rimY);
  ctx.ellipse(cx, rimY, RX, RX * k, 0, 0, Math.PI, false);
  ctx.closePath();
}

// a stipple, like an engraving: light is more dots and brighter ones, never heavier letters
const RAMP = " ..·:::";

/** The outside of the bowl in characters, lit from the upper left, with a meander band round it. Drawn once per size. */
function bowlBody(v: View, dpr: number, accent: string): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(v.w * dpr);
  canvas.height = Math.ceil(v.h * dpr);
  const ctx = canvas.getContext("2d")!;
  ctx.scale(dpr, dpr);
  const { cx, cy, S, k, fs } = v;
  const RX = S * 1.14;
  const rimY = cy - S * 0.05;
  const bottom = cy + S * 0.96;

  ctx.save();
  bodyPath(ctx, v);
  ctx.clip();
  // a dark glaze under the characters, so nothing behind shows through
  const glaze = ctx.createLinearGradient(cx - RX, 0, cx + RX, 0);
  glaze.addColorStop(0, "#17140f");
  glaze.addColorStop(0.45, "#0e0c09");
  glaze.addColorStop(1, "#060505");
  ctx.fillStyle = glaze;
  ctx.fillRect(cx - RX - 2, rimY - RX * k - 2, RX * 2 + 4, bottom - rimY + RX * k + 4);

  const size = Math.max(7, fs * 0.9);
  ctx.font = `${size}px ${FONT}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const cw = size * 0.62;
  const ch = size * 1.02;
  for (let y = rimY - RX * k; y < bottom; y += ch) {
    for (let x = cx - RX; x <= cx + RX; x += cw) {
      const u = (x - cx) / RX;
      if (Math.abs(u) > 1) continue;
      const front = rimY + Math.sqrt(1 - u * u) * RX * k;
      if (y < front) continue;
      const t = (y - front) / (bottom - front);
      // a rounded body: light from the upper left, falling off to the right and towards the foot
      const n = Math.sqrt(1 - u * u);
      let light = 0.15 + 0.62 * Math.max(0, n * 0.75 - u * 0.45) * (1 - t * 0.7);
      // a soft highlight on the shoulder
      light += Math.exp(-((u + 0.45) ** 2) / 0.02 - ((t - 0.22) ** 2) / 0.03) * 0.4;
      const i = Math.max(0, Math.min(RAMP.length - 1, Math.round(light * (RAMP.length - 1))));
      if (RAMP[i] === " ") continue;
      ctx.fillStyle = rgba(IVORY, 0.1 + light * 0.75);
      ctx.fillText(RAMP[i], x, y);
    }
  }

  // the meander band, wrapping round the curve of the bowl
  const KEY = ["┌─┐ ", "┘ └─"];
  const steps = Math.round((Math.PI * RX) / cw);
  for (let row = 0; row < 2; row++) {
    for (let j = 0; j <= steps; j++) {
      const a = -Math.PI / 2 + (j / steps) * Math.PI;
      const u = Math.sin(a);
      const x = cx + u * RX * 0.985;
      const n = Math.cos(a);
      const y = rimY + n * RX * k + S * 0.13 + row * ch * 0.92;
      const glyph = KEY[row][j % 4];
      if (glyph === " ") continue;
      ctx.save();
      ctx.translate(x, y);
      // foreshortened as it turns away
      ctx.scale(Math.max(0.15, n), 1);
      ctx.fillStyle = rgba(accent, 0.35 + n * 0.5);
      ctx.fillText(glyph, 0, 0);
      ctx.restore();
    }
  }
  ctx.restore();

  // the foot's edge, and a shadow on the table
  ctx.strokeStyle = rgba(IVORY, 0.18);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.ellipse(cx, cy + S * 0.94, S * 0.44, S * 0.44 * k * 0.5, 0, 0, Math.PI);
  ctx.stroke();
  const shadow = ctx.createRadialGradient(cx, cy + S * 0.98, 0, cx, cy + S * 0.98, S * 1.1);
  shadow.addColorStop(0, "rgba(0,0,0,0.6)");
  shadow.addColorStop(1, "rgba(0,0,0,0)");
  ctx.globalCompositeOperation = "destination-over";
  ctx.fillStyle = shadow;
  ctx.beginPath();
  ctx.ellipse(cx, cy + S * 0.98, S * 1.1, S * 0.16, 0, 0, Math.PI * 2);
  ctx.fill();
  return canvas;
}

// ——— noodles ———

/** Points along a strand, smoothed (Catmull-Rom), with their height. */
function smooth(v: View, s: Strand, wave: number, t: number): { x: number; y: number; h: number; i: number }[] {
  const out: { x: number; y: number; h: number; i: number }[] = [];
  const P = (i: number) => {
    const j = Math.max(0, Math.min(s.n - 1, i));
    const [x, y] = project(v, s.x[j], s.z[j], s.y[j]);
    return [x, y, s.y[j]];
  };
  for (let i = 0; i < s.n - 1; i++) {
    const p0 = P(i - 1);
    const p1 = P(i);
    const p2 = P(i + 1);
    const p3 = P(i + 2);
    for (let q = 0; q < 2; q++) {
      const u = q / 2;
      const u2 = u * u;
      const u3 = u2 * u;
      const c = (a: number, b: number, c2: number, d: number) => 0.5 * (2 * b + (-a + c2) * u + (2 * a - 5 * b + 4 * c2 - d) * u2 + (-a + 3 * b - 3 * c2 + d) * u3);
      out.push({ x: c(p0[0], p1[0], p2[0], p3[0]), y: c(p0[1], p1[1], p2[1], p3[1]), h: c(p0[2], p1[2], p2[2], p3[2]), i: i + u });
    }
  }
  const last = P(s.n - 1);
  out.push({ x: last[0], y: last[1], h: last[2], i: s.n - 1 });
  // instant noodles have their kinks
  if (wave > 0) {
    for (let j = 1; j < out.length - 1; j++) {
      const dx = out[j + 1].x - out[j - 1].x;
      const dy = out[j + 1].y - out[j - 1].y;
      const d = Math.hypot(dx, dy) || 1;
      const off = Math.sin(j * 1.9 + s.seed) * v.fs * 0.28 * wave;
      out[j].x += (-dy / d) * off;
      out[j].y += (dx / d) * off;
    }
  }
  void t;
  return out;
}

function noodle(ctx: CanvasRenderingContext2D, v: View, s: Strand, p: Palette, va: Variety, t: number, lifted: boolean) {
  const pts = smooth(v, s, va.wave, t);
  // only the part in the broth, or only the part in the air
  const runs: (typeof pts)[] = [];
  let run: typeof pts = [];
  for (const q of pts) {
    if (lifted === q.h > 0.1) run.push(q);
    else if (run.length) {
      run.push(q);
      runs.push(run);
      run = [];
    }
  }
  if (run.length > 1) runs.push(run);
  if (!runs.length) return;
  const fade = s.eaten !== undefined ? 1 - s.eaten : 1;
  const w = v.fs * 0.5;
  const path = (r: typeof pts, dy = 0) => {
    ctx.beginPath();
    ctx.moveTo(r[0].x, r[0].y + dy);
    for (let j = 1; j < r.length; j++) ctx.lineTo(r[j].x, r[j].y + dy);
  };
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const r of runs) {
    // a darker edge, the body, then a thread of gloss along the top
    path(r);
    ctx.strokeStyle = rgba(p.noodle[1], 0.75 * fade);
    ctx.lineWidth = w * 1.45;
    ctx.stroke();
    path(r);
    ctx.strokeStyle = rgba(p.noodle[0], fade);
    ctx.lineWidth = w;
    ctx.stroke();
    path(r, -w * 0.22);
    ctx.strokeStyle = rgba(p.noodle[2], 0.5 * fade);
    ctx.lineWidth = Math.max(0.8, w * 0.22);
    ctx.stroke();
  }
  // wet light along the top of each noodle: a few fine glyphs catching it
  ctx.font = `${Math.round(v.fs * 0.55)}px ${FONT}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (const r of runs) {
    for (let j = 2; j < r.length - 2; j += 3) {
      const glint = Math.sin(j * 0.9 + s.seed + t * 0.6 * va.pace);
      if (glint < 0.55) continue;
      ctx.fillStyle = rgba(p.noodle[2], (glint - 0.55) * 1.6 * fade);
      ctx.fillText("·", r[j].x, r[j].y - w * 0.3);
    }
  }
  // dipping under the broth here and there
  if (!lifted) {
    ctx.strokeStyle = rgba(p.broth[1], 0.42);
    ctx.lineWidth = w * 1.6;
    for (const r of runs) {
      ctx.beginPath();
      let open = false;
      for (const q of r) {
        const under = Math.sin(q.i * 0.23 + s.seed + t * 0.12 * va.pace) > 0.78 && q.h < 0.02;
        if (under && !open) {
          ctx.moveTo(q.x, q.y);
          open = true;
        } else if (under) ctx.lineTo(q.x, q.y);
        else open = false;
      }
      ctx.stroke();
    }
  }
}

// ——— toppings ———

function pieceShape(ctx: CanvasRenderingContext2D, v: View, p: Piece, pal: Palette, t: number) {
  const [x, y] = project(v, p.x, p.z, p.y);
  const R = p.r * v.S;
  const ry = R * v.k * 1.7;
  const fade = p.eaten !== undefined ? 1 - p.eaten : 1;
  ctx.save();
  ctx.globalAlpha = fade;
  ctx.translate(x, y);
  const bob = p.y <= 0 ? Math.sin(t * 1.3 + p.id) * v.fs * 0.06 : 0;
  ctx.translate(0, bob);
  switch (p.kind) {
    case "egg": {
      ctx.rotate(p.angle);
      ctx.beginPath();
      ctx.ellipse(0, 0, R, ry, 0, 0, Math.PI * 2);
      ctx.fillStyle = "#f2eadb";
      ctx.fill();
      ctx.strokeStyle = "rgba(120,96,60,0.5)";
      ctx.lineWidth = 1;
      ctx.stroke();
      const yolk = ctx.createRadialGradient(-R * 0.08, -ry * 0.1, 0, 0, 0, R * 0.55);
      yolk.addColorStop(0, "#b8621a");
      yolk.addColorStop(0.6, "#e39b34");
      yolk.addColorStop(1, "#efc26a");
      ctx.beginPath();
      ctx.ellipse(R * 0.05, 0, R * 0.55, ry * 0.55, 0, 0, Math.PI * 2);
      ctx.fillStyle = yolk;
      ctx.fill();
      break;
    }
    case "nori": {
      // a sheet leaning on the back wall, its foot in the broth
      const w = R * 0.85;
      const top = -R * 1.05;
      ctx.rotate(-0.08 + p.angle * 0.1);
      const sheet = ctx.createLinearGradient(-w, 0, w, 0);
      sheet.addColorStop(0, "#1b241c");
      sheet.addColorStop(0.5, "#0f1711");
      sheet.addColorStop(1, "#090e0a");
      ctx.beginPath();
      ctx.moveTo(-w, ry * 0.2);
      ctx.quadraticCurveTo(0, ry * 0.45, w, ry * 0.2);
      ctx.lineTo(w * 0.92, top);
      ctx.quadraticCurveTo(0, top - ry * 0.2, -w * 0.96, top + R * 0.04);
      ctx.closePath();
      ctx.fillStyle = sheet;
      ctx.fill();
      ctx.strokeStyle = "rgba(212,173,98,0.28)";
      ctx.lineWidth = 1;
      ctx.stroke();
      // its texture, in type
      ctx.font = `${Math.round(v.fs * 0.6)}px ${FONT}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "rgba(150,185,150,0.16)";
      for (let row = 0; row < 4; row++) for (let col = 0; col < 3; col++) ctx.fillText("≡", (col - 1) * w * 0.55, top * (0.2 + row * 0.22));
      // wet where it meets the broth
      ctx.fillStyle = rgba(pal.broth[1], 0.45);
      ctx.fillRect(-w, ry * 0.05, w * 2, ry * 0.25);
      break;
    }
    case "negi": {
      ctx.font = `${Math.round(v.fs * 0.85)}px ${FONT}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      for (const [bx, bz] of p.bits ?? []) {
        const c = Math.cos(p.angle);
        const s = Math.sin(p.angle);
        const sx = (bx * c - bz * s) * v.S;
        const sy = (bx * s + bz * c) * v.S * v.k;
        ctx.fillStyle = "#a9c27a";
        ctx.fillText("○", sx, sy);
        ctx.fillStyle = "rgba(225,240,190,0.55)";
        ctx.fillText("·", sx, sy);
      }
      break;
    }
    case "chili": {
      ctx.font = `${Math.round(v.fs * 0.75)}px ${FONT}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      for (const [bx, bz] of p.bits ?? []) {
        ctx.fillStyle = bx > 0 ? "#d8432a" : "#a8321f";
        ctx.fillText(bz > 0 ? "∗" : "·", bx * v.S, bz * v.S * v.k);
      }
      break;
    }
    case "chashu": {
      ctx.rotate(p.angle * 0.5);
      ctx.beginPath();
      ctx.ellipse(0, 0, R, ry, 0, 0, Math.PI * 2);
      ctx.fillStyle = "#e3c39d";
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(0, 0, R * 0.86, ry * 0.86, 0, 0, Math.PI * 2);
      ctx.fillStyle = "#a9634a";
      ctx.fill();
      ctx.strokeStyle = "rgba(240,215,185,0.55)";
      ctx.lineWidth = Math.max(1, v.fs * 0.1);
      ctx.beginPath();
      for (let a = 0; a < Math.PI * 5; a += 0.2) {
        const rr = (a / (Math.PI * 5)) * R * 0.75;
        const px = Math.cos(a) * rr;
        const py = Math.sin(a) * rr * (ry / R);
        if (a === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
      break;
    }
    case "naruto": {
      ctx.beginPath();
      const teeth = 18;
      for (let j = 0; j <= teeth * 2; j++) {
        const a = (j / (teeth * 2)) * Math.PI * 2;
        const rr = j % 2 ? 1 : 0.92;
        const px = Math.cos(a) * R * rr;
        const py = Math.sin(a) * ry * rr;
        if (j === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.fillStyle = "#f6efe4";
      ctx.fill();
      ctx.strokeStyle = "#e0607e";
      ctx.lineWidth = Math.max(1.2, v.fs * 0.16);
      ctx.beginPath();
      for (let a = 0; a < Math.PI * 4.5; a += 0.15) {
        const rr = (a / (Math.PI * 4.5)) * R * 0.72;
        const px = Math.cos(a + t * 0.05) * rr;
        const py = Math.sin(a + t * 0.05) * rr * (ry / R);
        if (a === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
      break;
    }
    case "duck": {
      ctx.fillStyle = "#f2c94c";
      ctx.beginPath();
      ctx.ellipse(0, 0, R, R * 0.62, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(R * 0.55, -R * 0.7, R * 0.42, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#e07b2c";
      ctx.beginPath();
      ctx.ellipse(R * 1.0, -R * 0.62, R * 0.22, R * 0.1, 0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#1b1308";
      ctx.beginPath();
      ctx.arc(R * 0.68, -R * 0.8, R * 0.06, 0, Math.PI * 2);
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
  const L = v.S * 2.1;
  const gap = hand.holding ? v.fs * 0.08 : v.fs * 0.55;
  ctx.save();
  ctx.globalAlpha = hand.on;
  ctx.lineCap = "round";
  for (const [da, off] of [
    [-0.03, -gap],
    [0.05, gap],
  ]) {
    const a = -Math.PI * 0.32 + da;
    const tipX = hand.x + off * 0.5;
    const tipY = hand.y + off * 0.3;
    const endX = tipX + Math.cos(a) * L;
    const endY = tipY + Math.sin(a) * L;
    // tapered: drawn as a few strokes from fine at the tip to full at the end
    const steps = 6;
    for (let i = 0; i < steps; i++) {
      const t0 = i / steps;
      const t1 = (i + 1) / steps;
      ctx.beginPath();
      ctx.moveTo(tipX + (endX - tipX) * t0, tipY + (endY - tipY) * t0);
      ctx.lineTo(tipX + (endX - tipX) * t1, tipY + (endY - tipY) * t1);
      ctx.strokeStyle = i === 0 ? "#8a6236" : "#c99c63";
      ctx.lineWidth = v.fs * (0.14 + t1 * 0.32);
      ctx.stroke();
    }
    // a lacquered end
    ctx.beginPath();
    ctx.moveTo(tipX + (endX - tipX) * 0.78, tipY + (endY - tipY) * 0.78);
    ctx.lineTo(endX, endY);
    ctx.strokeStyle = "#5c1f16";
    ctx.lineWidth = v.fs * 0.48;
    ctx.stroke();
  }
  ctx.restore();
}

const CAT = [" /\\_/\\ ", "( o.o )", " > ^ < "];
const CAT_BLINK = [" /\\_/\\ ", "( -.- )", " > ^ < "];

/** The cat comes up behind the bowl, has a look, and goes. */
function cat(ctx: CanvasRenderingContext2D, v: View, air: Air, t: number) {
  if (!air.cat) return;
  const age = t - air.cat.at;
  if (age > air.cat.stay) {
    air.cat = null;
    return;
  }
  const rise = Math.min(1, age / 2.5, (air.cat.stay - age) / 2.5);
  const eased = rise * rise * (3 - 2 * rise);
  const size = Math.round(v.fs * 1.05);
  const x = v.cx + v.S * 1.02;
  const base = v.cy - v.S * 0.05 - v.S * v.k * 0.55;
  const y = base - eased * size * 2.4;
  ctx.save();
  ctx.font = `${size}px ${FONT}`;
  ctx.textAlign = "center";
  ctx.fillStyle = rgba(IVORY, 0.75 * eased);
  const blink = Math.sin(age * 1.7) > 0.96;
  (blink ? CAT_BLINK : CAT).forEach((line, i) => ctx.fillText(line, x, y + i * size * 1.05));
  ctx.restore();
}

// ——— steam ———

const sample = new Map<string, [number, number][]>();
/** Points that spell a word, to give the steam something to be. */
function spell(text: string): [number, number][] {
  const cached = sample.get(text);
  if (cached) return cached;
  const c = document.createElement("canvas");
  c.width = 220;
  c.height = 80;
  const g = c.getContext("2d")!;
  g.font = `bold 56px ${FONT}`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(text, 110, 40);
  const data = g.getImageData(0, 0, 220, 80).data;
  const pts: [number, number][] = [];
  for (let y = 0; y < 80; y += 5) for (let x = 0; x < 220; x += 5) if (data[(y * 220 + x) * 4 + 3] > 128) pts.push([(x - 110) / 110, (y - 40) / 110]);
  sample.set(text, pts);
  return pts;
}

function steam(ctx: CanvasRenderingContext2D, v: View, va: Variety, air: Air, dt: number, t: number, random: () => number, calm: boolean) {
  const glyphs = va.steamGlyphs.split(" ");
  // held still: a few wisps, where steam would be, not moving
  if (calm && !air.wisps.length) {
    for (let i = 0; i < 16; i++) {
      const a = random() * Math.PI * 2;
      const [x, y] = project(v, Math.cos(a) * 0.5, Math.sin(a) * 0.5, 0);
      air.wisps.push({ x: x + (random() - 0.5) * v.S * 0.4, y: y - random() * v.S * 0.9, vx: 0, vy: 0, life: 2 + random() * 2, max: 6, glyph: glyphs[Math.floor(random() * glyphs.length)], size: v.fs * (0.8 + random() * 0.8) });
    }
  }
  if (calm) dt = 0;
  // new wisps from the broth
  const rate = va.steam * 14 * (calm ? 0 : 1);
  if (air.wisps.length < 90 && random() < dt * rate) {
    const a = random() * Math.PI * 2;
    const d = Math.sqrt(random()) * 0.7;
    const [x, y] = project(v, Math.cos(a) * d, Math.sin(a) * d, 0.05);
    const max = 4.5 + random() * 4;
    air.wisps.push({ x, y, vx: (random() - 0.5) * v.S * 0.03, vy: -v.S * (0.1 + random() * 0.07) * va.pace, life: 0, max, glyph: glyphs[Math.floor(random() * glyphs.length)], size: v.fs * (0.8 + random() * 0.9) });
  }
  // and now and then, the steam writes something
  if (air.word && t - air.word.at < 0.05) {
    const pts = spell(air.word.text);
    const top = v.cy - v.S * 1.15;
    for (const [px, py] of pts) {
      if (air.wisps.length > 260) break;
      const [x, y] = project(v, (random() - 0.5) * 1.4, (random() - 0.5) * 1.4, 0);
      air.wisps.push({ x, y, vx: 0, vy: 0, life: 0, max: 9, glyph: glyphs[Math.floor(random() * glyphs.length)], size: v.fs * 0.9, tx: v.cx + px * v.S * 0.75, ty: top + py * v.S * 0.75 });
    }
  }
  if (air.word && t - air.word.at > 10) air.word = null;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  air.wisps = air.wisps.filter((w) => {
    w.life += dt;
    if (w.life > w.max) return false;
    if (w.tx !== undefined && w.ty !== undefined) {
      // drawn towards its place in the word, held, then let go
      const pull = w.life < 6 ? 1.6 : 0;
      w.x += (w.tx - w.x) * Math.min(1, dt * pull) + Math.sin(t * 2 + w.ty) * 0.1;
      w.y += (w.ty - w.y) * Math.min(1, dt * pull) - (w.life > 6 ? dt * v.S * 0.15 : 0);
    } else {
      // a slow sway, the way steam curls in still air
      w.x += (w.vx + Math.sin(t * 0.8 + w.y * 0.015 + w.max) * v.S * 0.04) * dt;
      w.y += w.vy * dt;
    }
    const k = w.life / w.max;
    const alpha = Math.sin(Math.PI * k) * (w.tx !== undefined ? 0.55 : 0.36);
    ctx.font = `${Math.round(w.size * (1 + k * 0.6))}px ${FONT}`;
    ctx.fillStyle = va.lift ? rgba(k < 0.5 ? "#c9b8ff" : "#9fd8ff", alpha * 1.4) : rgba(IVORY, alpha);
    ctx.fillText(w.glyph, w.x, w.y);
    return true;
  });
}

// ——— the frame ———

export function draw(ctx: CanvasRenderingContext2D, v: View, dpr: number, bowl: Bowl, va: Variety, pal: Palette, air: Air, hand: Hand, dt: number, calm: boolean) {
  const t = bowl.time;
  const { cx, cy, S, k, fs } = v;
  const RX = S * 1.14;
  const rimY = cy - S * 0.05;

  ctx.clearRect(0, 0, v.w, v.h);
  // a little warmth behind the bowl
  const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, S * 2.6);
  glow.addColorStop(0, va.lift ? "rgba(60,40,110,0.22)" : "rgba(120,80,30,0.16)");
  glow.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, v.w, v.h);

  cat(ctx, v, air, t);

  // the inside of the bowl, behind the broth
  ctx.beginPath();
  ctx.ellipse(cx, rimY, RX, RX * k, 0, 0, Math.PI * 2);
  const inner = ctx.createLinearGradient(0, rimY - RX * k, 0, cy);
  inner.addColorStop(0, "#1d1913");
  inner.addColorStop(1, "#0b0907");
  ctx.fillStyle = inner;
  ctx.fill();

  // the broth: a colour, then a field of dots lit by its ripples and a soft glint
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(cx, cy, S, S * k, 0, 0, Math.PI * 2);
  ctx.clip();
  const base = ctx.createRadialGradient(cx - S * 0.25, cy - S * k * 0.4, 0, cx, cy, S * 1.05);
  base.addColorStop(0, pal.broth[1]);
  base.addColorStop(1, pal.broth[0]);
  ctx.fillStyle = base;
  ctx.fillRect(cx - S, cy - S * k, S * 2, S * k * 2);
  const size = Math.max(7, Math.round(fs * 0.8));
  ctx.font = `${size}px ${FONT}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const cw = size * 0.72;
  const ch = size * 0.95;
  const DOTS = " ·∙:•";
  for (let sy = cy - S * k; sy < cy + S * k; sy += ch) {
    for (let sx = cx - S; sx < cx + S; sx += cw) {
      const x = (sx - cx) / S;
      const z = (sy - cy) / (S * k);
      if (x * x + z * z > 1) continue;
      const h = surface(bowl, x, z);
      const glint = Math.exp(-((x + 0.32) ** 2 + (z + 0.42) ** 2) / 0.06);
      const shimmer = Math.sin(x * 9 + t * 0.7 * va.pace) * Math.sin(z * 7 - t * 0.5 * va.pace) * 0.12;
      const light = 0.18 + h * 9 + glint * 0.55 + shimmer;
      const i = Math.max(0, Math.min(DOTS.length - 1, Math.floor(light * DOTS.length)));
      if (i === 0) continue;
      ctx.fillStyle = rgba(mix(pal.broth[1], IVORY, 0.35 + glint * 0.4), 0.12 + light * 0.4);
      ctx.fillText(DOTS[i], sx, sy);
    }
  }
  // oil, drifting round
  for (const o of air.oil) {
    o[0] += dt * 0.05 * va.pace * (calm ? 0 : 1);
    const [ox, oy] = project(v, Math.cos(o[0]) * o[1], Math.sin(o[0]) * o[1], 0);
    ctx.beginPath();
    ctx.ellipse(ox, oy, fs * 0.22 * o[2], fs * 0.22 * o[2] * k * 1.6, 0, 0, Math.PI * 2);
    ctx.strokeStyle = rgba(pal.oil, 0.45);
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  if (va.specks) {
    ctx.font = `${Math.round(fs * 0.8)}px ${FONT}`;
    for (const [i, sp] of air.specks.entries()) {
      sp[0] += dt * 0.045 * va.pace * (calm ? 0 : 1);
      const [sx, sy] = project(v, Math.cos(sp[0]) * sp[1], Math.sin(sp[0]) * sp[1], va.lift ? 0.05 + 0.04 * Math.sin(t + i) : 0);
      ctx.fillStyle = rgba(va.specks[1], 0.5 + 0.3 * Math.sin(t * 1.3 + i));
      ctx.fillText(va.specks[0][i % va.specks[0].length], sx, sy);
    }
  }
  // shadows of whatever is lifted, on the broth below it
  for (const s of bowl.strands) {
    for (let i = 0; i < s.n; i += 3) {
      if (s.y[i] < 0.08) continue;
      const [x, y] = project(v, s.x[i], s.z[i], 0);
      ctx.beginPath();
      ctx.ellipse(x, y, fs * 0.5, fs * 0.5 * k, 0, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(0,0,0,${Math.max(0, 0.22 - s.y[i] * 0.12)})`;
      ctx.fill();
    }
  }
  // the noodles, and what's served on top of them
  for (const s of bowl.strands) noodle(ctx, v, s, pal, va, t, false);
  for (const p of bowl.pieces) if (p.y <= 0.02 && p.kind !== "nori") pieceShape(ctx, v, p, pal, t);
  ctx.restore();

  // nori leans on the back wall, above the broth
  for (const p of bowl.pieces) if (p.y <= 0.02 && p.kind === "nori") pieceShape(ctx, v, p, pal, t);

  // the rim, all the way round; the bowl's outside below it
  const key = `${v.w}x${v.h}@${dpr}`;
  if (!air.body || air.body.key !== key) air.body = { key, canvas: bowlBody(v, dpr, GOLD) };
  ctx.drawImage(air.body.canvas, 0, 0, v.w, v.h);
  // the rim's top: a band between the inside wall and the outer edge, catching the light
  ctx.beginPath();
  ctx.ellipse(cx, rimY, RX, RX * k, 0, 0, Math.PI * 2);
  ctx.strokeStyle = rgba(IVORY, 0.85);
  ctx.lineWidth = Math.max(1.2, fs * 0.16);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(cx, rimY + fs * 0.12, RX * 0.985, RX * k * 0.96, 0, 0.15, Math.PI - 0.15);
  ctx.strokeStyle = rgba(GOLD, 0.55);
  ctx.lineWidth = 1;
  ctx.stroke();
  // a glint on the rim, travelling very slowly
  const ga = Math.PI * (0.65 + 0.12 * Math.sin(t * 0.08));
  const [gx, gy] = [cx + Math.cos(ga) * RX, rimY + Math.sin(ga) * RX * k];
  const spark = ctx.createRadialGradient(gx, gy, 0, gx, gy, fs * 2.4);
  spark.addColorStop(0, "rgba(255,248,230,0.5)");
  spark.addColorStop(1, "rgba(255,248,230,0)");
  ctx.fillStyle = spark;
  ctx.fillRect(gx - fs * 2.4, gy - fs * 2.4, fs * 4.8, fs * 4.8);

  // what's lifted: noodles in the air, drips, things falling in
  for (const s of bowl.strands) noodle(ctx, v, s, pal, va, t, true);
  for (const p of bowl.pieces) if (p.y > 0.02) pieceShape(ctx, v, p, pal, t);
  // broth dripping off lifted noodles
  if (!calm) {
    for (const s of bowl.strands) {
      for (let i = 0; i < s.n; i += 5) {
        if (s.y[i] > 0.2 && bowl.random() < dt * 0.7) {
          const [x, y] = project(v, s.x[i], s.z[i], s.y[i]);
          const [, floor] = project(v, s.x[i], s.z[i], 0);
          air.drips.push({ x, y, vy: 0, floor });
        }
      }
    }
  }
  ctx.font = `${Math.round(fs * 0.8)}px ${FONT}`;
  ctx.fillStyle = rgba(pal.broth[1], 0.9);
  air.drips = air.drips.filter((d) => {
    d.vy += S * 3.4 * dt;
    d.y += d.vy * dt;
    ctx.fillText("·", d.x, d.y);
    return d.y < d.floor;
  });

  steam(ctx, v, va, air, dt, t, bowl.random, calm);

  // where a mouth would be: lift a noodle up to here
  if (bowl.hold) {
    const [, my] = project(v, 0, 0, MOUTH);
    const near = Math.max(0, 1 - Math.abs(hand.y - my) / (S * 0.6));
    if (near > 0) {
      ctx.save();
      ctx.setLineDash([2, 7]);
      ctx.strokeStyle = rgba(MUTED, near * 0.5);
      ctx.beginPath();
      ctx.moveTo(cx - S * 0.5, my);
      ctx.lineTo(cx + S * 0.5, my);
      ctx.stroke();
      ctx.restore();
    }
  }

  chopsticks(ctx, v, hand);
}
