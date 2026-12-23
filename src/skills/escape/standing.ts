import { fromDay, isISODate, shortDate, toDay, yearOf } from "../lib/days";
import { allocate } from "./around";
import { CATEGORIES, planCap, poolsFor, totalOf, type Arsenal, type Category, type CategoryConfig, type Pool, type PoolNote, type Pools, type Preset } from "./leave";
import type { LeaveDay } from "./optimize";

/**
 * What a balance is worth today. "5 left" is a number someone typed on a day;
 * from then on it is that number, plus every 1 January's grant since, less
 * the leave taken since (saved dates that have come and gone). It is worked
 * out from the day it was typed (`asOf`) each time the page opens, so nothing
 * has to be rewritten as days pass, and it is kept per kind, because
 * correcting one balance says nothing about another.
 *
 * Without it, leave already taken came back as soon as its date had passed,
 * and a yearly grant vanished the day after it was made.
 *
 * Pure: today is passed in.
 */
export interface Standing extends Pools {
  /** The arsenal as it stands: `credits` is what is in hand today. What the page shows, and what an edit starts from. */
  now: Arsenal;
  /** Days of each kind taken since its number was typed, for the kinds that have any. */
  taken: Partial<Record<Category, { days: number; since: number }>>;
}

/** The day a kind's number is good for. Older visits never recorded one: today, until dates are saved. */
const typedOn = (config: CategoryConfig, today: number) => (config.asOf && isISODate(config.asOf) ? Math.min(toDay(config.asOf), today) : today);

/** The earliest day a balance is counted from: how far back the calendar has to be known. */
export const countedFrom = (arsenal: Arsenal, today: number) => Math.min(today, ...CATEGORIES.filter((c) => arsenal.leave[c].on).map((c) => typedOn(arsenal.leave[c], today)));

export function standing(arsenal: Arsenal, saved: ReadonlyMap<number, Category>, today: number, to: number, working: (day: number) => boolean, preset: Preset): Standing {
  // every grant since the numbers were typed, each kind from its own day
  const granted: Pool[] = [];
  const notes: PoolNote[] = [];
  const shared: Category[] = [];
  const none = Object.fromEntries(CATEGORIES.map((c) => [c, { ...arsenal.leave[c], on: false }])) as Arsenal["leave"];
  for (const category of CATEGORIES) {
    const config = arsenal.leave[category];
    if (!config.on) continue;
    const since = typedOn(config, today);
    const one = poolsFor({ ...arsenal, leave: { ...none, [category]: config } }, since, to, working, preset, config.asOf ? yearOf(since) + 1 : undefined);
    granted.push(...one.pools);
    notes.push(...one.notes);
    shared.push(...one.shared);
  }

  // leave whose day has passed comes out of the grant it was drawn from; dates from before a number was typed are already in it
  const past: LeaveDay[] = [...saved].filter(([day]) => day < today).map(([day, category]) => ({ day, category }));
  const { placed, used } = allocate(past, granted, shared);
  const begun = new Set<Pool>();
  const left = granted.map((p) => {
    const spent = used.get(p) ?? 0;
    const now: Pool & { total: number } = { ...p, first: Math.max(p.first, today), total: totalOf(p) - spent, count: Math.max(0, p.count - spent) };
    if (p.first <= today) begun.add(now);
    return now;
  });
  const live = left.filter((p) => p.first <= p.last);
  for (const p of left) {
    if (p.first <= p.last || p.total <= 0 || p.category === "birthday" || live.some((l) => l.category === p.category)) continue;
    notes.push({ category: p.category, text: `${p.total} expired on ${shortDate(p.last, yearOf(p.last) !== yearOf(today))}` });
  }

  const taken: Standing["taken"] = {};
  for (const { category } of placed) {
    const source = shared.includes(category) ? "vacation" : category;
    taken[source] = { days: (taken[source]?.days ?? 0) + 1, since: typedOn(arsenal.leave[source], today) };
  }

  const leave = { ...arsenal.leave };
  for (const category of CATEGORIES) {
    const config = arsenal.leave[category];
    if (!config.on || config.shared) continue;
    if (category === "birthday") {
      const since = typedOn(config, today);
      const year = yearOf(today);
      const gone = past.some((l) => l.category === "birthday" && l.day >= since && yearOf(l.day) === year);
      leave.birthday = { ...config, credits: gone ? 0 : yearOf(since) < year ? 1 : config.credits };
      continue;
    }
    // what is in hand today: a grant still to come isn't
    const credits = live.filter((p) => p.category === category && begun.has(p)).reduce((n, p) => n + p.total, 0);
    leave[category] = { ...config, credits, reserved: Math.min(config.reserved, credits), expires: config.expires && toDay(config.expires) < today ? "" : config.expires };
    // what a suggestion may place is read off the same number, the credits that lapse soonest first
    let room = planCap(category, leave[category], preset);
    for (const p of live.filter((x) => x.category === category && begun.has(x)).sort((a, b) => a.last - b.last)) {
      p.count = Math.min(p.total, room);
      room -= p.count;
    }
  }
  const pools = [...live];
  // a search always has vacation leave to stand on, even none of it
  if (arsenal.leave.vacation.on && !pools.some((p) => p.primary)) pools.push({ category: "vacation", count: 0, total: 0, first: today, last: to, primary: true });
  return { pools, notes, shared, now: { ...arsenal, leave }, taken };
}

