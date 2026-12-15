/** Arithmetic for drawing a scale: pure, tested in underpaid.test.ts. */

/** A round step for the scale: 1, 2 or 5 times a power of ten, about `n` of them across. */
export function niceStep(max: number, n = 4): number {
  const raw = max / n;
  const p = 10 ** Math.floor(Math.log10(raw));
  const f = raw / p;
  return (f < 1.5 ? 1 : f < 3.5 ? 2 : f < 7.5 ? 5 : 10) * p;
}


/** Keeps the labels that fit, most important first: none closer than `room` (a share of the width) to another. */
export function placeTags<T extends { at: number; rank: number }>(tags: T[], room: number): T[] {
  const kept: T[] = [];
  for (const t of [...tags].sort((a, b) => a.rank - b.rank)) if (kept.every((k) => Math.abs(k.at - t.at) >= room)) kept.push(t);
  return kept.sort((a, b) => a.at - b.at);
}
