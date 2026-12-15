import { dayOf, daysInMonth, fromDay, toDay, yearOf, type ISODate } from "../lib/days";
import type { Holiday } from "./data";

/**
 * Local days off: the special non-working days a statute or a proclamation
 * declares for one city, municipality or province, on top of the national
 * calendar (ph.json). The data is local.json, read only when a visitor names
 * a workplace (it is its own chunk); how to add to it is LOCAL.md.
 *
 * What counts, and what never does:
 *   - an entry counts only where its text declares a special non-working day
 *     (or holiday) for a territory, and only in that territory as written. A
 *     province's day is not a highly urbanized city's day unless the text
 *     names the city;
 *   - a recurring entry (`annual`) is a statute that fixes the date every
 *     year, from when it took effect until it was repealed or amended;
 *   - a dated entry (`date`) is one proclamation for one year. It is never
 *     repeated: next year waits for next year's proclamation;
 *   - a proclamation that restates or moves a recurring day for one year
 *     `supersedes` it, and that year only the proclamation's date counts;
 *   - special working days, government-only work suspensions and class
 *     suspensions are recorded so they can be explained, never counted: a
 *     private employee still works;
 *   - festivals, foundation days and celebrations without a non-working
 *     declaration aren't entries at all (`rejected` says why, for the record).
 */

export type LocalKind = "special-non-working" | "special-working" | "government-only" | "class-suspension";

export interface Workplace {
  id: string;
  /** How it's said: "Makati", "Cebu City". */
  name: string;
  /** PSGC, when the place is one /sos knows, so its remembered place can be offered. */
  psgc?: string;
  /** "Metro Manila", "Cebu": for the selector's second line. */
  area: string;
  /** Other ways people type it. */
  aliases?: string[];
  /** Anything a visitor working there should know (a province's days that don't apply here…). */
  note?: string;
}

export type LocalRule = { annual: string } | { date: ISODate };

export interface LocalEntry {
  id: string;
  name: string;
  /** Workplace ids it applies to. */
  places: string[];
  /** The territory, verbatim from the text. */
  scope: string;
  kind: LocalKind;
  rule: LocalRule;
  /** "Republic Act No. 1234", "Proclamation No. 1320, s. 2026". */
  authority: string;
  signed: ISODate;
  url: string;
  /** In effect from (inclusive); a statute's effectivity. */
  from?: ISODate;
  /** In effect until (inclusive), when repealed or amended. */
  to?: ISODate;
  /** When someone last read it at the source. */
  verified: ISODate;
  /** The operative sentence, short, verbatim. */
  quote?: string;
  /** The recurring entry this proclamation restates or moves, for its own year. */
  supersedes?: string;
  note?: string;
}

export interface LocalData {
  dataset: string;
  version: ISODate;
  notes: string;
  places: Workplace[];
  holidays: LocalEntry[];
  rejected?: { places: string[]; occasion: string; reason: string; url?: string }[];
}

export interface LocalDay {
  entry: LocalEntry;
  day: number;
}

const MMDD = /^(\d\d)-(\d\d)$/;

/** The dates an entry falls on between `from` and `to`, inclusive, before supersession. */
export function datesOf(entry: LocalEntry, from: number, to: number): number[] {
  const start = Math.max(from, entry.from ? toDay(entry.from) : -Infinity);
  const end = Math.min(to, entry.to ? toDay(entry.to) : Infinity);
  if (start > end) return [];
  if ("date" in entry.rule) {
    const day = toDay(entry.rule.date);
    return day >= start && day <= end ? [day] : [];
  }
  const m = MMDD.exec(entry.rule.annual);
  if (!m) return [];
  const month = Number(m[1]);
  const date = Number(m[2]);
  const out: number[] = [];
  for (let year = yearOf(start); year <= yearOf(end); year++) {
    // a 29 February in a statute would only ever fall in leap years; none does yet
    if (date > daysInMonth(year, month)) continue;
    const day = dayOf(year, month, date);
    if (day >= start && day <= end) out.push(day);
  }
  return out;
}

/**
 * Every local day for one workplace between `from` and `to`: what counts
 * (as holidays the calendar can read) and what is recorded but never
 * counted. Supersession is per year. `excluded` are entry ids the visitor's
 * employer doesn't observe.
 */
