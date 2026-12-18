import { fromDay, isISODate, toDay, weekday, type ISODate } from "../lib/days";

/**
 * The fabricated medical history: what each planned sick day could have
 * been, if anyone asks. Satire with its homework done. A complaint is only
 * offered where it's believable: for as long as it usually lasts, not again
 * sooner than it usually comes back, more in the months it is common in the
 * Philippines, and never the same part of the body twice in a row. Pure and
 * deterministic: the same plan always has the same history.
 *
 *   Seasons   influenza and colds peak in the rainy season (June–November)
 *             and the cool amihan months; heat illness in the hot dry
 *             season (March–May); upset stomachs after the holidays and in
 *             the heat, when food keeps worse; sore eyes (conjunctivitis)
 *             in summer outbreaks.
 *   Cycles    menstrual cycles average about 29 days and vary from person
 *             to person (Bull et al. 2019, 600,000 cycles); the pain of
 *             primary dysmenorrhea starts with or just before bleeding and
 *             lasts 8–72 hours (ACOG), so it is only ever offered on the
 *             first two days of a predicted period, which keeps it to once
 *             a cycle.
 *   Bradford  HR's own arithmetic for absence: spells² × days. Short,
 *             frequent absences score far worse than one long one.
 *
 * Nothing here is medical advice, and the page says the history is made up.
 */

export type Part = "head" | "eyes" | "nose" | "mouth" | "throat" | "neck" | "chest" | "stomach" | "belly" | "back" | "ankle" | "whole";

export interface Ailment {
  id: string;
  /** What you'd say. */
  name: string;
  part: Part;
  /** Working days it believably takes. */
  min: number;
  max: number;
  /** Days before it's believable again. */
  gap: number;
  /** Months (1–12) it is common in; it is offered in others too, less often. */
  peak?: readonly number[];
  /** Months it is only ever offered in. */
  only?: readonly number[];
  /** Only on the first days of a tracked cycle. */
  cycle?: true;
  /** One line from the chart. */
  note: string;
}

const RAINY = [6, 7, 8, 9, 10, 11];
const COOL = [12, 1, 2];
const HOT = [3, 4, 5];
const FEAST = [12, 1];

export const AILMENTS: readonly Ailment[] = [
  { id: "migraine", name: "Migraine", part: "head", min: 1, max: 1, gap: 40, peak: RAINY, note: "Light sensitive. Screen sensitive. Especially Slack." },
  { id: "headache", name: "Tension headache", part: "head", min: 1, max: 1, gap: 30, note: "Tension located. Source: calendar invites." },
  { id: "lbm", name: "LBM", part: "stomach", min: 1, max: 2, gap: 75, peak: [...FEAST, ...HOT], note: "Loose bowel movement. Nobody asks a follow-up question." },
  { id: "food", name: "Food poisoning", part: "stomach", min: 1, max: 2, gap: 150, peak: [...FEAST, ...HOT], note: "Suspect: the office potluck. Motive: unclear." },
  { id: "acid", name: "Hyperacidity", part: "chest", min: 1, max: 1, gap: 60, peak: FEAST, note: "Coffee on an empty stomach, as prescribed by the job." },
  { id: "tooth", name: "Toothache", part: "mouth", min: 1, max: 1, gap: 150, peak: FEAST, note: "Emergency dental appointment. Dentists don't do weekends." },
  { id: "flu", name: "Flu", part: "chest", min: 2, max: 3, gap: 120, peak: [...RAINY, 1], note: "Trangkaso. Contagious, so staying home is a public service." },
  { id: "cold", name: "Colds", part: "nose", min: 1, max: 2, gap: 45, peak: [...RAINY, ...COOL], note: "Sipon. Audible on calls, so no calls." },
  { id: "throat", name: "Sore throat", part: "throat", min: 1, max: 1, gap: 60, peak: [12, ...RAINY], note: "Voice unavailable. Opinions withheld." },
  { id: "fever", name: "Fever", part: "whole", min: 1, max: 2, gap: 60, peak: RAINY, note: "38.1°C, which is technically a fever." },
  { id: "rhinitis", name: "Allergic rhinitis", part: "nose", min: 1, max: 1, gap: 35, note: "Allergic to something. Investigation ongoing." },
  { id: "neck", name: "Stiff neck", part: "neck", min: 1, max: 1, gap: 90, note: "Slept wrong. Kinked. Cannot look at monitors." },
  { id: "back", name: "Back pain", part: "back", min: 1, max: 2, gap: 75, note: "Ergonomics reported. Office chair not available for comment." },
  { id: "heat", name: "Heat exhaustion", part: "whole", min: 1, max: 1, gap: 365, only: HOT, note: "The heat index made a personal attack." },
  { id: "eyes", name: "Sore eyes", part: "eyes", min: 2, max: 3, gap: 365, peak: HOT, note: "Conjunctivitis. The team would rather you didn't come in." },
  { id: "vertigo", name: "Vertigo", part: "head", min: 1, max: 1, gap: 150, note: "The room spins. So does the roadmap." },
  { id: "ankle", name: "Sprained ankle", part: "ankle", min: 1, max: 2, gap: 365, note: "Basketball. Allegedly." },
  { id: "dysmenorrhea", name: "Dysmenorrhea", part: "belly", min: 1, max: 2, gap: 21, cycle: true, note: "Day one, as predicted. Biology keeps a better calendar than HR." },
  { id: "weather", name: "Under the weather", part: "whole", min: 1, max: 1, gap: 45, peak: RAINY, note: "Unspecified. Deliberately." },
];

