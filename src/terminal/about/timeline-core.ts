import type { LatelyItem } from "@/github/footprint";

/**
 * Lately as marks on a line of days, pure: the 120 days up to the day the
 * record was read, each row at its own date (anything older is only
 * counted, never pinned to the edge), and the first of each month for the
 * scale. Only the record's own dates, so it renders the same everywhere.
 */

export const DAYS = 120;
const MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAY = 86_400_000;

export interface Mark {
  repo: string;
  kind: LatelyItem["kind"];
  /** Share of the line, 0 (120 days before) to 1 (the day it was read). */
  at: number;
}

export function timeline(items: readonly LatelyItem[], readAt: string): { marks: Mark[]; earlier: number; months: { at: number; label: string }[] } | null {
  const end = Date.parse(readAt);
  if (!Number.isFinite(end)) return null;
  const start = end - DAYS * DAY;
  const share = (t: number) => Math.max(0, Math.min(1, (t - start) / (end - start)));
  const dated = items.map((i) => ({ i, t: Date.parse(i.at) })).filter((d) => Number.isFinite(d.t));
  const marks = dated.filter((d) => d.t >= start).map((d) => ({ repo: d.i.repo, kind: d.i.kind, at: share(d.t) }));
  const earlier = dated.length - marks.length;
  const months: { at: number; label: string }[] = [];
  const first = new Date(start);
  for (let y = first.getUTCFullYear(), m = first.getUTCMonth() + 1; ; m++) {
    const t = Date.UTC(y + Math.floor(m / 12), m % 12, 1);
    if (t > end) break;
    months.push({ at: share(t), label: MONTH[m % 12] });
  }
  return { marks, earlier, months };
}
