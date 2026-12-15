import { dayOf, daysInMonth, fromDay, isISODate, isLeapYear, toDay, weekday, yearOf, type ISODate } from "../lib/days";

/**
 * The leave arsenal: which kinds of leave someone has, how many whole days of
 * each, and when each may be used. Pure data and pure functions; nothing here
 * plans anything (that is optimize.ts).
 *
 * None of these is assumed to exist: only vacation leave is on for a new
 * visitor, and every other kind is the employer's business, entered by hand.
 * A kind is either *planned* (it can be filed in advance, so the optimizer may
 * place it) or *conditional* (sick and emergency leave: used when something
 * happens, so it is only ever explored as a hypothetical, never scheduled).
 *
 * Credits are whole days. Half days aren't supported; a fraction is never
 * rounded quietly (`wholeCredits` says what it did).
 */

export type Category = "vacation" | "birthday" | "wellness" | "compensatory" | "other" | "sick" | "emergency";

export const CATEGORIES: readonly Category[] = ["vacation", "birthday", "wellness", "compensatory", "other", "sick", "emergency"];

export interface CategoryInfo {
  name: string;
  /** In a sentence: "2 vacation", "1 birthday". */
  short: string;
  /** The ledger's dry description. */
  line: string;
  /** Conditional by nature. */
  conditional: boolean;
  /** Whether the visitor may say it is conditional (or planned) at their employer. */
  switchable: boolean;
  /** One glyph for the ledger and the calendar key: block elements and box drawing, which Geist Mono has. */
  glyph: string;
}

export const CATEGORY: Record<Category, CategoryInfo> = {
  vacation: { name: "Vacation leave", short: "vacation", line: "Legally sanctioned disappearance.", conditional: false, switchable: false, glyph: "█" },
  birthday: { name: "Birthday leave", short: "birthday", line: "Annual system anniversary.", conditional: false, switchable: false, glyph: "▚" },
  wellness: { name: "Wellness leave", short: "wellness", line: "Preventive maintenance.", conditional: false, switchable: true, glyph: "▞" },
  compensatory: { name: "Compensatory leave", short: "comp", line: "Previously stolen weekends.", conditional: false, switchable: true, glyph: "▙" },
  other: { name: "Other leave", short: "other", line: "Contractual anomalies.", conditional: false, switchable: true, glyph: "▛" },
  sick: { name: "Sick leave", short: "sick", line: "Biological contingencies.", conditional: true, switchable: false, glyph: "┊" },
  emergency: { name: "Emergency leave", short: "emergency", line: "Unscheduled plot development.", conditional: true, switchable: false, glyph: "╎" },
};

/**
 * When several kinds of planned leave could cover the same day, the more
 * constrained ones are used first and vacation leave last: it is usually the
 * most flexible, and the one people most want left over.
 */
export const PRIORITY: readonly Category[] = ["compensatory", "birthday", "wellness", "other", "vacation"];

export const MAX_CREDITS = 60;

export interface CategoryConfig {
  on: boolean;
  /** Whole days available now. Birthday leave: 1 if this year's is still unused. */
  credits: number;
  /** Kept back for later: never planned. */
  reserved: number;
  /** Can't be used after this date. */
  expires: ISODate | "";
  /** More credits granted every 1 January that falls inside the plan. */
  renews: number;
  /** For the switchable kinds: only usable when something happens. */
  conditional: boolean;
  /** Sick and emergency leave: comes out of vacation leave's balance, not its own. */
  shared: boolean;
}

export type BirthdayPolicy = "day" | "week" | "month" | "year";
export type BirthdayFallback = "none" | "next" | "previous";

export interface BirthdayConfig {
  month: number;
  day: number;
  policy: BirthdayPolicy;
  /** For "day": what the employer allows when the birthday isn't a working day. */
  fallback: BirthdayFallback;
  /** For 29 February in other years. */
  leap: "feb28" | "mar1";
}

export interface Arsenal {
  leave: Record<Category, CategoryConfig>;
  birthday: BirthdayConfig | null;
}

export const BIRTHDAY_POLICIES: { id: BirthdayPolicy; label: string }[] = [
  { id: "day", label: "on the day itself" },
  { id: "week", label: "in the week of it" },
  { id: "month", label: "in the month of it" },
  { id: "year", label: "any day that year" },
];

export const BIRTHDAY_FALLBACKS: { id: BirthdayFallback; label: string }[] = [
  { id: "none", label: "it's simply lost" },
  { id: "next", label: "the next working day" },
  { id: "previous", label: "the working day before" },
];

const off = (): CategoryConfig => ({ on: false, credits: 0, reserved: 0, expires: "", renews: 0, conditional: false, shared: false });

export function defaultArsenal(vacation = 5): Arsenal {
  const leave = Object.fromEntries(CATEGORIES.map((c) => [c, off()])) as Record<Category, CategoryConfig>;
  leave.vacation = { ...off(), on: true, credits: vacation };
  return { leave, birthday: null };
}

