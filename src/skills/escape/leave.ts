import { dayOf, daysInMonth, fromDay, isISODate, isLeapYear, toDay, weekday, yearOf, type ISODate } from "../lib/days";

/**
 * The leave arsenal: which kinds of leave someone has, how many whole days of
 * each, and when each may be used. Pure data and pure functions; nothing here
 * plans anything (that is optimize.ts).
 *
 * None of these is assumed to exist: only vacation leave is on for a new
 * visitor, and every other kind is the employer's business, entered by hand.
 * Every kind can take part in a plan: how many of its credits the optimizer
 * may place is the kind's *plan cap* (credits less what is kept back), and a
 * *preset* decides the caps for sick and emergency leave unless the visitor
 * sets them by hand (`Custom`). Credits kept back are never placed
 * automatically, but a date the visitor picks by hand may still use them.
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
  /** Kept back by default: the presets decide how much of it is planned. */
  protective: boolean;
  /** One glyph for the ledger and the calendar key: block elements and box drawing, which Geist Mono has. */
  glyph: string;
}

export const CATEGORY: Record<Category, CategoryInfo> = {
  vacation: { name: "Vacation leave", short: "vacation", line: "Legally sanctioned disappearance.", protective: false, glyph: "█" },
  birthday: { name: "Birthday leave", short: "birthday", line: "Annual system anniversary.", protective: false, glyph: "▚" },
  wellness: { name: "Wellness leave", short: "wellness", line: "Preventive maintenance.", protective: false, glyph: "▞" },
  compensatory: { name: "Compensatory leave", short: "comp", line: "Previously stolen weekends.", protective: false, glyph: "▙" },
  other: { name: "Other leave", short: "other", line: "Contractual anomalies.", protective: false, glyph: "▛" },
  sick: { name: "Sick leave", short: "sick", line: "Biological contingencies.", protective: true, glyph: "┊" },
  emergency: { name: "Emergency leave", short: "emergency", line: "Unscheduled plot development.", protective: true, glyph: "╎" },
};

/**
 * When several kinds of planned leave could cover the same day, the more
 * constrained ones are used first and vacation leave last: it is usually the
 * most flexible, and the one people most want left over.
 */
export const PRIORITY: readonly Category[] = ["compensatory", "birthday", "wellness", "other", "vacation", "sick", "emergency"];

export const MAX_CREDITS = 60;

export interface CategoryConfig {
  on: boolean;
  /** Whole days available on `asOf`. Birthday leave: 1 if that year's is still unused. */
  credits: number;
  /** The day `credits` was typed. Leave taken and grants made since then are worked out from it (standing.ts). */
  asOf?: ISODate;
  /** Kept back: never placed automatically (a date picked by hand may still use it). */
  reserved: number;
  /** Can't be used after this date. */
  expires: ISODate | "";
  /** More credits granted every 1 January that falls inside the plan. */
  renews: number;
  /** Sick and emergency leave: comes out of vacation leave's balance, not its own. */
  shared: boolean;
  /**
   * Sick leave only: the employer lets it be used for recovery days, so a
   * suggested day for staying in may use it (within the preset's share).
   * Off unless the visitor says so; it never changes what the optimizer plans.
   */
  recovery?: boolean;
}

export type BirthdayPolicy = "day" | "week" | "month" | "year";

/**
 * A birthday and the employer's window for its leave. Nothing else is asked:
 * when the day itself is a day off (or 29 February in a year without one),
 * the working day on either side may take it, and the plan picks whichever
 * buys more (older visits' "fallback" and "leap" answers are ignored).
 */
export interface BirthdayConfig {
  month: number;
  day: number;
  policy: BirthdayPolicy;
}

export interface Arsenal {
  leave: Record<Category, CategoryConfig>;
  birthday: BirthdayConfig | null;
}

export const BIRTHDAY_POLICIES: { id: BirthdayPolicy; label: string }[] = [
  { id: "day", label: "on the day" },
  { id: "week", label: "that week" },
  { id: "month", label: "that month" },
  { id: "year", label: "any day that year" },
];

const off = (): CategoryConfig => ({ on: false, credits: 0, reserved: 0, expires: "", renews: 0, shared: false });

export function defaultArsenal(vacation = 5): Arsenal {
  const leave = Object.fromEntries(CATEGORIES.map((c) => [c, off()])) as Record<Category, CategoryConfig>;
  leave.vacation = { ...off(), on: true, credits: vacation };
  return { leave, birthday: null };
}

