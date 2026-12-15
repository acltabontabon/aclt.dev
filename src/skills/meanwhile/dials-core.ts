/**
 * Geometry for the meeting's clocks, pure: a 24-hour dial (midnight at the
 * top, clockwise) and arcs of hours on it, wrapping past midnight. Tested in
 * meanwhile.test.ts.
 */

const round = (n: number) => Math.round(n * 100) / 100;

/** Where an hour of the day sits on a dial of radius r centred on (c, c). */
export function at(hour: number, c: number, r: number): { x: number; y: number } {
  const a = (hour / 24) * Math.PI * 2 - Math.PI / 2;
  return { x: round(c + Math.cos(a) * r), y: round(c + Math.sin(a) * r) };
}

/** An arc from one hour to another, clockwise; a full day is a closed ring. */
export function arc(from: number, to: number, c: number, r: number): string {
  let span = (((to - from) % 24) + 24) % 24;
  if (span === 0 && from !== to) span = 24;
  if (span >= 23.999) return `M${c} ${c - r}A${r} ${r} 0 1 1 ${c - 0.01} ${c - r}`;
  const a = at(from, c, r);
  const b = at(from + span, c, r);
  return `M${a.x} ${a.y}A${r} ${r} 0 ${span > 12 ? 1 : 0} 1 ${b.x} ${b.y}`;
}

/** A wedge from the centre, for the meeting: from an hour, for a number of hours. */
export function wedge(from: number, hours: number, c: number, r: number): string {
  const span = Math.max(0.05, Math.min(23.9, hours));
  const a = at(from, c, r);
  const b = at(from + span, c, r);
  return `M${c} ${c}L${a.x} ${a.y}A${r} ${r} 0 ${span > 12 ? 1 : 0} 1 ${b.x} ${b.y}Z`;
}

/**
 * A day's sky on a 24-hour horizon `w` wide: the arc from sunrise to sunset
 * (hours, local) `h` high, and where the sun is at `now` (below the line
 * while it's down).
 */
export function skyArc(rise: number, set: number, now: number, w: number, h: number, base: number): { d: string; sun: { x: number; y: number }; up: boolean } {
  const x = (hour: number) => Math.round((hour / 24) * w * 100) / 100;
  const span = (((set - rise) % 24) + 24) % 24 || 24;
  const into = (((now - rise) % 24) + 24) % 24;
  const up = into <= span;
  const t = up ? into / span : 0;
  const sunX = x(now);
  const sunY = up ? Math.round((base - Math.sin(Math.PI * t) * h) * 100) / 100 : base + 2.5;
  const a = x(rise);
  const b = x(rise + span > 24 ? set + 24 : set);
  return { d: `M${a} ${base}Q${(a + b) / 2} ${base - h * 2} ${b} ${base}`, sun: { x: sunX, y: sunY }, up };
}
