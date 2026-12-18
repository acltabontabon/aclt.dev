import { fromDay, isISODate, toDay } from "../lib/days";
import { CATEGORIES, type Category } from "./leave";
import type { LeaveDay } from "./optimize";

/**
 * What the visitor did to the calendar, as data with an undo history. Pure.
 *
 *   pins    dates fixed by hand, with their kind of leave
 *   capped  the pins that were the plan's own before they were fixed (an
 *           optimizer date fixed where it stands, or an accepted
 *           suggestion): they count against what the preset lets the plan
 *           place, so fixing a date never unlocks credits kept back. A date
 *           the visitor picks by hand may use any credit, kept-back ones
 *           included, as before.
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
  /** Pins that count against the preset's cap (always a subset of `pins`). */
  capped: ReadonlySet<number>;
  guards: ReadonlySet<number>;
  held: readonly number[] | null;
}

export const NO_EDITS: Edits = { pins: new Map(), capped: new Set(), guards: new Set(), held: null };

export type Edit =
  /** Fix these dates with these kinds: a new choice, a change of kind, or locking the optimizer's own (`capped`). */
  | { type: "assign"; leave: readonly LeaveDay[]; auto: readonly number[]; capped?: boolean | readonly number[] }
  /**
   * A suggestion accepted, as one step: `take` becomes fixed (capped, with
   * exactly these kinds), `release` stops being leave and is kept free, so
   * it doesn't come back on a reload or "optimize the rest" unless allowed
   * again. Every other date stays where it is.
   */
  | { type: "accept"; take: readonly LeaveDay[]; release: readonly number[]; auto: readonly number[] }
  /** Take leave off these dates and keep it off. */
  | { type: "remove"; days: readonly number[]; auto: readonly number[] }
  /** Move saved leave: `release` leaves the plan, `take` joins it with these kinds, as one step. Nothing is kept free. */
  | { type: "move"; take: readonly LeaveDay[]; release: readonly number[] }
  /** Take these dates out of the plan and nothing else: they are ordinary working days again, free to be suggested. */
  | { type: "drop"; days: readonly number[] }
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
      const capped = new Set(e.capped);
      const guards = new Set(e.guards);
      const cap = (day: number) => (Array.isArray(edit.capped) ? edit.capped.includes(day) : edit.capped === true);
      for (const l of edit.leave) {
        // a capped pin whose kind is only being confirmed stays capped; a kind chosen by hand is a hand choice
        const keep = capped.has(l.day) && pins.get(l.day) === l.category;
        pins.set(l.day, l.category);
        if (cap(l.day) || keep) capped.add(l.day);
        else capped.delete(l.day);
        guards.delete(l.day);
      }
      return { pins, capped, guards, held: without(edit.auto, edit.leave.map((l) => l.day)) };
    }
    case "accept": {
      const pins = new Map(e.pins);
      const capped = new Set(e.capped);
      const guards = new Set(e.guards);
      for (const d of edit.release) {
        pins.delete(d);
        capped.delete(d);
        guards.add(d);
      }
      for (const l of edit.take) {
        pins.set(l.day, l.category);
        capped.add(l.day);
        guards.delete(l.day);
      }
      return { pins, capped, guards, held: without(edit.auto, [...edit.release, ...edit.take.map((l) => l.day)]) };
    }
    case "remove": {
      const pins = new Map(e.pins);
      const capped = new Set(e.capped);
      const guards = new Set(e.guards);
      for (const d of edit.days) {
        pins.delete(d);
        capped.delete(d);
        guards.add(d);
      }
      return { pins, capped, guards, held: without(edit.auto, edit.days) };
    }
    case "move": {
      const pins = new Map(e.pins);
      const capped = new Set(e.capped);
      const guards = new Set(e.guards);
      for (const d of edit.release) {
        pins.delete(d);
        capped.delete(d);
      }
      for (const l of edit.take) {
        pins.set(l.day, l.category);
        capped.add(l.day);
        guards.delete(l.day);
      }
      return { ...e, pins, capped, guards };
    }
    case "drop": {
      const pins = new Map(e.pins);
      const capped = new Set(e.capped);
      for (const d of edit.days) {
        pins.delete(d);
        capped.delete(d);
      }
      return { ...e, pins, capped };
    }
    case "unlock": {
      const pins = new Map(e.pins);
      const capped = new Set(e.capped);
      const held = new Set(edit.auto);
      for (const d of edit.days) {
        if (!pins.has(d)) continue;
        pins.delete(d);
        capped.delete(d);
        held.add(d);
      }
      return { pins, capped, guards: e.guards, held: [...held].sort((a, b) => a - b) };
    }
    case "allow": {
      const guards = new Set(e.guards);
      for (const d of edit.days) guards.delete(d);
      return { pins: e.pins, capped: e.capped, guards, held: [...edit.auto] };
    }
    case "adopt":
      return { pins: e.pins, capped: e.capped, guards: e.guards, held: without(edit.days, [...e.pins.keys()]) };
    case "optimize":
      return { ...e, held: null };
    case "reset":
      return NO_EDITS;
  }
}

export const sameEdits = (a: Edits, b: Edits) =>
  a.pins.size === b.pins.size &&
  [...a.pins].every(([d, c]) => b.pins.get(d) === c) &&
  a.capped.size === b.capped.size &&
  [...a.capped].every((d) => b.capped.has(d)) &&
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
  /** [date, kind] for a date picked by hand, [date, kind, "c"] for a capped one. */
  pins: ([string, Category] | [string, Category, "c"])[];
  guards: string[];
}

export const toStored = (e: Edits): StoredEdits => ({
  pins: [...e.pins].sort((a, b) => a[0] - b[0]).map(([d, c]) => (e.capped.has(d) ? [fromDay(d), c, "c"] : [fromDay(d), c])),
  guards: [...e.guards].sort((a, b) => a - b).map(fromDay),
});

/** Whatever was stored, as valid edits: unknown kinds and malformed dates are dropped, never guessed. */
export function fromStored(raw: unknown): Edits {
  if (typeof raw !== "object" || raw === null) return NO_EDITS;
  const r = raw as Record<string, unknown>;
  const pins = new Map<number, Category>();
  const capped = new Set<number>();
  if (Array.isArray(r.pins))
    for (const item of r.pins.slice(0, 400)) {
      if (!Array.isArray(item) || typeof item[0] !== "string" || !isISODate(item[0]) || !CATEGORIES.includes(item[1] as Category)) continue;
      pins.set(toDay(item[0]), item[1] as Category);
      if (item[2] === "c") capped.add(toDay(item[0]));
    }
  const guards = new Set<number>();
  if (Array.isArray(r.guards)) for (const g of r.guards.slice(0, 400)) if (typeof g === "string" && isISODate(g) && !pins.has(toDay(g))) guards.add(toDay(g));
  return { pins, capped, guards, held: null };
}
