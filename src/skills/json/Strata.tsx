import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Op } from "./compare-core";
import { pick, rowOfDepth, type Strata as Layout } from "./strata-core";
import { ARRAY, NULL, NUMBER, OBJECT, STRING, type Tape } from "./tape";
import j from "./json.module.css";

/**
 * The anatomy, drawn. Two canvases: the structure itself, drawn once per
 * document and size (values thinner than a pixel are pooled into columns,
 * so a million values cost one pass), and a light layer over it for what
 * moves: the value under the pointer, the selection, the part of the
 * document on screen, search hits and changes. Nothing animates on its own.
 */

export interface Marked {
  node: number;
  op: Op | "hit";
}

interface Props {
  tape: Tape;
  layout: Layout;
  height: number;
  selected?: number;
  /** The span of the document on screen, across the width (0–1). */
  view?: [number, number] | null;
  marks?: readonly Marked[];
  /** Drawn growing upwards from the bottom edge (the "after" half of a comparison). */
  flip?: boolean;
  /** Draw where reading stopped, for a broken document. */
  fracture?: boolean;
  onPick?: (node: number) => void;
  onHover?: (node: number) => void;
  label: string;
}

const CLASSES = 7; // object, array, key, string, number, boolean, null
/** The order a pooled column is stacked in, top to bottom: structure, keys, then values. */
const ORDER = [0, 1, 2, 3, 4, 5, 6];
const classOf = (kind: number) => (kind === OBJECT ? 0 : kind === ARRAY ? 1 : kind === STRING ? 3 : kind === NUMBER ? 4 : kind === NULL ? 6 : 5);

interface Palette {
  colors: string[];
  fg: string;
  accent: string;
  crimson: string;
  hair: string;
  bg: string;
  ops: Record<string, string>;
}

function palette(el: HTMLElement): Palette {
  const s = getComputedStyle(el);
  const v = (name: string, fallback: string) => s.getPropertyValue(name).trim() || fallback;
  const fg = v("--fg", "#efe8d9");
  const fg2 = v("--fg-2", "#c4bcab");
  const fg3 = v("--fg-3", "#918a7a");
  const sage = v("--sage", "#abc89f");
  const accent = v("--accent", "#d8b878");
  const sand = v("--sand", "#e2ca91");
  const slate = v("--slate", "#9fb0c8");
  const crimson = v("--crimson", "#e07a7f");
  return {
    colors: [fg2, sand, fg, sage, accent, slate, fg3],
    fg,
    accent,
    crimson,
    hair: v("--hair", "#3a362e"),
    bg: v("--bg", "#000000"),
    ops: { added: sage, removed: crimson, changed: accent, retyped: v("--plum", "#d1a2f0"), rewritten: fg3, hit: accent },
  };
}