/** The day to write beside a number nobody typed today. On 1 January that is the day before, so that day's grant still counts. */
const assumed = (today: number) => fromDay(fromDay(today).endsWith("-01-01") ? today - 1 : today);

/**
 * The arsenal to store after an edit in the Leave panel, which shows balances
 * as they stand (`shown`). Changing a kind's number, its expiry or its yearly
 * grant is said about the number on the screen, so that is the number kept,
 * from today. A kind nobody touched keeps what was stored and the day it was
 * typed, so correcting one never refunds another's leave.
 */
export function retyped(stored: Arsenal, shown: Arsenal, next: Arsenal, today: number): Arsenal {
  const leave = { ...next.leave };
  for (const c of CATEGORIES) {
    const was = stored.leave[c];
    const saw = shown.leave[c];
    const is = next.leave[c];
    if (is.credits !== saw.credits || is.renews !== saw.renews || is.expires !== saw.expires || (is.on && !was.on)) leave[c] = { ...is, asOf: fromDay(today) };
    else leave[c] = { ...is, credits: was.credits, reserved: is.reserved === saw.reserved ? was.reserved : is.reserved, expires: was.expires, asOf: was.asOf ?? assumed(today) };
  }
  return { ...next, leave };
}

/** The same balances, every one with a day: from here on, dates saved against them can be counted as taken. */
export function dated(arsenal: Arsenal, today: number): Arsenal {
  if (CATEGORIES.every((c) => arsenal.leave[c].asOf)) return arsenal;
  return { ...arsenal, leave: Object.fromEntries(CATEGORIES.map((c) => [c, arsenal.leave[c].asOf ? arsenal.leave[c] : { ...arsenal.leave[c], asOf: assumed(today) }])) as Arsenal["leave"] };
}

/** One kind's credits as saved dates leave them: what is in hand, and each grant still to come. */
export interface Left {
  category: Category;
  /** In hand today: all of it, and what saved dates haven't used. */
  hand: { total: number; left: number };
  later: { year: number; total: number; left: number }[];
}

export function leftOf(category: Category, pools: readonly Pool[], used: ReadonlyMap<Pool, number>, today: number): Left {
  const out: Left = { category, hand: { total: 0, left: 0 }, later: [] };
  for (const p of pools) {
    if (p.category !== category) continue;
    const at = { total: totalOf(p), left: totalOf(p) - (used.get(p) ?? 0) };
    // birthday leave is one a year: which year's it is says less than how many
    if (p.first <= today || category === "birthday") {
      out.hand.total += at.total;
      out.hand.left += at.left;
    } else out.later.push({ year: p.year ?? yearOf(p.first), ...at });
  }
  return out;
}

/** "4 of 5", "4 of 5, then 13 of 15 from January 2027". */
export function leftWords({ hand, later }: Left): string {
  const parts = later.map((g) => `${g.left} of ${g.total} from January ${g.year}`);
  if (hand.total > 0 || later.length === 0) parts.unshift(`${hand.left} of ${hand.total}`);
  return parts.join(", then ");
}
