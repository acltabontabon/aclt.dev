import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useBlock } from "@/terminal/context";
import { Cmd, Next } from "@/terminal/present";
import { pick as pickOne } from "@/terminal/lib/seed";
import { modeOf, type SkillViewProps } from "../catalog";
import { useMedia, useMounted } from "../hooks";
import { coveredYears, HOLIDAYS, holidaysIn } from "../holidays/data";
import { flagNumber, parseArgs } from "../lib/args";
import { dayOf, daysInMonth, fromDay, MONTH_NAMES, monthOf, parseDateList, parseWeekdays, rangeLabel, shortDate, toDay, todayIn, weekday, yearOf } from "../lib/days";
import { isRecord, useStored } from "../lib/storage";
import { localFor, workplaceFrom } from "../holidays/local";
import { rememberedPlace, useLocal } from "../holidays/useLocal";
import { cleanRule } from "../payday/cycle";
import type { Rule as PayRule } from "../payday/schedule";
import { Top } from "../ui";
import { Almanac, type AlmanacLocal } from "./Almanac";
import { ahead, allocate, balances as balancesOf, groundFor } from "./around";
import { Brief, type Period, type SpanChoice } from "./Brief";
import { monthsBetween, nextHoliday } from "./calendar";
import { Card, type CardAction } from "./Card";
import { Review, type DeskDay } from "./Editorial";
import { cleanCycle, diagnose, predict, type Cycle } from "./ailments";
import { MedicalHistory } from "./Medical";
import { OccasionNote } from "./Occasion";
import { cleanEvents, occasionsIn, RULES as OCCASION_RULES, type Event } from "./occasions";
import { Destination } from "./Destination";
import { fromStored, historyOf, record, redo, toStored, undo, type Edit, type Edits, type History, type StoredEdits } from "./edits";
import { cleanWeather, NO_WEATHER, type WeatherChoice } from "./weather/choice";
import { destinationOf } from "./weather/climate";
import { isFresh, msToManilaMidnight, rounded, FRESH_MS, type Forecast } from "./weather/forecast";
import { dayView, planLevels, seasonalLevels } from "./weather/model";
import { hazardOf, LEVEL_WORD, PREFERENCES, type Activity } from "./weather/suitability";
import { useForecast, useHere } from "./weather/useWeather";
import { COMMENTARY, savedLine, TAGLINE } from "./flavor";
import { Exports } from "./Exports";
import { awayOf, everyBreak } from "./tally";
import { CATEGORIES, CATEGORY, cleanArsenal, defaultArsenal, isPreset, suggestible, totalOf, withPreset, type Arsenal as ArsenalValue, type Category, type Preset } from "./leave";
import { Leave } from "./LeaveList";
import { markOf } from "./marks";
import { MonthGrid, type Band, type DaySignal } from "./MonthGrid";
import { MyPlan } from "./MyPlan";
import { fromLeave, parseStrategy, setup, solve, STRATEGIES, strategyInfo, type LeaveDay, type StrategyId, type WeatherInput } from "./optimize";
import { classify, breaksOf, returnDay, type CalendarRules, type Window } from "./plan";
import { autoSplit, fits, look, lookRange } from "./playground";
import { Prefs, type PrefItem } from "./Prefs";
import { rangeFor } from "./range";
import { review } from "./review";
import { countedFrom, dated, leftOf, leftWords, retyped, standing, type Left } from "./standing";
import { Settings as CalendarPanel, type CalendarSettings } from "./Settings";
import { Choices } from "./Setup";
import { Workplace } from "./Workplace";
import { Insights } from "./Insights";
import { Sources } from "./Sources";
import { collisions, crowded, government, incident, managementMonth, oneCredit, partTimer, paydayAligned, rank, reserves, sabbatical, softReentries } from "./intel";
import { DISRUPTIONS, disruptionsFor, linksFor } from "./disruptions";
import { liquidity, PAY_CHOICES, payBasis, paydaysIn, type PayChoice } from "./payday";
import { skyOf as skyMarkOf } from "./skies";
import { addMonths, because, briefSpan, candidates, costWords, dayBrief, extension, freeBreaks, fullSpan, fund, monthKey, monthName, monthOfDay, monthSpan, monthsThrough, nearestMonth, placeableIn, sameMonth, takeWords, tradeOff, weekdayName, type Candidate, type MonthRef } from "./suggest";
import { WANTS, plural, workweekLabel } from "./words";
import { Legend, Year } from "./Year";
import { YearMap } from "./YearMap";
import s from "./escape.module.css";
import n from "./now.module.css";

/**
 * The Strategic Disappearance Plan. The calendar is the page: one question
 * ("find me a break in February using up to 1 leave day"), one month, one
 * recommended break drawn on it, one action. Tapping any date previews what
 * taking it would do, in the same place the recommendation was.
 *
 * Two things are kept apart everywhere. The *plan* is only what the visitor
 * saved: dates with a kind of leave, and dates to avoid (`act.escape`,
 * `fixed`). A *suggestion* or a *preview* is worked out from the engine on
 * top of that plan and changes nothing until its button is pressed, so
 * browsing months, changing a preference or a forecast arriving can never
 * spend a credit or move a saved date. Every number comes from the same
 * arithmetic as before (optimize.ts, around.ts, playground.ts); the ranking
 * of single breaks is suggest.ts.
 */

interface Stored extends CalendarSettings {
  arsenal: ArsenalValue;
  /** How much of each protective kind a suggestion may use once it is allowed at all. */
  preset: Preset;
  /** The plan: saved dates and dates to avoid, as ISO dates. */
  fixed: StoredEdits;
  /** Where to and what for: never coordinates, only the choice. */
  weather: WeatherChoice;
  /** Where you work, for its local days off (holidays/local.json): an id, never a position. */
  workplace: string | null;
  /** Local entries the employer doesn't observe. */
  localOff: string[];
  /** Whose paydays: /payday's own rule ("auto"), a common schedule, or none. */
  pay: PayChoice;
  /** A tracked cycle, only if the visitor added one: a date and a length, nothing else. */
  cycle: Cycle | null;
  /** Occasions of the visitor's own: an ISO date and a short name. */
  events: Event[];
  /** Built-in occasions not celebrated here ("valentines", "birthday"…). */
  occasionsOff: string[];
  /** What a break is ranked for. */
  goal: StrategyId;
  /** The leave days one month's search may use. A search limit, never a balance. */
  upTo: number;
}

const DEFAULTS: Stored = {
  arsenal: defaultArsenal(5),
  preset: "strategic",
  fixed: { pins: [], guards: [] },
  weather: NO_WEATHER,
  workplace: null,
  localOff: [],
  pay: "auto",
  cycle: null,
  events: [],
  occasionsOff: [],
  goal: "annual",
  upTo: 1,
  workdays: [1, 2, 3, 4, 5],
  blocked: "",
  companyOff: "",
  companyWork: "",
  tentative: false,
};

/**
 * Whatever is stored, as valid settings. Older visits stored only `budget`
 * and the calendar, and before presets, sick and emergency leave were never
 * planned: a returning visitor keeps exactly that until they choose
 * otherwise.
 */
function clean(raw: unknown): Stored | undefined {
  if (!isRecord(raw)) return undefined;
  const text = (value: unknown) => (typeof value === "string" ? value.slice(0, 2000) : "");
  const workdays = Array.isArray(raw.workdays) ? raw.workdays.filter((d): d is number => Number.isInteger(d) && d >= 0 && d <= 6) : DEFAULTS.workdays;
  let arsenal = cleanArsenal(raw.arsenal, raw.budget);
  let preset: Preset = isPreset(raw.preset) ? raw.preset : "strategic";
  if (!isPreset(raw.preset) && isRecord(raw.arsenal)) {
    const leaveRaw = isRecord(raw.arsenal.leave) ? raw.arsenal.leave : {};
    const wasConditional = (["wellness", "compensatory", "other"] as const).some((c) => isRecord(leaveRaw[c]) && (leaveRaw[c] as Record<string, unknown>).conditional === true);
    preset = wasConditional ? "custom" : "model";
    if (preset === "custom") arsenal = withPreset(arsenal, "model");
  }
  return {
    arsenal,
    preset,
    fixed: toStored(fromStored(raw.fixed)),
    workdays: workdays.length > 0 ? [...new Set(workdays)].sort() : DEFAULTS.workdays,
    blocked: text(raw.blocked),
    companyOff: text(raw.companyOff),
    companyWork: text(raw.companyWork),
    tentative: raw.tentative === true,
    weather: cleanWeather(raw.weather),
    workplace: typeof raw.workplace === "string" && /^[a-z0-9-]{2,40}$/.test(raw.workplace) ? raw.workplace : null,
    localOff: Array.isArray(raw.localOff) ? raw.localOff.filter((x): x is string => typeof x === "string" && x.length < 80).slice(0, 50) : [],
    pay: PAY_CHOICES.some((c) => c.id === raw.pay) ? (raw.pay as PayChoice) : "auto",
    cycle: cleanCycle(raw.cycle),
    events: cleanEvents(raw.events),
    occasionsOff: Array.isArray(raw.occasionsOff) ? raw.occasionsOff.filter((x): x is string => typeof x === "string" && /^[a-z]{3,16}$/.test(x)).slice(0, 12) : [],
    goal: STRATEGIES.some((x) => x.id === raw.goal) ? (raw.goal as StrategyId) : "annual",
    upTo: typeof raw.upTo === "number" && Number.isInteger(raw.upTo) && raw.upTo >= 0 && raw.upTo <= 60 ? raw.upTo : 1,
  };
}

type Perspective = "plan" | "holidays";
const MODE_WORDS: Record<string, "plan" | "weekends" | "holidays"> = { plan: "plan", weekends: "weekends", longweekends: "weekends", holidays: "holidays", holiday: "holidays" };

/** `/escape holidays 2027`, `/escape weekends`, `/escape annual 2027 --budget 5`. */
function opening(args: readonly string[]): { perspective: Perspective; strategy?: StrategyId; rest: string[] } {
  const { mode, restArgs } = modeOf(args, Object.keys(MODE_WORDS));
  if (mode) {
    const kind = MODE_WORDS[mode];
    return { perspective: kind === "holidays" ? "holidays" : "plan", strategy: kind === "weekends" ? "government" : undefined, rest: restArgs };
  }
  const strategy = args[0] ? parseStrategy(args[0]) : undefined;
  if (strategy) return { perspective: "plan", strategy, rest: args.slice(1) };
  return { perspective: "plan", rest: [...args] };
}

/** How far a preview of the whole stretch may reach: 15 covers most people; more only when there is more. */
const rulerTop = (budget: number) => (budget <= 15 ? 15 : Math.min(60, Math.ceil((budget + 3) / 5) * 5));

const EMPTY_MAP = new Map<number, Category>();
const PAGASA_URL = "https://www.pagasa.dost.gov.ph/";

/** "12–14 February 2027", and under it what it buys: "3 days off". */
const spanTitle = (start: number, end: number, length: number) => (
  <>
    <span>{fullSpan(start, end)}</span>{" "}
    <span className={n.gets}>{plural(length, "day")} off</span>
  </>
);

/** What was just saved, said once. */
interface Moment {
  day: number;
  line: string;
}

/** The plan as it is edited here: nothing is ever placed automatically, so nothing is held. */
const own = (e: Edits): Edits => ({ ...e, held: [] });

