import type { Draw } from "./draw";

/**
 * The machine's geometry and its timeline, as pure functions: where the
 * aperture and the orbit are for a given plate, where each seat sits before
 * and after a draw, how a verdict's name is set, and which phase of the
 * delegation a moment belongs to. apparatus.ts draws from these and nothing else.
 */

/** One braille cell, in CSS pixels: dots are 3px apart both ways. */
export const CELL = { w: 6, h: 12 } as const;
export const DOT = 3;

export interface Layout {
  w: number;
  h: number;
  cx: number;
  cy: number;
  /** The orbit the seats sit on. */
  rx: number;
  ry: number;
  /** The aperture: the chamber where the waves meet. */
  R: number;
  /** Room for a label beside a seat on the left or right, in CSS pixels. */
  side: number;
}

export function layout(w: number, h: number): Layout {
  const side = Math.round(Math.min(150, Math.max(58, w * 0.16)));
  const rx = Math.max(48, w / 2 - side - 10);
  const ry = Math.max(48, h / 2 - 38);
  const R = Math.max(30, Math.min(ry * 0.58, rx * 0.56, 150));
  return { w, h, cx: w / 2, cy: h / 2, rx, ry, R, side };
}

/** Where each candidate sits along the orbit (a fractional slot), and how many slots there are. */
export interface Arrangement {
  pos: number[];
  total: number;
}

const TEAM_GAP = 0.85;

/** Before a draw, in docket order. After one, an order sits in its new order and teams sit together, a little apart. */
export function arrangement(n: number, draw: Draw | null): Arrangement {
  const pos = Array.from({ length: n }, (_, i) => i);
  if (draw?.kind === "order" && draw.order.length === n) {
    draw.order.forEach((index, rank) => (pos[index] = rank));
    return { pos, total: n };
  }
  if (draw?.kind === "teams" && draw.teams.flat().length === n) {
    let cursor = 0;
    for (const team of draw.teams) {
      for (const index of team) pos[index] = cursor++;
      cursor += TEAM_GAP;
    }
    return { pos, total: cursor };
  }
  return { pos, total: n };
}

/** The angle of a slot: starting on the left, clockwise; three or more are turned half a step so nobody sits on the very top. */
export function slotAngle(pos: number, total: number): number {
  if (total <= 0) return Math.PI;
  const offset = total > 2 ? 0.5 : 0;
  return Math.PI + ((pos + offset) / total) * Math.PI * 2;
}

export function onOrbit(L: Layout, angle: number): { x: number; y: number } {
  return { x: L.cx + Math.cos(angle) * L.rx, y: L.cy + Math.sin(angle) * L.ry };
}

/** The shortest turn from one angle to another, in (−π, π]. */
export function turn(from: number, to: number): number {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d <= -Math.PI) d += Math.PI * 2;
  return d;
}

/** How many characters of a seat's label fit beside it. Few seats get long labels; many get short ones, or none. */
export function labelRoom(L: Layout, angle: number, n: number): number {
  const char = 7.2;
  if (n > (L.w >= 640 ? 28 : 14)) return 0;
  const c = Math.cos(angle);
  // left and right: up to the edge of the plate; top and bottom: a share of the orbit
  const sideways = Math.abs(c) > 0.42 ? L.side + (1 - Math.abs(c)) * L.rx * 0.6 : Math.min(200, (Math.PI * (L.rx + L.ry)) / Math.max(n, 2));
  return Math.max(3, Math.floor(sideways / char) - 1);
}

export function shorten(label: string, room: number): string {
  if (room <= 0) return "";
  return label.length <= room ? label : `${label.slice(0, Math.max(1, room - 1)).trimEnd()}…`;
}

// ───────── the delegation, in time ─────────

export type Phase = "intake" | "deliberate" | "collapse" | "form" | "done";

export interface Timeline {
  intake: number;
  deliberate: number;
  collapse: number;
  form: number;
}

/** Seconds per phase. Appeals go quicker: the theatre was seen the first time. */
export function timeline(appeals: number): Timeline {
  const k = appeals >= 3 ? 0.62 : appeals >= 1 ? 0.8 : 1;
  return { intake: 0.55 * k, deliberate: 1.3 * k, collapse: 0.6 * k, form: 0.8 * k };
}

export const total = (tl: Timeline) => tl.intake + tl.deliberate + tl.collapse + tl.form;

/** When the verdict's words appear: as the name starts to form. */
export const verdictAt = (tl: Timeline) => tl.intake + tl.deliberate + tl.collapse * 0.85;

export function phaseAt(t: number, tl: Timeline): { phase: Phase; p: number } {
  let start = 0;
  for (const phase of ["intake", "deliberate", "collapse", "form"] as const) {
    if (t < start + tl[phase]) return { phase, p: Math.max(0, (t - start) / tl[phase]) };
    start += tl[phase];
  }
  return { phase: "done", p: 1 };
}

/**
 * The seats the deliberation glances at, one after another: a sequence from
 * the run's own seed, quickening. It is decoration, never derived from the
 * draw, and it doesn't land anywhere in particular.
 */
export function glances(seed: number, n: number, count: number): number[] {
  const out: number[] = [];
  let h = (seed >>> 0) || 1;
  for (let i = 0; i < count; i++) {
    h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0;
    h = Math.imul(h ^ (h >>> 13), 3266489917) >>> 0;
    let next = h % Math.max(1, n);
    if (n > 1 && next === out[out.length - 1]) next = (next + 1) % n;
    out.push(next);
  }
  return out;
}

// ───────── the verdict, set in dots ─────────

/** How a single name is shown: "RAMEN." */
export function verdictText(name: string): string {
  const upper = name.trim().toLocaleUpperCase();
  return /[.!?…]$/.test(upper) ? upper : `${upper}.`;
}

export interface NameSet {
  lines: string[];
  /** Font size in CSS pixels. */
  size: number;
  /** Too small to set in dots: the page shows it as type instead. */
  plain: boolean;
}

/** Geist Mono's advance, as a share of the font size. */
const ADVANCE = 0.6;
export const LINE = 1.04;

function balanced(words: string[], lines: number): string[] {
  if (lines <= 1 || words.length <= 1) return [words.join(" ")];
  const text = words.join(" ");
  const target = text.length / lines;
  const out: string[] = [];
  let current = "";
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (current && out.length < lines - 1 && next.length > target && Math.abs(next.length - target) > Math.abs(current.length - target)) {
      out.push(current);
      current = word;
    } else current = next;
  }
  out.push(current);
  return out;
}

/** The largest setting of a name inside a box, on up to three lines. */
export function fitName(text: string, width: number, height: number, max = 200): NameSet {
  const words = text.split(/\s+/).filter(Boolean);
  let best: NameSet = { lines: [text], size: 0, plain: true };
  for (let count = 1; count <= Math.min(3, Math.max(1, words.length)); count++) {
    const lines = balanced(words, count);
    const longest = Math.max(...lines.map((l) => [...l].length));
    const size = Math.floor(Math.min(max, width / (longest * ADVANCE), height / (lines.length * LINE)));
    // one more line has to earn its place
    if (size > best.size * 1.12) best = { lines, size, plain: size < 22 };
  }
  return best;
}