/** What a kind of leave is at this employer: planned or conditional. */
export function isConditional(category: Category, config: CategoryConfig): boolean {
  const info = CATEGORY[category];
  return info.switchable ? config.conditional : info.conditional;
}

/**
 * A typed number of days as whole credits, and what was done to it. Never
 * rounds quietly: a fraction is floored and said so.
 */
export function wholeCredits(text: string, max = MAX_CREDITS): { value: number; note?: string } {
  const trimmed = text.trim().replace(",", ".");
  if (trimmed === "") return { value: 0 };
  const n = Number(trimmed);
  if (!Number.isFinite(n)) return { value: 0, note: `"${text.slice(0, 12)}" isn't a number of days.` };
  if (n < 0) return { value: 0, note: "Negative leave isn't a thing. Yet." };
  if (n > max) return { value: max, note: `${max} is the most I plan with.` };
  if (!Number.isInteger(n)) {
    const value = Math.floor(n);
    return { value, note: `Half days aren't supported: I plan with ${value} whole day${value === 1 ? "" : "s"}, and the rest stays unplanned.` };
  }
  return { value: n };
}

const int = (value: unknown, min: number, max: number, fallback: number) =>
  typeof value === "number" && Number.isInteger(value) && value >= min && value <= max ? value : fallback;

function cleanCategory(category: Category, raw: unknown, fallback: CategoryConfig): CategoryConfig {
  if (typeof raw !== "object" || raw === null) return fallback;
  const r = raw as Record<string, unknown>;
  const credits = int(r.credits, 0, category === "birthday" ? 1 : MAX_CREDITS, fallback.credits);
  return {
    on: category === "vacation" ? true : r.on === true,
    credits,
    reserved: Math.min(int(r.reserved, 0, MAX_CREDITS, 0), credits),
    expires: typeof r.expires === "string" && isISODate(r.expires) ? r.expires : "",
    renews: category === "birthday" ? 0 : int(r.renews, 0, MAX_CREDITS, 0),
    conditional: CATEGORY[category].switchable ? r.conditional === true : CATEGORY[category].conditional,
    shared: (category === "sick" || category === "emergency") && r.shared === true,
  };
}

export function cleanBirthday(raw: unknown): BirthdayConfig | null {
  if (typeof raw !== "object" || raw === null) return null;
  const r = raw as Record<string, unknown>;
  const month = int(r.month, 1, 12, 0);
  if (!month) return null;
  // the day is checked against a leap year, so 29 February is allowed
  const day = int(r.day, 1, daysInMonth(2028, month), 0);
  if (!day) return null;
  const policy = BIRTHDAY_POLICIES.some((p) => p.id === r.policy) ? (r.policy as BirthdayPolicy) : "day";
  const fallback = BIRTHDAY_FALLBACKS.some((p) => p.id === r.fallback) ? (r.fallback as BirthdayFallback) : "none";
  return { month, day, policy, fallback, leap: r.leap === "mar1" ? "mar1" : "feb28" };
}

/** Whatever was stored, as a valid arsenal; `budget` is what older visits stored. */
export function cleanArsenal(raw: unknown, budget?: unknown): Arsenal {
  const base = defaultArsenal(int(budget, 0, MAX_CREDITS, 5));
  if (typeof raw !== "object" || raw === null) return base;
  const r = raw as Record<string, unknown>;
  const leaveRaw = (typeof r.leave === "object" && r.leave !== null ? r.leave : {}) as Record<string, unknown>;
  const leave = Object.fromEntries(CATEGORIES.map((c) => [c, cleanCategory(c, leaveRaw[c], base.leave[c])])) as Record<Category, CategoryConfig>;
  return { leave, birthday: cleanBirthday(r.birthday) };
}

/** A birthday's date in a given year: 29 February moves to the 28th or 1 March in other years. */
export function birthdayIn(b: Pick<BirthdayConfig, "month" | "day" | "leap">, year: number): number {
  if (b.month === 2 && b.day === 29 && !isLeapYear(year)) return b.leap === "mar1" ? dayOf(year, 3, 1) : dayOf(year, 2, 28);
  return dayOf(year, b.month, Math.min(b.day, daysInMonth(year, b.month)));
}

export type BirthdayWindow = { first: number; last: number; moved?: number } | { first?: undefined; reason: string };

/**
 * The days a year's birthday leave may be used on, under the employer's
 * policy. `working` says whether a day is a scheduled working day; the
 * fallback is only ever applied when the policy says there is one.
 */
