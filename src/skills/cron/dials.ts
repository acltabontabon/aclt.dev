/**
 * Geometry for the cron fields' instruments, pure: ticks round a dial and
 * cells on a calendar page. Tested in cron.test.ts.
 */

export interface Tick {
  value: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

/**
 * `count` ticks round a dial of radius `r` centred on (c, c), the first at the
 * top and going clockwise; every `major`-th one longer.
 */
export function ticks(count: number, c: number, r: number, major: number, start = 0): (Tick & { major: boolean })[] {
  return Array.from({ length: count }, (_, i) => {
    const a = (i / count) * Math.PI * 2 - Math.PI / 2;
    const big = i % major === 0;
    const inner = r - (big ? 7 : 4);
    const round = (n: number) => Math.round(n * 100) / 100;
    return {
      value: i + start,
      major: big,
      x1: round(c + Math.cos(a) * inner),
      y1: round(c + Math.sin(a) * inner),
      x2: round(c + Math.cos(a) * r),
      y2: round(c + Math.sin(a) * r),
    };
  });
}

/** Days 1–31 laid out seven to a row, as on a calendar page. */
export function page(cols = 7): { day: number; x: number; y: number }[] {
  return Array.from({ length: 31 }, (_, i) => ({ day: i + 1, x: i % cols, y: Math.floor(i / cols) }));
}
