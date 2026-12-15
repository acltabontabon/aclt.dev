/**
 * The specimen tray, pure: a compartment per kind of value, a dot per value,
 * and one dot standing for several only when there are too many to count.
 * Tested in tape.test.ts.
 */

/** The most dots drawn across the whole tray. */
export const DOTS = 240;

export interface Compartment {
  type: "string" | "number" | "boolean" | "null";
  count: number;
  dots: number;
}

/** Each kind's dots, with how many values one dot stands for (1 unless the payload is big). */
export function tray(counts: Record<Compartment["type"], number>): { compartments: Compartment[]; per: number } {
  const total = counts.string + counts.number + counts.boolean + counts.null;
  const per = Math.max(1, Math.ceil(total / DOTS));
  const kinds: Compartment["type"][] = ["string", "number", "boolean", "null"];
  return { per, compartments: kinds.map((type) => ({ type, count: counts[type], dots: counts[type] === 0 ? 0 : Math.max(1, Math.round(counts[type] / per)) })) };
}
