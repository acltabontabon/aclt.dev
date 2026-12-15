import { niceStep } from "./scale";

/**
 * The ruler's geometry, pure: a linear scale with round major marks, half
 * marks and fine marks only where there is room for them, and labels kept
 * apart in lanes. Tested in underpaid.test.ts.
 */

export interface Tick {
  value: number;
  /** 0 a major (labelled), 1 a half, 2 a fine mark. */
  size: 0 | 1 | 2;
}

export interface Scale {
  max: number;
  major: number;
  ticks: Tick[];
}

/** Room each fine mark needs, in pixels. */
const FINE = 7;

/**
 * A scale from zero that holds `top` with a little air above it, in round
 * steps about every 120 pixels. `fixed` keeps the scale still (while a
 * marker is being dragged).
 */
export function scaleFor(top: number, width: number, fixed?: number): Scale {
  const w = Math.max(160, width);
  const count = Math.min(8, Math.max(3, Math.round(w / 120)));
  const want = fixed ?? (top > 0 && Number.isFinite(top) ? top * 1.12 : 1);
  const major = niceStep(want, count);
  const max = fixed ?? Math.max(major, Math.ceil(want / major) * major);
  const lead = Math.round(major / 10 ** Math.floor(Math.log10(major)));
  const px = (w * major) / max;
  const options = lead === 2 ? [4, 2, 1] : lead === 5 ? [5, 1] : [10, 5, 2, 1];
  const parts = options.find((n) => px / n >= FINE) ?? 1;
  const ticks: Tick[] = [];
  const total = Math.floor(max / major + 1e-9) * parts;
  for (let i = 0; i <= total && ticks.length < 400; i++) {
    const value = (i * major) / parts;
    ticks.push({ value, size: i % parts === 0 ? 0 : parts % 2 === 0 && i % parts === parts / 2 ? 1 : 2 });
  }
  return { max, major, ticks };
}

export interface Tag {
  id: string;
  /** Where it points, in pixels from the left. */
  at: number;
  width: number;
  /** Lower is more important: placed first, dropped last. */
  rank: number;
}

export interface Placed extends Tag {
  left: number;
  row: number;
}

/**
 * Labels centred on what they point at, kept inside the width, each in the
 * first row where it overlaps nothing (with `gap` pixels to spare); a label
 * with no room in any row is left out, least important first.
 */
export function stack(tags: Tag[], width: number, rows: number, gap = 12): Placed[] {
  const placed: Placed[] = [];
  for (const t of [...tags].sort((a, b) => a.rank - b.rank)) {
    const left = Math.min(Math.max(0, t.at - t.width / 2), Math.max(0, width - t.width));
    for (let row = 0; row < rows; row++) {
      const clear = placed.every((p) => p.row !== row || left + t.width + gap <= p.left || p.left + p.width + gap <= left);
      if (clear) {
        placed.push({ ...t, left, row });
        break;
      }
    }
  }
  return placed.sort((a, b) => a.at - b.at);
}
