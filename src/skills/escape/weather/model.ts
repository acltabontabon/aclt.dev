import { daysInMonth, monthOf, yearOf } from "../../lib/days";
import { seasonalOf, type Seasonal } from "./climate";
import { horizonOf, tierOf, type Forecast, type Horizon, type Tier } from "./forecast";
import { hazardOf, judgeDay, judgeMonth, judgeRun, RANK, type Activity, type DayWeather, type Judgement, type Level } from "./suitability";

/**
 * Weather for the plan: which evidence each day gets, what it says for the
 * chosen activity, and what a break adds up to. Pure.
 */

export interface DayView {
  day: number;
  /** Where the judgement comes from: the forecast, or the averages when the forecast doesn't reach or doesn't know. */
  horizon: Horizon;
  tier: Tier;
  judgement: Judgement;
  /** The forecast's own figures, for days it covers (even when they were too incomplete to judge). */
  weather?: DayWeather;
}

/** A day the forecast itself judged: the only kind of day a weather opportunity may rest on. */
export const forecastKnown = (v: DayView) => v.tier !== "seasonal" && v.judgement.level !== "unknown";

/** A day's seasonal standing: its month's averages, judged. The optimizer's one basis. */
export function seasonalLevel(dest: string | undefined, activity: Activity, day: number): Level {
  const month = monthOf(day);
  const s = seasonalOf(dest, month);
  return judgeMonth(s?.climate, daysInMonth(yearOf(day), month), activity).level;
}

/** Cached per month: the optimizer asks for every day of the year. */
export function seasonalLevels(dest: string | undefined, activity: Activity): (day: number) => Level {
  const memo = new Map<string, Level>();
  return (day) => {
    const key = `${yearOf(day)}-${monthOf(day)}`;
    let level = memo.get(key);
    if (!level) {
      level = seasonalLevel(dest, activity, day);
      memo.set(key, level);
    }
    return level;
  };
}

/**
 * One day's evidence. Where the forecast covers the day and can judge it,
 * that; where it can't (a missing key figure), the month's average instead,
 * labelled as such (tier "seasonal"), so an average never passes for a
 * forecast. A hazard in the forecast's figures is kept either way.
 */
export function dayView(dest: string | undefined, activity: Activity, day: number, today: number, forecast: Forecast | null): DayView {
  const horizon = horizonOf(day, today, forecast);
  const month = monthOf(day);
  const seasonal = () => judgeMonth(seasonalOf(dest, month)?.climate, daysInMonth(yearOf(day), month), activity);
  if (horizon !== "seasonal") {
    const weather = forecast!.days.find((d) => d.day === day)!;
    const judgement = judgeDay(weather, activity, horizon === "outlook");
    if (judgement.level !== "unknown") return { day, horizon, tier: tierOf(day, today, forecast), weather, judgement };
    return { day, horizon: "seasonal", tier: "seasonal", weather, judgement: seasonal() };
  }
  return { day, horizon, tier: "seasonal", judgement: seasonal() };
}

/**
 * The optimizer's weather: a fresh forecast's judgement where it knows the
 * day, the seasonal standing everywhere else (cached per month). Pass null
 * for a stale forecast: a stale copy never plans anything.
 */
export function planLevels(dest: string | undefined, activity: Activity, today: number, forecast: Forecast | null): (day: number) => Level {
  const seasonal = seasonalLevels(dest, activity);
  if (!forecast) return seasonal;
  const near = new Map<number, Level>();
  for (const w of forecast.days) {
    if (horizonOf(w.day, today, forecast) === "seasonal") continue;
    const level = judgeDay(w, activity, horizonOf(w.day, today, forecast) === "outlook").level;
    if (level !== "unknown") near.set(w.day, level);
  }
  return (day) => near.get(day) ?? seasonal(day);
}

export interface Segment {
  horizon: Horizon;
  from: number;
  to: number;
  level: Level;
}

export interface BreakWeather {
  days: DayView[];
  level: Level;
  worst: DayView | undefined;
  /** Runs of days with the same kind of evidence, each judged on its own. */
  segments: Segment[];
  /** The first forecast day with a hazard, if any: checked day by day, whatever the overall word says. */
  hazard?: { day: number; what: string };
  /** Days the forecast itself judged, and days only the averages speak for. */
  known: number;
  /** The same break judged on the seasonal basis alone, for comparing with others. */
  seasonal: Level;
}

/**
 * A break's weather. The overall word is the lower middle of its days
 * (judgeRun); the worst day is always kept beside it, so one stormy day in a
 * fine week stays in sight.
 */