const byId = new Map(AILMENTS.map((a) => [a.id, a]));
export const ailment = (id: string) => byId.get(id);

/** A tracked cycle: the first day of the last period and the usual length in days. */
export interface Cycle {
  start: ISODate;
  length: number;
}

export const CYCLE_MIN = 21;
export const CYCLE_MAX = 45;

export function cleanCycle(raw: unknown): Cycle | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.start !== "string" || !isISODate(r.start)) return null;
  const length = Number(r.length);
  if (!Number.isInteger(length) || length < CYCLE_MIN || length > CYCLE_MAX) return null;
  return { start: r.start, length };
}

/** The predicted first days of periods in [from, to], and the days a period's pain is believable on (its first two). */
export function predict(cycle: Cycle, from: number, to: number): { starts: number[]; likely: Set<number> } {
  const start = toDay(cycle.start);
  const starts: number[] = [];
  const likely = new Set<number>();
  // the first predicted start on or after `from - 1`
  let n = Math.ceil((from - 1 - start) / cycle.length);
  for (let d = start + n * cycle.length; d <= to; n++, d = start + n * cycle.length) {
    if (d + 1 < from) continue;
    starts.push(d);
    likely.add(d);
    likely.add(d + 1);
  }
  return { starts, likely };
}

export interface Episode {
  /** The sick days of one absence, ascending. */
  days: number[];
  ailment: Ailment;
  /** How many times this complaint has come up, this one included. */
  nth: number;
  /** The previous time, if any. */
  since?: number;
}

const monthOfDay = (day: number) => Number(fromDay(day).slice(5, 7));

/** A small stable number in [0, 1) for a day and a complaint: the tie-breaker. */
function jitter(day: number, id: string): number {
  let h = 2166136261 ^ day;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return ((h >>> 0) % 1000) / 1000;
}

function seasonOf(a: Ailment, month: number): number {
  if (a.only) return a.only.includes(month) ? 3 : 0;
  return a.peak?.includes(month) ? 2 : 1;
}

/**
 * Sick days, grouped into absences (`together` says whether two sick days
 * belong to one: only days off between them), each given a complaint.
 * Chronological; every rule above in order: believable length, not too
 * soon again, in season, a different part of the body from the last one,
 * the less used, then a stable coin.
 */
export function diagnose(days: readonly number[], together: (a: number, b: number) => boolean, likely?: ReadonlySet<number>): Episode[] {
  const sorted = [...days].sort((a, b) => a - b);
  const groups: number[][] = [];
  for (const d of sorted) {
    const g = groups[groups.length - 1];
    if (g && together(g[g.length - 1], d)) g.push(d);
    else groups.push([d]);
  }
  const last = new Map<string, number>();
  const count = new Map<string, number>();
  let previous: Part | null = null;
  const out: Episode[] = [];
  for (const group of groups) {
    const first = group[0];
    const month = monthOfDay(first);
    const len = group.length;
    const cramps = !!likely && group.some((d) => likely.has(d));
    const fits = AILMENTS.filter((a) => len >= a.min && len <= a.max && seasonOf(a, month) > 0 && (!a.cycle || cramps));
    const pool = fits.length > 0 ? fits : AILMENTS.filter((a) => !a.cycle && len >= a.min);
    const rested = pool.filter((a) => !last.has(a.id) || first - last.get(a.id)! >= a.gap);
    const candidates = rested.length > 0 ? rested : pool;
    let best = candidates[0];
    let bestScore = -Infinity;
    for (const a of candidates) {
      const score =
        (a.cycle ? 8 : 0) + // a predicted first day is the most believable sick day there is
        seasonOf(a, month) * 2 -
        (a.part === previous ? 4 : 0) -
        (count.get(a.id) ?? 0) * 1.5 +
        (rested.length === 0 && last.has(a.id) ? (first - last.get(a.id)!) / a.gap : 0) +
        jitter(first, a.id);
      if (score > bestScore) {
        best = a;
        bestScore = score;
      }
    }
    const nth = (count.get(best.id) ?? 0) + 1;
    out.push({ days: group, ailment: best, nth, since: last.get(best.id) });
    count.set(best.id, nth);
    last.set(best.id, group[group.length - 1]);
    previous = best.part;
  }
  return out;
}

/** HR's Bradford Factor: spells² × days. */
export const bradford = (episodes: readonly Episode[]) => episodes.length ** 2 * episodes.reduce((n, e) => n + e.days.length, 0);

/** Absences that start on a Monday or end on a Friday: the pattern HR looks for. */
export const weekendHuggers = (episodes: readonly Episode[]) => episodes.filter((e) => weekday(e.days[0]) === 1 || weekday(e.days[e.days.length - 1]) === 5).length;