/* ---------------------------------------------------------------- presets */

/**
 * How committed the visitor is to being unavailable: how many sick and
 * emergency credits the optimizer may place. Every other kind is planned up
 * to its credits less what the visitor keeps back, under every preset.
 * Shares are rounded down to whole days: a preset never spends more than it
 * says. `custom` uses the visitor's own numbers for every kind.
 */
export type Preset = "model" | "strategic" | "boss" | "custom";

export interface PresetInfo {
  id: Preset;
  name: string;
  line: string;
  /** Share of each protective kind the optimizer may place. */
  share: Partial<Record<Category, number>>;
}

export const PRESETS: readonly PresetInfo[] = [
  { id: "model", name: "Model Employee", line: "Still operating under the assumption that effort gets rewarded.", share: { sick: 0, emergency: 0 } },
  { id: "strategic", name: "Strategic Absence", line: "A healthy relationship with the out-of-office button.", share: { sick: 0.3, emergency: 0 } },
  { id: "boss", name: "HR's Final Boss", line: "Your calendar has entered its villain arc.", share: { sick: 0.7, emergency: 0.5 } },
  { id: "custom", name: "Custom", line: "Personally negotiating the terms of my disappearance.", share: {} },
];

export const presetInfo = (id: Preset) => PRESETS.find((p) => p.id === id)!;

export const isPreset = (value: unknown): value is Preset => PRESETS.some((p) => p.id === value);

/** The share a preset gives a kind, or undefined when the kind's own numbers decide. */
const shareOf = (preset: Preset, category: Category) => presetInfo(preset).share[category];

/** Whole days of `n` at a share, rounded down. */
const part = (n: number, share: number) => Math.floor(n * share + 1e-9);

/** How many of a kind's current credits the optimizer may place. */
export function planCap(category: Category, config: CategoryConfig, preset: Preset): number {
  if (!config.on || config.shared) return 0;
  const share = shareOf(preset, category);
  if (share !== undefined) return part(config.credits, share);
  return Math.max(0, config.credits - config.reserved);
}

/**
 * Whether a suggestion may ever use a kind. Sick leave is for being unwell:
 * it is only suggested once the visitor says their employer allows planned
 * recovery days on it. Emergency leave is never suggested. Either can still
 * be filed by hand on a date, which is the visitor's own call.
 */
export const suggestible = (category: Category, config: Pick<CategoryConfig, "recovery">) => category !== "emergency" && (category !== "sick" || config.recovery === true);

/**
 * The arsenal as a preset sees it: every protective kind's `reserved` set to
 * what the preset keeps back. What switching to `custom` starts from, so
 * nothing moves when someone begins adjusting by hand.
 */
