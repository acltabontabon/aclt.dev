/**
 * The geometry of money drawn as hairlines: an amount laid out across a
 * width, every line standing for the same round number of pesos, each part
 * of the amount (tax, SSS, take-home…) taking the stretch its share earns.
 * Pure: the views decide colours and words.
 */

export interface Part {
  id: string;
  value: number;
}

export interface Span {
  id: string;
  value: number;
  /** Share of the whole. */
  share: number;
  x0: number;
  x1: number;
}

/** Each part's stretch of `width`, in order, proportional to its value. Parts of nothing are left out. */
export function spans(parts: readonly Part[], width: number): Span[] {
  const total = parts.reduce((s, p) => s + Math.max(0, p.value), 0);
  if (!(total > 0) || !(width > 0)) return [];
  const out: Span[] = [];
  let at = 0;
  for (const p of parts) {
    const v = Math.max(0, p.value);
    if (v <= 0) continue;
    const w = (v / total) * width;
    out.push({ id: p.id, value: v, share: v / total, x0: at, x1: at + w });
    at += w;
  }
  return out;
}

const STEPS = [1, 2, 5];

/**
 * The round amount one line stands for (₱1, ₱2, ₱5, ₱10, ₱20, ₱50…): the
 * smallest that keeps lines at least `gap` pixels apart across `width`.
 */
export function unitFor(total: number, width: number, gap = 4): number {
  if (!(total > 0) || !(width > 0)) return 1;
  const most = Math.max(1, Math.floor(width / gap));
  for (let exp = 0; exp < 12; exp++) {
    for (const s of STEPS) {
      const unit = s * 10 ** exp;
      if (total / unit <= most) return unit;
    }
  }
  return 10 ** 12;
}

export interface Hairline {
  id: string;
  x: number;
}

/**
 * The lines: each part gets as many as its value holds units (at least one,
 * so ₱200 of Pag-IBIG never disappears off a big salary), spread evenly
 * across its own stretch.
 */
export function hairlines(list: readonly Span[], unit: number): Hairline[] {
  const out: Hairline[] = [];
  for (const s of list) {
    const n = Math.max(1, Math.round(s.value / unit));
    const step = (s.x1 - s.x0) / n;
    for (let i = 0; i < n; i++) out.push({ id: s.id, x: s.x0 + step * (i + 0.5) });
  }
  return out;
}

export interface Callout {
  id: string;
  /** Where the leader leaves the band: the middle of the part's stretch. */
  anchor: number;
  /** How far down it runs, in rows (0 = nearest the band). */
  row: number;
}

/**
 * Callouts for the parts that are too narrow to label in place, stacked one
 * row each. The rightmost takes the first row, so no leader ever crosses
 * the label of a row above it: every label begins to the right of every
 * leader that passes it.
 */
export function callouts(list: readonly Span[], ids: readonly string[]): Callout[] {
  const chosen = list.filter((s) => ids.includes(s.id)).sort((a, b) => b.x0 - a.x0);
  return chosen.map((s, row) => ({ id: s.id, anchor: (s.x0 + s.x1) / 2, row }));
}

/** Where a column of labels can start: clear of every leader, but never off the right edge. */
export function labelColumn(list: readonly Span[], ids: readonly string[], width: number, labelWidth: number, gap = 24): number {
  const end = list.filter((s) => ids.includes(s.id)).reduce((m, s) => Math.max(m, (s.x0 + s.x1) / 2), 0);
  return Math.max(0, Math.min(end + gap, width - labelWidth));
}