export const StrataView = memo(function StrataView({ tape, layout, height, selected = -1, view, marks, flip = false, fracture = false, onPick, onHover, label }: Props) {
  const base = useRef<HTMLCanvasElement>(null);
  const over = useRef<HTMLCanvasElement>(null);
  const [width, setWidth] = useState(0);
  const [hovered, setHovered] = useState(-1);
  const [theme, setTheme] = useState(0);

  const depths = tape.maxDepth + 1;
  const rows = Math.max(1, Math.min(depths, Math.floor(height / 4)));
  const rowH = height / rows;
  const toRow = useMemo(() => rowOfDepth(depths, rows), [depths, rows]);
  const rowY = useCallback((r: number) => (flip ? height - (r + 1) * rowH : r * rowH), [flip, height, rowH]);

  useEffect(() => {
    const el = base.current?.parentElement;
    if (!el || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => setWidth(Math.round(el.clientWidth)));
    observer.observe(el);
    setWidth(Math.round(el.clientWidth));
    // themes are attributes on the root: redraw in the new colours
    const watch = new MutationObserver(() => setTheme((t) => t + 1));
    watch.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => {
      observer.disconnect();
      watch.disconnect();
    };
  }, []);

  // the structure
  useEffect(() => {
    const canvas = base.current;
    if (!canvas || width === 0) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    const p = palette(canvas);
    const W = width;
    const pad = rowH >= 7 ? 0.2 : 0.08;
    const barH = Math.max(1, Math.min(9, rowH * (1 - pad * 2)));
    const barTop = (rowH - barH) / 2;
    const pool = new Float32Array(rows * (W + 1) * CLASSES);
    const add = (r: number, x0: number, x1: number, c: number) => {
      let a = x0;
      while (a < x1) {
        const col = Math.floor(a);
        const b = Math.min(x1, col + 1);
        pool[(r * (W + 1) + Math.min(W, col)) * CLASSES + c] += b - a;
        a = b;
      }
      if (x1 === x0) pool[(r * (W + 1) + Math.min(W, Math.floor(x0))) * CLASSES + c] += 0.15;
    };
    const { x0, x1, kx } = layout;
    for (let k = 0; k < tape.count; k++) {
      const r = toRow(tape.depth[k]);
      const y = rowY(r);
      const a = x0[k] * W;
      const b = x1[k] * W;
      if (tape.key[k] >= 0) {
        const ka = kx[k] * W;
        if (a - ka >= 2) {
          ctx.globalAlpha = 0.28;
          ctx.fillStyle = p.colors[2];
          ctx.fillRect(ka, y + barTop + barH * 0.35, a - ka - 0.5, barH * 0.3);
        } else add(r, ka, a, 2);
      }
      const kind = tape.kind[k];
      const c = classOf(kind);
      const w = b - a;
      if (kind <= ARRAY) {
        if (w >= 3) {
          // a container is a bracket drawn in plan: a hairline with its ends turned down
          ctx.globalAlpha = kind === ARRAY ? 0.85 : 0.75;
          ctx.fillStyle = p.colors[c];
          const mid = flip ? y + rowH - barTop - 1 : y + barTop;
          ctx.fillRect(a, mid, w, 1);
          const cap = Math.min(barH, 6);
          ctx.fillRect(a, flip ? mid - cap + 1 : mid, 1, cap);
          ctx.fillRect(b - 1, flip ? mid - cap + 1 : mid, 1, cap);
          if (kind === ARRAY && tape.size[k] > 1 && w / tape.size[k] >= 3) {
            // items as ticks: an array's rhythm
            ctx.globalAlpha = 0.4;
            for (let item = k + 1; item < tape.skip[k]; item = tape.skip[item]) {
              if (tape.ord[item] === 0) continue;
              ctx.fillRect(Math.round(kx[item] * W) - 1, flip ? mid - 2 : mid, 1, 3);
            }
          }
        } else add(r, a, b, c);
      } else if (w >= 1.5) {
        ctx.globalAlpha = 0.9;
        ctx.fillStyle = p.colors[c];
        ctx.fillRect(a, y + barTop, Math.max(1, w > 4 ? w - 1 : w), barH);
      } else add(r, a, b, c);
    }
    // what was too thin to draw on its own: a column per pixel, split by what it is made of
    for (let r = 0; r < rows; r++) {
      const y = rowY(r) + barTop;
      for (let col = 0; col <= W; col++) {
        const at = (r * (W + 1) + col) * CLASSES;
        let total = 0;
        for (let c = 0; c < CLASSES; c++) total += pool[at + c];
        if (total <= 0) continue;
        const strength = Math.min(1, 0.3 + total * 0.7);
        let yy = y;
        for (const c of ORDER) {
          const share = pool[at + c] / total;
          if (share <= 0) continue;
          const h = barH * share;
          ctx.globalAlpha = strength * (c === 2 ? 0.4 : c <= 1 ? 0.55 : 0.9);
          ctx.fillStyle = p.colors[c];
          ctx.fillRect(col, yy, 1, h);
          yy += h;
        }
      }
    }
    if (fracture && layout.extent < 1) {
      const x = layout.extent * W;
      // the part the parser never reached: hatched, unexamined
      ctx.globalAlpha = 0.5;
      ctx.strokeStyle = p.hair;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let h = x - height; h < W; h += 7) {
        ctx.moveTo(Math.max(x + 3, h), Math.max(0, x + 3 - h));
        ctx.lineTo(h + height, height);
      }
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = p.crimson;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let yy = 0; yy <= height; yy += 6) ctx.lineTo(x + ((yy / 6) % 2 === 0 ? 0 : 3), yy);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }, [tape, layout, width, height, rows, rowH, toRow, rowY, flip, fracture, theme]);

  // what moves
  useEffect(() => {
    const canvas = over.current;
    if (!canvas || width === 0) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (canvas.width !== Math.round(width * dpr)) canvas.width = Math.round(width * dpr);
    if (canvas.height !== Math.round(height * dpr)) canvas.height = Math.round(height * dpr);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    const p = palette(canvas);
    const W = width;
    const { x1, kx } = layout;
    if (view && (view[0] > 0.001 || view[1] < 0.999)) {
      ctx.globalAlpha = 0.5;
      ctx.fillStyle = p.bg;
      ctx.fillRect(0, 0, view[0] * W, height);
      ctx.fillRect(view[1] * W, 0, W - view[1] * W, height);
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = p.colors[6];
      ctx.fillRect(view[0] * W, flip ? 0 : height - 1.5, Math.max(2, (view[1] - view[0]) * W), 1.5);
    }
    if (marks?.length) {
      for (const m of marks) {
        if (m.node < 0 || m.node >= tape.count) continue;
        const a = kx[m.node] * W;
        const b = Math.max(a + 1.5, x1[m.node] * W);
        const r = toRow(tape.depth[m.node]);
        ctx.fillStyle = p.ops[m.op];
        ctx.globalAlpha = m.op === "hit" ? 0.16 : 0.13;
        const y0 = flip ? 0 : rowY(r);
        const y1 = flip ? rowY(r) + rowH : height;
        ctx.fillRect(a, y0, b - a, y1 - y0);
        ctx.globalAlpha = 1;
        ctx.fillRect(a, flip ? height - 3 : 0, b - a, 3);
      }
    }
    const outline = (node: number, color: string, strength: number) => {
      if (node < 0 || node >= tape.count) return;
      const a = kx[node] * W;
      const b = Math.max(a + 2, x1[node] * W);
      const r = toRow(tape.depth[node]);
      const y = rowY(r);
      ctx.globalAlpha = strength * 0.12;
      ctx.fillStyle = color;
      if (flip) ctx.fillRect(a, 0, b - a, y + rowH);
      else ctx.fillRect(a, y, b - a, height - y);
      ctx.globalAlpha = 1;
      ctx.strokeStyle = color;
      ctx.lineWidth = 1;
      ctx.strokeRect(Math.round(a) + 0.5, Math.round(y) + 0.5, Math.max(1, Math.round(b - a) - 1), Math.max(1, Math.round(rowH) - 1));
      // its ancestors, as small marks on their own strata
      ctx.globalAlpha = 0.8;
      for (let q = tape.parent[node]; q >= 0; q = tape.parent[q]) {
        const yy = rowY(toRow(tape.depth[q]));
        ctx.fillRect(a, yy + rowH / 2 - 0.5, b - a, 1);
      }
    };
    // the root is the whole band: outlining it would say nothing
    if (selected > 0) outline(selected, p.accent, 1);
    if (hovered > 0 && hovered !== selected) outline(hovered, p.fg, 0.8);
    ctx.globalAlpha = 1;
  }, [tape, layout, width, height, selected, hovered, view, marks, rowH, toRow, rowY, flip, theme]);

  const locate = (event: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width;
    const y = event.clientY - rect.top;
    const row = Math.max(0, Math.min(rows - 1, Math.floor((flip ? height - y : y) / rowH)));
    if (x > layout.extent) return -1;
    return pick(layout, depths, rows, row, Math.max(0, Math.min(layout.extent, x)));
  };

  return (
    <div className={j.strataBox} style={{ height }}>
      <canvas ref={base} className={j.strataCanvas} aria-hidden="true" />
      <canvas
        ref={over}
        className={j.strataCanvas}
        role="img"
        aria-label={label}
        onPointerMove={(event) => {
          const node = locate(event);
          if (node !== hovered) {
            setHovered(node);
            onHover?.(node);
          }
        }}
        onPointerLeave={() => {
          setHovered(-1);
          onHover?.(-1);
        }}
        onClick={(event) => {
          const node = locate(event);
          if (node >= 0) onPick?.(node);
        }}
      />
    </div>
  );
});