export function localFor(
  data: LocalData,
  place: string,
  from: number,
  to: number,
  excluded: ReadonlySet<string> = new Set(),
): { holidays: Holiday[]; days: LocalDay[]; notCounted: LocalDay[]; excluded: LocalDay[] } {
  const workplace = data.places.find((p) => p.id === place);
  if (!workplace) return { holidays: [], days: [], notCounted: [], excluded: [] };
  const entries = data.holidays.filter((e) => e.places.includes(place));
  // a proclamation for year Y that supersedes a recurring entry takes that year's place
  const replaced = new Set<string>();
  for (const e of entries) {
    if (!e.supersedes || !("date" in e.rule)) continue;
    replaced.add(`${e.supersedes}@${e.rule.date.slice(0, 4)}`);
  }
  const all: LocalDay[] = [];
  for (const entry of entries) {
    for (const day of datesOf(entry, from, to)) {
      if ("annual" in entry.rule && replaced.has(`${entry.id}@${yearOf(day)}`)) continue;
      all.push({ entry, day });
    }
  }
  all.sort((a, b) => a.day - b.day || a.entry.id.localeCompare(b.entry.id));
  // a special working day is a working day: recorded, said, never a day off
  const counts = (d: LocalDay) => d.entry.kind === "special-non-working";
  const skipped = all.filter((d) => counts(d) && (excluded.has(d.entry.id) || (d.entry.supersedes !== undefined && excluded.has(d.entry.supersedes))));
  const days = all.filter((d) => counts(d) && !skipped.includes(d));
  return {
    days,
    excluded: skipped,
    notCounted: all.filter((d) => !counts(d)),
    holidays: days.map(({ entry, day }) => ({
      date: fromDay(day),
      name: entry.name,
      type: "special-non-working",
      status: "confirmed",
      source: entry.authority,
      url: entry.url,
      note: entry.note,
      local: workplace.name,
      localId: entry.supersedes ?? entry.id,
    })),
  };
}

const fold = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\b(city of|city|municipality of|the)\b/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** Workplaces matching what was typed: every word must start a word of a name or alias. */
export function searchWorkplaces(places: readonly Workplace[], query: string): Workplace[] {
  const words = fold(query).split(" ").filter(Boolean);
  if (words.length === 0) return [...places];
  return places.filter((p) => {
    const names = [p.name, p.area, ...(p.aliases ?? [])].map(fold).join(" ").split(" ");
    return words.every((w) => names.some((n) => n.startsWith(w)));
  });
}

/** A place /sos remembers, as a workplace we cover, if it is one: matched by code, then by name. */
export function workplaceFrom(places: readonly Workplace[], codes: readonly string[], names: readonly string[]): Workplace | undefined {
  for (const code of codes) {
    const hit = places.find((p) => p.psgc === code);
    if (hit) return hit;
  }
  const folded = names.map(fold);
  return places.find((p) => folded.includes(fold(p.name)) || (p.aliases ?? []).some((a) => folded.includes(fold(a))));
}

/** Problems with the data, for its test: every entry has to be traceable and well-formed. */
export function validateLocal(data: LocalData): string[] {
  const problems: string[] = [];
  const ids = new Set<string>();
  const placeIds = new Set(data.places.map((p) => p.id));
  if (placeIds.size !== data.places.length) problems.push("duplicate workplace ids");
  const iso = (v: unknown) => typeof v === "string" && /^\d{4}-\d\d-\d\d$/.test(v) && fromDay(toDay(v as ISODate)) === v;
  for (const e of data.holidays) {
    const at = `holiday ${e.id}`;
    if (ids.has(e.id)) problems.push(`${at}: duplicate id`);
    ids.add(e.id);
    if (!e.name) problems.push(`${at}: no name`);
    if (e.places.length === 0 || e.places.some((p) => !placeIds.has(p))) problems.push(`${at}: unknown place`);
    if (!["special-non-working", "special-working", "government-only", "class-suspension"].includes(e.kind)) problems.push(`${at}: kind`);
    if ("date" in e.rule ? !iso(e.rule.date) : !MMDD.test(e.rule.annual) || Number(e.rule.annual.slice(0, 2)) > 12) problems.push(`${at}: rule`);
    if (!/^https:\/\//.test(e.url)) problems.push(`${at}: source must be an https URL`);
    if (!e.authority) problems.push(`${at}: no authority`);
    if (!iso(e.signed) || !iso(e.verified)) problems.push(`${at}: dates`);
    if (e.from && !iso(e.from)) problems.push(`${at}: from`);
    if (e.to && !iso(e.to)) problems.push(`${at}: to`);
    if (e.supersedes && !("date" in e.rule)) problems.push(`${at}: only a dated proclamation can supersede`);
    if ("date" in e.rule && /statute|republic act/i.test(e.authority) && !e.supersedes) problems.push(`${at}: a statute's day recurs; use annual`);
  }
  for (const e of data.holidays) {
    if (e.supersedes && !data.holidays.some((x) => x.id === e.supersedes && "annual" in x.rule)) problems.push(`holiday ${e.id}: supersedes an unknown recurring entry`);
  }
  return problems;
}
