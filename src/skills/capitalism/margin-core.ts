/**
 * Geometry for /capitalism's small pictures beside the receipt and in the
 * time and price lenses, pure. Tested in drawing.test.ts.
 */

/** A bite out of a coin of radius r centred on (cx, cy): the share taken, clockwise from the top. */
export function bite(share: number, cx: number, cy: number, r: number): string {
  const s = Math.max(0, Math.min(0.9999, share));
  if (s === 0) return "";
  const a = s * Math.PI * 2 - Math.PI / 2;
  const x = cx + Math.cos(a) * r;
  const y = cy + Math.sin(a) * r;
  const round = (n: number) => Math.round(n * 100) / 100;
  return `M${cx} ${cy}L${cx} ${cy - r}A${r} ${r} 0 ${s > 0.5 ? 1 : 0} 1 ${round(x)} ${round(y)}Z`;
}

/** Chairs round an oval table, evenly spaced, the first at the head (the left end). */
export function seats(n: number, cx: number, cy: number, rx: number, ry: number): { x: number; y: number }[] {
  return Array.from({ length: n }, (_, i) => {
    const a = Math.PI + (i / n) * Math.PI * 2;
    return { x: Math.round((cx + Math.cos(a) * rx) * 10) / 10, y: Math.round((cy + Math.sin(a) * ry) * 10) / 10 };
  });
}
