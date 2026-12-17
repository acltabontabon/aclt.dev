import type { State } from "./journal";

/**
 * The day's signature: one pen line across the hours, with a flourish where
 * each entry was written. A finished thing closes its loop, an intention
 * leaves it open with the nib waiting at its tip, a blocker is where the pen
 * lifted off the page (bridged once it's resolved), and something let go is
 * a small low mark. Its shape depends only on the entries, so a day always
 * signs the same way; how many there were is never a measure of anything.
 */

export interface Mark {
  id: string;
  /** Minutes after the local midnight it was written at. */
  minute: number;
  state: State;
}

export interface Box {
  width: number;
  height: number;
  /** The hours on show, in minutes. */
  from: number;
  to: number;
  /** Room at either end for the lead-in and the finish. */
  pad: number;
}

export interface Flourish {
  id: string;
  state: State;
  x: number;
  /** The ink: the line leading in and the flourish itself. */
  d: string;
  /** The state's own detail: the open nib, the slash, the bridge. */
  accent?: string;
  /** Where an open loop's nib waits. */
  tip?: [number, number];
}

export function minuteOf(time: string) {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
}

/** 32-bit FNV-1a, then three independent fractions from it. */
export function hash(text: string) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return h >>> 0;
}
function fractions(id: string): [number, number, number] {
  const h = hash(id);
  return [(h & 0x3ff) / 1023, ((h >>> 10) & 0x3ff) / 1023, ((h >>> 20) & 0x3ff) / 1023];
}

/** The working hours, widened to whatever was written outside them, and to now. */
export function hours(minutes: number[], now?: number): [number, number] {
  const all = now === undefined ? minutes : [...minutes, now];
  const lo = Math.min(8 * 60, ...all.map(m => Math.floor(m / 60) * 60));
  const hi = Math.max(18 * 60, ...all.map(m => Math.ceil((m + 1) / 60) * 60));
  return [Math.max(0, lo), Math.min(24 * 60, hi)];
}

export function xAt(minute: number, box: Box) {
  const span = Math.max(1, box.to - box.from);
  return box.pad + ((minute - box.from) / span) * (box.width - box.pad * 2);
}

const SLANT = 0.34;
const r = (n: number) => Math.round(n * 10) / 10;

function sizes(box: Box) {
  const base = box.height * 0.74;
  const rx = Math.max(3, Math.min(box.height * 0.13, 15, box.pad / 2.6));
  return { base, rx, top: box.height * 0.08 };
}

/** Where each mark sits: at its time, but never on top of the one before it. */
export function places(marks: Mark[], box: Box) {
  const { rx } = sizes(box);
  const limit = box.width - box.pad;
  const gap = Math.min(rx * 2.1, (limit - box.pad) / Math.max(1, marks.length - 1));
  const xs = marks.map(m => xAt(m.minute, box));
  for (let i = 1; i < xs.length; i++) xs[i] = Math.max(xs[i], xs[i - 1] + gap);
  // squeezed against the right edge: push back, as little as possible
  for (let i = xs.length - 1; i >= 0; i--) {
    const max = i === xs.length - 1 ? limit : xs[i + 1] - gap;
    if (xs[i] > max) xs[i] = max;
  }
  return xs.map(x => Math.max(box.pad, x));
}

/** A trochoid, the shape of a cursive loop: up the right side, over, down the left, across. */
function loop(x: number, base: number, h: number, rx: number, from: number, to: number) {
  const ry = h / 2;
  const drift = rx * 1.5;
  const points: [number, number][] = [];
  const steps = Math.max(8, Math.round(28 * (to - from)));
  for (let i = 0; i <= steps; i++) {
    const t = from + ((to - from) * i) / steps;
    const phi = Math.PI / 2 - Math.PI * 2 * t;
    const y = base - ry + ry * Math.sin(phi);
    points.push([x + rx * Math.cos(phi) + drift * (t - 0.5) + SLANT * (base - y), y]);
  }
  return points;
}

