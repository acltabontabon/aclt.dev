import type { Token } from "./regex-core";

/**
 * A pattern as a railroad diagram, pure: `tree` rebuilds groups,
 * alternatives and repeats from `explain`'s flat tokens, and `layout` places
 * them on a track, measured in the picture's own units. Every box is one
 * token, so pointing at it can say what `explain` said. Tested in
 * railroad.test.ts.
 */

export type Role = "literal" | "class" | "anchor" | "escape" | "any" | "ref";

export type Node =
  | { kind: "atom"; index: number; token: string; role: Role }
  | { kind: "group"; index: number; token: string; label: string; alts: Node[][] }
  | { kind: "repeat"; index: number; token: string; min: number; max: number | null; node: Node };

const QUANT = /^(?:[*+?]|\{\d+(?:,\d*)?\})\??$/;

function roleOf(token: string): Role {
  if (token.startsWith("[")) return "class";
  if (token === "^" || token === "$" || token === "\\b" || token === "\\B") return "anchor";
  if (token === ".") return "any";
  if (/^\\(?:k<|[1-9])/.test(token)) return "ref";
  if (token.startsWith("\\")) return "escape";
  return "literal";
}

/** A group's short name: its number or name, or what kind of look-around it is. */
function labelOf(token: string, n: number): string {
  if (token === "(") return `group ${n}`;
  const named = /^\(\?<([A-Za-z_$][\w$]*)>/.exec(token);
  if (named) return named[1];
  return { "(?:": "group", "(?=": "followed by", "(?!": "not followed by", "(?<=": "preceded by", "(?<!": "not preceded by" }[token] ?? "flags";
}

export function bounds(q: string): { min: number; max: number | null } {
  const base = q.length > 1 && q.endsWith("?") ? q.slice(0, -1) : q;
  if (base === "*") return { min: 0, max: null };
  if (base === "+") return { min: 1, max: null };
  if (base === "?") return { min: 0, max: 1 };
  const m = /^\{(\d+)(,(\d*))?\}$/.exec(base);
  if (!m) return { min: 1, max: 1 };
  const min = Number(m[1]);
  return { min, max: !m[2] ? min : m[3] === "" ? null : Number(m[3]) };
}

/** "1+", "0–1", "3", "2–5": a repeat's count, as it's drawn on its loop. */
export function countOf(min: number, max: number | null): string {
  if (max === null) return `${min}+`;
  return min === max ? `×${min}` : `${min}–${max}`;
}

/** The pattern's alternatives at the top level, each a sequence of nodes. */
export function tree(tokens: readonly Token[]): Node[][] {
  interface Frame {
    alts: Node[][];
    open?: { index: number; token: string; label: string };
  }
  const stack: Frame[] = [{ alts: [[]] }];
  let groups = 0;
  const top = () => stack[stack.length - 1];
  const seq = () => top().alts[top().alts.length - 1];
  tokens.forEach((t, index) => {
    const { token } = t;
    if (token.startsWith("(")) {
      if (token === "(" || /^\(\?<[A-Za-z_$]/.test(token)) groups++;
      stack.push({ alts: [[]], open: { index, token, label: labelOf(token, groups) } });
    } else if (token === ")" && stack.length > 1) {
      const frame = stack.pop()!;
      seq().push({ kind: "group", index: frame.open!.index, token: frame.open!.token, label: frame.open!.label, alts: frame.alts });
    } else if (token === "|") {
      top().alts.push([]);
    } else if (QUANT.test(token) && t.meaning.startsWith("…repeated") && seq().length > 0) {
      const node = seq().pop()!;
      seq().push({ kind: "repeat", index, token, ...bounds(token), node });
    } else {
      seq().push({ kind: "atom", index, token, role: roleOf(token) });
    }
  });
  while (stack.length > 1) {
    const frame = stack.pop()!;
    seq().push({ kind: "group", index: frame.open!.index, token: frame.open!.token, label: frame.open!.label, alts: frame.alts });
  }
  return stack[0].alts;
}

/* ───────── layout ───────── */

export const RAIL = { char: 6.6, box: 20, pad: 7, gap: 12, branch: 18, frame: 9, label: 13, loop: 11, vgap: 10, end: 16 } as const;

interface Size {
  w: number;
  /** Room above and below the track. */
  up: number;
  down: number;
}

export interface Box {
  index: number;
  x: number;
  y: number;
  w: number;
  h: number;
  token: string;
  role: Role;
}

export interface Frame {
  index: number;
  x: number;
  y: number;
  w: number;
  h: number;
  label: string;
}

export interface Label {
  x: number;
  y: number;
  text: string;
}

export interface Diagram {
  width: number;
  height: number;
  /** Where the track runs at the start and end. */
  rail: number;
  boxes: Box[];
  frames: Frame[];
  /** Track, branches, loops and bypasses, as SVG path data. */
  lines: string[];
  /** Loops, drawn apart so they can be coloured. */
  loops: string[];
  counts: Label[];
}

function size(n: Node): Size {
  if (n.kind === "atom") return { w: Math.max(2, n.token.length) * RAIL.char + RAIL.pad * 2, up: RAIL.box / 2, down: RAIL.box / 2 };
  if (n.kind === "group") {
    const s = altsSize(n.alts);
    return { w: s.w + RAIL.frame * 2, up: s.up + RAIL.label, down: s.down + RAIL.frame };
  }
  const s = size(n.node);
  const loops = n.max === null || n.max > 1;
  return { w: s.w + RAIL.loop * 2, up: s.up + (n.min === 0 ? RAIL.loop + (n.max === 1 ? 12 : 4) : 0), down: s.down + (loops ? RAIL.loop + 12 : 0) };
}

function seqSize(seq: Node[]): Size {
  if (!seq.length) return { w: RAIL.gap * 2, up: 0, down: 0 };
  const sizes = seq.map(size);
  return { w: sizes.reduce((a, s) => a + s.w, 0) + RAIL.gap * (sizes.length - 1), up: Math.max(...sizes.map((s) => s.up)), down: Math.max(...sizes.map((s) => s.down)) };
}

/** Each alternative's offset below the first one's track. */
function offsets(alts: Node[][]): { sizes: Size[]; dy: number[] } {
  const sizes = alts.map(seqSize);
  const dy = [0];
  for (let i = 1; i < sizes.length; i++) dy.push(dy[i - 1] + sizes[i - 1].down + RAIL.vgap + sizes[i].up);
  return { sizes, dy };
}

function altsSize(alts: Node[][]): Size {
  if (alts.length === 1) return seqSize(alts[0]);
  const { sizes, dy } = offsets(alts);
  const last = sizes.length - 1;
  return { w: Math.max(...sizes.map((s) => s.w)) + RAIL.branch * 2, up: sizes[0].up, down: dy[last] + sizes[last].down };
}

const f = (n: number) => Math.round(n * 10) / 10;

export function layout(alts: Node[][]): Diagram {
  const d: Diagram = { width: 0, height: 0, rail: 0, boxes: [], frames: [], lines: [], loops: [], counts: [] };
  const line = (x1: number, y: number, x2: number) => x2 > x1 && d.lines.push(`M${f(x1)} ${f(y)}H${f(x2)}`);

  function node(n: Node, x: number, y: number): void {
    const s = size(n);
    if (n.kind === "atom") {
      d.boxes.push({ index: n.index, x, y: y - RAIL.box / 2, w: s.w, h: RAIL.box, token: n.token, role: n.role });
      return;
    }
    if (n.kind === "group") {
      d.frames.push({ index: n.index, x, y: y - s.up + 2, w: s.w, h: s.up + s.down - 2, label: n.label });
      line(x, y, x + RAIL.frame);
      const inner = altsSize(n.alts);
      alternatives(n.alts, x + RAIL.frame, y, inner.w);
      line(x + RAIL.frame + inner.w, y, x + s.w);
      return;
    }
    const inner = size(n.node);
    const a = x + RAIL.loop;
    const b = a + inner.w;
    line(x, y, a);
    node(n.node, a, y);
    line(b, y, x + s.w);
    const count = countOf(n.min, n.max);
    if (n.max === null || n.max > 1) {
      const yb = y + inner.down + RAIL.loop;
      d.loops.push(`M${f(b)} ${f(y)}C${f(b + RAIL.loop)} ${f(y)} ${f(b + RAIL.loop)} ${f(yb)} ${f(b)} ${f(yb)}H${f(a)}C${f(a - RAIL.loop)} ${f(yb)} ${f(a - RAIL.loop)} ${f(y)} ${f(a)} ${f(y)}`);
      d.counts.push({ x: (a + b) / 2, y: yb + 9, text: count });
    }
    if (n.min === 0) {
      const yt = y - inner.up - RAIL.loop;
      d.lines.push(`M${f(x)} ${f(y)}C${f(x + RAIL.loop)} ${f(y)} ${f(x)} ${f(yt)} ${f(a)} ${f(yt)}H${f(b)}C${f(x + s.w)} ${f(yt)} ${f(x + s.w - RAIL.loop)} ${f(y)} ${f(x + s.w)} ${f(y)}`);
      if (n.max === 1) d.counts.push({ x: (a + b) / 2, y: yt - 3, text: "optional" });
    }
  }

  function sequence(seq: Node[], x: number, y: number, width: number): void {
    let cx = x;
    seq.forEach((n, i) => {
      if (i > 0) {
        line(cx, y, cx + RAIL.gap);
        cx += RAIL.gap;
      }
      node(n, cx, y);
      cx += size(n).w;
    });
    line(cx, y, x + width);
  }

  function alternatives(alts: Node[][], x: number, y: number, width: number): void {
    if (alts.length === 1) return sequence(alts[0], x, y, width);
    const { dy } = offsets(alts);
    const B = RAIL.branch;
    const right = x + width;
    alts.forEach((seq, i) => {
      const yy = y + dy[i];
      if (i === 0) {
        line(x, y, x + B);
        line(right - B, y, right);
      } else {
        d.lines.push(`M${f(x)} ${f(y)}C${f(x + B * 0.7)} ${f(y)} ${f(x + B * 0.3)} ${f(yy)} ${f(x + B)} ${f(yy)}`);
        d.lines.push(`M${f(right - B)} ${f(yy)}C${f(right - B * 0.3)} ${f(yy)} ${f(right - B * 0.7)} ${f(y)} ${f(right)} ${f(y)}`);
      }
      sequence(seq, x + B, yy, width - B * 2);
    });
  }

  const s = altsSize(alts);
  const top = s.up + 6;
  d.rail = top;
  line(0, top, RAIL.end);
  alternatives(alts, RAIL.end, top, s.w);
  line(RAIL.end + s.w, top, RAIL.end * 2 + s.w);
  d.width = RAIL.end * 2 + s.w;
  d.height = top + s.down + 8;
  return d;
}