export default function EscapeView({ args }: SkillViewProps) {
  const { block, depth, model } = useBlock();
  const mounted = useMounted();
  const start = useMemo(() => opening(args), [args]);
  const parsed = useMemo(() => parseArgs(start.rest), [start.rest]);
  const [perspective, setPerspective] = useState<Perspective>(start.perspective);
  const [stored, setStored, loaded] = useStored<Stored>("act.escape", DEFAULTS, clean);

  // arguments win for this block until the matching control is touched; changes are saved
  const flagStrategy = typeof parsed.flags.strategy === "string" ? parseStrategy(parsed.flags.strategy) : undefined;
  const [goalArg, setGoalArg] = useState<StrategyId | undefined>(start.strategy ?? flagStrategy);
  const [budgetArg] = useState(() => flagNumber(parsed.flags.budget, 0, 60));
  const [workweekArg] = useState(() => (typeof parsed.flags.workweek === "string" ? parseWeekdays(parsed.flags.workweek) : undefined));
  const touched = useRef(new Set<string>());
  const vacationArg = budgetArg !== undefined && !touched.current.has("budget");
  const weekArg = workweekArg !== undefined && !touched.current.has("workdays");
  const settings: Stored = {
    ...stored,
    // days said in the command are days in hand today
    arsenal: vacationArg ? { ...stored.arsenal, leave: { ...stored.arsenal.leave, vacation: { ...stored.arsenal.leave.vacation, credits: budgetArg, asOf: undefined, reserved: Math.min(stored.arsenal.leave.vacation.reserved, budgetArg) } } } : stored.arsenal,
    workdays: weekArg ? workweekArg : stored.workdays,
  };
  // Saved dates are only good with the leave and the week they were found with, so those are saved with them. Fewer days
  // than the balance on record are a limit on this search, not a new balance.
  const typed = stored.arsenal.leave.vacation;
  const ownLeave = vacationArg && (budgetArg > typed.credits || (!typed.asOf && typed.credits === DEFAULTS.arsenal.leave.vacation.credits)) ? settings.arsenal : stored.arsenal;
  /** Whether this browser keeps what is saved here. Private windows and full disks don't, and then "saved" isn't true. */
  const [kept, setKept] = useState(true);
  const update = (patch: Partial<Stored>) => {
    const next = { ...patch };
    if (patch.fixed) {
      next.arsenal = dated(patch.arsenal ?? ownLeave, todayIn("Asia/Manila"));
      if (weekArg && patch.workdays === undefined) next.workdays = settings.workdays;
      if (vacationArg && next.arsenal.leave.vacation.credits === budgetArg) touched.current.add("budget");
    }
    for (const key of Object.keys(next)) if (key !== "arsenal") touched.current.add(key);
    if (patch.arsenal) touched.current.add("budget");
    setKept(setStored((current) => ({ ...current, ...next })));
  };
  const arsenal = settings.arsenal;
  const preset = settings.preset;

  /** Which month or stretch is being planned; null until the first plan decides. */
  const [chosen, setChosen] = useState<Period | null>(null);
  const [briefOpen, setBriefOpen] = useState<"period" | "budget" | null>(null);
  /** Leave & preferences: closed, or open on one of its lines (or none). */
  const [prefs, setPrefs] = useState<{ open: string | null } | null>(null);
  const [selection, setSelection] = useState<{ start: number; end: number } | null>(null);
  /** The first date of a trip being chosen one tap at a time. */
  const [rangeFrom, setRangeFrom] = useState<number | null>(null);
  /** Which of the ranked breaks is shown: "try another" steps through them. */
  const [skip, setSkip] = useState(0);
  /** Looking for another break even though this month already has one saved. */
  const [hunting, setHunting] = useState(false);
  const [moment, setMoment] = useState<Moment | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  /** The saved break (by its first day) an alternative to bad weather is being looked at for. */
  const [altFor, setAltFor] = useState<number | null>(null);
  /** A kind of leave chosen by hand for the date in view. */
  const [kindPick, setKindPick] = useState<{ key: string; category: Category } | null>(null);
  const [spanBudget, setSpanBudget] = useState<number | null>(null);
  const [monthBudget, setMonthBudget] = useState<number | null>(budgetArg ?? null);
  const [here, askHere] = useHere();
  const seq = useRef(0);
  const lastLine = useRef<string | undefined>(undefined);

  // the plan, with an undo history; it is saved as it changes
  const [history, setHistory] = useState<History>(() => historyOf(own(fromStored(null))));
  const storedFixed = JSON.stringify(stored.fixed);
  const presentFixed = JSON.stringify(toStored(history.present));
  useEffect(() => {
    // stored dates arrived (or another tab changed them): they are the starting point
    if (storedFixed !== presentFixed) setHistory(historyOf(own(fromStored(JSON.parse(storedFixed)))));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storedFixed]);
  const edits = history.present;

  // a Philippine calendar: today is Manila's today, wherever the visitor's clock is
  const today = mounted && loaded ? todayIn("Asia/Manila") : null;
  const covered = coveredYears();
  const lastCovered = dayOf(covered[covered.length - 1], 12, 31);
  /** From today to where the proclaimed holidays stop: everything saved lives on this one calendar. */
  const horizon = useMemo(() => (today === null ? null : { from: today, to: today > lastCovered ? today + 364 : Math.min(lastCovered, today + 400) }), [today, lastCovered]);
  // dates saved for a break that has passed are history: kept, never a conflict
  const pins = useMemo(() => ahead(edits.pins, today ?? 0), [edits.pins, today]);
  const guards = edits.guards;

  // commands with a month, a year, a strategy or flags already say what stretch they mean
  const period: Period | null = useMemo(() => {
    if (chosen) return chosen;
    if (today === null) return null;
    const asked = rangeFor(parsed.words, parsed.flags, today);
    if (asked.month) return { kind: "month", m: asked.month };
    const wide = !!start.strategy || !!flagStrategy || budgetArg !== undefined || asked.year !== undefined || parsed.flags.from !== undefined || parsed.flags.to !== undefined;
    if (wide) return { kind: "span", word: null };
    // a returning visitor opens on their next saved date; everyone else on this month
    const next = [...fromStored(stored.fixed).pins.keys()].filter((d) => d >= today).sort((a, b) => a - b)[0];
    return { kind: "month", m: monthOfDay(next ?? today) };
    // read from what was stored when the page opened; `opened` below holds it from then on
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chosen, today, parsed, start.strategy]);
  useEffect(() => {
    // the opening stretch is decided once: later edits to the plan never move the page
    if (!chosen && period) setChosen(period);
  }, [chosen, period]);
  // a month that has gone by, or one whose holidays aren't proclaimed yet, becomes the nearest that can be planned, and the page says so
  const asked = period?.kind === "month" ? period.m : null;
  const month = useMemo(() => (asked && horizon ? nearestMonth(asked, horizon.from, horizon.to) : asked), [asked, horizon]);

  // the workplace's local days: loaded only once one is named (or its chooser opens)
  const localState = useLocal(today !== null && (!!settings.workplace || prefs?.open === "calendar"));
  const localData = localState.status === "ready" ? localState.data : null;
  const workplace = localData?.places.find((x) => x.id === settings.workplace) ?? null;
  const localWaiting = !!settings.workplace && (localState.status === "idle" || localState.status === "loading");
  const localKey = `${settings.workplace}|${settings.localOff.join()}|${localData ? "y" : "n"}`;
  const local = useMemo(
    () => (localData && settings.workplace && horizon ? localFor(localData, settings.workplace, horizon.from - 60, horizon.to + 60, new Set(settings.localOff)) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [localKey, horizon],
  );
  const [suggested] = useState(() => (typeof window === "undefined" ? null : rememberedPlace()));

  const exclusions = `${settings.blocked} ${typeof parsed.flags.exclude === "string" ? parsed.flags.exclude : ""}`;
  const blocked = useMemo(() => parseDateList(exclusions), [exclusions]);
  const companyOff = useMemo(() => parseDateList(settings.companyOff), [settings.companyOff]);
  const companyWork = useMemo(() => parseDateList(settings.companyWork), [settings.companyWork]);
  const invalid = [...blocked.invalid, ...companyOff.invalid, ...companyWork.invalid];
  const baseKey0 = `${settings.workdays.join()}|${settings.tentative}|${blocked.days.join()}|${companyOff.days.join()}|${companyWork.days.join()}`;
  const rulesKey = `${baseKey0}|${local ? localKey : ""}`;
  /** The national calendar with the employer's exceptions. */
  const nationalRules: CalendarRules = useMemo(() => {
    const overrides: Record<string, "off" | "work"> = {};
    for (const d of companyWork.days) overrides[fromDay(d)] = "work";
    for (const d of companyOff.days) overrides[fromDay(d)] = "off";
    return { workdays: settings.workdays, holidays: HOLIDAYS, overrides, includeTentative: settings.tentative, blocked: blocked.days };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [baseKey0]);
  const rules: CalendarRules = useMemo(() => (local && local.holidays.length > 0 ? { ...nationalRules, holidays: [...HOLIDAYS, ...local.holidays] } : nationalRules), [nationalRules, local]);

  // a tracked cycle's first days: where a sick day is most believable (the fabricated chart's business only)
  const cycleKey = settings.cycle ? `${settings.cycle.start}:${settings.cycle.length}` : "";
  const cycleDays = useMemo(() => (settings.cycle && horizon ? predict(settings.cycle, horizon.from - 3, horizon.to + 3) : null), [cycleKey, horizon]); // eslint-disable-line react-hooks/exhaustive-deps
  const likely = cycleDays?.likely;
  // the days people celebrate that nobody proclaims: drawn on the calendar, and a break leans towards them
  const occasionsKey = JSON.stringify([settings.events, settings.occasionsOff, arsenal.birthday]);
  const occasions = useMemo(
    () => (horizon ? occasionsIn(horizon.from - 31, horizon.to + 31, { off: settings.occasionsOff, birthday: arsenal.birthday, events: settings.events }) : []),
    [horizon, occasionsKey], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const occasionAt = useMemo(() => new Map(occasions.map((o) => [o.day, o])), [occasions]);
  const occasionNames = useMemo(() => new Map(occasions.map((o) => [o.day, o.name])), [occasions]);
  const wanted = useMemo(() => new Set(occasions.filter((o) => horizon && o.day >= horizon.from && o.day <= horizon.to).map((o) => o.day)), [occasions, horizon]);

  // the leave as pools of credits with the days they may be used on, as they stand today: leave already
  // taken is gone, every January's grant since is in. Suggestions never reach sick leave unless planned
  // recovery days are allowed, and never emergency leave; a date picked by hand may.
  const arsenalKey = JSON.stringify(arsenal);
  const past = useMemo(() => new Map([...edits.pins].filter(([day]) => today !== null && day < today)), [edits.pins, today]);
  const pastKey = [...past].map(([d, c]) => `${d}${c[0]}`).join();
  const pools = useMemo(() => {
    if (!horizon) return null;
    const base = classify(rules, countedFrom(arsenal, horizon.from) - 14, horizon.to + 14);
    const working = (day: number) => {
      const info = base[day - base[0].day];
      return info ? !info.off : rules.workdays.includes(weekday(day));
    };
    const all = standing(arsenal, past, horizon.from, horizon.to, working, preset);
    return { ...all, pools: all.pools.map((x) => (suggestible(x.category, arsenal.leave[x.category]) ? x : { ...x, count: 0 })) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [horizon, rules, arsenalKey, preset, pastKey]);
  /** The same leave with every number as it is today: what the page shows. */
  const held = pools?.now ?? arsenal;
  const kFull = pools?.pools.find((x) => x.primary)?.count ?? 0;

  // where to, and what for
  const choice = settings.weather;
  const located = (choice.where === "here" || choice.where === "home") && here.status === "found" ? here : null;
  // staying home: the nearest public record remembered from a location shared on an earlier visit, never the position itself
  const remembered = choice.where === "home" && !located ? destinationOf(choice.home) : undefined;
  const destination = destinationOf(choice.where) ?? located?.near ?? remembered;
  const activity: Activity | null = choice.where !== "none" && choice.activity !== "none" ? choice.activity : null;
  const placeName = choice.where === "home" ? (located?.place ?? (remembered ? `home (${remembered.name}'s record)` : "home")) : destination && choice.where !== "here" ? destination.name : (located?.place ?? destination?.name ?? "");
  useEffect(() => {
    // remember home as the nearest public record, once a location was shared for it
    if (choice.where === "home" && here.status === "found" && here.near && choice.home !== here.near.id) update({ weather: { ...choice, home: here.near.id } });
    // update only reads what is passed to it
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [here, choice.where, choice.home]);

  // time moves on while the page is open: Manila's midnight, a forecast going stale, a tab coming back after a while
  const [clock, setClock] = useState(0);
  useEffect(() => {
    if (!mounted) return;
    let hiddenAt = 0;
    let dayAtHide = todayIn("Asia/Manila");
    const timer = window.setTimeout(() => setClock((c) => c + 1), msToManilaMidnight(Date.now()) + 1_000);
    const onVisibility = () => {
      if (document.hidden) {
        hiddenAt = Date.now();
        dayAtHide = todayIn("Asia/Manila");
        return;
      }
      if (hiddenAt && (Date.now() - hiddenAt >= 30 * 60_000 || todayIn("Asia/Manila") !== dayAtHide)) setClock((c) => c + 1);
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [mounted, clock]);

  // the forecast: whenever a place and a weather preference are known (never for "I just hate working")
  const point = located?.point ?? (destination ? rounded(destination, 2) : null);
  const forecastState = useForecast(point, !!activity && today !== null, located === null, clock);
  const forecast = forecastState.status === "ready" ? forecastState.forecast : null;
  const now = useMemo(() => (mounted ? Date.now() : 0), [mounted, clock, forecastState]); // eslint-disable-line react-hooks/exhaustive-deps
  const freshForecast = forecastState.status === "ready" && !forecastState.stale && isFresh(forecast, now) ? forecast : null;
  useEffect(() => {
    // a fresh forecast stops being fresh on its own: look again then
    if (!freshForecast) return;
    const timer = window.setTimeout(() => setClock((c) => c + 1), Math.max(1_000, freshForecast.at + FRESH_MS - Date.now() + 1_000));
    return () => window.clearTimeout(timer);
  }, [freshForecast]);

  const goal: StrategyId = goalArg ?? settings.goal;
  const effective: StrategyId = goal === "fugitive" && !(activity && destination) ? "annual" : goal;
  const periodKey = period ? (period.kind === "month" ? monthKey(period.m) : `span:${period.word}`) : "";

  /**
   * The forecast a ranking is made with is chosen when the question is asked
   * (a month, a budget, a goal, a place). One that arrives while an answer is
   * on the page never reorders it under a finger; it is used from the next
   * question on. Hazards are the exception: they always show.
   */
  const weatherKey = activity && destination ? `${destination.id}:${activity}` : "";
  const questionKey = `${periodKey}|${effective}|${rulesKey}|${arsenalKey}|${weatherKey}`;
  const [basisFor, setBasisFor] = useState<{ q: string; f: Forecast | null } | null>(null);
  if (today !== null && (basisFor === null || basisFor.q !== questionKey)) setBasisFor({ q: questionKey, f: freshForecast });
  const planBasis = basisFor && basisFor.q === questionKey ? basisFor.f : freshForecast;
  const weatherInput: WeatherInput | undefined = useMemo(
    () => (activity && destination ? { id: `${destination.id}:${activity}:${planBasis?.at ?? "seasonal"}`, levelOf: today !== null ? planLevels(destination.id, activity, today, planBasis) : seasonalLevels(destination.id, activity) } : undefined),
    [activity, destination, planBasis, today],
  );

  // one calendar for everything saved: today to where the holidays are known
  const poolsKey = JSON.stringify(pools?.pools.map((x) => [x.category, x.first, x.last, x.total, x.count]));
  const st = useMemo(
    () => (horizon && pools && !localWaiting ? setup(rules, horizon.from, horizon.to, pools.pools, rulerTop(kFull), weatherInput, likely, wanted) : null),
    [horizon, rules, poolsKey, kFull, weatherInput, localWaiting, likely, wanted], // eslint-disable-line react-hooks/exhaustive-deps
  );
  // the same calendar with the plan on it: saved leave as days off, avoided dates closed, the credits the plan left
  const pinsKey = [...pins].map(([d, c]) => `${d}${c[0]}`).join();
  const guardsKey = [...guards].join();
  const cappedKey = [...edits.capped].join();
  const ground = useMemo(
    () => (st && pools ? groundFor(st, pools.pools, pools.shared, kFull, pins, guards, weatherInput, edits.capped) : null),
    // the pools themselves too: what they have used is looked up by the very same objects
    [st, pools, pinsKey, guardsKey, cappedKey, kFull, weatherInput], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const plan = useMemo(() => (st && ground ? fromLeave(st, "annual", kFull, ground.fixed) : undefined), [st, ground, kFull]);
  const leaveKinds = useMemo(() => new Map((ground?.fixed ?? []).map((l) => [l.day, l.category])), [ground]);
  const leaveSet = useMemo(() => new Set(leaveKinds.keys()), [leaveKinds]);
  const allBreaks = useMemo(() => (st ? everyBreak(st, leaveSet) : []), [st, leaveSet]);
  /** The saved breaks: every run of days off with saved leave in it. */
  const trips = useMemo(() => allBreaks.filter((b) => b.leave.length > 0), [allBreaks]);
  const byDay = useMemo(() => new Map((st?.days ?? []).map((d) => [d.day, d])), [st]);
  const infoOf = useCallback((day: number) => byDay.get(day), [byDay]);
  const balances = useMemo(() => (pools && ground ? balancesOf(pools.pools, pools.shared, kFull, ground.fixed, [], ground.capped) : {}), [pools, ground, kFull]);
  const restWord = workweekLabel(settings.workdays) === "Mon–Fri" ? "weekend" : "rest day";
  const backOf = useCallback((w: Pick<Window, "end">, extra: readonly number[] = []) => (st ? returnDay(w, st.days, extra.length ? new Set([...leaveSet, ...extra]) : leaveSet, lastCovered)?.day : undefined), [st, leaveSet, lastCovered]);

  // paydays: /payday's own rule when there is one, or a common schedule, or none
  const [payRule] = useStored<PayRule | null>("act.payday", null, cleanRule);
  const basis = payBasis(settings.pay, payRule);
  const basisKey = basis ? JSON.stringify(basis.rule) : "";
  const paydays = useMemo(() => (basis && horizon ? paydaysIn(basis.rule, horizon.from - 5, horizon.to + 40) : []), [basisKey, horizon]); // eslint-disable-line react-hooks/exhaustive-deps
  const paySet = useMemo(() => new Set(paydays.map((x) => x.day)), [paydays]);

  // forecast hazards and skies: from any forecast on hand, drawn on their own dates only
  const signals = useMemo(() => {
    const out = new Map<number, DaySignal>();
    if (!activity || !forecast || today === null) return out;
    for (const w of forecast.days) {
      if (w.day < today) continue;
      const hazard = hazardOf(w);
      const sky = skyMarkOf(w, hazard);
      if (sky || hazard) out.set(w.day, { sky, hazard });
    }
    return out;
  }, [activity, forecast, today]);
  const hazards = useMemo(() => new Set([...signals].filter(([, v]) => v.hazard).map(([d]) => d)), [signals]);
  const hazardIn = (a: number, b: number) => {
    for (let d = a; d <= b; d++) if (signals.get(d)?.hazard) return { day: d, what: signals.get(d)!.hazard! };
    return undefined;
  };
  const stormy = trips.find((b) => hazardIn(b.start, b.end));

  /* ---------------------------------------------------------------- the question */

  const spanRange = useMemo(() => {
    if (!period || period.kind !== "span" || today === null || !horizon) return null;
    const said = period.word === null ? rangeFor(parsed.words, parsed.flags, today) : rangeFor(period.word ? [period.word] : [], {}, today);
    // like every suggestion, it starts tomorrow
    const clip = (r: typeof said) => ({ ...r, from: Math.max(r.from, Math.min(horizon.from + 1, horizon.to)), to: Math.min(r.to, horizon.to) });
    const r = clip(said);
    // a year with no holidays proclaimed yet, or one that has gone by: what can be planned instead, and why
    return r.to >= r.from ? { ...r, instead: null } : { ...clip(rangeFor([], {}, today)), instead: { label: said.label, past: said.to < today } };
  }, [period, today, horizon, parsed]);
  const monthRange = useMemo(() => (month && horizon ? monthSpan(month, horizon.from, horizon.to) : null), [month, horizon]);
  /** Where saved leave counts against the budget: the whole month, or the whole stretch. */
  const bounds = month ? { from: dayOf(month.year, month.month, 1), to: dayOf(month.year, month.month, daysInMonth(month.year, month.month)) } : spanRange;
  const used = bounds ? [...leaveSet].filter((d) => d >= bounds.from && d <= bounds.to).length : 0;
  const placeable = ground && (monthRange ?? spanRange) ? placeableIn(ground.pools, (monthRange ?? spanRange)!.from, (monthRange ?? spanRange)!.to) : 0;
  const budget = effective === "government" ? used : month ? (monthBudget ?? settings.upTo) : (spanBudget ?? used + placeable);
  const remaining = Math.max(0, budget - used);
  const setBudget = (v: number) => {
    setSkip(0);
    if (month) {
      setMonthBudget(v);
      update({ upTo: v });
    } else setSpanBudget(v);
    // asking for leave days is asking for more than the free weekends
    if (v > used && goal === "government") changeGoal("annual");
  };

  const search = useCallback(
    (from: number, to: number, spend: number, leave: ReadonlySet<number> = leaveSet, pooled = ground?.pools ?? [], days = ground?.st.days ?? []) =>
      st && today !== null
        ? candidates({ st, ground: days, leave, from, to, budget: spend, pools: pooled, today, goal: effective, occasions: occasionNames, levelOf: weatherInput?.levelOf, hazards })
        : [],
    [st, ground, leaveSet, today, effective, occasionNames, weatherInput, hazards],
  );
  // a suggestion starts tomorrow: nobody files leave for a day that has already begun (a date tapped by hand still can)
  const found = useMemo(() => (monthRange && today !== null && effective !== "government" ? search(Math.max(monthRange.from, today + 1), monthRange.to, remaining) : []), [monthRange, today, effective, search, remaining]);
  const free = useMemo(() => (monthRange && ground ? freeBreaks({ ground: ground.st.days, from: monthRange.from, to: monthRange.to }) : []), [monthRange, ground]);
  /** When this month has nothing left: the next one that does. Offered, never switched to. */
  const nextUseful = useMemo(() => {
    if (!month || !horizon || found.length > 0 || remaining <= 0 || effective === "government") return null;
    for (let i = 1; i <= 13; i++) {
      const m = addMonths(month, i);
      const r = monthSpan(m, horizon.from, horizon.to);
      if (!r) break;
      const leaveThere = [...leaveSet].filter((d) => monthOf(d) === m.month && yearOf(d) === m.year).length;
      if (search(r.from, r.to, Math.max(0, budget - leaveThere)).length > 0) return m;
    }
    return null;
  }, [month, horizon, found, remaining, effective, leaveSet, search, budget]);

  // the whole stretch at once: the optimizer's own answer around the plan, as a preview that saves nothing
  const preview = useMemo(() => {
    if (!spanRange || !st || !ground) return null;
    const clipped = ground.pools.map((x) => ({ ...x, first: Math.max(x.first, spanRange.from), last: Math.min(x.last, spanRange.to) })).filter((x) => x.first <= x.last);
    if (!clipped.some((x) => x.primary)) clipped.push({ category: "vacation", count: 0, total: 0, first: spanRange.from, last: spanRange.to, primary: true });
    const kMax = clipped.find((x) => x.primary)!.count;
    const stS = setup(ground.st.rules, spanRange.from, spanRange.to, clipped, rulerTop(kMax), weatherInput, likely, wanted);
    // the budget is over every kind at once, whoever pays for a day
    const made = effective === "government" || remaining <= 0 ? solve(stS, "government", 0) : solve(stS, effective, kMax, remaining);
    const adds = made.leave;
    const after = new Set([...leaveSet, ...adds.map((l) => l.day)]);
    const addSet = new Set(adds.map((l) => l.day));
    const breaks = everyBreak(st, after).filter((b) => b.end >= spanRange.from && b.start <= spanRange.to);
    return {
      adds,
      addSet,
      exact: made.exact,
      gain: awayOf(st, after) - awayOf(st, leaveSet),
      /** Breaks the preview makes or lengthens. */
      made: breaks.filter((b) => b.leave.some((d) => addSet.has(d))),
      /** Long weekends in the stretch that cost nothing. */
      free: breaks.filter((b) => b.leave.length === 0),
    };
  }, [spanRange, st, ground, effective, remaining, leaveSet, weatherInput, likely, wanted]);

  /* ---------------------------------------------------------------- changing the plan */

  const title = useRef<HTMLHeadingElement>(null);
  const refocus = useRef(false);
  useEffect(() => {
    // the button that was pressed is gone: its answer takes the focus, without moving the page
    if (!refocus.current) return;
    refocus.current = false;
    title.current?.focus({ preventScroll: true });
  });
  const stay = () => {
    refocus.current = true;
  };

  const commit = (next: History, said: { moment?: Moment; flash?: string } = {}) => {
    if (next === history) return;
    stay();
    setHistory(next);
    update({ fixed: toStored(next.present) });
    setMoment(said.moment ?? null);
    setFlash(said.flash ?? null);
    setSelection(null);
    setRangeFrom(null);
    setAltFor(null);
    setKindPick(null);
  };
  const edit = (e: Edit, said?: { moment?: Moment; flash?: string }) => commit(record(history, e), said);
  const save = (leave: readonly LeaveDay[], capped: boolean, release: readonly number[] = []) => {
    if (leave.length === 0) return;
    seq.current += 1;
    const days = leave.map((l) => l.day);
    let holidaysNear = 0;
    for (let d = days[0] - 3; d <= days[days.length - 1] + 3; d++) if (byDay.get(d)?.kind === "holiday") holidaysNear++;
    const line = savedLine({ days, weekday: weekday(days[0]), holidays: holidaysNear, seq: seq.current }, lastLine.current);
    lastLine.current = line;
    setHunting(false);
    setSkip(0);
    edit(release.length > 0 ? { type: "move", take: leave, release } : { type: "assign", leave, auto: [], capped }, { moment: { day: days[0], line } });
  };
  const undoLast = () => commit(undo(history), { flash: "Undone." });

  const changePeriod = (p: Period, choosing = false) => {
    setChosen(p);
    setSelection(null);
    // a trip whose first day is chosen may well end in the next month
    if (!choosing || p.kind !== "month") setRangeFrom(null);
    setSkip(0);
    setHunting(false);
    setMoment(null);
    setFlash(null);
    setAltFor(null);
  };
  const openMonth = (m: MonthRef, select?: { start: number; end: number }) => {
    if (!month || !sameMonth(month, m)) changePeriod({ kind: "month", m, from: period?.kind === "span" ? period : period?.kind === "month" ? period.from : undefined });
    setSelection(select ?? null);
    setMoment(null);
  };
  function changeGoal(id: StrategyId) {
    setGoalArg(undefined);
    setSkip(0);
    update({ goal: id });
  }
  const select = (sel: { start: number; end: number } | null) => {
    setSelection(sel);
    setMoment(null);
    setFlash(null);
    setAltFor(null);
    setKindPick(null);
  };
  const onSelect = (day: number | null, extend: boolean) => {
    if (day === null) {
      setRangeFrom(null);
      select(null);
      return;
    }
    // a trip is two taps: its first day, then its last (or Shift with the second)
    const anchor = rangeFrom ?? (extend && selection ? selection.start : null);
    setRangeFrom(null);
    select(anchor !== null && anchor !== day ? { start: Math.min(anchor, day), end: Math.max(anchor, day) } : { start: day, end: day });
  };

  /* ---------------------------------------------------------------- what a date may use */

  const taken = useMemo(() => ground?.used ?? new Map<never, number>(), [ground]);
  /** Every kind with a credit a date picked by hand could use on `day`, kept-back ones included. */
  const kindsFor = (day: number) =>
    !pools
      ? []
      : CATEGORIES.filter((c) => held.leave[c].on)
          .map((c) => {
            const source = pools.shared.includes(c) ? "vacation" : c;
            const left = pools.pools.filter((x) => x.category === source && x.first <= day && day <= x.last).reduce((sum, x) => sum + totalOf(x) - (taken.get(x) ?? 0), 0);
            return { category: c, left };
          })
          .filter((k) => k.left > 0);
  /**
   * What is left of a kind once these dates are taken too: ", leaving 4 of 5".
   * Only days that could be used on these dates count, so December never
   * looks richer for what January brings. `back` is saved leave they replace.
   */
  const afterWords = (leave: readonly LeaveDay[], back: readonly number[] = []) => {
    const kinds = new Set(leave.map((l) => l.category));
    if (!pools || !ground || kinds.size !== 1) return "";
    const source = pools.shared.includes(leave[0].category) ? "vacation" : leave[0].category;
    const usable = pools.pools.filter((p) => p.category === source && leave.some((l) => p.first <= l.day && l.day <= p.last));
    const { used: then } = allocate([...ground.fixed.filter((l) => !back.includes(l.day)), ...leave], pools.pools, pools.shared, ground.capped);
    const total = usable.reduce((sum, p) => sum + totalOf(p), 0);
    return total > 0 ? `, leaving ${total - usable.reduce((sum, p) => sum + (then.get(p) ?? 0), 0)} of ${total}` : "";
  };
  /**
   * The same leave somewhere better, for a saved break with severe weather in
   * its forecast: searched on the plan as it would be without that break, so
   * avoided dates stay avoided and every other saved date keeps its credits.
   */
  const detours = useMemo(() => new Map<number, Candidate | undefined>(), [st, ground, search]); // eslint-disable-line react-hooks/exhaustive-deps
  const detourFor = (b: Window): Candidate | undefined => {
    if (!st || !pools || today === null || !horizon || !hazardIn(b.start, b.end)) return undefined;
    if (!detours.has(b.start)) {
      const moving = new Set(b.leave);
      const rest = groundFor(st, pools.pools, pools.shared, kFull, new Map([...pins].filter(([d]) => !moving.has(d))), guards, weatherInput, edits.capped);
      const others = new Set(rest.fixed.map((l) => l.day));
      detours.set(b.start, search(Math.max(today + 1, b.start - 21), Math.min(horizon.to, b.end + 21), b.leave.length, others, rest.pools, rest.st.days).find((c) => c.leave.length === b.leave.length && (c.end < b.start || c.start > b.end)));
    }
    return detours.get(b.start);
  };
  /** Why no leave can be suggested in the month in view: it is spoken for, it hasn't been granted yet, or it has lapsed by then. */
  const whyNone = () => {
    if (!pools || !monthRange) return "";
    const usable = pools.pools.filter((p) => suggestible(p.category, held.leave[p.category]) && totalOf(p) > 0);
    if (usable.some((p) => p.first <= monthRange.to && p.last >= monthRange.from)) return "Every day you could use then is in your plan or kept back.";
    const next = usable.filter((p) => p.first > monthRange.to).sort((a, b) => a.first - b.first)[0];
    if (next) return `Your next ${plural(totalOf(next), `${CATEGORY[next.category].short} day`)} can be used from ${shortDate(next.first, true)}.`;
    const lapsed = usable.sort((a, b) => b.last - a.last)[0];
    return lapsed ? `Your ${CATEGORY[lapsed.category].name.toLowerCase()} can't be used after ${shortDate(lapsed.last, true)}.` : "There is no leave here that a suggestion may use.";
  };
  /** What the month's budget would have to become for these days, or null when they fit. */
  const overBudget = (days: readonly number[]) => {
    if (!month || !bounds) return null;
    const inside = days.filter((d) => d >= bounds.from && d <= bounds.to).length;
    return inside > 0 && used + inside > budget ? used + inside : null;
  };
  const outside = (days: readonly number[]) => (bounds && month ? days.filter((d) => d < bounds.from || d > bounds.to) : []);

  /* ---------------------------------------------------------------- the answer */

  const tripAt = (day: number) => trips.find((b) => day >= b.start && day <= b.end);
  const monthTrips = bounds ? trips.filter((b) => b.end >= Math.max(bounds.from, today ?? 0) && b.start <= bounds.to) : [];
  const dayLine = (day: number) => {
    const info = byDay.get(day);
    const kind = leaveKinds.get(day);
    if (kind) return `${CATEGORY[kind].name.toLowerCase()}, yours to file`;
    if (!info) return "";
    if (info.kind === "holiday" && info.holiday) return `${info.holiday.name}, a holiday`;
    if (info.kind === "company-off") return "your employer's day off";
    if (info.kind === "rest") return restWord;
    return "a working day";
  };
  const weatherWords = (a: number, b: number) => {
    if (!activity || !destination || today === null) return null;
    const views = [];
    for (let d = a; d <= b; d++) views.push(dayView(destination.id, activity, d, today, forecast));
    const known = views.filter((v) => v.tier !== "seasonal").length;
    const c = found.find((x) => x.start === a && x.end === b);
    const level = c?.weather?.level ?? views[0]?.judgement.level ?? "unknown";
    const what = PREFERENCES.find((x) => x.id === activity)!.name;
    const basisWord = known === views.length ? "the forecast" : known > 0 ? "the forecast for the first days, then a seasonal estimate" : "a seasonal estimate from 1991–2020 averages, not a forecast";
    return `${placeName}, for ${what}: ${LEVEL_WORD[level].toLowerCase()}. From ${basisWord}.`;
  };

  /** Behind "Why these dates?": the break day by day, the arithmetic, and what it was ranked against. */
  const why = (run: { start: number; end: number }, leave: readonly LeaveDay[], gain: number, others: readonly Candidate[] = [], best?: Candidate) => {
    const paying = new Map(leave.map((l) => [l.day, l.category]));
    const days = [];
    for (let d = run.start; d <= run.end; d++) days.push(d);
    const liquid = liquidity(run.start, paydays);
    const sky = weatherWords(run.start, run.end);
    const sources = [...new Map(days.map((d) => byDay.get(d)?.holiday).filter((h): h is NonNullable<typeof h> => !!h && byDay.get(toDay(h.date ?? "1970-01-01"))?.kind === "holiday").map((h) => [h.name, h])).values()];
    const length = run.end - run.start + 1;
    return (
      <details className={n.why}>
        <summary>Why these dates?</summary>
        <ol className={n.strip}>
          {days.map((d) => {
            const kind = paying.get(d);
            return (
              <li key={d} data-k={kind || leaveKinds.has(d) ? "leave" : "free"}>
                <span className={n.stripDay}>{shortDate(d)}</span>
                <span>
                  {kind ? `${CATEGORY[kind].name.toLowerCase()}, the day you file` : dayLine(d)}
                  {occasionAt.get(d) ? ` · ${occasionAt.get(d)!.name}` : ""}
                </span>
              </li>
            );
          })}
        </ol>
        <p>
          {plural(leave.length, "leave day")} for {plural(length, "day")} off in a row.{" "}
          {gain === length ? "All of it is new to your plan." : `${plural(gain, "day")} of it ${gain === 1 ? "is" : "are"} new; the rest you already had.`}
        </p>
        <p className={n.dim}>
          Ranked for “{WANTS[effective].toLowerCase()}”, on a {workweekLabel(settings.workdays)} week with {workplace ? `${workplace.name}'s and national` : "Philippine"} holidays.
        </p>
        {sky && <p className={n.dim}>{sky}</p>}
        {liquid && basis && (
          <p className={n.dim}>
            {liquid.gap === 0 ? "Begins on payday" : `Begins ${plural(liquid.gap, "day")} after payday`} ({shortDate(liquid.payday.day)}, {basis.source === "payday" ? "by your /payday rule" : "a scheduled date"}; never a confirmed deposit).
          </p>
        )}
        {best && others.length > 0 && (
          <ul className={n.others}>
            {others.map((o) => {
              const trade = tradeOff(best, o);
              return trade ? (
                <li key={`${o.start}-${o.leave.map((l) => l.day).join()}`}>
                  <button type="button" className={n.link} onClick={() => setSkip(found.indexOf(o))}>
                    {briefSpan(o.start, o.end)}
                  </button>{" "}
                  <span className={n.dim}>{trade}</span>
                </li>
              ) : null;
            })}
          </ul>
        )}
        {sources.length > 0 && (
          <p className={n.dim}>
            {sources.map((h, i) => (
              <span key={h.name}>
                {i > 0 ? " · " : ""}
                {h.name}: {h.url ? <a href={h.url} target="_blank" rel="noreferrer">{h.source}</a> : h.source}
              </span>
            ))}
          </p>
        )}
      </details>
    );
  };

  /** A forecast warning beside the dates it is about: plain words, the official source, never a joke. */
  const warn = (a: number, b: number): ReactNode => {
    const h = hazardIn(a, b);
    if (!h) return undefined;
    return (
      <>
        Forecast for {shortDate(h.day)}: {h.what}. Nothing has been moved. Check{" "}
        <a href={PAGASA_URL} target="_blank" rel="noreferrer">
          PAGASA
        </a>{" "}
        before you go; this page doesn't read official warnings.
      </>
    );
  };

  const flashNote = flash ? (
    <>
      {flash}{" "}
      {flash !== "Undone." && history.past.length > 0 && (
        <button type="button" className={n.link} onClick={undoLast}>
          Undo
        </button>
      )}
    </>
  ) : undefined;

  /** The break being talked about, for the calendar, and the card that talks about it. */
  let band: Band | null = null;
  let card: ReactNode = null;
  const kindSwitch = (day: number, current: Category | undefined, onPick: (c: Category) => void) => {
    const options = kindsFor(day);
    if (options.length === 0 || (options.length === 1 && options[0].category === current)) return null;
    return (
      <label className={n.uses}>
        <span>Uses</span>
        <select className={n.select} value={current ?? ""} onChange={(e) => onPick(e.target.value as Category)}>
          {!current && <option value="">choose…</option>}
          {options.map((k) => (
            <option key={k.category} value={k.category}>
              {CATEGORY[k.category].name} · {k.left} left
            </option>
          ))}
          {current && !options.some((k) => k.category === current) && <option value={current}>{CATEGORY[current].name}</option>}
        </select>
      </label>
    );
  };

  if (period && st && ground && plan && pools && today !== null && horizon && perspective === "plan") {
    const short = (c: Category) => CATEGORY[c].short;
    const single = selection && selection.start === selection.end ? selection.start : null;
    const occasionFoot = (day: number) => (
      <OccasionNote
        occasion={occasionAt.get(day)}
        onSkip={(o) => (o.own ? update({ events: settings.events.filter((e) => `own:${e[0]}` !== o.id) }) : update({ occasionsOff: [...new Set([...settings.occasionsOff, o.id])] }))}
        onAdd={(name) => update({ events: cleanEvents([...settings.events.filter((e) => e[0] !== fromDay(day)), [fromDay(day), name]]) })}
      />
    );

    /** A saved break: what it is, what to file, the day back, and the one thing that could still be added. */
    const tripCard = (b: Window, opts: { fresh?: boolean; day?: number } = {}) => {
      band = { start: b.start, end: b.end, leave: b.leave, tentative: false };
      const back = backOf(b);
      // one more day is worth offering while the break is one leave day long, or when the day brings others with it
      const edge = extension(st, leaveSet, guards, b, today);
      const ext = edge && (b.leave.length === 1 || edge.away >= 2) ? edge : undefined;
      const extKind = ext ? fund([ext.day], ground.pools)?.[0] : undefined;
      const focusKind = opts.day !== undefined ? leaveKinds.get(opts.day) : undefined;
      const alt = detourFor(b);
      const secondary: CardAction[] = [];
      if (focusKind && opts.day !== undefined) secondary.push({ label: `Remove ${weekdayName(opts.day)}`, name: `Remove ${dayBrief(opts.day)} from the plan`, onClick: () => edit({ type: "drop", days: [opts.day!] }, { flash: `${dayBrief(opts.day!)} is out of your plan.` }) });
      if (opts.fresh && history.past.length > 0) secondary.push({ label: "Undo", onClick: undoLast });
      if (alt) secondary.push({ label: `See ${briefSpan(alt.start, alt.end)} instead`, onClick: () => (stay(), setAltFor(b.start)) });
      if (month && !opts.day) secondary.push({ label: "Find another break", onClick: () => (stay(), setHunting(true), setMoment(null), setSelection(null)) });
      const through = ext ? (ext.day > b.end ? `One more day gets you through ${weekdayName(ext.day)}.` : `One day earlier starts it on ${weekdayName(ext.day)}.`) : null;
      card = (
        <Card
          ref={title}
          tone="saved"
          flash={flashNote}
          warning={warn(b.start, b.end)}
          eyebrow={!opts.fresh ? "In your plan" : kept ? "Saved to your plan" : "On this page only"}
          title={spanTitle(b.start, b.end, b.length)}
          stamp={opts.fresh && depth >= 1 ? moment?.line : undefined}
          primary={ext && extKind ? { label: `Preview ${weekdayName(ext.day)}`, name: `Preview adding ${dayBrief(ext.day)}`, onClick: () => (stay(), select({ start: ext.day, end: ext.day })) } : undefined}
          secondary={secondary}
          foot={opts.day !== undefined ? occasionFoot(opts.day) : undefined}
        >
          {opts.day !== undefined && focusKind ? (
            <p>
              {dayBrief(opts.day)} is {CATEGORY[focusKind].name.toLowerCase()}.
            </p>
          ) : opts.day !== undefined ? (
            <p>
              {dayBrief(opts.day)}: {dayLine(opts.day)}. Already yours.
            </p>
          ) : (
            <p>
              Your trip is set: file {takeWords(b.leave)}.{back !== undefined ? ` Back ${dayBrief(back)}.` : ""}
            </p>
          )}
          {opts.day !== undefined && focusKind && kindSwitch(opts.day, focusKind, (c) => edit({ type: "assign", leave: [{ day: opts.day!, category: c }], auto: [] }, { flash: `${dayBrief(opts.day!)} now uses ${CATEGORY[c].name.toLowerCase()}.` }))}
          {through && extKind ? <p>{through}</p> : !opts.day && <p className={n.dim}>Nothing more to add here. That's a plan.</p>}
        </Card>
      );
    };

    /** A break that isn't saved: recommended, or made by the date just tapped. */
    const ideaCard = (c: Candidate, opts: { eyebrow: string; rank?: number; replaces?: Window }) => {
      band = { start: c.start, end: c.end, leave: [...c.joins, ...c.leave.map((l) => l.day)], tentative: true };
      const days = c.leave.map((l) => l.day);
      const moving = new Set(opts.replaces?.leave ?? []);
      const back = returnDay(c, st.days, new Set([...leaveSet, ...days].filter((d) => !moving.has(d))), lastCovered)?.day;
      // a long weekend that was there anyway is never passed off as something the leave bought
      const already = c.joins.length === 0 ? c.length - c.gain : 0;
      const far = outside(days);
      const over = opts.replaces ? null : overBudget(days);
      const name = days.length === 1 ? weekdayName(days[0]) : `${days.length} days`;
      const add = () => {
        if (over !== null) setBudget(over);
        save(c.leave, true, opts.replaces?.leave);
      };
      const secondary: CardAction[] = [];
      if (opts.rank !== undefined && found.length > 1) secondary.push({ label: "Try another", name: "Show another break", onClick: () => (stay(), setSkip(opts.rank! + 1)) });
      if (opts.replaces) secondary.push({ label: "Keep my dates", onClick: () => (stay(), setAltFor(null)) });
      card = (
        <Card
          ref={title}
          flash={flashNote}
          eyebrow={opts.eyebrow}
          title={spanTitle(c.start, c.end, c.length)}
          primary={{
            label: opts.replaces ? `Move my leave to ${takeWords(days)}` : over !== null ? `Raise budget to ${over} and add ${name}` : far.length > 0 ? `Add ${name}, outside ${MONTH_NAMES[month!.month - 1]}` : `Add ${name} to plan`,
            onClick: add,
          }}
          secondary={secondary}
          foot={why(c, c.leave, c.gain, opts.rank !== undefined ? found.filter((o) => o !== c).slice(0, 3) : [], c)}
        >
          <p>
            Take {takeWords(days)}. {because(c, restWord)}
          </p>
          <p className={n.cost}>
            {costWords(c.leave, short)}
            {afterWords(c.leave, opts.replaces?.leave)}.{back !== undefined ? ` Back ${weekdayName(back)}.` : ""}
          </p>
          {already > 0 && !opts.replaces && <p className={n.dim}>{alreadyWords(already, c.length)}</p>}
          {over !== null && <p className={n.note}>That makes {plural(over, "leave day")} in {MONTH_NAMES[month!.month - 1]}; this search was for up to {budget}.</p>}
        </Card>
      );
    };

    if (rangeFrom !== null) {
      band = { start: rangeFrom, end: rangeFrom, leave: [], tentative: true };
      card = (
        <Card ref={title} tone="date" eyebrow="Your dates" title={`From ${dayBrief(rangeFrom)}`} secondary={[{ label: "Cancel", onClick: () => (stay(), setRangeFrom(null)) }]}>
          <p>Now tap the last day of the trip.</p>
        </Card>
      );
    } else if (selection && single === null) {
      // a trip the visitor already has: what it costs, exactly, and nothing saved until they say so
      const r = lookRange(st, leaveSet, selection.start, selection.end, today);
      const hand = pools.pools.filter((x) => !CATEGORY[x.category].protective);
      const split = autoSplit(r.work, hand, taken, new Set());
      const ok = (days: number[]) => autoSplit(days, hand, taken, new Set()).missing.length === 0;
      const alt = split.missing.length > 0 ? fits(r, ok) : {};
      const back = backOf(r.run, r.work);
      const over = overBudget(r.work);
      band = { start: r.run.start, end: r.run.end, leave: [...r.planned, ...r.work], tentative: r.work.length > 0 };
      const cancel: CardAction = { label: "Cancel", onClick: () => (stay(), select(null)) };
      card =
        r.work.length === 0 ? (
          <Card ref={title} tone="date" eyebrow="Your dates" title={spanTitle(r.run.start, r.run.end, r.run.length)} secondary={[cancel]}>
            <p>{r.planned.length > 0 ? "These dates are already in your plan." : r.closed.length > 0 ? "Leave can't be filed on these dates." : "Nothing to file: these days are already free."}</p>
          </Card>
        ) : split.missing.length > 0 ? (
          <Card
            ref={title}
            tone="date"
            eyebrow="Your dates"
            title={`${briefSpan(selection.start, selection.end)} needs ${plural(r.work.length, "leave day")}`}
            primary={alt.shorter ? { label: `Use ${briefSpan(alt.shorter[0], alt.shorter[1])} instead`, onClick: () => (stay(), select({ start: alt.shorter![0], end: alt.shorter![1] })) } : { label: "Open Leave & preferences", onClick: () => setPrefs({ open: "leave" }) }}
            secondary={[...(alt.later ? [{ label: `Or ${briefSpan(alt.later[0], alt.later[1])}`, onClick: () => (stay(), select({ start: alt.later![0], end: alt.later![1] })) }] : []), cancel]}
          >
            <p>
              You have {plural(split.leave.length, "leave day")} that can cover it, {plural(split.missing.length, "day")} short. Nothing is borrowed from sick or emergency leave.
            </p>
          </Card>
        ) : (
          <Card
            ref={title}
            tone="date"
            eyebrow="Your dates"
            title={spanTitle(r.run.start, r.run.end, r.run.length)}
            primary={{
              label: over !== null ? `Raise budget to ${over} and keep these dates` : "Keep these dates",
              onClick: () => {
                if (over !== null) setBudget(over);
                save(split.leave, false);
              },
            }}
            secondary={[{ label: r.work.length === 1 ? "Avoid this date" : "Avoid these dates", onClick: () => edit({ type: "remove", days: r.work, auto: [] }, { flash: `No leave will be suggested on ${briefSpan(r.work[0], r.work[r.work.length - 1])}.` }) }, cancel]}
            foot={why(r.run, split.leave, r.away)}
          >
            <p>
              {briefSpan(selection.start, selection.end)} needs {plural(r.work.length, "leave day")}: {takeWords(r.work)}. {r.run.length - r.work.length - r.planned.length > 0 ? `The other ${plural(r.run.length - r.work.length - r.planned.length, "day")} ${r.run.length - r.work.length - r.planned.length === 1 ? "is" : "are"} already free.` : ""}
            </p>
            <p className={n.cost}>
              {costWords(split.leave, short)}
              {afterWords(split.leave)}.{back !== undefined ? ` Back ${dayBrief(back)}.` : ""}
            </p>
            {over !== null && <p className={n.note}>That makes {plural(over, "leave day")} in {MONTH_NAMES[month!.month - 1]}; this search was for up to {budget}.</p>}
          </Card>
        );
    } else if (single !== null) {
      const day = single;
      const l = look(st, leaveSet, guards, day, today);
      const trip = tripAt(day);
      if (l.state === "leave" || (l.state === "off" && trip)) tripCard(trip!, { day });
      else if (l.state === "work" && l.run) {
        const run = l.run;
        const picked = kindPick?.key === String(day) ? kindPick.category : undefined;
        const funded = fund([day], ground.pools)?.[0].category;
        const kind = picked ?? funded;
        const joins = [...leaveSet].filter((d) => d >= run.start && d <= run.end);
        const had = joins.length > 0 ? tripAt(joins[0]) : undefined;
        const over = overBudget([day]);
        const far = outside([day]);
        const back = backOf(run, [day]);
        const already = had ? 0 : run.length - l.away;
        const holidays = [];
        const celebrated = [];
        for (let d = run.start; d <= run.end; d++) {
          const info = byDay.get(d);
          if (info?.off && info.kind === "holiday" && info.holiday) holidays.push({ day: d, name: info.holiday.name });
          if (occasionNames.has(d)) celebrated.push({ day: d, name: occasionNames.get(d)! });
        }
        band = { start: run.start, end: run.end, leave: [...joins, day], tentative: true };
        const options = kindsFor(day);
        const add = kind
          ? () => {
              if (over !== null) setBudget(over);
              save([{ day, category: kind }], !picked);
            }
          : undefined;
        const label = over !== null ? `Raise budget to ${over} and add ${weekdayName(day)}` : far.length > 0 ? `Add ${weekdayName(day)}, outside ${MONTH_NAMES[month!.month - 1]}` : had ? `Add ${weekdayName(day)}` : `Add ${weekdayName(day)} to plan`;
        const secondary: CardAction[] = had
          ? [{ label: `Keep ${plural(had.length, "day")}`, onClick: () => (stay(), select(null)) }]
          : [
              { label: "Avoid this date", name: `Never suggest leave on ${dayBrief(day)}`, onClick: () => edit({ type: "remove", days: [day], auto: [] }, { flash: `No leave will be suggested on ${dayBrief(day)}.` }) },
              { label: "Start a trip here", name: `Start a trip on ${dayBrief(day)}, then tap its last day`, onClick: () => (stay(), setRangeFrom(day)) },
            ];
        card = (
          <Card
            ref={title}
            tone="date"
            flash={flashNote}
            warning={warn(run.start, run.end)}
            eyebrow={had ? "One more day" : "This date"}
            title={had ? `Make it ${plural(run.length, "day")}?` : spanTitle(run.start, run.end, run.length)}
            primary={add ? { label, onClick: add } : { label: "Open Leave & preferences", onClick: () => setPrefs({ open: "leave" }) }}
            secondary={secondary}
            foot={
              <>
                {kind && why(run, [{ day, category: kind }], l.away)}
                {occasionFoot(day)}
              </>
            }
          >
            {had ? (
              <p>
                Add {dayBrief(day)}. {kind ? `One more ${short(kind)} day${afterWords([{ day, category: kind }])}.` : ""}
                {back !== undefined ? ` Back ${weekdayName(back)}.` : ""}
              </p>
            ) : (
              <>
                <p>
                  Take {takeWords([day])}. {because({ joins: [], occasions: celebrated, holidays, leave: [{ day, category: kind ?? "vacation" }], length: run.length }, restWord)}
                </p>
                {kind && (
                  <p className={n.cost}>
                    {costWords([{ day, category: kind }], short)}
                    {afterWords([{ day, category: kind }])}.{back !== undefined ? ` Back ${weekdayName(back)}.` : ""}
                  </p>
                )}
                {already > 0 && <p className={n.dim}>{alreadyWords(already, run.length)}</p>}
              </>
            )}
            {kind ? null : (
              <p className={n.note}>{options.length > 0 ? "No leave left that a suggestion may use on this date. Choose one yourself, if your employer allows it:" : "No leave left for this date. Nothing is borrowed from another kind."}</p>
            )}
            {(options.length > 1 || !kind) && kindSwitch(day, kind, (c) => setKindPick({ key: String(day), category: c }))}
            {over !== null && <p className={n.note}>That makes {plural(over, "leave day")} in {MONTH_NAMES[month!.month - 1]}; this search was for up to {budget}.</p>}
            {!had && l.better && l.better.away > l.away && (
              <p className={n.dim}>
                {takeWords([l.better.day])} would make it {plural(l.better.run.length, "day")}.{" "}
                <button type="button" className={n.link} onClick={() => (stay(), select({ start: l.better!.day, end: l.better!.day }))}>
                  Preview it
                </button>
              </p>
            )}
          </Card>
        );
      } else {
        // a day off, a past day, a date that is avoided or closed: what it is, and what would stretch it
        const info = byDay.get(day);
        const edge = l.edges.reduce<(typeof l.edges)[number] | undefined>((a, e) => (!a || e.away > a.away ? e : a), undefined);
        if (l.run && l.run.length >= 3) band = { start: l.run.start, end: l.run.end, leave: [], tentative: false };
        const statement =
          l.state === "guarded"
            ? "You're avoiding leave on this date, so it is never suggested."
            : l.state === "past"
              ? "Already behind you."
              : l.state === "blocked"
                ? "Your employer's exceptions block leave on this date."
                : l.state === "outside"
                  ? "Past where the holidays are proclaimed, so nothing is planned here yet."
                  : info?.kind === "holiday" && info.holiday
                    ? `${info.holiday.name}. A day off already, no leave needed.`
                    : `A ${restWord === "weekend" ? "weekend day" : "rest day"}. No leave needed.`;
        card = (
          <Card
            ref={title}
            tone="date"
            flash={flashNote}
            eyebrow="This date"
            title={dayBrief(day)}
            primary={
              l.state === "guarded"
                ? { label: "Allow leave again", onClick: () => edit({ type: "allow", days: [day], auto: [] }, { flash: `${dayBrief(day)} can be suggested again.` }) }
                : edge
                  ? { label: `Preview ${weekdayName(edge.day)}`, name: `Preview taking ${dayBrief(edge.day)}`, onClick: () => (stay(), select({ start: edge.day, end: edge.day })) }
                  : undefined
            }
            secondary={l.state === "off" ? [{ label: "Start a trip here", onClick: () => (stay(), setRangeFrom(day)) }] : []}
            foot={l.state === "off" || l.state === "guarded" ? occasionFoot(day) : undefined}
          >
            <p>{statement}</p>
            {edge && l.state === "off" && (
              <p>
                Take {takeWords([edge.day])} and it becomes {plural(edge.run.length, "day")} off.
              </p>
            )}
          </Card>
        );
      }
    } else if (month) {
      const fresh = moment ? tripAt(moment.day) : undefined;
      const storm = altFor !== null ? trips.find((b) => b.start === altFor) : undefined;
      const alt = storm ? detourFor(storm) : undefined;
      const pickOf = found.length > 0 ? found[skip % found.length] : undefined;
      const name = MONTH_NAMES[month.month - 1];
      if (storm && alt) ideaCard(alt, { eyebrow: "Instead, with the same leave", replaces: storm });
      else if (fresh) tripCard(fresh, { fresh: true });
      else if (!hunting && monthTrips.length > 0) tripCard(monthTrips[0]);
      else if (pickOf) ideaCard(pickOf, { eyebrow: skip % found.length === 0 ? (monthTrips.length > 0 ? `Another break in ${name}` : "Recommended") : `Option ${(skip % found.length) + 1} of ${found.length}`, rank: skip % found.length });
      else {
        // nothing to recommend: say why, and what is still there
        const spent = remaining === 0 && used > 0;
        const none = placeable === 0;
        const freeList = free.slice(0, 3);
        if (freeList[0]) band = { start: freeList[0].start, end: freeList[0].end, leave: [], tentative: false };
        const back: CardAction[] = hunting && monthTrips.length > 0 ? [{ label: "Back to my break", onClick: () => (stay(), setHunting(false)) }] : [];
        card = (
          <Card
            ref={title}
            tone="none"
            flash={flashNote}
            eyebrow={monthName(month)}
            title={budget === 0 ? (freeList.length > 0 ? `${plural(freeList.length, "long weekend")}, no leave needed` : `No free long weekend in ${name}`) : spent ? `Your ${plural(used, "leave day")} for ${name} ${used === 1 ? "is" : "are"} saved` : none ? `No leave to spend in ${name}` : `No break left in ${name}`}
            primary={
              spent && !none
                ? { label: `Raise budget to ${used + 1}`, onClick: () => (stay(), setBudget(used + 1)) }
                : none
                  ? { label: "Open Leave & preferences", onClick: () => setPrefs({ open: "leave" }) }
                  : budget === 0
                    ? { label: "Use up to 1 leave day", onClick: () => (stay(), setBudget(1)) }
                    : nextUseful
                      ? { label: `Look at ${monthName(nextUseful)}`, onClick: () => (stay(), changePeriod({ kind: "month", m: nextUseful })) }
                      : undefined
            }
            secondary={back}
          >
            {freeList.length > 0 ? (
              <ul className={n.freeList}>
                {freeList.map((f) => (
                  <li key={f.start}>
                    <b>{briefSpan(f.start, f.end)}</b> · {plural(f.length, "day")} off{f.holidays.length > 0 ? ` (${f.holidays.join(", ")})` : ""}
                  </li>
                ))}
              </ul>
            ) : null}
            <p>
              {spent
                ? "Adding more goes past the limit you set for this search. Your balance is untouched either way."
                : none
                  ? `${whyNone()}${freeList.length > 0 ? " These long weekends cost nothing." : ""}`
                  : budget === 0
                    ? freeList.length > 0
                      ? "Nothing to file for these. Add a leave day to the search to stretch one."
                      : "Add a leave day to the search and one can be made."
                    : `Nothing in ${sameMonth(month, monthOfDay(today)) ? "what's left of " : ""}${name} makes a break with ${plural(remaining, "leave day")}.${nextUseful ? ` ${monthName(nextUseful)} does.` : ""}`}
            </p>
          </Card>
        );
      }
    } else if (preview && spanRange) {
      // the whole stretch: what the optimizer would add around the plan, shown before anything is saved
      const info = strategyInfo(effective);
      const adds = preview.adds;
      const rows = adds.length > 0 ? preview.made : preview.free;
      const openBreak = (b: Window) => openMonth(monthOfDay(b.leave[0] ?? b.start), { start: b.leave[0] ?? b.start, end: b.leave[0] ?? b.start });
      card = (
        <Card
          ref={title}
          tone={adds.length > 0 ? "idea" : "none"}
          flash={flashNote}
          eyebrow={`${info.name} · a preview`}
          title={adds.length > 0 ? `${plural(adds.length, "leave day")} → ${plural(preview.gain, "more day")} off` : rows.length > 0 ? `${plural(rows.length, "long weekend")}, no leave needed` : "Nothing to add"}
          primary={
            adds.length > 0
              ? {
                  label: `Add ${adds.length === 1 ? "this date" : `these ${adds.length} dates`} to plan`,
                  onClick: () => edit({ type: "assign", leave: adds, auto: [], capped: true }, { flash: `${plural(adds.length, "date")} added to your plan.` }),
                }
              : budget === 0 && placeable > 0
                ? { label: "Use my leave days", onClick: () => (stay(), setSpanBudget(used + placeable), goal === "government" && changeGoal("annual")) }
                : undefined
          }
          secondary={[{ label: "Change the goal", onClick: () => setPrefs({ open: "goal" }) }]}
        >
          <p>
            {adds.length > 0
              ? `${info.objective} Nothing is saved until you add it; the dates you saved or avoid stay exactly as they are.`
              : remaining === 0 && used > 0
                ? "Your plan already uses what this search allows."
                : placeable === 0
                  ? "No leave a suggestion may use in this stretch."
                  : "These cost nothing. Raise the budget to see what leave would add."}
          </p>
          {rows.length > 0 && (
            <ol className={n.previewList}>
              {rows.slice(0, 14).map((b) => (
                <li key={b.start}>
                  <button type="button" className={n.previewRow} aria-label={`Open ${fullSpan(b.start, b.end)}`} onClick={() => openBreak(b)}>
                    <span>{briefSpan(b.start, b.end)}</span>
                    <span className={n.dim}>
                      {plural(b.length, "day")} off{b.leave.some((d) => preview.addSet.has(d)) ? ` · file ${b.leave.filter((d) => preview.addSet.has(d)).map((d) => shortDate(d)).join(", ")}` : ""}
                    </span>
                  </button>
                </li>
              ))}
            </ol>
          )}
          {rows.length > 14 && <p className={n.dim}>and {rows.length - 14} more, on the months below.</p>}
          {!preview.exact && <p className={n.dim}>With this many credits it is planned with a shortcut: valid, not proven to be the very best.</p>}
        </Card>
      );
    }
  }

  /* ---------------------------------------------------------------- the plan, as something to file */

  const totalCredits = Object.values(balances).reduce((sum, b) => sum + (b?.total ?? 0), 0);
  const leftBy = Object.fromEntries(CATEGORIES.filter((c) => held.leave[c].on && !held.leave[c].shared).map((c) => [c, leftOf(c, pools?.pools ?? [], taken, today ?? 0)])) as Partial<Record<Category, Left>>;
  const left = CATEGORIES.filter((c) => leftBy[c]).map((c) => `${CATEGORY[c].name} ${leftWords(leftBy[c]!)}`);
  // a trip under way: its first days are behind today, so what is left of it is no longer something to file
  const underway = useMemo(() => {
    if (today === null || past.size === 0) return undefined;
    const near = classify(rules, today - 90, today + 90);
    const info = new Map(near.map((d) => [d.day, d]));
    const out = (day: number) => !!info.get(day)?.off || edits.pins.has(day);
    if (!out(today)) return undefined;
    let from = today;
    while (info.has(from - 1) && out(from - 1)) from--;
    let to = today;
    while (info.has(to + 1) && out(to + 1)) to++;
    return [...past.keys()].some((d) => d >= from) ? { start: from, end: to, back: returnDay({ end: to }, near, new Set(edits.pins.keys()), lastCovered)?.day } : undefined;
  }, [today, past, rules, edits.pins, lastCovered]);
  const focusTrip = selection ? trips.find((b) => selection.start >= b.start && selection.start <= b.end) : moment ? trips.find((b) => moment.day >= b.start && moment.day <= b.end) : undefined;

  // the optional extras: the fabricated chart, the review, and what else the plan turned up
  const episodes = useMemo(() => {
    if (!plan || !st) return [];
    const base = st.days[0].day;
    const together = (a: number, b: number) => {
      for (let d = a + 1; d < b; d++) if (!st.days[d - base]?.off) return false;
      return true;
    };
    return diagnose(plan.leave.filter((l) => l.category === "sick").map((l) => l.day), together, likely);
  }, [plan, st, likely]);
  const away = useMemo(() => allBreaks.reduce((sum, b) => sum + b.length, 0), [allBreaks]);
  const reviewData = useMemo(() => (st && plan && trips.length > 0 ? review(st, { ...plan, breaks: allBreaks, days: away }, preset, totalCredits, plan.leave.length) : null), [st, plan, trips, allBreaks, away, preset, totalCredits]);
  const desk = useMemo(() => {
    if (!horizon) return undefined;
    const out: DeskDay[] = [];
    for (let day = horizon.from; day <= horizon.to; day++) {
      const wd = weekday(day);
      if (wd === 0 || wd === 6) continue;
      out.push({ day, weekday: wd, k: leaveSet.has(day) ? "leave" : byDay.get(day)?.off ? "off" : "work" });
    }
    return out;
  }, [horizon, byDay, leaveSet]);
  const common = useMemo(() => (horizon ? breaksOf(classify({ workdays: [1, 2, 3, 4, 5], holidays: HOLIDAYS }, horizon.from - 7, horizon.to + 7), new Set(), horizon.from, horizon.to, true) : []), [horizon]);
  const tripTo = choice.where !== "none" && choice.where !== "here" && choice.where !== "home" ? destinationOf(choice.where)?.id : undefined;
  const intel = useMemo(() => {
    if (!st || !plan || !ground || !horizon || today === null || trips.length === 0) return null;
    const working = (day: number) => {
      const x = byDay.get(day);
      return !!x && !x.off;
    };
    const shown = { ...plan, breaks: allBreaks };
    const rest = fromLeave(ground.st, "annual", ground.k, []);
    return rank([
      ground.k > 0 ? oneCredit(ground.st, rest, ground.k) : null,
      collisions(st),
      softReentries(st, shown),
      paydays.length > 0 ? paydayAligned(shown, paydays) : null,
      crowded(shown, common),
      reserves(balances),
      ...disruptionsFor(DISRUPTIONS.events, { workplace: settings.workplace ?? undefined, destination: tripTo }, allBreaks, working, horizon.from, horizon.to, today),
      government(solve(ground.st, "government", ground.k), { ...plan, days: away }),
      partTimer(plan),
      managementMonth(plan),
      depth >= 1 ? incident(st, plan) : null,
      ground.k > 0 ? sabbatical(solve(ground.st, "witness", ground.k), shown) : null,
    ]);
  }, [st, plan, ground, horizon, today, trips, allBreaks, byDay, paydays, common, balances, settings.workplace, tripTo, away, depth]);
  const metro = workplace?.area === "Metro Manila" || tripTo === "manila";

  const holidaysYear = (() => {
    const word = parsed.words.find((w) => /^20\d\d$/.test(w));
    if (word) return Number(word);
    if (today === null) return covered[0];
    return covered.find((y) => y >= yearOf(today)) ?? yearOf(today);
  })();
  const [almanacYear, setAlmanacYear] = useState<number | null>(null);
  const shownYear = almanacYear ?? holidaysYear;
  // the holidays list and its calendar: the shown year's local days too, whole year
  const yearLocal = useMemo(
    () => (localData && settings.workplace && perspective === "holidays" ? localFor(localData, settings.workplace, dayOf(shownYear, 1, 1), dayOf(shownYear, 12, 31), new Set(settings.localOff)) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [localKey, shownYear, perspective],
  );
  const almanacRules = useMemo(() => (yearLocal && yearLocal.holidays.length > 0 ? { ...nationalRules, holidays: [...HOLIDAYS, ...yearLocal.holidays] } : nationalRules), [yearLocal, nationalRules]);
  const almanacLocal = workplace && yearLocal && localData ? { place: workplace.name, holidays: yearLocal.holidays, notCounted: yearLocal.notCounted, verified: localData.version } : undefined;

  /* ---------------------------------------------------------------- leave & preferences */

  const hasTentative = HOLIDAYS.some((h) => h.status === "tentative");
  const exceptions = companyOff.days.length + companyWork.days.length + blocked.days.length > 0;
  const prefName = activity ? PREFERENCES.find((x) => x.id === activity)!.name : "no weather";
  const holidayWords = workplace ? `${workplace.name}'s holidays too` : "Philippine holidays";
  const localInView = horizon && local ? local.days.filter((d) => d.day >= horizon.from && d.day <= horizon.to) : [];
  const prefItems: PrefItem[] =
    horizon && pools
      ? [
          {
            id: "leave",
            name: "Leave",
            value: CATEGORIES.filter((c) => held.leave[c].on && !held.leave[c].shared)
              .map((c) => `${c === "birthday" ? "" : `${held.leave[c].credits} `}${CATEGORY[c].short}`)
              .join(" · "),
            panel: (
              <Leave
                value={held}
                onChange={(a) => update({ arsenal: retyped(ownLeave, held, a, horizon.from) })}
                preset={preset}
                onCustom={(a) => update({ arsenal: retyped(ownLeave, held, a, horizon.from), preset: "custom" })}
                left={leftBy}
                taken={pools.taken}
                notes={pools.notes}
              />
            ),
          },
          {
            id: "goal",
            name: "Goal",
            value: WANTS[effective],
            panel: (
              <div className={n.goals} role="radiogroup" aria-label="What a break is ranked for">
                {STRATEGIES.filter((x) => !x.weather || (activity && destination)).map((x) => (
                  <button key={x.id} type="button" role="radio" aria-checked={effective === x.id} className={n.goal} onClick={() => changeGoal(x.id)}>
                    <b>{WANTS[x.id]}</b>
                    <span className={n.dim}>{x.objective}</span>
                  </button>
                ))}
              </div>
            ),
          },
          {
            id: "calendar",
            name: "Work week",
            value: `${workweekLabel(settings.workdays)} · ${holidayWords}${exceptions ? " · your exceptions" : ""}`,
            panel: (
              <>
                {localData ? (
                  <Workplace
                    data={localData}
                    value={settings.workplace}
                    onChange={(id) => update({ workplace: id, localOff: [] })}
                    days={localInView}
                    notCounted={local?.notCounted.filter((d) => d.day >= horizon.from && d.day <= horizon.to) ?? []}
                    excluded={local?.excluded.filter((d) => d.day >= horizon.from && d.day <= horizon.to) ?? []}
                    onExclude={(id, out) => update({ localOff: out ? [...new Set([...settings.localOff, id])] : settings.localOff.filter((x) => x !== id) })}
                    suggestion={suggested ? workplaceFrom(localData.places, suggested.codes, suggested.names) : undefined}
                  />
                ) : (
                  <p className={s.footnote}>{localState.status === "failed" ? "Couldn't load the local calendars just now; national holidays still apply. It tries again when you're back online." : "Reading the local calendars…"}</p>
                )}
                <CalendarPanel value={settings} onChange={update} invalid={invalid} hasTentative={hasTentative} />
              </>
            ),
          },
          {
            id: "weather",
            name: "Weather",
            value: choice.where !== "none" ? `${placeName || "your location"} · ${prefName}` : "off",
            panel: <Destination value={choice} onChange={(w) => update({ weather: w })} here={here} onAsk={askHere} forecast={forecastState} hasRecord={!!destination} />,
          },
          {
            id: "pay",
            name: "Paydays",
            value: basis ? (basis.source === "payday" ? "from /payday" : PAY_CHOICES.find((c) => c.id === settings.pay)!.label) : "off",
            panel: (
              <div className={s.payPanel}>
                <Choices label="Paydays" value={settings.pay} options={PAY_CHOICES} onChange={(pay) => update({ pay })} />
                <p className={s.footnote}>
                  {settings.pay === "auto" && !payRule ? (
                    <>
                      Nothing set in /payday yet, so no paydays here. <Cmd to="/payday">Set your own rule there</Cmd>, or pick a common schedule.
                    </>
                  ) : (
                    "Calculated dates, shown as ₱ on the calendar. Only ever context: never a confirmed deposit, never a reason to spend a leave day."
                  )}
                </p>
              </div>
            ),
          },
          {
            id: "occasions",
            name: "Occasions",
            value: `${OCCASION_RULES.filter((r) => !settings.occasionsOff.includes(r.id)).length} celebrated${settings.events.length > 0 ? ` · ${settings.events.length} of yours` : ""}`,
            panel: (
              <div className={n.occasions}>
                {OCCASION_RULES.map((r) => (
                  <label key={r.id} className={n.rule}>
                    <input type="checkbox" checked={!settings.occasionsOff.includes(r.id)} onChange={(e) => update({ occasionsOff: e.target.checked ? settings.occasionsOff.filter((x) => x !== r.id) : [...new Set([...settings.occasionsOff, r.id])] })} />
                    <span>{r.name}</span>
                  </label>
                ))}
                {arsenal.birthday && (
                  <label className={n.rule}>
                    <input type="checkbox" checked={!settings.occasionsOff.includes("birthday")} onChange={(e) => update({ occasionsOff: e.target.checked ? settings.occasionsOff.filter((x) => x !== "birthday") : [...new Set([...settings.occasionsOff, "birthday"])] })} />
                    <span>Your birthday</span>
                  </label>
                )}
                {settings.events.map((e) => (
                  <span key={e[0]} className={n.rule}>
                    <span>
                      {e[1]} <span className={n.dim}>{shortDate(toDay(e[0]), true)}</span>
                    </span>
                    <button type="button" className={n.link} onClick={() => update({ events: settings.events.filter((x) => x[0] !== e[0]) })}>
                      remove
                    </button>
                  </span>
                ))}
                <p className={n.ruleNote}>They never make a working day free; a break only leans towards them. Tap any date to mark one of your own.</p>
              </div>
            ),
          },
        ]
      : [];

  /* ---------------------------------------------------------------- the page */

  const ready = !!period && !!st && !!ground && !!plan && !!pools && today !== null && !!horizon && !localWaiting;
  const allMonths = useMemo(() => (horizon ? monthsThrough(horizon.from, horizon.to) : []), [horizon]);
  const marked = useMemo(() => new Set([...leaveSet].map((d) => monthKey(monthOfDay(d)))), [leaveSet]);
  const spans: SpanChoice[] = today === null ? [] : [{ word: "", label: "Next 12 months" }, ...covered.filter((y) => y >= yearOf(today)).map((y) => ({ word: String(y), label: String(y) }))];
  const periodLabel = month ? monthName(month) : spanRange ? (spanRange.label === "the next 12 months" || spanRange.label.startsWith("now") ? "the next 12 months" : spanRange.label) : "";
  const balanceNote = `Your balance stays as it is: ${CATEGORIES.filter((c) => held.leave[c].on && !held.leave[c].shared && c !== "birthday").map((c) => `${held.leave[c].credits} ${CATEGORY[c].short}`).join(", ")}.`;
  const others = CATEGORIES.some((c) => c !== "vacation" && held.leave[c].on && (held.leave[c].shared || held.leave[c].credits > 0));
  const balanceWords = held.leave.vacation.on ? `${plural(held.leave.vacation.credits, "vacation day")}${others ? " and other leave" : ""}` : others ? "your other leave" : "no leave";
  // the question asked for a month or a year that can't be planned: said once, beside what is shown instead
  const swapped = asked && month && today !== null && !sameMonth(asked, month) ? { label: monthName(asked), past: dayOf(asked.year, asked.month, daysInMonth(asked.year, asked.month)) < today } : (spanRange?.instead ?? null);
  const monthAt = month ? allMonths.findIndex((m) => sameMonth(m, month)) : -1;
  const page = (delta: number, cursor?: number) => {
    const next = allMonths[monthAt + delta];
    if (!next || !month) return;
    changePeriod({ kind: "month", m: next, from: period?.kind === "month" ? period.from : undefined }, true);
    if (cursor !== undefined) setSelection(null);
  };
  const cue = trips.length > 0 ? "Tap any date to see what it would change." : "Already have dates? Tap them on the calendar.";

  return (
    <div className={`${s.escape} ${n.now}`} data-escape tabIndex={-1}>
      <Top name="Strategic Disappearance Plan">{TAGLINE}</Top>

      {perspective === "holidays" ? (
        <HolidaysPerspective
          year={shownYear}
          setYear={setAlmanacYear}
          today={today}
          depth={depth}
          rules={almanacRules}
          local={almanacLocal}
          restWord={restWord}
          workdays={settings.workdays}
          onPlan={() => {
            if (almanacYear !== null || start.perspective === "holidays") setChosen({ kind: "span", word: String(shownYear) });
            setPerspective("plan");
          }}
        />
      ) : !ready ? (
        <div className={s.waiting} aria-busy="true">
          <p className={s.kicker}>Reading the calendar…</p>
        </div>
      ) : (
        <>
          <Brief period={period!.kind === "month" && month ? { ...period!, m: month } : period!} periodLabel={periodLabel} months={allMonths} spans={spans} marked={marked} budget={budget} budgetMax={used + placeable} balanceNote={balanceNote} open={briefOpen} onOpen={setBriefOpen} onPeriod={changePeriod} onBudget={setBudget}>
            <p className={n.assume}>
              <span>
                {stored.arsenal.leave.vacation.asOf ? "Using" : "Assuming"}{" "}
                <button type="button" className={n.link} aria-label={`Leave: ${balanceWords}. Change`} onClick={() => setPrefs({ open: "leave" })}>
                  {balanceWords}
                </button>
                , a{" "}
                <button type="button" className={n.link} aria-label={`Work week: ${workweekLabel(settings.workdays)}. Change`} onClick={() => setPrefs({ open: "calendar" })}>
                  {workweekLabel(settings.workdays)} week
                </button>{" "}
                and {holidayWords}.
              </span>{" "}
              <button type="button" className={n.prefsButton} aria-expanded={!!prefs} onClick={() => setPrefs(prefs ? null : { open: null })}>
                Leave &amp; preferences
              </button>
            </p>
            {prefs && <Prefs items={prefItems} open={prefs.open} onOpen={(id) => setPrefs({ open: id })} onClose={() => setPrefs(null)} />}
          </Brief>

          {swapped && (
            <p className={n.swapped}>
              {swapped.past ? `${swapped.label} has gone by.` : `${swapped.label} can't be planned yet: holidays are only proclaimed through ${covered[covered.length - 1]}.`} Here's {periodLabel} instead.
            </p>
          )}
          {stormy && (!focusTrip || focusTrip.start !== stormy.start) && (
            <p className={n.alarm} role="alert">
              Severe weather is forecast during your {briefSpan(stormy.start, stormy.end)} break.{" "}
              <button type="button" className={n.link} onClick={() => openMonth(monthOfDay(stormy.leave[0]), { start: stormy.leave[0], end: stormy.leave[0] })}>
                See the break
              </button>
            </p>
          )}

          <section className={n.stage} data-mode={month ? "month" : "span"} aria-label={month ? monthName(month) : periodLabel}>
            <div className={n.head}>
              {month ? (
                <>
                  <h3 className={n.monthName}>{monthName(month)}</h3>
                  <span className={n.pager}>
                    {period!.kind === "month" && period!.from && (
                      <button type="button" className={n.link} onClick={() => changePeriod(period!.kind === "month" && period!.from ? period!.from : period!)}>
                        ← Back to the preview
                      </button>
                    )}
                    <button type="button" className={n.turn} aria-label="Previous month" disabled={monthAt <= 0} onClick={() => page(-1)}>
                      ‹
                    </button>
                    <button type="button" className={n.turn} aria-label="Next month" disabled={monthAt < 0 || monthAt >= allMonths.length - 1} onClick={() => page(1)}>
                      ›
                    </button>
                  </span>
                </>
              ) : (
                <h3 className={n.monthName}>{periodLabel.charAt(0).toUpperCase() + periodLabel.slice(1)}</h3>
              )}
            </div>
            <div className={n.answer}>{card}</div>
            <div className={n.cal}>
              {month ? (
                <>
                  <MonthGrid
                    month={month}
                    today={today!}
                    last={horizon!.to}
                    infoOf={infoOf}
                    saved={leaveKinds}
                    breaks={trips}
                    active={band}
                    guards={guards}
                    selection={selection}
                    signals={signals}
                    occasions={occasionAt}
                    paydays={paySet}
                    restWord={restWord}
                    label={monthName(month)}
                    onSelect={onSelect}
                    onPage={page}
                  />
                  <p className={n.cue}>{cue}</p>
                </>
              ) : (
                spanRange && (
                  <>
                    <YearMap months={monthsThrough(spanRange.from, spanRange.to)} infoOf={infoOf} saved={leaveSet} proposed={preview?.addSet ?? new Set()} today={today!} onOpen={(m) => openMonth(m)} />
                    <p className={n.cue}>Open a month to plan it one break at a time.</p>
                  </>
                )
              )}
            </div>
          </section>

          <MyPlan
            breaks={underway ? trips.filter((b) => b.start > underway.end) : trips}
            underway={underway}
            passed={past.size}
            unkept={!kept}
            kindOf={(day) => leaveKinds.get(day)}
            backOf={(w) => backOf(w)}
            left={left}
            guards={[...guards].filter((d) => d >= today!).sort((a, b) => a - b)}
            conflicts={ground!.conflicts}
            selected={focusTrip?.start}
            onOpen={(b) => openMonth(monthOfDay(b.leave[0]), { start: b.leave[0], end: b.leave[0] })}
            onAllow={(day) => edit({ type: "allow", days: [day], auto: [] }, { flash: `${dayBrief(day)} can be suggested again.` })}
            onClear={(days) => edit({ type: "drop", days }, { flash: `${plural(days.length, "date")} taken out of your plan.` })}
            history={
              (history.past.length > 0 || history.future.length > 0) && (
                <span className={n.history} role="group" aria-label="Edit history">
                  <button type="button" className={n.quiet} disabled={history.past.length === 0} onClick={undoLast} aria-label="Undo">
                    ↶ undo
                  </button>
                  <button type="button" className={n.quiet} disabled={history.future.length === 0} onClick={() => commit(redo(history), { flash: "Redone." })} aria-label="Redo">
                    ↷ redo
                  </button>
                </span>
              )
            }
            exports={trips.length > 0 && <Exports one={focusTrip} oneLeave={focusTrip ? focusTrip.leave.map((day) => ({ day, category: leaveKinds.get(day) ?? "vacation" })) : []} all={trips} allLeave={plan!.leave} backOf={(w) => backOf(w)} />}
            extras={
              trips.length > 0 &&
              depth >= 1 && (
                <div className={n.extras}>
                  <p className={n.extrasLabel}>Plan review · optional, satire, never part of what you file</p>
                  {intel && (intel.lead.length > 0 || intel.more.length > 0) && (
                    <details className={s.fold}>
                      <summary>Unsolicited intelligence</summary>
                      <Insights
                        from={horizon!.from}
                        to={horizon!.to}
                        lead={intel.lead.slice(0, 1)}
                        more={[...intel.lead.slice(1), ...intel.more]}
                        restWord={restWord}
                        model={model.id}
                        seed={block.seed}
                        actions={{
                          onBreak: (startDay) => openMonth(monthOfDay(startDay), { start: startDay, end: startDay }),
                          onWindow: (w) => openMonth(monthOfDay(w.leave[0] ?? w.start), { start: w.leave[0] ?? w.start, end: w.leave[0] ?? w.start }),
                          onDays: (from, to) => openMonth(monthOfDay(from), { start: from, end: to }),
                          onUse: () => undefined,
                        }}
                      />
                    </details>
                  )}
                  {reviewData && (
                    <details className={s.fold}>
                      <summary>Your Annual Performance Review</summary>
                      <Review data={reviewData} model={model.id} depth={depth} period={rangeLabel(horizon!.from, horizon!.to)} desk={desk} />
                    </details>
                  )}
                  {episodes.length > 0 && (
                    <details className={s.fold}>
                      <summary>
                        Your medical history <span className={s.dim}>(fabricated)</span>
                      </summary>
                      <MedicalHistory episodes={episodes} from={horizon!.from} to={horizon!.to} today={today!} cycle={settings.cycle} starts={cycleDays?.starts ?? []} onCycle={(cycle) => update({ cycle })} />
                    </details>
                  )}
                </div>
              )
            }
          />

          <div className={s.notes}>
            {(spanRange?.caveats ?? []).map((note) => (
              <p key={note} className={s.caveat}>
                {note}
              </p>
            ))}
            {today! > lastCovered && <p className={s.footnote}>No national holidays are proclaimed for these dates yet, so this uses your regular days off only.</p>}
            {rangeFor([], {}, today!).notes.map((note) => (
              <p key={note} className={s.footnote}>
                {note}
              </p>
            ))}
            {depth >= 1 && (
              <Sources
                radar={DISRUPTIONS.version}
                links={linksFor(DISRUPTIONS.links, [settings.workplace ?? undefined, tripTo], metro)}
                metro={metro}
                local={
                  workplace && local && localInView.length > 0
                    ? `${workplace.name}: ${plural(localInView.length, "local day")} off in this stretch, from ${[...new Set(local.days.map((d) => d.entry.authority))].slice(0, 4).join(", ") || "no statute or proclamation yet"}. Checked ${localData ? shortDate(toDay(localData.version), true) : ""}. Only what a statute or proclamation declares for ${workplace.name}; festivals and anniversaries without one aren't days off.`
                    : undefined
                }
              />
            )}
            <p className={s.footnote}>
              <button
                type="button"
                className={s.action}
                onClick={() => {
                  setAlmanacYear(month?.year ?? spanRange?.year ?? null);
                  setPerspective("holidays");
                }}
              >
                every holiday, with its proclamation
              </button>
            </p>
            {/* commentary is the personality's business: Unhinged can't keep it in */}
            {model.commentary && depth >= 1 && <p className={s.flavor}>{pickOne(COMMENTARY, block.seed)}</p>}
          </div>
        </>
      )}

      <Next>
        <Cmd chip to="/payday">and payday?</Cmd>
        <Cmd chip to="/focus">until then, focus</Cmd>
      </Next>
    </div>
  );
}

/** A long weekend that was there anyway is never passed off as something the leave bought. */
const alreadyWords = (free: number, length: number) => `${free} of these ${length} days ${free === 1 ? "is" : "are"} already free, leave or no leave.`;

function HolidaysPerspective({
  year,
  setYear,
  today,
  depth,
  rules,
  restWord,
  workdays,
  onPlan,
  local,
}: {
  year: number;
  setYear: (year: number) => void;
  today: number | null;
  depth: number;
  rules: CalendarRules;
  restWord: string;
  workdays: readonly number[];
  onPlan: () => void;
  local?: AlmanacLocal;
}) {
  const years = coveredYears();
  const from = dayOf(year, 1, 1);
  const to = dayOf(year, 12, 31);
  const next = today === null ? undefined : nextHoliday(Math.max(today, from), to);
  const days = useMemo(() => classify(rules, from, to), [rules, from, to]);
  const byDay = useMemo(() => new Map(days.map((d) => [d.day, d])), [days]);
  const marks = useMemo(() => {
    const none = new Set<number>();
    return new Set(days.map((d) => markOf(d, none)));
  }, [days]);
  const known = holidaysIn(year).length > 0;
  // On a phone the year is twelve months of scrolling: the list first, and nothing that has already gone by unless asked.
  const narrow = useMedia("(max-width: 40rem)");
  const [whole, setWhole] = useState(false);
  const past = narrow && today !== null && year === yearOf(today) ? monthOf(today) - 1 : 0;
  const since = past > 0 && !whole ? dayOf(year, past + 1, 1) : from;
  const calendar = known && today !== null && (
    <Year
      key="calendar"
      byDay={byDay}
      rows={monthsBetween(since, to)}
      chosen={[]}
      leaveKinds={EMPTY_MAP}
      today={today}
      from={from}
      to={to}
      restWord={restWord}
      workdays={workdays}
      names={false}
      holidaysOnly
      legend={<Legend marks={marks} heavy={false} restWord={restWord} plan={false} />}
    />
  );
  const list = <Almanac key="list" year={year} today={today} depth={depth} local={local} since={since} />;
  return (
    <>
      <div className={s.top} data-single>
        {today === null ? (
          <div className={s.waiting} aria-busy="true">
            <p className={s.kicker}>Reading the proclamations…</p>
          </div>
        ) : next ? (
          <div className={s.hero}>
            <p className={s.kicker}>Calendar of Sanctioned Absence</p>
            <div className={s.figures}>
              <p className={s.figure} data-kind="free">
                {/* on the day itself there is nothing to count down: "0 Today: …" said it twice */}
                <span className={s.num}>{next.day === today ? "Today" : next.day - today}</span>
                <span className={s.unit}>
                  {next.day === today ? "" : next.day - today === 1 ? "day until " : "days until "}
                  {next.name}.
                </span>
              </p>
            </div>
            <div className={s.heroNote}>
              <p>
                {shortDate(next.day, true)}
                {(weekday(next.day) === 0 || weekday(next.day) === 6) && <span className={s.dim}> · on a weekend. My condolences.</span>}
                <span className={s.sep}> · </span>
                <button type="button" className={s.action} onClick={onPlan}>
                  plan leave around it
                </button>
              </p>
            </div>
          </div>
        ) : (
          <p className={s.footnote}>
            {known ? `No more confirmed national days off in the ${year} calendar.` : `No national holidays proclaimed for ${year} yet.`}{" "}
            <button type="button" className={s.action} onClick={onPlan}>
              back to the plan
            </button>
          </p>
        )}
      </div>
      <section className={s.section} aria-label={`The holidays of ${year}`}>
        <div className={s.sectionHead}>
          <span className={s.ranges} role="group" aria-label="Year">
            {years.map((y) => (
              <button key={y} type="button" className={s.rangeChoice} aria-pressed={y === year} onClick={() => setYear(y)}>
                {y}
              </button>
            ))}
          </span>
          {past > 0 && (
            <button type="button" className={s.action} aria-expanded={whole} onClick={() => setWhole(!whole)}>
              {whole ? "what's left of it" : `${past === 1 ? "" : "January to "}${MONTH_NAMES[past - 1]} too`}
            </button>
          )}
        </div>
        {narrow ? [list, calendar] : [calendar, list]}
      </section>
    </>
  );
}
