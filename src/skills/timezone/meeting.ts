import { MINUTE, wallTime } from "./zones";
import type { Hours } from "./convert";

/**
 * Finding meeting times. Every candidate start (on a 30-minute grid by
 * default) is scored by who would be outside their working hours and by how
 * many person-minutes fall outside them. Consecutive candidates that leave the
 * same people outside form a window; windows are ranked fewest people outside
 * first, then least time outside, then longest, then earliest.
 */

export interface MeetingOptions {
  zones: string[];
  /** First candidate start (an instant). */
  from: number;
  /** How far to search, in minutes. */
  span: number;
  /** Meeting length in minutes; a multiple of 15. */
  duration: number;
  /** Distance between candidate starts in minutes; a multiple of 15. */
  step: number;
  hours: Hours;
  /** Saturdays and Sundays count as outside working hours. */
  weekends: boolean;
}

export interface Slot {
  start: number;
  end: number;
  /** Indexes into `zones` of the people outside their hours. */
  outside: number[];
  /** Person-minutes outside working hours. */
  cost: number;
}

export interface MeetingWindow {
  /** First possible start. */
  start: number;
  /** Last possible start. */
  lastStart: number;
  /** When a meeting at the last possible start ends. */
  end: number;
  outside: number[];
  /** The smallest cost of any slot inside. */
  cost: number;
  slots: number;
}

const GRID = 15;

/** Whether one 15-minute chunk starting at `ms` is inside working hours in `zone`. */
function insideChunk(zone: string, ms: number, hours: Hours, weekends: boolean, cache: Map<string, boolean>): boolean {
  const key = `${zone}|${ms}`;
  const hit = cache.get(key);
  if (hit !== undefined) return hit;
  const w = wallTime(zone, ms);
  const min = w.hour * 60 + w.minute;
  const inside = !(weekends && (w.weekday === 0 || w.weekday === 6)) && min >= hours.start && min + GRID <= hours.end;
  cache.set(key, inside);
  return inside;
}

export function findSlots(opts: MeetingOptions): Slot[] {
  const cache = new Map<string, boolean>();
  const slots: Slot[] = [];
  const chunks = Math.max(1, Math.round(opts.duration / GRID));
  for (let offset = 0; offset < opts.span; offset += opts.step) {
    const start = opts.from + offset * MINUTE;
    const outside: number[] = [];
    let cost = 0;
    opts.zones.forEach((zone, i) => {
      let out = 0;
      for (let c = 0; c < chunks; c++) if (!insideChunk(zone, start + c * GRID * MINUTE, opts.hours, opts.weekends, cache)) out += GRID;
      if (out > 0) outside.push(i);
      cost += out;
    });
    slots.push({ start, end: start + opts.duration * MINUTE, outside, cost });
  }
  return slots;
}

/** Groups consecutive slots (as findSlots returns them) that leave the same people outside. */
export function groupWindows(slots: Slot[]): MeetingWindow[] {
  const out: MeetingWindow[] = [];
  for (const slot of slots) {
    const last = out[out.length - 1];
    if (last && last.outside.join() === slot.outside.join()) {
      last.lastStart = slot.start;
      last.end = slot.end;
      last.cost = Math.min(last.cost, slot.cost);
      last.slots++;
    } else {
      out.push({ start: slot.start, lastStart: slot.start, end: slot.end, outside: slot.outside, cost: slot.cost, slots: 1 });
    }
  }
  return out;
}

export function rankWindows(windows: MeetingWindow[]): MeetingWindow[] {
  return [...windows].sort((a, b) => a.outside.length - b.outside.length || a.cost - b.cost || b.slots - a.slots || a.start - b.start);
}

export function bestWindows(opts: MeetingOptions, limit = 5): MeetingWindow[] {
  return rankWindows(groupWindows(findSlots(opts))).slice(0, limit);
}

/** Parses "09:00", "9", "18:30" into minutes after midnight (24:00 allowed as an end). */
export function parseHHMM(text: string): number | undefined {
  const m = /^(\d{1,2})(?::(\d{2}))?$/.exec(text.trim());
  if (!m) return undefined;
  const h = Number(m[1]);
  const mi = m[2] ? Number(m[2]) : 0;
  if (mi > 59 || h > 24 || (h === 24 && mi > 0)) return undefined;
  return h * 60 + mi;
}
