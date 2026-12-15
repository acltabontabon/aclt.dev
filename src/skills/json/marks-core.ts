/**
 * Small marks for /json, pure: tally strokes for a count, and two numbers'
 * digits aligned so the place they part ways shows. Tested in tape.test.ts.
 */

/** A count as tally groups of five, at most `cap` strokes, with what's left over said apart. */
export function strokes(n: number, cap = 25): { groups: number[]; more: number } {
  const shown = Math.min(Math.max(0, Math.floor(n)), cap);
  const groups: number[] = [];
  for (let left = shown; left > 0; left -= 5) groups.push(Math.min(5, left));
  return { groups, more: Math.max(0, n - shown) };
}

/**
 * Two spellings of a number side by side, character by character from the
 * left, and where they first differ (null if they never do).
 */
export function drift(written: string, read: string): { width: number; from: number | null } {
  const width = Math.max(written.length, read.length);
  for (let i = 0; i < width; i++) if (written[i] !== read[i]) return { width, from: i };
  return { width, from: null };
}