export function withPreset(arsenal: Arsenal, preset: Preset): Arsenal {
  if (preset === "custom") return arsenal;
  const leave = { ...arsenal.leave };
  for (const category of CATEGORIES) {
    const config = leave[category];
    if (shareOf(preset, category) === undefined || config.shared) continue;
    leave[category] = { ...config, reserved: config.credits - planCap(category, config, preset) };
  }
  return { ...arsenal, leave };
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
  // older visits could mark wellness, compensatory or other leave "only when something happens": that is all of it kept back
  const wasConditional = (category === "wellness" || category === "compensatory" || category === "other") && r.conditional === true;
  return {
    on: category === "vacation" ? true : r.on === true,
    credits,
    ...(typeof r.asOf === "string" && isISODate(r.asOf) ? { asOf: r.asOf } : {}),
    reserved: wasConditional ? credits : Math.min(int(r.reserved, 0, MAX_CREDITS, 0), credits),
    expires: typeof r.expires === "string" && isISODate(r.expires) ? r.expires : "",
    renews: category === "birthday" ? 0 : int(r.renews, 0, MAX_CREDITS, 0),
    shared: (category === "sick" || category === "emergency") && r.shared === true,
    ...(category === "sick" && r.recovery === true ? { recovery: true } : {}),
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
  return { month, day, policy };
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

/** A birthday's date in a given year: 29 February is the 28th in other years (the window reaches 1 March too). */
export function birthdayIn(b: Pick<BirthdayConfig, "month" | "day">, year: number): number {
  return dayOf(year, b.month, Math.min(b.day, daysInMonth(year, b.month)));
}

export type BirthdayWindow = { first: number; last: number; moved?: number } | { first?: undefined; reason: string };

/**
 * The days a year's birthday leave may be used on, under the employer's
 * policy. `working` says whether a day is a scheduled working day. "On the
 * day" when the day is off means the nearest working day before it and the
 * nearest after it, both: the optimizer takes whichever makes the longer
 * break (a Saturday birthday becomes a Friday or a Monday off, whichever
 * joins up with more), so nobody has to guess their employer's fine print.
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
      const leapless = b.month === 2 && b.day === 29 && !isLeapYear(year);
      if (!leapless && working(day)) return { first: day, last: day };
      // everything strictly between these two is a day off, so the window holds exactly two working days
      let before = day - (leapless ? 0 : 1);
      while (!working(before) && day - before <= 14) before--;
      let after = day + 1;
      while (!working(after) && after - day <= 14) after++;
      const near = [before, after].filter((d) => working(d));
      if (near.length === 0) return { reason: "has no working day near it" };
      return { first: near[0], last: near[near.length - 1], moved: day };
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
  /** Credits the optimizer may place. */
  count: number;
  /** Every credit of the grant, kept-back ones included: what dates picked by hand draw on. Defaults to `count`. */
  total?: number;
  first: number;
  last: number;
  /** Legacy: older plans kept sick and emergency leave apart. Nothing reads it. */
  conditional?: boolean;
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
 * note says why, when it isn't obvious). Each pool carries both numbers: how
 * many credits the optimizer may place under the preset (`count`) and how
 * many exist (`total`), which is what a date picked by hand may use.
 *
 * `granted` is the first year whose 1 January is still to come for these
 * balances. A plan that starts on 1 January starts with that day's grant:
 * the balance said now is the year before's.
 */
export function poolsFor(
  arsenal: Arsenal,
  from: number,
  to: number,
  working: (day: number) => boolean,
  preset: Preset = "custom",
  granted: number = from === dayOf(yearOf(from), 1, 1) ? yearOf(from) : yearOf(from) + 1,
): Pools {
  const pools: Pool[] = [];
  const notes: PoolNote[] = [];
  const shared: Category[] = [];
  const clip = (first: number, last: number) => ({ first: Math.max(first, from), last: Math.min(last, to) });
  for (const category of CATEGORIES) {
    const config = arsenal.leave[category];
    if (!config.on) continue;
    if (category === "birthday") {
      const b = arsenal.birthday;
      if (!b || !b.month || !b.day) {
        notes.push({ category, text: "needs your birthday first" });
        continue;
      }
      for (let year = yearOf(from); year <= yearOf(to); year++) {
        const count = year < granted ? Math.min(config.credits, 1) : 1;
        if (count === 0) continue;
        const window = birthdayWindow(b, year, working);
        if (window.first === undefined) {
          notes.push({ category, text: `${year}'s ${window.reason}` });
          continue;
        }
        const { first, last } = clip(window.first, window.last);
        if (first > last) continue;
        pools.push({ category, count, total: count, first, last, year });
      }
      continue;
    }
    if ((category === "sick" || category === "emergency") && config.shared) {
      shared.push(category);
      continue;
    }
    const cap = planCap(category, config, preset);
    const share = shareOf(preset, category);
    const expiry = config.expires ? toDay(config.expires) : Infinity;
    if (config.credits > 0) {
      const { first, last } = clip(from, Math.min(to, expiry));
      if (first <= last) pools.push({ category, count: cap, total: config.credits, first, last, primary: category === "vacation" || undefined });
      else notes.push({ category, text: "expires before the plan starts" });
    }
    if (config.renews > 0) {
      for (let year = granted; year <= yearOf(to); year++) {
        const { first, last } = clip(dayOf(year, 1, 1), to);
        if (first <= last) pools.push({ category, count: share === undefined ? config.renews : part(config.renews, share), total: config.renews, first, last, year });
      }
    }
  }
  if (!pools.some((p) => p.primary) && arsenal.leave.vacation.on) {
    // the ruler still needs somewhere to put vacation leave
    const expiry = arsenal.leave.vacation.expires ? toDay(arsenal.leave.vacation.expires) : Infinity;
    const { first, last } = clip(from, Math.min(to, expiry));
    if (first <= last) pools.push({ category: "vacation", count: 0, total: 0, first, last, primary: true });
  }
  return { pools, notes, shared };
}

/** Every credit of a pool, kept-back ones included. */
export const totalOf = (pool: Pool) => pool.total ?? pool.count;