function line(points: [number, number][]) {
  return points.map(([x, y], i) => (i ? "L" : "M") + r(x) + " " + r(y)).join("");
}

/** The pen's way along the baseline to the next mark, with a little give. */
function join(from: [number, number], to: [number, number], sway: number) {
  const dx = to[0] - from[0];
  return `C${r(from[0] + dx * 0.4)} ${r(from[1] + sway)} ${r(from[0] + dx * 0.65)} ${r(to[1] - sway * 0.6)} ${r(to[0])} ${r(to[1])}`;
}

export function signature(marks: Mark[], box: Box): { flourishes: Flourish[]; end?: [number, number] } {
  if (!marks.length) return { flourishes: [] };
  const { base, rx: width, top } = sizes(box);
  const xs = places(marks, box);
  const flourishes: Flourish[] = [];
  let pen: [number, number] = [xs[0] - width * 2.6, base + box.height * 0.04];
  marks.forEach((mark, i) => {
    const [a, b, c] = fractions(mark.id);
    const x = xs[i];
    const rx = width * (0.8 + b * 0.4);
    const h = Math.min((base - top) * (0.5 + a * 0.5), (box.width - x - rx) / SLANT);
    const sway = (c - 0.5) * box.height * 0.12;
    const drift = rx * 1.5;
    const enter: [number, number] = [x - drift / 2, base];
    const exit: [number, number] = [x + drift / 2, base];
    let d = "M" + r(pen[0]) + " " + r(pen[1]) + join(pen, enter, sway);
    let accent: string | undefined;
    let tip: [number, number] | undefined;
    if (mark.state === "done") {
      d += line(loop(x, base, h, rx, 0, 1)).replace(/^M/, "L");
      pen = exit;
    } else if (mark.state === "next") {
      // the loop is started and left open; the line carries on from where it would have closed
      const open = loop(x, base, h, rx, 0, 0.66);
      d += line(open).replace(/^M/, "L");
      tip = open[open.length - 1];
      accent = `M${r(tip[0] + 2.4)} ${r(tip[1])}a2.4 2.4 0 1 0 -4.8 0a2.4 2.4 0 1 0 4.8 0`;
      pen = exit;
      d += `M${r(exit[0])} ${r(exit[1])}`;
    } else if (mark.state === "dismissed") {
      d += line(loop(x, base, h * 0.28, rx * 0.7, 0, 1)).replace(/^M/, "L");
      pen = exit;
    } else {
      // the pen lifts: a gap in the line, struck through; resolved, a bridge closes it
      const gap = rx * 1.3;
      const left: [number, number] = [x - gap, base];
      d = "M" + r(pen[0]) + " " + r(pen[1]) + join(pen, left, sway);
      const slash = `M${r(x - 3)} ${r(base + 6)}L${r(x + 4)} ${r(base - h * 0.42)}`;
      accent = mark.state === "resolved"
        ? slash + `M${r(x - gap)} ${r(base)}Q${r(x)} ${r(base - h * 0.3)} ${r(x + gap)} ${r(base)}`
        : slash;
      pen = [x + gap, base];
      d += `M${r(pen[0])} ${r(pen[1])}`;
    }
    flourishes.push({ id: mark.id, state: mark.state, x, d, accent, tip });
  });
  return { flourishes, end: pen };
}

/** The finishing stroke after the last mark: a rising tail, the way a signature ends. */
export function finish(end: [number, number], box: Box) {
  const [x, y] = end;
  const len = Math.min(box.width - box.pad * 0.3 - x, box.height * 0.7);
  if (len < 4) return "";
  return `M${r(x)} ${r(y)}C${r(x + len * 0.4)} ${r(y + 3)} ${r(x + len * 0.75)} ${r(y - box.height * 0.08)} ${r(x + len)} ${r(y - box.height * 0.22)}`;
}
