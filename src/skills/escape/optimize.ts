import { fromDay } from "../lib/days";
import { PRIORITY, type Category, type Pool } from "./leave";
import { isFair, SCORE, type Level } from "./weather/suitability";
import { breaksOf, classify, LONG, windows, type CalendarRules, type DayInfo, type Window } from "./plan";

/**
 * How the Strategic Disappearance Plan spends leave. Pure, deterministic and,
 * except where it says so, exact.
 *
 * DEFINITIONS (every number on the page is one of these)
 *
 *   plan          [from, to]: the days leave may be filed on. `from` is never
 *                 before today; days before it never count.
 *   day off       a rest day, a non-working holiday, the employer's own day
 *                 off. A holiday on a rest day is still one day.
 *   leave day     a working day in the plan, not blocked, covered by exactly
 *                 one credit of a kind whose window contains it.
 *   break         a maximal run of days off and leave days. Counted from
 *                 `from`; a run already under way then counts from `from`.
 *   long weekend  a break whose whole run is at least LONG (3) days.
 *   days away     the unique dates inside a plan's breaks. A date is in at
 *                 most one break, so it is counted once.
 *   ratio         days away in the breaks that contain leave ÷ leave days.
 *                 Free breaks are never in it. Kept as a fraction.
 *
 * OBJECTIVES (each compared lexicographically, left to right)
 *
 *   witness       the single break with leave that is longest; then fewer
 *                 credits; then earlier. Nothing else is planned.
 *   return        r = the best ratio any single break reaches. Only breaks
 *                 with ratio exactly r (a set of them also has ratio r);
 *                 then the most days; then fewer credits; then earlier.
 *   annual        the most days away in long weekends or longer, free ones
 *                 included; then fewer credits; then a break starting in
 *                 the most months; then the most evenly spread (the
 *                 shortest longest stretch without a break, then the
 *                 smallest sum of squared stretches: `spread`, a local
 *                 search, so this last tie-breaker is a heuristic while
 *                 everything before it stays exact). Counting free breaks
 *                 too is what stops a credit on a free four-day weekend
 *                 from looking like five days.
 *   intermittent  the most calendar months in which a long weekend or
 *                 longer starts (free ones count); then the most days away;
 *                 then fewer credits; then the most evenly spread, as above.
 *   fourday       the most whole Monday–Sunday weeks inside the plan with at
 *                 least one scheduled working day fewer than usual; then
 *                 fewer credits. Within a week, leave goes on the day that
 *                 joins the most days off (a local choice: the count and the
 *                 credits are exact, the placement is a heuristic).
 *   government    every long weekend that needs no leave at all.
 *
 * HOW
 *
 *   Every candidate window is enumerated once (plan.ts). Leave credits are
 *   *pools*: a count and the days they may be used on. Pools with the same
 *   days are interchangeable and are merged into a *class*; the classes'
 *   remaining counts are the state. A window's leave days can be split across
 *   classes in a few ways, each checked by earliest-deadline-first, which is
 *   exact for intervals. Then:
 *
 *   - return: weighted interval scheduling, backward over windows sorted by
 *     start, for every state at once: O(windows × states × splits).
 *   - annual, intermittent: the same with one more bit (does this month have
 *     a break yet), weighted differently.
 *   - fourday: a DP over weeks.
 *   - witness, government: a scan.
 *
 *   One run of the annual DP answers every column of the credit ruler, since
 *   the ruler only changes the starting state. Results are checked against an
 *   exhaustive search on small calendars (optimize.test.ts).
 *
 *   When the state space would get too big (many credits with their own,
 *   different windows) the classes with the smallest windows are dropped from
 *   the plan and the result says it isn't `exact`; it is still valid.
 */

export type StrategyId = "witness" | "return" | "annual" | "intermittent" | "fourday" | "government" | "fugitive";

export interface StrategyInfo {
  id: StrategyId;
  name: string;
  /** What it promises, as the visitor would ask for it. */
  label: string;
  objective: string;
  /** Breaks that need no leave are part of what it lists. */
  free: boolean;
  /** Only offered with a destination and a weather preference. */
  weather?: boolean;
}

export const STRATEGIES: StrategyInfo[] = [
  { id: "witness", name: "Witness Protection", label: "Give me the longest uninterrupted vacation.", objective: "The longest single break your credits can buy.", free: false },
  { id: "return", name: "Return on Absence", label: "Get the most days away per leave credit.", objective: "Only the breaks that return the most days per credit, as many as fit.", free: false },
  { id: "annual", name: "The Annual Vanishing", label: "Maximize total days across long breaks, all year.", objective: "The most days away in breaks of three days or more, free ones included.", free: true },
  { id: "intermittent", name: "Intermittent Employment", label: "Spread my breaks through as many months as possible.", objective: "A break of three days or more starting in as many months as possible, then the most days.", free: true },
  { id: "fourday", name: "Four-Day Workweek", label: "Make as many shorter working weeks as possible.", objective: "As many weeks with a working day fewer as possible, for the fewest credits.", free: false },
  { id: "government", name: "Government Sponsored", label: "Show me what I get without spending leave.", objective: "Breaks of three days or more that cost no leave at all.", free: true },
  {
    id: "fugitive",
    name: "Fair Weather Fugitive",
    label: "The most days away in weather I like.",
    objective: "The most days away in seasonally favorable conditions for what you want to do, then the most days, then the fewest credits.",
    free: true,
    weather: true,
  },
];

export const strategyInfo = (id: StrategyId) => STRATEGIES.find((s) => s.id === id)!;

export function parseStrategy(text: string): StrategyId | undefined {
  const word = text.toLowerCase().replace(/[^a-z0-9]/g, "");
  const aliases: Record<string, StrategyId> = {
    witness: "witness", protection: "witness", ghost: "witness", longest: "witness", long: "witness", max: "witness", maximum: "witness", disappearance: "witness",
    return: "return", roi: "return", fiscal: "return", efficient: "return", ratio: "return", cheap: "return",
    annual: "annual", year: "annual", all: "annual", plan: "annual", vanishing: "annual",
    intermittent: "intermittent", frequent: "intermittent", spread: "intermittent", often: "intermittent", monthly: "intermittent",
    fourday: "fourday", "4day": "fourday", fourdayweek: "fourday", "4dayweek": "fourday", weeks: "fourday", short: "fourday",
    government: "government", zero: "government", free: "government", none: "government",
    fugitive: "fugitive", fair: "fugitive", fairweather: "fugitive", weather: "fugitive", sunny: "fugitive",
  };
  return aliases[word];
}

/* ------------------------------------------------------------------ setup */

interface Klass {
  first: number;
  last: number;
  /** The most units this class can hold (the primary class: at the ruler's top). */
  max: number;
  /** Its pools, most constrained kind first. */
  pools: Pool[];
}

interface Split {
  /** Units taken from each class. */
  x: Int16Array;
  /** The same as a state offset. */
  delta: number;
}

export interface Setup {
  rules: CalendarRules;
  from: number;
  to: number;
  days: DayInfo[];
  windows: Window[];
  classes: Klass[];
  /** Mixed-radix state: dims[c] = class max + 1. */
  dims: number[];
  strides: number[];
  size: number;
  digits: Uint16Array;
  /** Class holding the primary (ruler) pool, or -1. */
  primary: number;
  /** Units in the primary class that aren't the primary pool. */
  primaryOthers: number;
  /** The ruler's top. */
  top: number;
  /** Splits per window (index into `windows`); [] means no credits can cover it. */
  splits: Split[][];
  /** Pools left out to keep the state space small. */
  dropped: Pool[];
  /** Seasonal weather for the chosen destination and activity, if any. */
  weather?: WeatherTable;
  cache: Map<string, unknown>;
}

