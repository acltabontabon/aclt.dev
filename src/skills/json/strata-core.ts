import type { Tape } from "./tape";

/**
 * The anatomy of a payload as a cross-section: every value is a span on its
 * own stratum (its nesting depth, the root on top), as wide as the bytes it
 * takes when minified, laid out in document order. So a big branch is wide,
 * deep nesting hangs low, an array of similar records repeats like a
 * rhythm, and a key is a thin sliver before its value: a payload made
 * mostly of long property names shows it. Nothing here is decoration; every
 * mark is a value, and every value can be found from its mark.
 */

export interface Strata {
  /** Where each value starts and ends across the width, from 0 to `extent`. */
  x0: Float64Array;
  x1: Float64Array;
  /** Where its key starts (equal to x0 when it has none). */
  kx: Float64Array;
  /** Values on each depth, in document order (so in x order). */
  byDepth: Int32Array[];
  /** The width the structure takes: less than 1 when the parser stopped early. */
  extent: number;
}

/** Minified size of each value, its key not included. */
export function weights(tape: Tape): Float64Array {
  const w = new Float64Array(tape.count);
  for (let k = tape.count - 1; k >= 0; k--) {
    if (tape.kind[k] <= 1) w[k] += 2 + Math.max(0, tape.size[k] - 1);
    else w[k] = tape.end[k] - tape.start[k];
    const p = tape.parent[k];
    if (p >= 0) w[p] += w[k] + (tape.key[k] >= 0 ? tape.keyEnd[k] - tape.key[k] + 1 : 0);
  }
  return w;
}

export function strata(tape: Tape, extent = 1): Strata {
  const n = tape.count;
  const w = weights(tape);
  const x0 = new Float64Array(n);
  const x1 = new Float64Array(n);
  const kx = new Float64Array(n);
  const cursor = new Float64Array(n);
  const unit = new Float64Array(n);
  const perDepth = new Uint32Array(tape.maxDepth + 1);
  for (let k = 0; k < n; k++) {
    const p = tape.parent[k];
    if (p < 0) {
      kx[k] = 0;
      x0[k] = 0;
      x1[k] = extent;
    } else {
      const u = unit[p];
      const keyPart = tape.key[k] >= 0 ? tape.keyEnd[k] - tape.key[k] + 1 : 0;
      kx[k] = cursor[p];
      x0[k] = kx[k] + keyPart * u;
      x1[k] = x0[k] + w[k] * u;
      cursor[p] = x1[k] + u; // the comma
    }
    if (tape.kind[k] <= 1) {
      unit[k] = w[k] > 0 ? (x1[k] - x0[k]) / w[k] : 0;
      cursor[k] = x0[k] + unit[k];
    }
    perDepth[tape.depth[k]]++;
  }
  const byDepth = Array.from(perDepth, (c) => new Int32Array(c));
  const fill = new Uint32Array(perDepth.length);
  for (let k = 0; k < n; k++) {
    const d = tape.depth[k];
    byDepth[d][fill[d]++] = k;
  }
  return { x0, x1, kx, byDepth, extent };
}

/** The value at a position across the width on one depth, its key included, or -1. */
export function hit(s: Strata, depth: number, x: number): number {
  const list = s.byDepth[depth];
  if (!list || list.length === 0) return -1;
  let lo = 0;
  let hi = list.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (s.kx[list[mid]] <= x) lo = mid;
    else hi = mid - 1;
  }
  const k = list[lo];
  return x >= s.kx[k] && x <= s.x1[k] ? k : -1;
}

/**
 * How depths map onto the rows a band has room for: one row per depth when
 * they fit, otherwise several depths share a row (the deepest drawn last).
 */
export function rowOfDepth(depths: number, rows: number): (depth: number) => number {
  if (depths <= rows) return (d) => d;
  return (d) => Math.min(rows - 1, Math.floor((d * rows) / depths));
}

/** The deepest value under a point of the band, looking through the depths that share its row. */
export function pick(s: Strata, depths: number, rows: number, row: number, x: number): number {
  const toRow = rowOfDepth(depths, rows);
  for (let d = depths - 1; d >= 0; d--) {
    if (toRow(d) !== row) continue;
    const k = hit(s, d, x);
    if (k >= 0) return k;
  }
  // between strata: the deepest value above the point that spans it
  for (let d = Math.min(depths - 1, depthsAbove(toRow, depths, row)); d >= 0; d--) {
    const k = hit(s, d, x);
    if (k >= 0) return k;
  }
  return -1;
}

function depthsAbove(toRow: (d: number) => number, depths: number, row: number): number {
  let d = 0;
  while (d < depths && toRow(d) <= row) d++;
  return d - 1;
}
