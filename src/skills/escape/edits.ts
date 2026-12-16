import { fromDay, isISODate, toDay } from "../lib/days";
import { CATEGORIES, type Category } from "./leave";
import type { LeaveDay } from "./optimize";

/**
 * What the visitor did to the calendar, as data with an undo history. Pure.
 *
 *   pins    dates fixed by hand, with their kind of leave
 *   guards  working dates kept free of leave
 *   held    the optimizer's other dates, frozen while editing so nothing the
 *           visitor didn't touch moves; null lets the optimizer place them
 *
 * Every edit freezes the optimizer's dates as they are (`auto`), so a click
 * only ever changes what it was aimed at. "Optimize the rest" unfreezes them.
 * Pins and guards outlive changes of strategy, preset and balance; frozen
 * dates don't (a new question gets a new answer around the pins).
 */

export interface Edits {
  pins: ReadonlyMap<number, Category>;
  guards: ReadonlySet<number>;
  held: readonly number[] | null;
}

export const NO_EDITS: Edits = { pins: new Map(), guards: new Set(), held: null };

export type Edit =
  /** Fix these dates with these kinds: a new choice, a change of kind, or locking the optimizer's own. */
  | { type: "assign"; leave: readonly LeaveDay[]; auto: readonly number[] }
  /** Take leave off these dates and keep it off. */
  | { type: "remove"; days: readonly number[]; auto: readonly number[] }
  /** Let the optimizer decide these dates again; they stay where they are until it does. */
  | { type: "unlock"; days: readonly number[]; auto: readonly number[] }
  /** Lift a "keep working" on these dates. */
  | { type: "allow"; days: readonly number[]; auto: readonly number[] }
  /** Adopt these automatic dates (a suggestion), keeping every pin. */
  | { type: "adopt"; days: readonly number[] }
  | { type: "optimize" }
  | { type: "reset" };

const without = (list: readonly number[], days: readonly number[]) => {
  const out = new Set(days);
  return list.filter((d) => !out.has(d));
};

export function apply(e: Edits, edit: Edit): Edits {
  switch (edit.type) {
    case "assign": {
      const pins = new Map(e.pins);
      const guards = new Set(e.guards);
      for (const l of edit.leave) {
        pins.set(l.day, l.category);
        guards.delete(l.day);
      }
      return { pins, guards, held: without(edit.auto, edit.leave.map((l) => l.day)) };
    }
    case "remove": {
      const pins = new Map(e.pins);
      const guards = new Set(e.guards);
      for (const d of edit.days) {
        pins.delete(d);
        guards.add(d);
      }
      return { pins, guards, held: without(edit.auto, edit.days) };
    }
    case "unlock": {
      const pins = new Map(e.pins);
      const held = new Set(edit.auto);
      for (const d of edit.days) {
        if (!pins.has(d)) continue;
        pins.delete(d);
        held.add(d);
      }
      return { pins, guards: e.guards, held: [...held].sort((a, b) => a - b) };
    }
    case "allow": {
      const guards = new Set(e.guards);
      for (const d of edit.days) guards.delete(d);
      return { pins: e.pins, guards, held: [...edit.auto] };
    }
    case "adopt":
      return { pins: e.pins, guards: e.guards, held: without(edit.days, [...e.pins.keys()]) };
    case "optimize":
      return { ...e, held: null };
    case "reset":
      return NO_EDITS;
  }
}

export const sameEdits = (a: Edits, b: Edits) =>
  a.pins.size === b.pins.size &&
  [...a.pins].every(([d, c]) => b.pins.get(d) === c) &&
  a.guards.size === b.guards.size &&
  [...a.guards].every((d) => b.guards.has(d)) &&
  (a.held === null) === (b.held === null) &&
  (a.held === null || (a.held.length === b.held!.length && a.held.every((d, i) => d === b.held![i])));

/* ------------------------------------------------------------- history */

export interface History {
  past: Edits[];
  present: Edits;
  future: Edits[];
}

const LIMIT = 80;

export const historyOf = (present: Edits): History => ({ past: [], present, future: [] });

export function record(h: History, edit: Edit): History {
  const next = apply(h.present, edit);
  if (sameEdits(next, h.present)) return h;
  return { past: [...h.past, h.present].slice(-LIMIT), present: next, future: [] };
}

export function undo(h: History): History {
  if (h.past.length === 0) return h;
  return { past: h.past.slice(0, -1), present: h.past[h.past.length - 1], future: [h.present, ...h.future] };
}

export function redo(h: History): History {
  if (h.future.length === 0) return h;
  return { past: [...h.past, h.present], present: h.future[0], future: h.future.slice(1) };
}

/** A new question (strategy, preset, balance, calendar): the optimizer places its dates again around the pins. Not an undo step. */
export const release = (h: History): History => (h.present.held === null ? h : { ...h, present: { ...h.present, held: null } });

/* ------------------------------------------------------------- storage */

export interface StoredEdits {
  pins: [string, Category][];
  guards: string[];
}

export const toStored = (e: Edits): StoredEdits => ({
  pins: [...e.pins].sort((a, b) => a[0] - b[0]).map(([d, c]) => [fromDay(d), c]),
  guards: [...e.guards].sort((a, b) => a - b).map(fromDay),
});

/** Whatever was stored, as valid edits: unknown kinds and malformed dates are dropped, never guessed. */
export function fromStored(raw: unknown): Edits {
  if (typeof raw !== "object" || raw === null) return NO_EDITS;
  const r = raw as Record<string, unknown>;
  const pins = new Map<number, Category>();
  if (Array.isArray(r.pins))
    for (const item of r.pins.slice(0, 400)) {
      if (!Array.isArray(item) || typeof item[0] !== "string" || !isISODate(item[0]) || !CATEGORIES.includes(item[1] as Category)) continue;
      pins.set(toDay(item[0]), item[1] as Category);
    }
  const guards = new Set<number>();
  if (Array.isArray(r.guards)) for (const g of r.guards.slice(0, 400)) if (typeof g === "string" && isISODate(g) && !pins.has(toDay(g))) guards.add(toDay(g));
  return { pins, guards, held: null };
}