/**
 * Weather, as the optimizer sees it: one seasonal judgement per calendar
 * day, the same basis for every candidate (never the forecast, which only
 * reaches 16 days and would favour whatever is near). It only ever breaks
 * ties between plans that are equal on everything a strategy optimises,
 * except for the Fair Weather Fugitive, which makes it the objective.
 */
export interface WeatherInput {
  /** What it depends on (destination and activity), for caches. */
  id: string;
  levelOf: (day: number) => Level;
}

interface WeatherTable {
  id: string;
  /** Prefix sums over `days`: SCORE (0–3) and fair days (0/1). */
  score: Int32Array;
  fair: Int32Array;
}

const MARGIN = 50;
const MAX_STATES = 6000;
const MAX_SPLITS = 400;

const byPriority = (a: Pool, b: Pool) => PRIORITY.indexOf(a.category) - PRIORITY.indexOf(b.category);

function classesOf(pools: readonly Pool[], top: number): { classes: Klass[]; primary: number; primaryOthers: number } {
  const classes: Klass[] = [];
  for (const pool of pools) {
    let k = classes.find((c) => c.first === pool.first && c.last === pool.last);
    if (!k) {
      k = { first: pool.first, last: pool.last, max: 0, pools: [] };
      classes.push(k);
    }
    k.pools.push(pool);
  }
  let primary = -1;
  let primaryOthers = 0;
  classes.forEach((k, i) => {
    k.pools.sort(byPriority);
    const others = k.pools.filter((p) => !p.primary).reduce((sum, p) => sum + p.count, 0);
    if (k.pools.some((p) => p.primary)) {
      primary = i;
      primaryOthers = others;
      k.max = top + others;
    } else k.max = others;
  });
  // most constrained first: it is the order splits prefer
  const order = classes.map((_, i) => i).sort((a, b) => classes[a].last - classes[b].last || classes[a].first - classes[b].first || a - b);
  const sorted = order.map((i) => classes[i]);
  return { classes: sorted, primary: primary < 0 ? -1 : order.indexOf(primary), primaryOthers };
}

/**
 * The calendar, its windows and the credit classes, once for a plan. `top`
 * is the most primary credits any later question may ask about.
 */
export function setup(rules: CalendarRules, from: number, to: number, pools: readonly Pool[], top: number, weather?: WeatherInput): Setup {
  const days = classify(rules, from - MARGIN, to + MARGIN);
  let kept = pools.filter((p) => p.count > 0 || p.primary);
  const dropped: Pool[] = [];
  let built = classesOf(kept, top);
  // keep the state space small: drop the narrowest windows first
  for (;;) {
    const states = built.classes.reduce((n, k) => n * (k.max + 1), 1);
    if (states <= MAX_STATES) break;
    const victim = [...kept].filter((p) => !p.primary).sort((a, b) => a.last - a.first - (b.last - b.first) || b.first - a.first)[0];
    if (!victim) break;
    kept = kept.filter((p) => p !== victim);
    dropped.push(victim);
    built = classesOf(kept, top);
  }
  const { classes, primary, primaryOthers } = built;
  const dims = classes.map((k) => k.max + 1);
  const strides: number[] = [];
  let size = 1;
  for (const d of dims) {
    strides.push(size);
    size *= d;
  }
  const m = classes.length;
  const digits = new Uint16Array(size * Math.max(m, 1));
  for (let s = 0; s < size; s++) for (let c = 0; c < m; c++) digits[s * m + c] = Math.floor(s / strides[c]) % dims[c];
  const maxCost = classes.reduce((sum, k) => sum + k.max, 0);
  const all = windows(days, from, to, { maxCost });
  const result: Setup = { rules, from, to, days, windows: all, classes, dims, strides, size, digits, primary, primaryOthers, top, splits: [], dropped, cache: new Map() };
  result.splits = all.map((w) => splitsOf(result, w.leave));
  if (weather) {
    const score = new Int32Array(days.length + 1);
    const fair = new Int32Array(days.length + 1);
    days.forEach((d, i) => {
      const level = d.day >= from ? weather.levelOf(d.day) : "unknown";
      score[i + 1] = score[i] + SCORE[level];
      fair[i + 1] = fair[i] + (isFair(level) ? 1 : 0);
    });
    result.weather = { id: weather.id, score, fair };
  }
  return result;
}

/** Seasonal weather score of the days start..end (0 without weather). */
function weatherOf(st: Setup, start: number, end: number): number {
  if (!st.weather) return 0;
  const a = start - st.days[0].day;
  return st.weather.score[end - st.days[0].day + 1] - st.weather.score[a];
}

/** Days start..end in seasonally favorable conditions (0 without weather). */
export function fairOf(st: Setup, start: number, end: number): number {
  if (!st.weather) return 0;
  const a = start - st.days[0].day;
  return st.weather.fair[end - st.days[0].day + 1] - st.weather.fair[a];
}

/**
 * Every way to cover `leave` (ascending days) with the classes, most
 * constrained classes first. Each is checked by earliest-deadline-first.
 */
function splitsOf(st: Pick<Setup, "classes" | "strides">, leave: readonly number[]): Split[] {
  const m = st.classes.length;
  if (leave.length === 0) return [{ x: new Int16Array(m), delta: 0 }];
  const eligible = st.classes.map((k) => {
    let n = 0;
    for (const d of leave) if (d >= k.first && d <= k.last) n++;
    return Math.min(n, k.max);
  });
  const reach = new Array<number>(m + 1).fill(0);
  for (let c = m - 1; c >= 0; c--) reach[c] = reach[c + 1] + eligible[c];
  if (reach[0] < leave.length) return [];
  const found: Split[] = [];
  const x = new Int16Array(m);
  const walk = (c: number, need: number) => {
    if (found.length >= MAX_SPLITS) return;
    if (c === m) {
      if (need === 0 && edf(st.classes, leave, x)) {
        let delta = 0;
        for (let i = 0; i < m; i++) delta += x[i] * st.strides[i];
        found.push({ x: x.slice(), delta });
      }
      return;
    }
    for (let take = Math.min(eligible[c], need); take >= 0; take--) {
      if (need - take > reach[c + 1]) break;
      x[c] = take;
      walk(c + 1, need - take);
    }
    x[c] = 0;
  };
  walk(0, leave.length);
  return found;
}

/** Earliest deadline first: can these quotas cover these days? Exact for interval windows. */
function edf(classes: readonly Klass[], leave: readonly number[], quota: Int16Array): boolean {
  const left = quota.slice();
  for (const day of leave) {
    let best = -1;
    for (let c = 0; c < classes.length; c++) {
      if (left[c] > 0 && day >= classes[c].first && day <= classes[c].last && (best < 0 || classes[c].last < classes[best].last)) best = c;
    }
    if (best < 0) return false;
    left[best]--;
  }
  return true;
}

/** The starting state when the primary pool holds `k` credits. */
export function stateFor(st: Setup, k: number): number {
  let s = 0;
  st.classes.forEach((klass, c) => {
    const units = c === st.primary ? Math.min(k, st.top) + st.primaryOthers : klass.max;
    s += units * st.strides[c];
  });
  return s;
}

function fits(st: Setup, s: number, split: Split): boolean {
  const m = st.classes.length;
  for (let c = 0; c < m; c++) if (split.x[c] > st.digits[s * m + c]) return false;
  return true;
}

