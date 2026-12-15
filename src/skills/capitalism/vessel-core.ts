/**
 * Geometry for the year lens's two pictures, pure: the tax verdict as a
 * balance (what was withheld against what is owed) and the extra months as a
 * jar the size of the tax-free allowance, whatever doesn't fit spilling over.
 * Tested in drawing.test.ts.
 */

/** Most a beam tilts, in degrees, however lopsided the year. */
export const TILT = 16;

/**
 * The beam's tilt: positive drops the withheld side (left), so a refund leans
 * left and a shortfall right; the angle grows with the difference as a share
 * of the larger side, and each pan's pile is as tall as its amount.
 */
export function balance(withheld: number, due: number): { tilt: number; left: number; right: number } {
  const big = Math.max(withheld, due, 1);
  const tilt = Math.max(-TILT, Math.min(TILT, ((withheld - due) / big) * TILT * 2.5));
  return { tilt, left: withheld / big, right: due / big };
}

export interface Layer {
  id: string;
  value: number;
  /** Share of the jar's height, from the bottom. */
  from: number;
  to: number;
}

/**
 * Fills a jar of `cap` from the bottom with each part in turn. What would rise
 * past the rim is the overflow, as a share of the jar (so 0.5 is half a jarful
 * more).
 */
export function jar(parts: readonly { id: string; value: number }[], cap: number): { layers: Layer[]; overflow: number } {
  const room = Math.max(cap, 0);
  const layers: Layer[] = [];
  let level = 0;
  let spilled = 0;
  for (const p of parts) {
    if (!(p.value > 0)) continue;
    const fits = Math.max(0, Math.min(p.value, room - level));
    if (fits > 0 && room > 0) layers.push({ id: p.id, value: p.value, from: level / room, to: (level + fits) / room });
    level += fits;
    spilled += p.value - fits;
  }
  return { layers, overflow: room > 0 ? spilled / room : spilled > 0 ? 1 : 0 };
}

export interface Stage {
  id: "paper" | "hand" | "market";
  value: number;
  /** Width as a share of the widest stage; negative stages keep their size, drawn the other way. */
  width: number;
}

/**
 * A raise through the funnel: on paper (gross), in hand (take-home) and, when
 * prices are known, at the market (the take-home change in what it buys,
 * which can fall below zero).
 */
export function funnel(gross: number, takeHome: number, market: number | null): Stage[] {
  const list: Omit<Stage, "width">[] = [
    { id: "paper", value: gross },
    { id: "hand", value: takeHome },
    ...(market === null ? [] : [{ id: "market" as const, value: market }]),
  ];
  const big = Math.max(...list.map((s) => Math.abs(s.value)), 1);
  return list.map((s) => ({ ...s, width: Math.abs(s.value) / big }));
}