export function birthdayWindow(b: BirthdayConfig, year: number, working: (day: number) => boolean): BirthdayWindow {
  const day = birthdayIn(b, year);
  switch (b.policy) {
    case "week": {
      const monday = day - ((weekday(day) + 6) % 7);
      return { first: monday, last: monday + 6 };
    }
    case "month":
      return { first: dayOf(year, monthOfDay(day), 1), last: dayOf(year, monthOfDay(day), daysInMonth(year, monthOfDay(day))) };
    case "year":
      return { first: dayOf(year, 1, 1), last: dayOf(year, 12, 31) };
    default: {
      if (working(day)) return { first: day, last: day };
      if (b.fallback === "none") return { reason: "falls on a day off, and your policy doesn't move it" };
      const step = b.fallback === "next" ? 1 : -1;
      for (let k = 1; k <= 14; k++) {
        const moved = day + step * k;
        if (working(moved)) return { first: moved, last: moved, moved: day };
      }
      return { reason: "has no working day near it" };
    }
  }
}

const monthOfDay = (day: number) => Number(fromDay(day).slice(5, 7));

/**
 * A pool is a number of credits of one kind with the days they may be used
 * on. Each kind becomes one or more pools: what is available now, what each
 * 1 January inside the plan adds, and for birthday leave one per year.
 */
export interface Pool {
  category: Category;
  count: number;
  first: number;
  last: number;
  conditional: boolean;
  /** For credits granted later, or a year's birthday leave. */
  year?: number;
  /** Vacation leave available now: the one the credit ruler moves. */
  primary?: boolean;
}

export interface PoolNote {
  category: Category;
  text: string;
}

export interface Pools {
  pools: Pool[];
  notes: PoolNote[];
  /** Conditional kinds that draw on vacation leave's balance. */
  shared: Category[];
}

/**
 * Every pool the arsenal gives inside [from, to]. Windows are clipped to the
 * plan, so a pool whose days are all outside it simply isn't there (and a
 * note says why, when it isn't obvious).
 */
export function poolsFor(arsenal: Arsenal, from: number, to: number, working: (day: number) => boolean): Pools {
  const pools: Pool[] = [];
  const notes: PoolNote[] = [];
  const shared: Category[] = [];
  const clip = (first: number, last: number) => ({ first: Math.max(first, from), last: Math.min(last, to) });
  for (const category of CATEGORIES) {
    const config = arsenal.leave[category];
    if (!config.on) continue;
    const conditional = isConditional(category, config);
    if (category === "birthday") {
      const b = arsenal.birthday;
      if (!b || !b.month || !b.day) {
        notes.push({ category, text: "needs your birthday first (rules)" });
        continue;
      }
      for (let year = yearOf(from); year <= yearOf(to); year++) {
        const count = year === yearOf(from) ? Math.min(config.credits, 1) : 1;
        if (count === 0) continue;
        const window = birthdayWindow(b, year, working);
        if (window.first === undefined) {
          notes.push({ category, text: `${year}'s ${window.reason}` });
          continue;
        }
        const { first, last } = clip(window.first, window.last);
        if (first > last) continue;
        pools.push({ category, count, first, last, conditional: false, year });
      }
      continue;
    }
    if ((category === "sick" || category === "emergency") && config.shared) {
      shared.push(category);
      continue;
    }
    const now = Math.max(0, config.credits - config.reserved);
    const expiry = config.expires ? toDay(config.expires) : Infinity;
    if (now > 0) {
      const { first, last } = clip(from, Math.min(to, expiry));
      if (first <= last) pools.push({ category, count: now, first, last, conditional, primary: category === "vacation" || undefined });
      else notes.push({ category, text: "expires before the plan starts" });
    }
    if (config.renews > 0) {
      for (let year = yearOf(from) + 1; year <= yearOf(to); year++) {
        const { first, last } = clip(dayOf(year, 1, 1), to);
        if (first <= last) pools.push({ category, count: config.renews, first, last, conditional, year });
      }
    }
  }
  if (!pools.some((p) => p.primary) && arsenal.leave.vacation.on) {
    // the ruler still needs somewhere to put vacation leave
    const expiry = arsenal.leave.vacation.expires ? toDay(arsenal.leave.vacation.expires) : Infinity;
    const { first, last } = clip(from, Math.min(to, expiry));
    if (first <= last) pools.push({ category: "vacation", count: 0, first, last, conditional: false, primary: true });
  }
  return { pools, notes, shared };
}

export type Mode = "model" | "quiet" | "boss";

export interface ModeInfo {
  id: Mode;
  name: string;
  /** What it plans with, plainly. */
  plain: string;
}

export const MODES: ModeInfo[] = [
  { id: "model", name: "Model Employee", plain: "vacation leave, weekends and holidays" },
  { id: "quiet", name: "Quiet Quitting", plain: "every kind of leave that can be filed in advance" },
  { id: "boss", name: "HR's Final Boss", plain: "everything, plus sick and emergency leave as what-ifs" },
];

/** The planned pools a mode may spend: Model Employee only vacation leave. */
export function plannedPools(pools: readonly Pool[], mode: Mode): Pool[] {
  return pools.filter((p) => !p.conditional && (mode !== "model" || p.category === "vacation"));
}

/** The pools a mode may only explore as what-ifs. */
export function conditionalPools(pools: readonly Pool[], mode: Mode): Pool[] {
  return mode === "boss" ? pools.filter((p) => p.conditional) : [];
}