function firstFit(st: Setup, s: number, i: number): Split | undefined {
  return st.splits[i].find((sp) => fits(st, s, sp));
}

/* ------------------------------------------------------------- the DPs */

type Table = Int32Array | Float64Array;

/**
 * Exact integers either way: Int32 without weather (half the memory), Float64
 * (exact to 2⁵³) when weather adds its tie-breaker below the others.
 */
const table = (st: Setup, n: number): Table => (st.weather ? new Float64Array(n) : new Int32Array(n));

interface Chain {
  items: number[];
  nxt: Int32Array;
  rows: Int32Array;
  g: Table;
}

/** First item index (in `items`, sorted by start) whose window starts on or after `day`. */
function lowerBound(st: Setup, items: readonly number[], day: number): number {
  let lo = 0;
  let hi = items.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (st.windows[items[mid]].start < day) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/**
 * Windows starting on the same date compete for the same row. A jump
 * always lands on the first window of a later date, so no intermediate
 * value for that date is needed. Keep item order for tie-breaking.
 */
function layout(st: Setup, items: number[], width: number): Chain {
  const n = items.length;
  const nxt = new Int32Array(n);
  const rows = new Int32Array(n + 1);
  for (let i = 0; i < n; i++) {
    const w = st.windows[items[i]];
    nxt[i] = lowerBound(st, items, w.end + 2);
    rows[i + 1] = rows[i] + (i + 1 < n && w.start === st.windows[items[i + 1]].start ? 0 : st.size * width);
  }
  return { items, nxt, rows, g: table(st, rows[n] + st.size * width) };
}

/**
 * Weighted interval scheduling over `items` (window indexes, sorted by start),
 * for every state at once. Two chosen windows have at least one unfilled
 * working day between them, which maximal windows always have.
 */
function chain(st: Setup, items: number[], value: (w: Window) => number): Chain {
  const n = items.length;
  const S = st.size;
  const result = layout(st, items, 1);
  const { nxt, rows, g } = result;
  for (let i = n - 1; i >= 0; i--) {
    const w = st.windows[items[i]];
    const v = value(w);
    const splits = st.splits[items[i]];
    const row = rows[i];
    const skip = rows[i + 1];
    const jump = rows[nxt[i]];
    for (let s = 0; s < S; s++) {
      let best = g[skip + s];
      for (const sp of splits) {
        if (!fits(st, s, sp)) continue;
        const t = v + g[jump + s - sp.delta];
        if (t > best) best = t;
      }
      g[row + s] = best;
    }
  }
  return result;
}

/** The chosen windows and splits for one starting state: earliest optimal, deterministically. */
function walkChain(st: Setup, c: Chain, s0: number, value: (w: Window) => number): { i: number; split: Split }[] {
  const out: { i: number; split: Split }[] = [];
  let i = 0;
  let s = s0;
  while (i < c.items.length) {
    const here = c.g[c.rows[i] + s];
    const w = st.windows[c.items[i]];
    const v = value(w);
    const taken = st.splits[c.items[i]].find((sp) => fits(st, s, sp) && v + c.g[c.rows[c.nxt[i]] + s - sp.delta] === here);
    if (taken) {
      out.push({ i: c.items[i], split: taken });
      s -= taken.delta;
      i = c.nxt[i];
    } else i++;
  }
  return out;
}

/*
 * Values are exact integers. Lexicographic objectives are packed into one
 * number. A plan never has more than about 451 days or 1000 credits, so
 * days × 1001 − credits is under 451,452; without weather the packings stay
 * inside 2³¹. With weather each is multiplied by WX and the window's seasonal
 * score (at most 3 a day, so under 4096) added: still exact in a Float64.
 */
const D = 1001;
const B = 512;
const WX = 4096;

/** How the weather tie-breaker enters a value: below everything else. */
const wx = (st: Setup, base: number, w: Window) => (st.weather ? base * WX + weatherOf(st, w.start, w.end) : base);

/** For Return on Absence: days, then fewer credits, then (weather,) then fewer breaks. */
const returnValue = (st: Setup) => (w: Window) => wx(st, w.length * D - w.leave.length, w) * B - 1;

/**
 * The most leave days one window may hold in the year-long DPs, to bound
 * their memory. A plan with more credits than this in total is no longer
 * proven optimal and says so (`exact`).
 */
const CAP = { annual: 30, intermittent: 12 } as const;

const monthKey = (day: number) => {
  const date = new Date(day * 86_400_000);
  return date.getUTCFullYear() * 12 + date.getUTCMonth();
};

interface MonthChain extends Chain {
  value: (w: Window) => number;
  /** What one more month with a break is worth. */
  month: number;
}

/** Fewer than 16 months fit in a plan: a month is the last tie-breaker of the annual DP. */
const MONTHS = 16;
/** A month with a break outweighs any number of days: days × D − credits stays under 10⁶. */
const MONTH = 1_000_000;

/**
 * Weighted interval scheduling with one more bit of state: whether a break
 * already starts in the current window's month. The Annual Vanishing uses it
 * for its last tie-breaker (among plans with the most days for the fewest
 * credits, the one with a break in the most months: otherwise every tie would
 * go to the earliest Fridays and leave the second half of the year bare).
 * Intermittent Employment makes the months its first objective.
 */
function monthChain(st: Setup, key: string, cap: number, value: (w: Window) => number, monthWeight: number): MonthChain {
  if (st.cache.has(key)) return st.cache.get(key) as MonthChain;
  const items = st.windows.map((_, i) => i).filter((i) => st.windows[i].full >= LONG && st.windows[i].leave.length <= cap && st.splits[i].length > 0);
  const n = items.length;
  const S = st.size;
  const result = { ...layout(st, items, 2), value, month: monthWeight };
  const { nxt, rows, g } = result;
  const month = items.map((i) => monthKey(st.windows[i].start));
  for (let i = n - 1; i >= 0; i--) {
    const v = value(st.windows[items[i]]);
    const splits = st.splits[items[i]];
    const row = rows[i];
    const skip = rows[i + 1];
    const sameNext = month[i + 1] === month[i] ? 1 : 0;
    const j = nxt[i];
    const jump = rows[j] + (month[j] === month[i] ? 1 : 0);
    for (let s = 0; s < S; s++) {
      // Taking this window marks its month as used either way. Only
      // the bonus for starting a new month depends on the incoming bit.
      let take = -Infinity;
      for (const sp of splits) {
        if (!fits(st, s, sp)) continue;
        const t = v + g[jump + (s - sp.delta) * 2];
        if (t > take) take = t;
      }
      const a = skip + s * 2;
      const b = row + s * 2;
      const used = g[a + sameNext];
      g[b] = Math.max(g[a], take + monthWeight);
      g[b + 1] = Math.max(used, take);
    }
  }
  st.cache.set(key, result);
  return result;
}

/** Days, fewer credits, (weather,) then months. */
const annualMonths = (st: Setup) => monthChain(st, "annual", CAP.annual, (w) => wx(st, w.length * D - w.leave.length, w) * MONTHS, 1);
/** Months, then days, fewer credits, (weather). */
const intermittentMonths = (st: Setup) => monthChain(st, "intermittent", CAP.intermittent, (w) => wx(st, w.length * D - w.leave.length, w), st.weather ? MONTH * WX : MONTH);

/**
 * The Fair Weather Fugitive: days in seasonally favorable conditions, then
 * days away, then fewer credits, then the seasonal score. Long weekends and
 * longer only, free ones included, exactly as the Annual Vanishing counts
 * them, so the two compare like for like.
 */
const fugitiveValue = (st: Setup) => (w: Window) => wx(st, (fairOf(st, w.start, w.end) * 512 + w.length) * D - w.leave.length, w);
/** A middle point between the two: days away plus fair-weather days, weighted equally. */
const balancedValue = (st: Setup) => (w: Window) => wx(st, ((fairOf(st, w.start, w.end) + w.length) * 512 + fairOf(st, w.start, w.end)) * D - w.leave.length, w);

function longChain(st: Setup, key: string, value: (w: Window) => number): Chain {
  if (!st.cache.has(key)) {
    const items = st.windows.map((_, i) => i).filter((i) => st.windows[i].full >= LONG && st.windows[i].leave.length <= CAP.annual && st.splits[i].length > 0);
    st.cache.set(key, chain(st, items, value));
  }
  return st.cache.get(key) as Chain;
}

function walkMonths(st: Setup, c: MonthChain, s0: number): { i: number; split: Split }[] {
  const out: { i: number; split: Split }[] = [];
  const month = (i: number) => monthKey(st.windows[c.items[i]].start);
  let i = 0;
  let s = s0;
  let u = 0;
  while (i < c.items.length) {
    const here = c.g[c.rows[i] + s * 2 + u];
    const v = c.value(st.windows[c.items[i]]);
    const j = c.nxt[i];
    const sameJump = j < c.items.length && month(j) === month(i);
    const taken = st.splits[c.items[i]].find((sp) => fits(st, s, sp) && (u === 0 ? c.month : 0) + v + c.g[c.rows[j] + (s - sp.delta) * 2 + (sameJump ? 1 : 0)] === here);
    if (taken) {
      out.push({ i: c.items[i], split: taken });
      s -= taken.delta;
      u = sameJump ? 1 : 0;
      i = j;
    } else {
      u = i + 1 < c.items.length && month(i + 1) === month(i) ? u : 0;
      i++;
    }
  }
  return out;
}

/* ---------------------------------------------------------------- spread */

/** The longest stretch without a chosen break, then the sum of squared stretches: smaller is more evenly spread. */
function gapScore(st: Setup, chosen: readonly Window[]): [number, number] {
  const sorted = [...chosen].sort((a, b) => a.start - b.start);
  const gaps: number[] = [];
  let at = st.from;
  for (const w of sorted) {
    gaps.push(Math.max(0, w.start - at));
    at = w.end + 1;
  }
  gaps.push(Math.max(0, st.to - at + 1));
  return [Math.max(...gaps), gaps.reduce((sum, g) => sum + g * g, 0)];
}

const SPREAD_ROUNDS = 40;

/**
 * The Annual Vanishing's (and Intermittent Employment's) last tie-breaker:
 * among plans with the same days away, the same credits, the same seasonal
 * score and the same months with a break, the one whose breaks are spread
 * most evenly. Without it every remaining tie went to the earliest dates,
 * which piled the leave into January and left the middle of the year bare.
 *
 * A deterministic local search on the DP's own answer: repeatedly move one
 * break to another window of the same length and leave, never touching
 * another break, as long as every exact objective above stays the same and
 * (longest stretch without a break, sum of squared stretches) gets smaller.
 * The objectives above it remain exact; the spread is a heuristic, a local
 * optimum. Every move is checked against the credits' own windows (`cover`).
 */
function spread(st: Setup, k: number, picks: { i: number; split: Split }[]): { days: readonly number[]; split: Split }[] {
  const original = picks.map((p) => ({ days: st.windows[p.i].leave, split: p.split }));
  if (picks.length < 2 || !picks.some((p) => st.windows[p.i].leave.length > 0)) return original;
  const months = (ws: readonly Window[]) => new Set(ws.map((w) => monthKey(w.start))).size;
  let chosen = picks.map((p) => p.i);
  const windowsOf = (ids: readonly number[]) => ids.map((i) => st.windows[i]);
  const monthsNeeded = months(windowsOf(chosen));
  let score = gapScore(st, windowsOf(chosen));
  // candidates by shape: same length and same leave, so days and credits can't change
  const byShape = new Map<string, number[]>();
  st.windows.forEach((w, i) => {
    if (w.full < LONG || w.leave.length === 0 || w.leave.length > CAP.annual || st.splits[i].length === 0) return;
    const key = `${w.length}:${w.leave.length}`;
    if (!byShape.has(key)) byShape.set(key, []);
    byShape.get(key)!.push(i);
  });
  let moved = false;
  for (let round = 0; round < SPREAD_ROUNDS; round++) {
    let best: { ids: number[]; score: [number, number] } | undefined;
    for (let p = 0; p < chosen.length; p++) {
      const old = st.windows[chosen[p]];
      if (old.leave.length === 0) continue;
      const others = chosen.filter((_, j) => j !== p).map((i) => st.windows[i]);
      for (const c of byShape.get(`${old.length}:${old.leave.length}`) ?? []) {
        if (c === chosen[p]) continue;
        const w = st.windows[c];
        if (st.weather && weatherOf(st, w.start, w.end) !== weatherOf(st, old.start, old.end)) continue;
        if (others.some((o) => !(w.end + 2 <= o.start || o.end + 2 <= w.start))) continue;
        const next = [...others, w];
        const sc = gapScore(st, next);
        if (sc[0] > score[0] || (sc[0] === score[0] && sc[1] >= score[1])) continue;
        if (best && (sc[0] > best.score[0] || (sc[0] === best.score[0] && sc[1] >= best.score[1]))) continue;
        if (months(next) < monthsNeeded) continue;
        const ids = chosen.slice();
        ids[p] = c;
        if (!cover(st, k, ids.flatMap((i) => st.windows[i].leave))) continue;
        best = { ids, score: sc };
      }
    }
    if (!best) break;
    chosen = best.ids;
    score = best.score;
    moved = true;
  }
  if (!moved) return original;
  const days = chosen.flatMap((i) => st.windows[i].leave);
  const set = new Set(days);
  // the calendar has the last word: the same days away as the DP's own plan, or no move at all
  const before = breaksOf(st.days, new Set(original.flatMap((p) => p.days)), st.from, st.to, true).reduce((sum, b) => sum + (b.full >= LONG ? b.length : 0), 0);
  const after = breaksOf(st.days, set, st.from, st.to, true).reduce((sum, b) => sum + (b.full >= LONG ? b.length : 0), 0);
  const split = cover(st, k, days);
  return after === before && split ? [{ days, split }] : original;
}

/** Exact comparison of two ratios a/b and c/d (b, d > 0). */
const cmpRatio = (a: number, b: number, c: number, d: number) => a * d - c * b;

function returnPicks(st: Setup, s0: number): { i: number; split: Split }[] {
  // the best ratio any single window reaches from this state
  let num = 0;
  let den = 0;
  st.windows.forEach((w, i) => {
    if (w.leave.length === 0 || !firstFit(st, s0, i)) return;
    if (den === 0 || cmpRatio(w.length, w.leave.length, num, den) > 0) {
      num = w.length;
      den = w.leave.length;
    }
  });
  if (den === 0) return [];
  const key = `return:${num}/${den}`;
  if (!st.cache.has(key)) {
    const items = st.windows.map((_, i) => i).filter((i) => {
      const w = st.windows[i];
      return w.leave.length > 0 && st.splits[i].length > 0 && cmpRatio(w.length, w.leave.length, num, den) === 0;
    });
    st.cache.set(key, chain(st, items, returnValue(st)));
  }
  return walkChain(st, st.cache.get(key) as Chain, s0, returnValue(st));
}

function witnessPick(st: Setup, s0: number): { i: number; split: Split }[] {
  let best = -1;
  let split: Split | undefined;
  st.windows.forEach((w, i) => {
    if (w.leave.length === 0) return;
    const sp = firstFit(st, s0, i);
    if (!sp) return;
    const b = best < 0 ? undefined : st.windows[best];
    // longest, then fewer credits, then (better seasonal weather,) then earlier
    const better = () => {
      if (!b) return true;
      if (w.length !== b.length) return w.length > b.length;
      if (w.leave.length !== b.leave.length) return w.leave.length < b.leave.length;
      const ww = weatherOf(st, w.start, w.end);
      const wb = weatherOf(st, b.start, b.end);
      if (ww !== wb) return ww > wb;
      return w.start < b.start;
    };
    if (better()) {
      best = i;
      split = sp;
    }
  });
  return best < 0 ? [] : [{ i: best, split: split! }];
}

function governmentPicks(st: Setup): { i: number; split: Split }[] {
  const out: { i: number; split: Split }[] = [];
  st.windows.forEach((w, i) => {
    if (w.leave.length === 0 && w.full >= LONG) out.push({ i, split: st.splits[i][0] });
  });
  return out;
}

/* ------------------------------------------------------- four-day weeks */

export interface Week {
  /** Monday. */
  start: number;
  /** Scheduled working days in it that aren't already off. */
  working: number;
  /** Already at or under the shortened count without leave. */
  short: boolean;
}

interface WeekOption {
  days: number[];
  split: Split;
  /** Seasonal score of the leave days: the last tie-breaker, with weather. */
  weather: number;
  /** Days off joined by this week's leave, on the calendar without other leave: the tie-breaker. */
  local: number;
}

/** Usual working days per week, and how many make a week "shortened". */
export function weekRule(workdays: readonly number[]): { usual: number; short: number } {
  return { usual: workdays.length, short: workdays.length - 1 };
}

/** Whole Monday–Sunday weeks inside the plan. Partial weeks at its edges are never counted. */
export function weeksOf(st: Pick<Setup, "days" | "from" | "to" | "rules">, leave: ReadonlySet<number> = new Set()): Week[] {
  const { short } = weekRule(st.rules.workdays);
  const index = (day: number) => day - st.days[0].day;
  const weeks: Week[] = [];
  const firstMonday = st.from + ((8 - ((st.days[index(st.from)].day + 4) % 7 || 7)) % 7);
  for (let monday = firstMonday; monday + 6 <= st.to; monday += 7) {
    let working = 0;
    for (let d = monday; d < monday + 7; d++) {
      const info = st.days[index(d)];
      if (!info.off && !leave.has(d)) working++;
    }
    weeks.push({ start: monday, working, short: working <= short });
  }
  return weeks;
}

function runAround(st: Setup, chosen: ReadonlySet<number>): number {
  // days in runs of days off that contain a chosen day, on the base calendar plus `chosen`
  const index = (day: number) => day - st.days[0].day;
  const seen = new Set<number>();
  let total = 0;
  for (const day of chosen) {
    if (seen.has(day)) continue;
    let a = index(day);
    let b = a;
    const off = (i: number) => i >= 0 && i < st.days.length && (st.days[i].off || chosen.has(st.days[i].day));
    while (off(a - 1)) a--;
    while (off(b + 1)) b++;
    for (let i = a; i <= b; i++) seen.add(st.days[i].day);
    total += st.days[b].day - Math.max(st.days[a].day, st.from) + 1;
  }
  return total;
}

function combinations<T>(items: readonly T[], k: number): T[][] {
  if (k === 0) return [[]];
  const out: T[][] = [];
  const walk = (start: number, picked: T[]) => {
    if (picked.length === k) {
      out.push([...picked]);
      return;
    }
    for (let i = start; i < items.length; i++) walk(i + 1, [...picked, items[i]]);
  };
  walk(0, []);
  return out;
}

interface WeekTable {
  weeks: Week[];
  options: WeekOption[][];
  g: Float64Array;
}

/** Four-day weeks: weeks, then fewer credits, then the days joined, then (×1024, under a year of weeks' weather) the weather. */
const WEEK = 1e6;
const WEEK_CREDIT = 1e3;
const weekValue = (o: WeekOption) => (WEEK - o.days.length * WEEK_CREDIT + o.local) * 1024 + o.weather;

function fourdayTable(st: Setup): WeekTable {
  const key = "fourday";
  if (st.cache.has(key)) return st.cache.get(key) as WeekTable;
  const { short } = weekRule(st.rules.workdays);
  const weeks = weeksOf(st);
  const index = (day: number) => day - st.days[0].day;
  const options = weeks.map((week) => {
    if (week.short || short < 0) return [];
    const need = week.working - short;
    if (need > 3) return [];
    const filable: number[] = [];
    for (let d = week.start; d < week.start + 7; d++) {
      const info = st.days[index(d)];
      if (!info.off && !info.blocked && d >= st.from && d <= st.to) filable.push(d);
    }
    const found: WeekOption[] = [];
    for (const days of combinations(filable, need)) {
      const splits = splitsOf(st, days);
      if (splits.length === 0) continue;
      const local = runAround(st, new Set(days));
      const weather = days.reduce((sum, d) => sum + weatherOf(st, d, d), 0);
      for (const split of splits) found.push({ days, split, local, weather });
    }
    // the most days joined first, then better weather, then earlier in the week: the order ties are broken in
    return found.sort((a, b) => b.local - a.local || b.weather - a.weather || a.days[0] - b.days[0]);
  });
  const S = st.size;
  const n = weeks.length;
  const g = new Float64Array((n + 1) * S);
  for (let w = n - 1; w >= 0; w--) {
    for (let s = 0; s < S; s++) {
      let best = g[(w + 1) * S + s];
      for (const o of options[w]) {
        if (!fits(st, s, o.split)) continue;
        const t = weekValue(o) + g[(w + 1) * S + s - o.split.delta];
        if (t > best) best = t;
      }
      g[w * S + s] = best;
    }
  }
  const table = { weeks, options, g };
  st.cache.set(key, table);
  return table;
}

function fourdayPicks(st: Setup, s0: number): { days: number[]; split: Split }[] {
  const t = fourdayTable(st);
  const S = st.size;
  const out: { days: number[]; split: Split }[] = [];
  let s = s0;
  for (let w = 0; w < t.weeks.length; w++) {
    const here = t.g[w * S + s];
    const o = t.options[w].find((o) => fits(st, s, o.split) && weekValue(o) + t.g[(w + 1) * S + s - o.split.delta] === here);
    if (o) {
      out.push({ days: o.days, split: o.split });
      s -= o.split.delta;
    }
  }
  return out;
}

/* ------------------------------------------------------------- results */

export interface LeaveDay {
  day: number;
  category: Category;
}

export interface Ratio {
  num: number;
  den: number;
}

export interface Plan {
  strategy: StrategyId;
  /** Primary credits this plan was made with. */
  k: number;
  leave: LeaveDay[];
  /** The breaks the plan lists, recomputed from its dates. */
  breaks: Window[];
  /** Days away in those breaks. */
  days: number;
  credits: number;
  byCategory: Partial<Record<Category, number>>;
  /** Credits used from each pool, in the order of `Setup`'s pools. */
  used: Map<Pool, number>;
  /** Breaks that contain leave, and their days. */
  paid: { days: number; breaks: number };
  /** Days per credit over the breaks with leave; null when nothing is spent. */
  ratio: Ratio | null;
  /** Shortened weeks: already short without leave, and with this plan. */
  weeks: { base: number; total: number; counted: number };
  /** With weather: days away in seasonally favorable conditions. */
  fair: number | null;
  exact: boolean;
}

/** Leave days by kind: units of each class handed out in priority order, earliest days first. */
function label(st: Setup, k: number, picks: { days: readonly number[]; split: Split }[]): { leave: LeaveDay[]; used: Map<Pool, number> } {
  const m = st.classes.length;
  const perClass: number[][] = Array.from({ length: m }, () => []);
  for (const pick of picks) {
    // EDF again, to know which day each class covers
    const left = pick.split.x.slice();
    for (const day of [...pick.days].sort((a, b) => a - b)) {
      let best = -1;
      for (let c = 0; c < m; c++) {
        const klass = st.classes[c];
        if (left[c] > 0 && day >= klass.first && day <= klass.last && (best < 0 || klass.last < st.classes[best].last)) best = c;
      }
      left[best]--;
      perClass[best].push(day);
    }
  }
  const leave: LeaveDay[] = [];
  const used = new Map<Pool, number>();
  perClass.forEach((days, c) => {
    days.sort((a, b) => a - b);
    let at = 0;
    for (const pool of st.classes[c].pools) {
      const units = pool.primary ? Math.min(k, st.top) : pool.count;
      const take = Math.min(units, days.length - at);
      if (take <= 0) continue;
      used.set(pool, take);
      for (let j = 0; j < take; j++) leave.push({ day: days[at + j], category: pool.category });
      at += take;
    }
  });
  leave.sort((a, b) => a.day - b.day);
  return { leave, used };
}

/** Every credit the plan could spend at the ruler's top. */
const planCredits = (st: Setup) => st.classes.reduce((sum, k) => sum + k.max, 0);

export function assemble(st: Setup, strategy: StrategyId, k: number, leave: LeaveDay[], used: Map<Pool, number>): Plan {
  const set = new Set(leave.map((l) => l.day));
  const free = strategyInfo(strategy).free;
  const breaks = breaksOf(st.days, set, st.from, st.to, free);
  const byCategory: Partial<Record<Category, number>> = {};
  for (const l of leave) byCategory[l.category] = (byCategory[l.category] ?? 0) + 1;
  const paidBreaks = breaks.filter((b) => b.leave.length > 0);
  const paidDays = paidBreaks.reduce((sum, b) => sum + b.length, 0);
  const weeks = weeksOf(st, set);
  const base = weeksOf(st);
  return {
    strategy,
    k,
    leave,
    breaks,
    days: breaks.reduce((sum, b) => sum + b.length, 0),
    credits: leave.length,
    byCategory,
    used,
    paid: { days: paidDays, breaks: paidBreaks.length },
    ratio: leave.length > 0 ? { num: paidDays, den: leave.length } : null,
    weeks: { base: base.filter((w) => w.short).length, total: weeks.filter((w) => w.short).length, counted: weeks.length },
    fair: st.weather ? breaks.reduce((sum, b) => sum + fairOf(st, b.start, b.end), 0) : null,
    exact: st.dropped.length === 0 && !((strategy === "annual" || strategy === "fugitive" ? planCredits(st) > CAP.annual : strategy === "intermittent" && planCredits(st) > CAP.intermittent)),
  };
}

/** The plan one strategy makes when the primary pool holds `k` credits. */
export function solve(st: Setup, strategy: StrategyId, k: number): Plan {
  const key = `plan:${strategy}:${k}`;
  const cached = st.cache.get(key) as Plan | undefined;
  if (cached) return cached;
  const s0 = stateFor(st, k);
  let picks: { days: readonly number[]; split: Split }[];
  switch (strategy) {
    case "witness":
      picks = witnessPick(st, s0).map((p) => ({ days: st.windows[p.i].leave, split: p.split }));
      break;
    case "return":
      picks = returnPicks(st, s0).map((p) => ({ days: st.windows[p.i].leave, split: p.split }));
      break;
    case "annual":
      picks = spread(st, k, walkMonths(st, annualMonths(st), s0));
      break;
    case "intermittent":
      picks = spread(st, k, walkMonths(st, intermittentMonths(st), s0));
      break;
    case "fourday":
      picks = fourdayPicks(st, s0);
      break;
    case "government":
      picks = governmentPicks(st).map((p) => ({ days: st.windows[p.i].leave, split: p.split }));
      break;
    case "fugitive":
      // without weather there is nothing to be fair about: it is the Annual Vanishing
      picks = st.weather
        ? walkChain(st, longChain(st, "fugitive", fugitiveValue(st)), s0, fugitiveValue(st)).map((p) => ({ days: st.windows[p.i].leave, split: p.split }))
        : spread(st, k, walkMonths(st, annualMonths(st), s0));
      break;
  }
  const { leave, used } = label(st, k, picks);
  const plan = assemble(st, strategy, k, leave, used);
  st.cache.set(key, plan);
  return plan;
}

/** What each primary budget from 0 to the top buys under one strategy: the credit ruler. */
export function curve(st: Setup, strategy: StrategyId): { days: number; spent: number }[] {
  const points: { days: number; spent: number }[] = [];
  for (let k = 0; k <= st.top; k++) {
    const plan = solve(st, strategy, k);
    points.push({ days: plan.days, spent: plan.credits });
  }
  return points;
}

/** The value a strategy maximises first, in words a sentence can use. */
export function headline(plan: Plan): number {
  switch (plan.strategy) {
    case "witness":
      return plan.breaks.reduce((max, b) => Math.max(max, b.length), 0);
    case "fourday":
      return plan.weeks.total - plan.weeks.base;
    case "intermittent":
      return new Set(plan.breaks.filter((b) => b.full >= LONG).map((b) => monthKey(b.start))).size;
    default:
      return plan.days;
  }
}

export const monthsWithBreaks = (plan: Plan) => new Set(plan.breaks.filter((b) => b.full >= LONG).map((b) => monthKey(b.start))).size;

/* ------------------------------------------------------ weather trade-offs */

export interface TradeOff {
  id: "calendar" | "balanced" | "weather";
  plan: Plan;
}

/**
 * The Fair Weather Fugitive's alternatives, each Pareto-efficient between
 * days away and days in fair weather (same leave budget): the most days
 * (the Annual Vanishing), the most fair-weather days (the Fugitive), and the
 * plan that maximises both added together. Duplicates are dropped. Nothing
 * is collapsed into one score: each is shown with its two numbers.
 */
export function tradeOffs(st: Setup, k: number): TradeOff[] {
  if (!st.weather) return [];
  const s0 = stateFor(st, k);
  const make = (id: TradeOff["id"], strategy: StrategyId, picks: { i: number; split: Split }[]) => {
    const { leave, used } = label(st, k, picks.map((p) => ({ days: st.windows[p.i].leave, split: p.split })));
    return { id, plan: assemble(st, strategy, k, leave, used) };
  };
  // the two named strategies first, so a duplicate is always the middle one
  const all: TradeOff[] = [
    { id: "calendar", plan: solve(st, "annual", k) },
    { id: "weather", plan: solve(st, "fugitive", k) },
    make("balanced", "fugitive", walkChain(st, longChain(st, "balanced", balancedValue(st)), s0, balancedValue(st))),
  ];
  const seen = new Set<string>();
  const order: TradeOff["id"][] = ["calendar", "balanced", "weather"];
  return all
    .filter((t) => {
      const sig = `${t.plan.days}/${t.plan.fair}/${t.plan.credits}`;
      if (seen.has(sig)) return false;
      seen.add(sig);
      return true;
    })
    .sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
}

/** Can these days all be covered from the starting state of `k` primary credits? Earliest deadline first: exact for windows. */
function cover(st: Setup, k: number, days: readonly number[]): Split | null {
  const s0 = stateFor(st, k);
  const m = st.classes.length;
  const left = Array.from({ length: m }, (_, c) => st.digits[s0 * m + c]);
  const x = new Int16Array(m);
  for (const day of [...days].sort((a, b) => a - b)) {
    let best = -1;
    for (let c = 0; c < m; c++) {
      const klass = st.classes[c];
      if (left[c] - x[c] > 0 && day >= klass.first && day <= klass.last && (best < 0 || klass.last < st.classes[best].last)) best = c;
    }
    if (best < 0) return null;
    x[best]++;
  }
  let delta = 0;
  for (let c = 0; c < m; c++) delta += x[c] * st.strides[c];
  return { x, delta };
}

/** A plan made of exactly these leave days, revalidated from scratch: null if the credits can't cover them. */
export function planOf(st: Setup, strategy: StrategyId, k: number, days: readonly number[]): Plan | null {
  const set = [...new Set(days)];
  for (const day of set) {
    const info = st.days[day - st.days[0].day];
    if (!info || info.off || info.blocked || day < st.from || day > st.to) return null;
  }
  const split = cover(st, k, set);
  if (!split) return null;
  const { leave, used } = label(st, k, [{ days: set, split }]);
  return assemble(st, strategy, k, leave, used);
}

export interface Alternative {
  w: Window;
  plan: Plan;
  level: Level;
  /** Against the plan as it stands. */
  days: number;
  credits: number;
}

/**
 * "Find a better window": breaks that could replace `focused` in the plan
 * with no more leave, about as long or longer, in better seasonal
 * conditions. Each candidate is checked as a whole new plan (every leave
 * day, every pool, every eligibility window), never just on its own. At
 * most `limit`, at least two weeks apart from each other so they're really
 * different choices.
 */
export function betterWindows(st: Setup, plan: Plan, k: number, focused: Window, levelOf: (w: Window) => Level, rank: (l: Level) => number, limit = 3): Alternative[] {
  if (focused.leave.length === 0) return [];
  const here = rank(levelOf(focused));
  const inFocus = new Set(focused.leave);
  const base = plan.leave.filter((l) => !inFocus.has(l.day)).map((l) => l.day);
  const baseSet = new Set(base);
  // everything the plan already lists is taken, free long weekends included: joining one isn't a new break
  const others = breaksOf(st.days, baseSet, st.from, st.to, strategyInfo(plan.strategy).free);
  const candidates = st.windows
    .filter((w) => w.leave.length > 0 && w.leave.length <= focused.leave.length && w.length >= focused.length - 1 && (w.end < focused.start || w.start > focused.end))
    .filter((w) => !others.some((b) => w.start <= b.end + 1 && w.end >= b.start - 1))
    .map((w) => ({ w, level: levelOf(w) }))
    .filter((c) => rank(c.level) > here)
    .sort((a, b) => rank(b.level) - rank(a.level) || b.w.length - a.w.length || a.w.leave.length - b.w.leave.length || a.w.start - b.w.start);
  // checked as whole plans, best weather first, then what the whole plan gains, then fewer credits
  const checked: Alternative[] = [];
  for (const c of candidates.slice(0, 60)) {
    const next = planOf(st, plan.strategy, k, [...base, ...c.w.leave]);
    if (!next || next.credits > plan.credits) continue;
    checked.push({ w: c.w, plan: next, level: c.level, days: next.days - plan.days, credits: next.credits - plan.credits });
  }
  checked.sort((a, b) => rank(b.level) - rank(a.level) || b.days - a.days || a.credits - b.credits || a.w.start - b.w.start);
  const out: Alternative[] = [];
  for (const a of checked) {
    if (out.length >= limit) break;
    if (out.some((o) => Math.abs(o.w.start - a.w.start) < 14)) continue;
    out.push(a);
  }
  return out;
}

/* ---------------------------------------------------- pointing at a day */

/**
 * The best break around one date, for someone pointing at the calendar and
 * asking "what about here?": free breaks first, then the most days per
 * credit, then the longer one, then the earlier one. Undefined when no break
 * the credits can cover includes that date.
 */
export function explore(st: Setup, k: number, day: number): Window | undefined {
  const s0 = stateFor(st, k);
  let best: Window | undefined;
  st.windows.forEach((w, i) => {
    if (w.start > day || w.end < day || w.full < 2 || !firstFit(st, s0, i)) return;
    if (!best) {
      best = w;
      return;
    }
    const a = w.leave.length;
    const b = best.leave.length;
    const better =
      a === 0 && b === 0
        ? w.length > best.length
        : a === 0
          ? true
          : b === 0
            ? false
            : cmpRatio(w.length, a, best.length, b) > 0 || (cmpRatio(w.length, a, best.length, b) === 0 && (w.length > best.length || (w.length === best.length && w.start < best.start)));
    if (better) best = w;
  });
  return best;
}

/**
 * For every working day, the best days-per-credit of any break the credits
 * can cover that files leave on it: the terrain the year view draws.
 */
export function opportunity(st: Setup, k: number): Map<number, number> {
  const key = `opportunity:${k}`;
  if (st.cache.has(key)) return st.cache.get(key) as Map<number, number>;
  const s0 = stateFor(st, k);
  const value = new Map<number, number>();
  st.windows.forEach((w, i) => {
    if (w.leave.length === 0 || !firstFit(st, s0, i)) return;
    const ratio = w.length / w.leave.length;
    for (const day of w.leave) if ((value.get(day) ?? 0) < ratio) value.set(day, ratio);
  });
  st.cache.set(key, value);
  return value;
}

/* ------------------------------------------------------ conditional leave */

export interface Extension {
  /** More days away if conditional credits were used to extend the plan's breaks. Hypothetical. */
  days: number;
  leave: LeaveDay[];
  /** The extended breaks, whole. */
  breaks: Window[];
}

/**
 * HR's Final Boss: if conditional credits (sick, emergency, or vacation
 * leave left over when they share its balance) were used *next to the
 * plan's breaks*, how many more days away? The plan itself is not touched:
 * its leave stays where it is, and only runs that already contain one of its
 * breaks may grow. Exact, by the same interval DP on the calendar with the
 * plan's leave days already off.
 */
export function extend(st: Setup, plan: Plan, pools: readonly Pool[]): Extension {
  const none: Extension = { days: 0, leave: [], breaks: [] };
  const usable = pools.filter((p) => p.count > 0);
  if (usable.length === 0 || plan.breaks.length === 0) return none;
  const planned = new Set(plan.leave.map((l) => l.day));
  const days = st.days.map((d) => (planned.has(d.day) ? { ...d, off: true } : d));
  const total = usable.reduce((sum, p) => sum + p.count, 0);
  const inPlan = new Uint8Array(days.length);
  for (const b of plan.breaks) for (let d = b.start; d <= b.end; d++) inPlan[d - days[0].day] = 1;
  const prefix = new Int32Array(days.length + 1);
  for (let i = 0; i < days.length; i++) prefix[i + 1] = prefix[i] + inPlan[i];
  const covered = (w: Window) => prefix[w.end - days[0].day + 1] - prefix[w.start - days[0].day];
  const candidates = windows(days, st.from, st.to, { maxCost: total }).filter((w) => w.leave.length > 0 && covered(w) > 0);
  const sub: Setup = { ...st, days, windows: candidates, cache: new Map(), dropped: [], primary: -1, primaryOthers: 0, top: 0 } as Setup;
  const built = classesOf(usable, 0);
  sub.classes = built.classes;
  sub.dims = built.classes.map((k) => k.max + 1);
  sub.strides = [];
  let size = 1;
  for (const d of sub.dims) {
    sub.strides.push(size);
    size *= d;
  }
  if (size > MAX_STATES) return none;
  sub.size = size;
  const m = sub.classes.length;
  sub.digits = new Uint16Array(size * m);
  for (let s = 0; s < size; s++) for (let c = 0; c < m; c++) sub.digits[s * m + c] = Math.floor(s / sub.strides[c]) % sub.dims[c];
  sub.splits = candidates.map((w) => splitsOf(sub, w.leave));
  const gain = (w: Window) => ((w.length - covered(w)) * D - w.leave.length) * B;
  const items = candidates.map((_, i) => i).filter((i) => sub.splits[i].length > 0 && candidates[i].length - covered(candidates[i]) > 0);
  const c = chain(sub, items, gain);
  const s0 = size - 1; // every class full
  const picks = walkChain(sub, c, s0, gain);
  if (picks.length === 0) return none;
  const { leave } = label(sub, 0, picks.map((p) => ({ days: candidates[p.i].leave, split: p.split })));
  const breaks = picks.map((p) => candidates[p.i]);
  return { days: picks.reduce((sum, p) => sum + candidates[p.i].length - covered(candidates[p.i]), 0), leave, breaks };
}

/** Vacation credits a plan leaves over, as a conditional pool for kinds that share its balance. */
export function leftoverPools(st: Setup, plan: Plan, category: Category, k: number): Pool[] {
  const out: Pool[] = [];
  for (const klass of st.classes) {
    for (const pool of klass.pools) {
      if (pool.category !== "vacation") continue;
      const units = pool.primary ? Math.min(k, st.top) : pool.count;
      const left = units - (plan.used.get(pool) ?? 0);
      if (left > 0) out.push({ category, count: left, first: pool.first, last: pool.last, conditional: true });
    }
  }
  return out;
}

export interface ScenarioPick {
  day: number;
  category: Category;
}

export interface ScenarioResult {
  /** Picks that count: working days inside the plan, within balance. */
  counted: ScenarioPick[];
  /** Picks on a day off: no credit, no extension. */
  alreadyOff: ScenarioPick[];
  /** Picks outside the plan's dates. */
  outside: ScenarioPick[];
  /** Picks with no balance left for their kind. */
  over: ScenarioPick[];
  /** Planned leave displaced by a pick, including switches within the same balance. */
  replaced: LeaveDay[];
  /** How many of those credits are actually available to spend again. */
  released: number;
  /** Planned pools left for the separate re-plan, net of shared withdrawals. */
  remaining: Pool[];
  days: { before: number; after: number };
  /** Credits by kind, before and after. */
  before: Partial<Record<Category, number>>;
  after: Partial<Record<Category, number>>;
  breaks: Window[];
}

/** Assign each day to the earliest-expiring eligible grant, preserving future grants. */
function allocate(days: number[], pools: readonly Pool[]): Map<number, Pool> | null {
  const left = pools.map((p) => p.count);
  const used = new Map<number, Pool>();
  for (const day of days.sort((a, b) => a - b)) {
    const i = pools.findIndex((p, i) => left[i] > 0 && p.first <= day && day <= p.last);
    if (i < 0) return null;
    left[i]--;
    used.set(day, pools[i]);
  }
  return used;
}

/** Conditional dates can replace booked leave. A switch within a shared
 * balance changes the label, but never frees a credit for a second use. */
export function scenario(st: Setup, plan: Plan, picks: readonly ScenarioPick[], conditional: readonly Pool[], shared: readonly Category[]): ScenarioResult {
  const planned = new Map(plan.leave.map((l) => [l.day, l.category]));
  const counted: ScenarioPick[] = [];
  const alreadyOff: ScenarioPick[] = [];
  const outside: ScenarioPick[] = [];
  const over: ScenarioPick[] = [];
  const replaced: LeaveDay[] = [];
  const remaining = st.classes.flatMap((c) => c.pools.map((p) => ({ ...p, count: p.primary ? Math.min(plan.k, st.top) : p.count })));
  const vacation = remaining.filter((p) => p.category === "vacation").sort((a, b) => a.last - b.last);
  const reserved = new Set(plan.leave.filter((l) => l.category === "vacation").map((l) => l.day));
  const grants = conditional.filter((p) => p.conditional).map((p) => ({ ...p })).sort((a, b) => a.last - b.last);
  const pending: ScenarioPick[] = [];
  const sorted = [...new Map(picks.map((p) => [p.day, p])).values()].sort((a, b) => a.day - b.day);
  for (const pick of sorted) {
    const day = pick.day;
    if (day < st.from || day > st.to) outside.push(pick);
    else if (st.days[day - st.days[0].day].off) alreadyOff.push(pick);
    else if (shared.includes(pick.category)) pending.push(pick);
    else {
      const grant = grants.find((p) => p.category === pick.category && p.count > 0 && p.first <= day && day <= p.last);
      if (!grant) over.push(pick);
      else {
        grant.count--;
        reserved.delete(day);
        counted.push(pick);
      }
    }
  }
  // Keep all other vacation bookings viable even when a later date needs
  // a different grant. Only debit shared dates from the re-plan.
  let allocation: Map<number, Pool> | null = null;
  for (const pick of pending) {
    const trial = allocate([...new Set([...reserved, pick.day])], vacation);
    if (!trial) over.push(pick);
    else {
      reserved.add(pick.day);
      allocation = trial;
      counted.push(pick);
    }
  }
  counted.sort((a, b) => a.day - b.day);
  let released = 0;
  for (const { day, category } of counted) {
    const sharedDay = shared.includes(category);
    if (sharedDay) allocation!.get(day)!.count--;
    const booked = planned.get(day);
    if (!booked) continue;
    replaced.push({ day, category: booked });
    if (!sharedDay || booked !== "vacation") released++;
  }
  const before: Partial<Record<Category, number>> = { ...plan.byCategory };
  const after: Partial<Record<Category, number>> = { ...plan.byCategory };
  for (const r of replaced) after[r.category] = (after[r.category] ?? 0) - 1;
  for (const p of counted) after[p.category] = (after[p.category] ?? 0) + 1;
  const set = new Set([...plan.leave.map((l) => l.day), ...counted.map((p) => p.day)]);
  const breaks = breaksOf(st.days, set, st.from, st.to, strategyInfo(plan.strategy).free);
  return {
    counted,
    alreadyOff,
    outside,
    over,
    replaced,
    released,
    remaining,
    days: { before: plan.days, after: breaks.reduce((sum, b) => sum + b.length, 0) },
    before,
    after,
    breaks,
  };
}

/** Keep isolated conditional days in the total even for strategies excluding free breaks. */
export function replanScenario(st: Setup, strategy: StrategyId, what: ScenarioResult, weather?: WeatherInput) {
  const overrides = { ...st.rules.overrides };
  const leave = new Set(what.counted.map((p) => p.day));
  for (const d of leave) overrides[fromDay(d)] = "off";
  const k = what.remaining.find((p) => p.primary)?.count ?? 0;
  const next = setup({ ...st.rules, overrides }, st.from, st.to, what.remaining, k, weather);
  const plan = solve(next, strategy, k);
  for (const l of plan.leave) leave.add(l.day);
  const breaks = breaksOf(st.days, leave, st.from, st.to, strategyInfo(strategy).free);
  return { days: breaks.reduce((sum, b) => sum + b.length, 0), credits: plan.credits };
}
