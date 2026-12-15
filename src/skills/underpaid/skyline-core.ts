/**
 * Industries and regions as a skyline, pure: each one a tower as tall as what
 * it publishes for the job, in the list's own order, and the salary as the
 * water level. Whatever rises out of the water pays more. Heights are linear
 * from the ground; widths are all the same; a tower's crown is decoration
 * that never rises past its value. Tested in underpaid.test.ts.
 */

export const SKY = { width: 640, height: 196, ground: 168, top: 22, pad: 6 } as const;

/** Rows of windows this far apart, in the picture's units. */
const FLOOR = 7;
const BAY = 5;

export interface Tower {
  key: string;
  value: number;
  x: number;
  w: number;
  top: number;
  /** A narrower top storey, for a less uniform skyline: 0 none, else its height. */
  crown: number;
  windows: { x: number; y: number }[];
}

export interface Skyline {
  towers: Tower[];
  max: number;
  /** Where the water stands, when there is a salary. */
  water: number | null;
}

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

export function yOf(value: number, max: number): number {
  return SKY.ground - (Math.max(0, Math.min(value, max)) / max) * (SKY.ground - SKY.top);
}

export function skyline(rows: readonly { key: string; value: number }[], amount: number | null): Skyline | null {
  const usable = rows.filter((r) => Number.isFinite(r.value) && r.value > 0);
  if (!usable.length) return null;
  const max = Math.max(...usable.map((r) => r.value), amount ?? 0) * 1.08;
  const slot = (SKY.width - SKY.pad * 2) / usable.length;
  const w = Math.max(2, slot * 0.78);
  const towers = usable.map((r, i) => {
    const x = SKY.pad + slot * i + (slot - w) / 2;
    const top = yOf(r.value, max);
    const h = hash(r.key);
    const crown = w >= 14 && SKY.ground - top > 40 && h % 3 !== 0 ? Math.min(10, (SKY.ground - top) * 0.12) : 0;
    const windows: { x: number; y: number }[] = [];
    const cols = Math.floor((w - 4) / BAY);
    if (cols > 0) {
      const left = x + (w - (cols - 1) * BAY) / 2;
      for (let y = SKY.ground - 6; y > top + crown + 4; y -= FLOOR) for (let c = 0; c < cols; c++) windows.push({ x: left + c * BAY, y });
    }
    return { key: r.key, value: r.value, x, w, top, crown, windows };
  });
  return { towers, max, water: amount !== null && amount > 0 ? yOf(amount, max) : null };
}

/** Whether a window is lit tonight: stable per tower and window, about half of them. */
export function lit(key: string, i: number): boolean {
  return hash(key + ":" + i) % 5 < 2;
}