export function breakWeather(dest: string | undefined, activity: Activity, start: number, end: number, today: number, forecast: Forecast | null): BreakWeather {
  const days: DayView[] = [];
  for (let d = start; d <= end; d++) days.push(dayView(dest, activity, d, today, forecast));
  const run = judgeRun(days.map((v) => v.judgement.level));
  const known = days.filter((v) => v.judgement.level !== "unknown").sort((a, b) => RANK[a.judgement.level] - RANK[b.judgement.level]);
  const segments: Segment[] = [];
  for (const v of days) {
    const last = segments[segments.length - 1];
    if (last && last.horizon === v.horizon) last.to = v.day;
    else segments.push({ horizon: v.horizon, from: v.day, to: v.day, level: "unknown" });
  }
  for (const seg of segments) seg.level = judgeRun(days.filter((v) => v.day >= seg.from && v.day <= seg.to).map((v) => v.judgement.level)).level;
  const hazardDay = days.find((v) => v.weather && hazardOf(v.weather));
  const seasonal = judgeRun(Array.from({ length: end - start + 1 }, (_, i) => seasonalLevel(dest, activity, start + i))).level;
  return {
    days,
    level: run.level,
    worst: known[0],
    segments,
    hazard: hazardDay ? { day: hazardDay.day, what: hazardOf(hazardDay.weather!)! } : undefined,
    known: days.filter(forecastKnown).length,
    seasonal,
  };
}

/** The kind of sky, for choosing a line. Read from the same figures that are shown. */
export type SkyKind = "sunny" | "rainy" | "hot" | "cloudy" | "cool" | "unknown";

const avg = (xs: (number | null | undefined)[]) => {
  const v = xs.filter((x): x is number => typeof x === "number" && Number.isFinite(x));
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
};

export function skyOf(bw: BreakWeather, dest: string | undefined): SkyKind {
  const forecast = bw.days.filter((d) => d.weather).map((d) => d.weather!);
  if (forecast.length * 2 >= bw.days.length && forecast.length > 0) {
    const rainH = avg(forecast.map((w) => w.rainHours));
    const feels = avg(forecast.map((w) => w.feelsMax ?? w.tmax));
    const sun = avg(forecast.map((w) => w.sun));
    const tmax = avg(forecast.map((w) => w.tmax));
    if (rainH === null && feels === null) return "unknown";
    if (rainH !== null && rainH >= 4) return "rainy";
    if (feels !== null && feels >= 36) return "hot";
    if (tmax !== null && tmax <= 24) return "cool";
    if (sun !== null && sun >= 7) return "sunny";
    return "cloudy";
  }
  const months = [...new Set(bw.days.map((d) => monthOf(d.day)))].map((m) => ({ m, s: seasonalOf(dest, m) })).filter((x): x is { m: number; s: Seasonal } => !!x.s);
  if (months.length === 0) return "unknown";
  const share = avg(months.map(({ m, s }) => (s.climate.rainDays ?? NaN) / daysInMonth(2027, m)));
  const feels = avg(months.map(({ s }) => s.climate.feelsMax ?? s.climate.tmax));
  const tmax = avg(months.map(({ s }) => s.climate.tmax));
  const sun = avg(months.map(({ s }) => s.climate.sun));
  if (share !== null && share >= 0.45) return "rainy";
  if (feels !== null && feels >= 36) return "hot";
  if (tmax !== null && tmax <= 24) return "cool";
  if (sun !== null && sun >= 7) return "sunny";
  if (share === null && feels === null) return "unknown";
  return "cloudy";
}

/** "Historically low" … for a month's rain, from how often it rains. */
export function rainWord(s: Seasonal | undefined, month: number): string {
  const rd = s?.climate.rainDays;
  if (typeof rd !== "number") return "No record";
  const share = rd / daysInMonth(2027, month);
  return share <= 0.15 ? "Historically low" : share <= 0.3 ? "Historically moderate" : share <= 0.5 ? "Historically high" : "Historically very high";
}

export function tempWord(s: Seasonal | undefined): string {
  const t = s?.climate.tmax;
  if (typeof t !== "number") return "No record";
  return t <= 24 ? "Relatively cool" : t <= 29 ? "Mild" : t <= 32 ? "Warm" : "Hot";
}

/** Twelve months as a block sparkline, scaled to the place's own wettest month. */
export function rainSparkline(dest: string | undefined): { bars: string; months: (number | null)[] } {
  const blocks = "▁▂▃▄▅▆▇█";
  const values = Array.from({ length: 12 }, (_, i) => seasonalOf(dest, i + 1)?.climate.rain ?? null);
  const max = Math.max(1, ...values.map((v) => v ?? 0));
  return { bars: values.map((v) => (v === null ? "·" : blocks[Math.min(7, Math.round((v / max) * 7))])).join(""), months: values };
}

/** A month's seasonal level as one block, for the year's margin. */
export const LEVEL_BLOCK: Record<Level, string> = { excellent: "▇", favorable: "▇", mixed: "▄", unfavorable: "▂", poor: "▁", unknown: "·" };

/** One character of sky per day: from the forecast where it reaches, a plain dot for an average (it has no days). */
export function skyGlyph(d: DayView): string {
  const w = d.weather;
  if (!w) return "·";
  if (hazardOf(w)) return "!";
  if ((w.rainHours ?? 0) >= 4 || (w.rain ?? 0) >= 5) return "/";
  if ((w.rain ?? 0) > 0.2) return "'";
  if ((w.sun ?? 0) >= 7) return "°";
  return "~";
}

