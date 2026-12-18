import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useBlock } from "@/terminal/context";
import { Cmd, Next } from "@/terminal/present";
import { pick as pickOne } from "@/terminal/lib/seed";
import { modeOf, type SkillViewProps } from "../catalog";
import { reducedMotion, useMounted } from "../hooks";
import { coveredYears, HOLIDAYS, holidaysIn } from "../holidays/data";
import { flagNumber, parseArgs } from "../lib/args";
import { dayOf, fromDay, toDay, MONTHS, parseDateList, parseWeekdays, rangeLabel, shortDate, todayIn, weekday, yearOf } from "../lib/days";
import { isRecord, useStored } from "../lib/storage";
import { localFor, workplaceFrom } from "../holidays/local";
import { rememberedPlace, useLocal } from "../holidays/useLocal";
import { cleanRule } from "../payday/cycle";
import type { Rule as PayRule } from "../payday/schedule";
import { Top } from "../ui";
import { Almanac, type AlmanacLocal } from "./Almanac";
import { Allocation } from "./Allocation";
import { ahead, arrange, balances as balancesOf, groundFor } from "./around";
import { APPETITE, chances as findChances, verify, type Chance } from "./chances";
import { ChanceBlock, HazardNote, type ChanceActions } from "./Chance";
import { monthsBetween, nextHoliday } from "./calendar";
import { Advisory, Respawn, Review, type DeskDay, type RealWeather } from "./Editorial";
import { cleanCycle, diagnose, predict, type Cycle } from "./ailments";
import { MedicalHistory } from "./Medical";
import { OccasionNote } from "./Occasion";
import { cleanEvents, occasionsIn, type Event } from "./occasions";
import { Months } from "./Months";
import { skyOf as skyMarkOf, type Sky } from "./skies";
import { Destination } from "./Destination";
import { apply, fromStored, historyOf, NO_EDITS, record, redo, release, toStored, undo, type Edit, type History, type StoredEdits } from "./edits";
import { cleanWeather, NO_WEATHER, type WeatherChoice } from "./weather/choice";
import { destinationOf } from "./weather/climate";
import { isFresh, msToManilaMidnight, rounded, FRESH_MS, TIER_WORD, type Forecast } from "./weather/forecast";
import { breakWeather, dayView, LEVEL_BLOCK, planLevels, seasonalLevels, skyGlyph, skyOf, type DayView } from "./weather/model";
import { gainOf } from "./playground";
import { hazardOf, judgeRun, LEVEL_WORD, PREFERENCES, RANK, type Activity, type Level } from "./weather/suitability";
import { useForecast, useHere } from "./weather/useWeather";
import { BETTER_LINES, breakNames, chanceLine, chanceNames, COMMENTARY, dismissWord, editRemark, INSIGHT_LINES, ledgerLine, TAGLINE, voice, type ChanceFlavor, type WeatherFacts } from "./flavor";
import { Exports } from "./Exports";
import { awayOf, baselineOf, discoveries, everyBreak, ledger as ledgerOf, shift, shiftText, type DiscoveryId } from "./tally";
import { Journey } from "./Journey";
import { Ledger } from "./Ledger";
import { Ribbon } from "./Ribbon";
import { Strategies } from "./Strategies";
import { CATEGORIES, CATEGORY, cleanArsenal, defaultArsenal, isPreset, poolsFor, withPreset, type Arsenal as ArsenalValue, type Category, type Preset } from "./leave";
import { Lens } from "./Lens";
import { markOf, mondayIndex, type Mark } from "./marks";
import { Days } from "./Brief";
import { betterWindows, curve, fromLeave, parseStrategy, setup, solve, STRATEGIES, strategyInfo, tradeOffs, type LeaveDay, type Plan, type StrategyId, type WeatherInput } from "./optimize";
import { weekday as weekdayOf } from "../lib/days";
import { classify, returnDay, type CalendarRules, type Window } from "./plan";
import { autoSplit, fits, freeByKind, look, lookRange, opportunities } from "./playground";
import { DayInspector, RangeInspector, type InspectorActions, type KindChoice } from "./Inspector";
import { Presets } from "./Presets";
import { monthChoices, monthShare, monthSpend, rangeChoices, rangeFor } from "./range";
import { review } from "./review";
import { Ruler } from "./Ruler";
import { Settings as CalendarPanel, type CalendarSettings } from "./Settings";
import { Choices, SetupLine, type SetupItem } from "./Setup";
import { Workplace } from "./Workplace";
import { Insights } from "./Insights";
import { Sources } from "./Sources";
import { collisions, crowded, diminishing, government, incident, managementMonth, oneCredit, partTimer, paydayAligned, rank, reentry, rescue, reserves, sabbatical, sentence, softReentries, unclaimed } from "./intel";
import { DISRUPTIONS, disruptionsFor, linksFor } from "./disruptions";
import { liquidity, PAY_CHOICES, payBasis, paydaysIn, type PayChoice } from "./payday";
import { breaksOf } from "./plan";
import { WANTS, dayTitle, deltaParts, plural, shortDay, shortSpan, skyWords, workweekLabel } from "./words";
import { Legend, Year, type Peek, type Selection, type Signal } from "./Year";
import s from "./escape.module.css";
import p from "./play.module.css";

/**
 * The Strategic Disappearance Plan. One calendar, seen three ways: what your
 * leave buys (the plan), what costs nothing (free days only, which is what
 * /longweekends opens), and the holidays themselves (/holidays). The plan's
 * year is also where it is edited: dates fixed by hand survive every change
 * of strategy or preset, and the optimizer plans the rest around them. The
 * arithmetic is in optimize.ts, around.ts and playground.ts; this file only
 * decides what to show.
 */

interface Stored extends CalendarSettings {
  arsenal: ArsenalValue;
  /** How much sick and emergency leave the optimizer may place. */
  preset: Preset;
  /** Dates fixed by hand and dates kept free: ISO dates, never anything else. */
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
  workdays: [1, 2, 3, 4, 5],
  blocked: "",
  companyOff: "",
  companyWork: "",
  tentative: false,
};

/**
 * Whatever is stored, as valid settings. Older visits stored only `budget`
 * and the calendar, and before presets, sick and emergency leave were never
 * planned: a returning visitor keeps exactly that (Model Employee, or Custom
 * with everything protective kept back) until they choose otherwise.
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
  const fixed = toStored(fromStored(raw.fixed));
  return {
    arsenal,
    preset,
    fixed,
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

/** How far the credit ruler reaches: 15 covers most people; more only when asked. */
const rulerTop = (budget: number) => (budget <= 15 ? 15 : Math.min(60, Math.ceil((budget + 3) / 5) * 5));

/** The discoveries, as the words that choose them. */
const DISCOVERY_WORDS: Record<DiscoveryId, string> = {
  move: "your next move",
  next: "your next break",
  longest: "the longest",
  best: "the best return",
  one: "the one-credit miracle",
};

const EMPTY_MAP = new Map<number, Category>();

type Focus = { kind: "plan"; start: number } | { kind: "alt"; w: Window };

/** What an edit is measured against: the numbers before it. */
interface Snapshot {
  away: number;
  credits: Partial<Record<string, number>>;
  breaks: number;
}

export default function EscapeView({ args }: SkillViewProps) {
  const { block, depth, model } = useBlock();
  const mounted = useMounted();
  const start = useMemo(() => opening(args), [args]);
  const parsed = useMemo(() => parseArgs(start.rest), [start.rest]);
  const [perspective, setPerspective] = useState<Perspective>(start.perspective);
  const [stored, setStored, loaded] = useStored<Stored>("act.escape", DEFAULTS, clean);

  // Commands with dates, a strategy or flags already express an intent.
  // A calendar edited by hand opens where the visitor left it.
  const [route, setRoute] = useState<"start" | "guide" | "plan">(args.length ? "plan" : "start");
  const fixedCount = stored.fixed.pins.length + stored.fixed.guards.length;
  const guiding = route === "guide" || (route === "start" && fixedCount === 0);
  useEffect(() => {
    if (route === "start" && loaded && fixedCount > 0) setRoute("plan");
  }, [route, loaded, fixedCount]);
  const [customizing, setCustomizing] = useState(false);
  const planStart = useRef<HTMLDivElement>(null);
  const moveFocus = useRef(false);

  // arguments win for this block until the matching control is touched; changes are saved
  const flagStrategy = typeof parsed.flags.strategy === "string" ? parseStrategy(parsed.flags.strategy) : undefined;
  const [strategy, setStrategy] = useState<StrategyId>(start.strategy ?? flagStrategy ?? "annual");
  const [lastPaid, setLastPaid] = useState<StrategyId>(strategy === "government" ? "annual" : strategy);
  const [budgetArg] = useState(() => flagNumber(parsed.flags.budget, 0, 60));
  const [workweekArg] = useState(() => (typeof parsed.flags.workweek === "string" ? parseWeekdays(parsed.flags.workweek) : undefined));
  const touched = useRef(new Set<string>());
  const vacationArg = budgetArg !== undefined && !touched.current.has("budget");
  const settings: Stored = {
    ...stored,
    arsenal: vacationArg ? { ...stored.arsenal, leave: { ...stored.arsenal.leave, vacation: { ...stored.arsenal.leave.vacation, credits: budgetArg, reserved: Math.min(stored.arsenal.leave.vacation.reserved, budgetArg) } } } : stored.arsenal,
    workdays: workweekArg && !touched.current.has("workdays") ? workweekArg : stored.workdays,
  };
  const update = (patch: Partial<Stored>) => {
    for (const key of Object.keys(patch)) touched.current.add(key);
    if (patch.arsenal) touched.current.add("budget");
    setStored((current) => ({ ...current, ...patch }));
  };
  const arsenal = settings.arsenal;
  const preset = settings.preset;

  const [rangeWord, setRangeWord] = useState<string | null>(null);
  /** Which word of the settings line is open. */
  const [panel, setPanel] = useState<string | null>(null);
  const [focus, setFocus] = useState<{ key: string; f: Focus } | null>(null);
  /** The strategy compared against after a change. */
  const [previous, setPrevious] = useState<StrategyId | null>(null);
  const [here, askHere] = useHere();
  const [better, setBetter] = useState<string | null>(null);
  const [selection, setSelection] = useState<Selection | null>(null);
  /** The first date of a range being chosen one tap at a time. */
  const [rangeFrom, setRangeFrom] = useState<number | null>(null);
  const [showOpps, setShowOpps] = useState(false);
  const [played, setPlayed] = useState(false);
  const [feedback, setFeedback] = useState<{ label: string; before: Snapshot; n: number } | null>(null);
  const [details, setDetails] = useState(false);

  // the visitor's own dates, with an undo history; the fixed ones are saved
  const [history, setHistory] = useState<History>(() => historyOf(NO_EDITS));
  const storedFixed = JSON.stringify(stored.fixed);
  const presentFixed = JSON.stringify(toStored(history.present));
  useEffect(() => {
    // stored dates arrived (or another tab changed them): they are the starting point
    if (storedFixed !== presentFixed) setHistory(historyOf(fromStored(JSON.parse(storedFixed))));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storedFixed]);
  const edits = history.present;

  // a Philippine calendar: today is Manila's today, wherever the visitor's clock is
  const today = mounted && !(guiding && route === "start") ? todayIn("Asia/Manila") : null;
  // dates fixed for a break that has passed are history: kept, never a conflict
  const pins = useMemo(() => ahead(edits.pins, today ?? 0), [edits.pins, today]);
  const range = useMemo(() => {
    if (today === null || perspective === "holidays") return null;
    return rangeWord === null ? rangeFor(parsed.words, parsed.flags, today) : rangeFor(rangeWord ? [rangeWord] : [], {}, today);
  }, [today, parsed, rangeWord, perspective]);

  // the workplace's local days: loaded only once one is named (or the chooser opens)
  const localState = useLocal(today !== null && (!!settings.workplace || panel === "calendar"));
  const localData = localState.status === "ready" ? localState.data : null;
  const workplace = localData?.places.find((x) => x.id === settings.workplace) ?? null;
  const localWaiting = !!settings.workplace && (localState.status === "idle" || localState.status === "loading");
  const localKey = `${settings.workplace}|${settings.localOff.join()}|${localData ? "y" : "n"}`;
  const local = useMemo(
    () => (localData && settings.workplace && range ? localFor(localData, settings.workplace, range.from - 60, range.to + 60, new Set(settings.localOff)) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [localKey, range],
  );
  const [suggested] = useState(() => (typeof window === "undefined" ? null : rememberedPlace()));

  const exclusions = `${settings.blocked} ${typeof parsed.flags.exclude === "string" ? parsed.flags.exclude : ""}`;
  const blocked = useMemo(() => parseDateList(exclusions), [exclusions]);
  const companyOff = useMemo(() => parseDateList(settings.companyOff), [settings.companyOff]);
  const companyWork = useMemo(() => parseDateList(settings.companyWork), [settings.companyWork]);
  const invalid = [...blocked.invalid, ...companyOff.invalid, ...companyWork.invalid];
  const baseKey0 = `${settings.workdays.join()}|${settings.tentative}|${blocked.days.join()}|${companyOff.days.join()}|${companyWork.days.join()}`;
  const rulesKey = `${baseKey0}|${local ? localKey : ""}`;
  /** The national calendar with the employer's exceptions: what the plan was before a workplace was named. */
  const nationalRules: CalendarRules = useMemo(() => {
    const overrides: Record<string, "off" | "work"> = {};
    for (const d of companyWork.days) overrides[fromDay(d)] = "work";
    for (const d of companyOff.days) overrides[fromDay(d)] = "off";
    return { workdays: settings.workdays, holidays: HOLIDAYS, overrides, includeTentative: settings.tentative, blocked: blocked.days };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [baseKey0]);
  // a tracked cycle's first days: where a sick day is most believable
  const cycleKey = settings.cycle ? `${settings.cycle.start}:${settings.cycle.length}` : "";
  const cycleDays = useMemo(() => (settings.cycle && range ? predict(settings.cycle, range.from - 3, range.to + 3) : null), [cycleKey, range]); // eslint-disable-line react-hooks/exhaustive-deps
  const likely = cycleDays?.likely;
  // the days people celebrate that nobody proclaims: drawn on the calendar, and the plan leans towards them
  const occasionsKey = JSON.stringify([settings.events, settings.occasionsOff, arsenal.birthday]);
  const occasions = useMemo(
    () => (range ? occasionsIn(range.from - 31, range.to + 31, { off: settings.occasionsOff, birthday: arsenal.birthday, events: settings.events }) : []),
    [range, occasionsKey], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const occasionAt = useMemo(() => new Map(occasions.map((o) => [o.day, o])), [occasions]);
  const wantedKey = occasions.map((o) => o.day).join();
  const wanted = useMemo(() => new Set(occasions.filter((o) => range && o.day >= range.from && o.day <= range.to).map((o) => o.day)), [wantedKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const rules: CalendarRules = useMemo(() => (local && local.holidays.length > 0 ? { ...nationalRules, holidays: [...HOLIDAYS, ...local.holidays] } : nationalRules), [nationalRules, local]);

  // the arsenal as pools of credits with the days they may be used on, under the preset
  const arsenalKey = JSON.stringify(arsenal);
  const poolsWith = useCallback(
    (r: CalendarRules) => {
      if (!range) return null;
      const base = classify(r, range.from - 14, range.to + 14);
      const working = (day: number) => {
        const info = base[day - base[0].day];
        return info ? !info.off : r.workdays.includes(weekday(day));
      };
      return poolsFor(arsenal, range.from, range.to, working, preset);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [range, arsenalKey, preset],
  );
  // one month is planned with a month's share of every other kind (a birthday keeps its own)
  const oneMonth = !!range?.month;
  const pools = useMemo(() => {
    const p = poolsWith(rules);
    if (!p || !oneMonth) return p;
    return { ...p, pools: p.pools.map((x) => (x.primary || x.category === "birthday" ? x : { ...x, count: Math.min(x.count, monthShare(x.count)) })) };
  }, [poolsWith, rules, oneMonth]);
  const shape = useMemo(() => pools?.pools ?? [], [pools]);
  const kFull = shape.find((x) => x.primary)?.count ?? 0;
  /** One month's spending, when one month is planned: null until the visitor says. */
  const [spendFor, setSpendFor] = useState<{ range: string; n: number } | null>(null);
  const spendChosen = spendFor && spendFor.range === range?.label ? spendFor.n : null;
  const otherPlanned = shape.filter((x) => !x.primary).reduce((sum, x) => sum + x.count, 0);
  const top = rulerTop(kFull);
  // the primary pool's count is the ruler's business, so it isn't part of what the setup depends on
  const shapeKey = JSON.stringify(shape.map((x) => (x.primary ? { ...x, count: 0, total: 0 } : x)));
  // where to, and what for
  const choice = settings.weather;
  const located = (choice.where === "here" || choice.where === "home") && here.status === "found" ? here : null;
  // staying home: the nearest public record remembered from a location shared on an earlier visit, never the position itself
  const remembered = choice.where === "home" && !located ? destinationOf(choice.home) : undefined;
  const destination = destinationOf(choice.where) ?? located?.near ?? remembered;
  const activity: Activity | null = choice.where !== "none" && choice.activity !== "none" ? choice.activity : null;
  const weatherOn = !!activity && (!!destination || !!located);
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

  /**
   * The forecast the plan is made with. Chosen when the question is asked
   * (the first plan, a new strategy, preset, balance, calendar or place) and
   * when the visitor asks for it; a forecast that arrives or changes later
   * never rearranges a plan already on the page. It only suggests.
   */
  const weatherKey = activity && destination ? `${destination.id}:${activity}` : "";
  const planKey = `${kFull}|${spendChosen}|${strategy}|${preset}|${range?.from}|${range?.to}|${rulesKey}|${shapeKey}|${weatherKey}`;
  const [basisFor, setBasisFor] = useState<{ q: string; f: Forecast | null } | null>(null);
  if (today !== null && (basisFor === null || basisFor.q !== planKey)) setBasisFor({ q: planKey, f: freshForecast });
  const planBasis = basisFor && basisFor.q === planKey ? basisFor.f : freshForecast;
  const weatherInput: WeatherInput | undefined = useMemo(
    () => (activity && destination ? { id: `${destination.id}:${activity}:${planBasis?.at ?? "seasonal"}`, levelOf: today !== null ? planLevels(destination.id, activity, today, planBasis) : seasonalLevels(destination.id, activity) } : undefined),
    [activity, destination, planBasis, today],
  );
  const st = useMemo(() => (range && pools && !localWaiting ? setup(rules, range.from, range.to, shape, top, weatherInput, likely, wanted) : null), [range, rules, shapeKey, top, weatherInput, localWaiting, likely, wanted]); // eslint-disable-line react-hooks/exhaustive-deps

  // the next twelve months as days off and holidays, for the month tiles (only while the range panel is open)
  const monthDays = useMemo(() => {
    if (panel !== "range" || today === null) return null;
    const days = classify(rules, today - 31, today + 400);
    return new Map(days.map((x) => [x.day, x]));
  }, [panel, today, rules]);
  const monthInfo = useCallback((day: number) => monthDays?.get(day), [monthDays]);

  // one month: spend while a credit still brings a free day with it, unless the visitor says otherwise
  const kneeStrategy: StrategyId = strategy === "government" ? lastPaid : strategy === "fugitive" && !weatherInput ? "annual" : strategy;
  const knee = useMemo(() => (st && oneMonth ? monthSpend(curve(st, kneeStrategy), kFull) : kFull), [st, oneMonth, kneeStrategy, kFull]);
  const k = oneMonth ? Math.min(kFull, spendChosen ?? knee) : kFull;
  const planned = useMemo(() => shape.map((x) => (x.primary ? { ...x, count: k } : x)), [shape, k]);

  // the calendar the rest of the plan is made on: the visitor's own dates first
  const pinsKey = [...pins].map(([d, c]) => `${d}${c[0]}`).join();
  const guardsKey = [...edits.guards].join();
  const cappedKey = [...edits.capped].join();
  const totalsKey = JSON.stringify(planned.map((x) => [x.category, x.first, x.last, x.total, x.count]));
  const ground = useMemo(
    () => (st && pools ? groundFor(st, planned, pools.shared, k, pins, edits.guards, weatherInput, edits.capped) : null),
    [st, totalsKey, pinsKey, guardsKey, cappedKey, k, weatherInput], // eslint-disable-line react-hooks/exhaustive-deps
  );

  const plannable = k + otherPlanned + (ground?.fixed.length ?? 0);
  const effective: StrategyId = plannable === 0 ? "government" : strategy === "fugitive" && !weatherInput ? "annual" : strategy;
  const options = useMemo(
    () =>
      st && ground && (panel === "goal" || previous !== null)
        ? STRATEGIES.filter((info) => !info.weather || !!st.weather).map((info) => {
            const plan = arrange(st, ground, info.id, k, null).plan;
            const away = awayOf(st, new Set(plan.leave.map((l) => l.day)));
            return { ...info, plan, perCredit: plan.credits > 0 ? (away - baselineOf(st)) / plan.credits : null };
          })
        : [],
    [st, ground, k, panel, previous],
  );
  const arranged = useMemo(() => (st && ground ? arrange(st, ground, effective, k, edits.held) : null), [st, ground, effective, k, edits.held]);
  const plan: Plan | undefined = arranged?.plan;

  // a new question gets a new answer: the optimizer's own dates are placed again (the fixed ones stay)
  const questionKey = `${k}|${effective}|${preset}|${range?.from}|${range?.to}|${rulesKey}|${shapeKey}|${weatherKey}`;
  useEffect(() => {
    setHistory((h) => release(h));
    setFeedback(null);
  }, [questionKey]);

  const leaveKinds = useMemo(() => new Map((plan?.leave ?? []).map((l) => [l.day, l.category])), [plan]);
  const leaveSet = useMemo(() => new Set(leaveKinds.keys()), [leaveKinds]);
  const pinSet = useMemo(() => new Set(arranged?.fixed.map((f) => f.day) ?? []), [arranged]);
  // every break the plan's dates make, free long weekends included: what every number counts
  const allBreaks = useMemo(() => (st ? everyBreak(st, leaveSet) : []), [st, leaveSet]);
  const baseline = st ? baselineOf(st) : 0;
  const ledgerData = useMemo(() => (plan && st ? ledgerOf({ breaks: allBreaks, credits: plan.credits }, st.days, baseline) : null), [plan, st, allBreaks, baseline]);
  const points = useMemo(() => (st ? curve(st, effective === "government" ? lastPaid : effective) : []), [st, effective, lastPaid]);
  const byDay = useMemo(() => new Map((st?.days ?? []).map((d) => [d.day, d])), [st]);
  const categoryOf = useCallback((day: number) => leaveKinds.get(day), [leaveKinds]);
  const balances = useMemo(() => (pools && arranged ? balancesOf(planned, pools.shared, k, arranged.fixed, arranged.auto, ground?.capped) : {}), [planned, pools, k, arranged, ground]);
  // the fabricated medical history: a believable complaint for every absence on sick leave
  const episodes = useMemo(() => {
    if (!plan || !st) return [];
    const base = st.days[0].day;
    const together = (a: number, b: number) => {
      for (let d = a + 1; d < b; d++) if (!st.days[d - base]?.off) return false;
      return true;
    };
    return diagnose(plan.leave.filter((l) => l.category === "sick").map((l) => l.day), together, likely);
  }, [plan, st, likely]);
  const excuses = useMemo(() => new Map(episodes.flatMap((e) => e.days.map((d) => [d, e] as const))), [episodes]);
  const totalCredits = Object.values(balances).reduce((n, b) => n + (b?.total ?? 0), 0);

  // the rest of the plan as the optimizer sees it (pins as days off): what its suggestions are checked against
  const autoPlan = useMemo(() => (ground && arranged ? (ground.st === st ? plan : fromLeave(ground.st, effective, ground.k, arranged.auto)) : undefined), [ground, arranged, st, plan, effective]);

  // the same plan on national holidays only: what the workplace's local days are really worth
  const localInRange = range && local ? local.days.filter((d) => d.day >= range.from && d.day <= range.to).length : 0;
  const nationalPlan = useMemo(() => {
    if (!range || localInRange === 0 || rules === nationalRules || pins.size > 0) return null;
    const pn = poolsWith(nationalRules);
    if (!pn) return null;
    return solve(setup(nationalRules, range.from, range.to, pn.pools, top, weatherInput), effective, pn.pools.find((x) => x.primary)?.count ?? 0);
  }, [range, localInRange, rules, nationalRules, poolsWith, top, weatherInput, effective, pins.size]);

  // paydays: /payday's own rule when there is one, or a common schedule, or none
  const [payRule] = useStored<PayRule | null>("act.payday", null, cleanRule);
  const basis = payBasis(settings.pay, payRule);
  const basisKey = basis ? JSON.stringify(basis.rule) : "";
  const paydays = useMemo(() => (basis && range ? paydaysIn(basis.rule, range.from - 5, range.to + 40) : []), [basisKey, range]); // eslint-disable-line react-hooks/exhaustive-deps

  const birthdayDays = useMemo(() => {
    const set = new Set<number>();
    for (const x of planned) if (x.category === "birthday") for (let d = x.first; d <= x.last; d++) set.add(d);
    return set;
  }, [planned]);

  const fkey = `${questionKey}|${leaveKinds.size ? [...leaveKinds.keys()].join() : ""}`;
  const f = focus && focus.key === fkey ? focus.f : null;
  const longestBreak = allBreaks.reduce<Window | undefined>((best, b) => (!best || b.length > best.length ? b : best), undefined);
  // the opening close-up is the next thing to do, not the best break a year away
  const found = useMemo(() => (today !== null ? discoveries(allBreaks, today) : []), [allBreaks, today]);
  const pick = found[0]?.w ?? longestBreak;
  const focused: Window | undefined = f?.kind === "alt" ? f.w : (allBreaks.find((w) => w.start === (f?.kind === "plan" ? f.start : -1)) ?? pick);
  const alternative = f?.kind === "alt";
  const restWord = workweekLabel(settings.workdays) === "Mon–Fri" ? "weekend" : "rest day";

  const names = useMemo(
    () =>
      breakNames(
        allBreaks.map((w) => ({
          w,
          holidays: w.holidays.map((h) => h.name),
          birthday: w.leave.some((d) => leaveKinds.get(d) === "birthday"),
          longest: w === longestBreak,
        })),
      ),
    [allBreaks, leaveKinds, longestBreak],
  );
  const nameOf = (w: Window) => names[allBreaks.findIndex((b) => b.start === w.start && b.end === w.end)] ?? "What if, instead";

  const snapshot = (): Snapshot => ({ away: ledgerData?.total ?? 0, credits: { ...(plan?.byCategory ?? {}) }, breaks: allBreaks.length });
  const commit = (next: History, label?: string) => {
    if (next === history) return;
    setHistory(next);
    update({ fixed: toStored(next.present) });
    setPlayed(true);
    setNotice(null);
    if (label) setFeedback({ label, before: snapshot(), n: (feedback?.n ?? 0) + 1 });
  };
  const edit = (e: Edit, label: string) => commit(record(history, e), label);
  const auto = arranged?.auto.map((l) => l.day) ?? [];

  const setVacation = (n: number) => {
    const v = arsenal.leave.vacation;
    update({ arsenal: { ...arsenal, leave: { ...arsenal.leave, vacation: { ...v, credits: Math.min(60, n), reserved: Math.min(v.reserved, n) } } } });
  };
  const changeBudget = (b: number) => {
    setPrevious(null);
    setVacation(b);
    if (strategy === "government") setStrategy(lastPaid);
  };
  const changeStrategy = (id: StrategyId) => {
    if (id !== effective) setPrevious(effective);
    setStrategy(id);
    if (id !== "government") setLastPaid(id);
    if (id !== "government" && plannable === 0 && arsenal.leave.vacation.credits === 0) setVacation(1);
  };
  const finishJourney = (days?: number, goal?: StrategyId) => {
    if (days !== undefined && days !== arsenal.leave.vacation.credits) setVacation(days);
    if (goal) {
      setPrevious(null);
      setStrategy(goal);
      if (goal !== "government") setLastPaid(goal);
      setFocus(null);
      setSelection(null);
      setRangeFrom(null);
    }
    moveFocus.current = true;
    setRoute("plan");
  };
  // Let the grid reveal the selected month after the editor has rendered.
  const showOnCalendar = (sel: Selection) => {
    setDetails(false);
    setRangeFrom(null);
    setSelection({ ...sel, reveal: true });
    setPlayed(true);
  };
  const onSelect = (picked: Selection | null) => {
    // a range started from the inspector ends at the next date chosen
    const sel = picked && rangeFrom !== null && picked.start === picked.end && picked.start !== rangeFrom ? { start: Math.min(rangeFrom, picked.start), end: Math.max(rangeFrom, picked.start), anchor: rangeFrom } : picked;
    setRangeFrom(null);
    setSelection(sel);
    if (sel) setPlayed(true);
    // a date inside a break of the plan shows that break in the close-up too
    if (sel && sel.start === sel.end) {
      const inside = allBreaks.find((w) => sel.start >= w.start && sel.start <= w.end);
      if (inside) setFocus({ key: fkey, f: { kind: "plan", start: inside.start } });
    }
  };

  const actions: InspectorActions = {
    assign: (leave, label, capped) => edit({ type: "assign", leave, auto, capped }, label),
    remove: (days, label) => edit({ type: "remove", days, auto }, label),
    unlock: (days, label) => edit({ type: "unlock", days, auto }, label),
    allow: (days, label) => edit({ type: "allow", days, auto }, label),
    select: onSelect,
    startRange: (day) => {
      setRangeFrom(day);
      setSelection({ start: day, end: day, anchor: day });
    },
  };

  // the forecast's suggestions: a few dates worth taking because of the weather, each checked against the plan it would make
  const viewOf = useMemo(() => {
    const cache = new Map<number, DayView>();
    return (day: number) => {
      let v = cache.get(day);
      if (!v) {
        v = dayView(destination?.id, activity ?? "grass", day, today ?? 0, freshForecast);
        cache.set(day, v);
      }
      return v;
    };
  }, [destination, activity, today, freshForecast]);
  const sickRecovery = arsenal.leave.sick.on && !arsenal.leave.sick.shared && arsenal.leave.sick.recovery === true;
  /** What committing a suggestion would really make: the same path a real edit takes. */
  const simulate = useCallback(
    (take: readonly LeaveDay[], release: readonly number[]) => {
      const e = apply(edits, { type: "accept", take, release, auto: arranged?.auto.map((l) => l.day) ?? [] });
      const g = groundFor(st!, planned, pools!.shared, k, ahead(e.pins, today ?? 0), e.guards, weatherInput, e.capped);
      const a = arrange(st!, g, effective, k, e.held);
      return { leave: a.plan.leave, gaveWay: a.gaveWay, conflicts: g.conflicts.length };
    },
    [edits, arranged, st, planned, pools, k, weatherInput, effective, today],
  );
  const forecastPicks = useMemo(() => {
    if (!activity || !st || !ground || !arranged || !plan || today === null || !freshForecast) return { list: [] as Chance[], already: undefined };
    const raw = findChances({
      st,
      ground,
      leave: leaveKinds,
      auto: arranged.auto,
      pins: pinSet,
      guards: edits.guards,
      today,
      view: viewOf,
      fresh: true,
      activity,
      preset,
      recovery: sickRecovery,
      birthday: birthdayDays,
      paydays: new Set(paydays.map((x) => x.day)),
      limit: APPETITE[preset].limit + 2,
    });
    const list = raw.list.filter((c) => verify(c, st, plan.leave, simulate) !== null).slice(0, APPETITE[preset].limit);
    return { list, already: raw.already };
  }, [activity, st, ground, arranged, plan, today, freshForecast, leaveKinds, pinSet, edits.guards, viewOf, preset, sickRecovery, birthdayDays, paydays, simulate]);

  // a forecast that arrived after the plan was made: the plan it would have made instead, offered, never applied
  const replan = useMemo((): Chance | null => {
    if (!activity || !destination || !st || !ground || !arranged || !plan || !range || !pools || today === null || !freshForecast) return null;
    if (edits.held !== null || (planBasis && planBasis.key === freshForecast.key && planBasis.at === freshForecast.at)) return null;
    const wi: WeatherInput = { id: `${destination.id}:${activity}:${freshForecast.at}`, levelOf: planLevels(destination.id, activity, today, freshForecast) };
    const st2 = setup(rules, range.from, range.to, planned, top, wi);
    const g2 = groundFor(st2, planned, pools.shared, k, pins, edits.guards, wi, edits.capped);
    const ideal = arrange(st2, g2, effective, k, null).auto;
    const current = new Map(arranged.auto.map((l) => [l.day, l.category]));
    const next = new Map(ideal.map((l) => [l.day, l.category]));
    if ([...next].some(([day, c]) => current.has(day) && current.get(day) !== c)) return null;
    const take = ideal.filter((l) => !current.has(l.day));
    const release = arranged.auto.filter((l) => !next.has(l.day));
    if (take.length === 0) return null;
    // only a change the forecast can speak for: every date in its reach, judged by it, no hazard
    const views = take.map((l) => viewOf(l.day));
    if ([...take, ...release].some((l) => l.day > today + 15 || l.day <= today) || views.some((v) => v.tier === "seasonal" || v.judgement.hazard)) return null;
    const after = new Set(leaveSet);
    for (const r of release) after.delete(r.day);
    for (const t of take) after.add(t.day);
    const levels = judgeRun(views.map((v) => v.judgement.level));
    const c: Chance = {
      id: `replan:${freshForecast.key}:${freshForecast.at}`,
      kind: "rescue",
      replan: true,
      take,
      release,
      run: gainOf(st, new Set([...after].filter((d) => d !== take[0].day)), take[0].day).run,
      away: awayOf(st, after) - awayOf(st, leaveSet),
      credits: take.length - release.length,
      funding: [],
      losses: [],
      level: levels.level,
      worst: levels.worst,
      tier: views.some((v) => v.tier === "outlook") ? "outlook" : views.some((v) => v.tier === "week") ? "week" : "now",
      days: views,
      known: views.length,
      reasons: [],
    };
    return verify(c, st, plan.leave, simulate) ? c : null;
  }, [activity, destination, st, ground, arranged, plan, range, pools, today, freshForecast, planBasis, edits, pins, rules, planned, top, k, effective, viewOf, leaveSet, simulate]);

  const [dismissed, setDismissed] = useState<ReadonlySet<string>>(() => new Set());
  const picks = useMemo(() => [...(replan ? [replan] : []), ...forecastPicks.list].filter((c) => !dismissed.has(c.id)), [replan, forecastPicks, dismissed]);
  const flavorOf = (c: Chance): ChanceFlavor => (c.kind === "rescue" ? "rescue" : c.kind === "standalone" ? "standalone" : c.reasons.includes("holiday") || c.reasons.includes("local") ? "bridge" : "extend");
  const pickNames = useMemo(
    () => (activity ? chanceNames(picks.map((c) => ({ id: c.id, flavor: c.replan ? ("rescue" as const) : flavorOf(c), weekday: c.take.length === 1 ? weekdayOf(c.take[0].day) : undefined })), activity) : []),
    [picks, activity],
  );
  const chanceAt = useCallback((day: number) => picks.findIndex((c) => c.take.some((t) => t.day === day)), [picks]);
  // forecast hazards: from any forecast on hand, labelled; never celebrated
  const hazards = useMemo(() => {
    const out = new Map<number, string>();
    if (!activity || !forecast || today === null) return out;
    for (const w of forecast.days) {
      if (w.day < today) continue;
      const h = hazardOf(w);
      if (h) out.set(w.day, h);
    }
    return out;
  }, [activity, forecast, today]);
  const hazardBreak = useMemo(() => allBreaks.find((b) => [...hazards.keys()].some((d) => d >= b.start && d <= b.end)), [allBreaks, hazards]);
  const hazardDay = hazardBreak ? [...hazards.keys()].find((d) => d >= hazardBreak.start && d <= hazardBreak.end) : undefined;
  // the forecast, drawn on its dates: clouds, rain, storms (only days the forecast covers)
  const skies = useMemo(() => {
    const out = new Map<number, Sky>();
    if (!activity || !forecast || today === null) return out;
    for (const w of forecast.days) {
      if (w.day < today) continue;
      const sky = skyMarkOf(w, hazardOf(w));
      if (sky) out.set(w.day, sky);
    }
    return out;
  }, [activity, forecast, today]);
  const signals = useMemo(() => {
    const m = new Map<number, Signal>();
    for (const [d, sky] of skies) m.set(d, { sky });
    for (const [d, h] of hazards) m.set(d, { ...m.get(d), hazard: h });
    picks.forEach((c, i) => {
      for (const t of c.take) m.set(t.day, { ...m.get(t.day), chance: c.level === "excellent" && c.tier === "now" ? "great" : "good", label: pickNames[i] });
    });
    return m;
  }, [skies, hazards, picks, pickNames]);
  const [freshDays, setFreshDays] = useState<ReadonlySet<number>>(() => new Set());
  useEffect(() => {
    if (freshDays.size === 0) return;
    const timer = window.setTimeout(() => setFreshDays(new Set()), 1_200);
    return () => window.clearTimeout(timer);
  }, [freshDays]);
  const [notice, setNotice] = useState<string | null>(null);
  const acceptedAt = useRef<History | null>(null);
  const openChance = (i: number) => {
    const c = picks[i];
    if (!c) return;
    const day = c.take[0].day;
    showOnCalendar({ start: day, end: day, anchor: day });
  };
  const chanceActions: ChanceActions = {
    accept: (c, label) => {
      // one click, one edit: a second click on the same state does nothing
      if (acceptedAt.current === history) return;
      const live = picks.find((x) => x.id === c.id);
      const stillFresh = isFresh(forecast, Date.now()) && !(forecastState.status === "ready" && forecastState.stale) && todayIn("Asia/Manila") === today;
      if (!live || !stillFresh || !st || !plan || !verify(live, st, plan.leave, simulate)) {
        setNotice("That one expired: the forecast or the plan changed under it.");
        setClock((n) => n + 1);
        return;
      }
      acceptedAt.current = history;
      edit({ type: "accept", take: live.take, release: live.release.map((r) => r.day), auto }, label);
      if (live.replan) setBasisFor({ q: planKey, f: freshForecast });
      setFreshDays(new Set(live.take.map((t) => t.day)));
    },
    dismiss: (c) => {
      setDismissed(new Set([...dismissed, c.id]));
      setSelection(null);
    },
  };
  /** What the forecast says about a date, in a few words, for the readout. Only where the forecast reaches. */
  const skyLine = (day: number): string | undefined => {
    if (!activity || !forecast || today === null || day < today) return undefined;
    const v = dayView(destination?.id, activity, day, today, forecast);
    if (!v.weather) return undefined;
    const words = skyWords(v.weather, v.judgement.hazard);
    if (!words) return undefined;
    const known = v.tier !== "seasonal";
    const stale = forecastState.status === "ready" && forecastState.stale;
    return `${words} · ${known ? TIER_WORD[v.tier] : "forecast incomplete"}${stale ? " (an older copy)" : ""}${known ? ` · ${PREFERENCES.find((x) => x.id === activity)!.name}: ${LEVEL_WORD[v.judgement.level].toLowerCase()}` : ""}`;
  };

  // what the calendar says about a date: cheap enough to follow the pointer
  const guards = edits.guards;
  // the year's best deals, measured against the dates fixed by hand only, so the overlay shows the ones the plan took as well as the ones left
  const opps = useMemo(() => (st && today !== null && showOpps ? opportunities(st, pinSet, guards, today, 10) : undefined), [st, today, pinSet, guards, showOpps]);
  const oppCount = opps ? new Set(opps.values()).size : 0;
  const oppTaken = opps ? [...new Set(opps.values())].filter((o) => o.days.every((d) => leaveSet.has(d))).length : 0;
  const basePeek = useCallback(
    (day: number): Peek | undefined => {
      if (!st || today === null) return undefined;
      const ci = chanceAt(day);
      if (ci >= 0) {
        const c = picks[ci];
        return {
          band: { start: c.run.start, end: c.run.end },
          add: c.take.map((t) => t.day),
          release: c.release.map((r) => r.day),
          text: (
            <span className={s.readPreview}>
              {pickNames[ci]}: {c.kind === "rescue" ? `${shortSpan(c.run.start, c.run.end, today)}, ${c.credits === 0 ? "same leave" : plural(Math.abs(c.credits), c.credits > 0 ? "more credit" : "credit back", c.credits > 0 ? "more credits" : "credits back")}` : `${plural(c.take.length, "day")} of leave → ${plural(c.run.length, "day")} off`}
              {c.release.length > 0 && c.kind !== "rescue" ? `, moved from ${c.release.map((r) => shortDay(r.day, today)).join(" and ")}` : ""}
            </span>
          ),
        };
      }
      const l = look(st, leaveSet, guards, day, today);
      const o = opps?.get(day);
      if (l.state === "leave" && o)
        return {
          band: { start: o.run.start, end: o.run.end },
          text: (
            <span className={s.readPreview}>
              one of the year's best deals: {plural(o.cost, "credit")} → {plural(o.run.length, "consecutive day")}. Already in your plan.
            </span>
          ),
        };
      if (l.state === "work" && o && o.cost > 1)
        return {
          band: { start: o.run.start, end: o.run.end },
          text: (
            <span className={s.readPreview}>
              opportunity: {o.cost} credits → +{o.away} days away, {plural(o.run.length, "consecutive day")}. Choose it to see.
            </span>
          ),
        };
      if (l.state === "work") {
        const run = l.run!;
        return {
          band: run.length > 1 ? { start: run.start, end: run.end } : undefined,
          text: (
            <span className={s.readPreview}>
              1 credit → {plural(run.length, "consecutive day")} away{l.away !== run.length ? ` (+${l.away} to the plan)` : ""}
              {l.joins === 2 ? ", bridging two breaks" : ""}. Choose it to take it.
            </span>
          ),
        };
      }
      if (l.state === "leave") {
        const run = l.run!;
        return { band: { start: run.start, end: run.end }, text: `part of ${plural(run.length, "day")} away; giving it back costs ${plural(-l.away, "day")}` };
      }
      if (l.state === "off") {
        const run = l.run!;
        const edge = l.edges.reduce<(typeof l.edges)[number] | undefined>((b, e) => (!b || e.away > b.away ? e : b), undefined);
        return {
          band: run.length >= 3 || leaveSet.has(run.start) ? { start: run.start, end: run.end } : undefined,
          text: edge ? `take ${dayTitle(edge.day, today)} and it becomes ${plural(edge.run.length, "day")} off` : run.length >= 3 ? `${plural(run.length, "day")} off already` : "no leave needed",
        };
      }
      if (l.state === "guarded") return { text: "choose it to allow leave again" };
      if (l.state === "past") return { text: "already behind you" };
      if (l.state === "blocked") return { text: "leave can't be filed" };
      return { text: "outside this plan's dates" };
    },
    [st, today, leaveSet, guards, opps, chanceAt, picks, pickNames],
  );
  const peek = useCallback(
    (day: number): Peek | undefined => {
      const b = basePeek(day);
      const sky = skyLine(day);
      if (!b || !sky) return b;
      return { ...b, text: <>{b.text}<span className={s.dim}> · {sky}</span></> };
    },
    // skyLine reads only what is listed
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [basePeek, activity, forecast, today, destination, forecastState],
  );

  // the kinds a date picked by hand may use, and how many of each
  const taken = useMemo(() => ground?.used ?? new Map<never, number>(), [ground]);
  const free = useMemo(() => (pools ? freeByKind(planned, pools.shared, taken) : {}), [planned, pools, taken]);
  const kinds: KindChoice[] = CATEGORIES.filter((c) => arsenal.leave[c].on && (c !== "birthday" || (free.birthday ?? 0) > 0 || leaveKinds.size > 0)).map((c) => {
    const b = balances[arsenal.leave[c].shared ? "vacation" : c];
    return { category: c, free: free[c] ?? 0, spare: b ? Math.max(0, b.total - b.fixed - b.auto) : 0 };
  });
  const protectiveOn = arsenal.leave.sick.on || arsenal.leave.emergency.on;
  const protect = useMemo(() => new Set<Category>(["sick", "emergency"]), []);
  const can = useCallback(
    (leave: LeaveDay[]) => {
      if (!pools) return false;
      // the same rules a pin is held to: whichever grant of its kind is free on its date
      const want = new Map<number, Category>(leave.map((l) => [l.day, l.category]));
      const left = planned.map((x) => ({ x, n: (x.total ?? x.count) - (taken.get(x) ?? 0) }));
      for (const [day, category] of [...want].sort((a, b) => a[0] - b[0])) {
        const source = pools.shared.includes(category) ? "vacation" : category;
        const grant = left.filter((g) => g.x.category === source && g.n > 0 && g.x.first <= day && day <= g.x.last).sort((a, b) => a.x.last - b.x.last)[0];
        if (!grant) return false;
        grant.n--;
      }
      return true;
    },
    [pools, planned, taken],
  );

  const inspector = (() => {
    if (!selection || !st || today === null || !plan) return null;
    if (selection.start === selection.end) {
      const day = selection.start;
      const l = look(st, leaveSet, guards, day, today);
      const inBreak = allBreaks.find((w) => day >= w.start && day <= w.end);
      const ci = chanceAt(day);
      const hz = hazards.get(day);
      const already = forecastPicks.already && ci < 0 && day >= forecastPicks.already.run.start && day <= forecastPicks.already.run.end ? forecastPicks.already : undefined;
      const occasionNote = (
        <OccasionNote
          occasion={occasionAt.get(day)}
          onSkip={(o) => (o.own ? update({ events: settings.events.filter((e) => `own:${e[0]}` !== o.id) }) : update({ occasionsOff: [...new Set([...settings.occasionsOff, o.id])] }))}
          onAdd={(name) => update({ events: cleanEvents([...settings.events.filter((e) => e[0] !== fromDay(day)), [fromDay(day), name]]) })}
          onTake={(() => {
            const o = occasionAt.get(day);
            if (!o || l.state !== "work") return undefined;
            // the birthday's own credit on a birthday, else the first kind nobody needs to explain
            const pick = (o.glyph === "cake" ? kinds.find((x) => x.category === "birthday" && x.free > 0) : undefined) ?? kinds.find((x) => x.free > 0 && x.category !== "sick" && x.category !== "emergency");
            return pick ? () => actions.assign([{ day, category: pick.category }], `${o.name}: taken`) : undefined;
          })()}
        />
      );
      const lead =
        hz || ci >= 0 || already ? (
          <>
            {occasionNote}
            {hz && <HazardNote what={hz} day={day} today={today} planned={leaveSet.has(day) || !!inBreak} />}
            {ci >= 0 && activity && (
              <ChanceBlock
                chance={picks[ci]}
                name={pickNames[ci]}
                line={chanceLine(picks[ci].replan ? "rescue" : flavorOf(picks[ci]), activity, model.id, picks[ci].id)}
                dismiss={dismissWord(picks[ci].replan ? "rescue" : flavorOf(picks[ci]), picks[ci].id)}
                activity={activity}
                today={today}
                index={ci}
                count={picks.length}
                place={placeName}
                fetched={forecast ? new Date(forecast.at).toTimeString().slice(0, 5) : undefined}
                actions={{ ...chanceActions, next: picks.length > 1 ? () => openChance((ci + 1) % picks.length) : undefined }}
              />
            )}
            {already && activity && !hz && (
              <p className={p.inspNote}>
                <span className={p.opp}>{chanceNames([{ id: already.id, flavor: "already" }], activity)[0]}:</span> the forecast calls this break {LEVEL_WORD[already.level].toLowerCase()} for {PREFERENCES.find((x) => x.id === activity)!.name}. “{chanceLine("already", activity, model.id, already.id)}”
              </p>
            )}
          </>
        ) : (
          occasionNote
        );
      return (
        <DayInspector
          lead={lead}
          key={`${day}|${leaveKinds.get(day) ?? ""}|${pinSet.has(day)}|${guards.has(day)}`}
          look={l}
          info={byDay.get(day)}
          today={today}
          category={leaveKinds.get(day)}
          pinned={pinSet.has(day)}
          inBreak={inBreak}
          breakName={inBreak ? nameOf(inBreak) : undefined}
          breakAuto={inBreak ? (arranged?.auto ?? []).filter((x) => x.day >= inBreak.start && x.day <= inBreak.end) : []}
          opportunity={l.state === "work" ? opps?.get(day) : undefined}
          kinds={kinds}
          restWord={restWord}
          protective={protectiveOn}
          actions={actions}
          excuse={excuses.get(day) ? { name: excuses.get(day)!.ailment.name, note: excuses.get(day)!.ailment.note, cycle: excuses.get(day)!.ailment.cycle } : undefined}
        />
      );
    }
    const r = lookRange(st, leaveSet, selection.start, selection.end, today);
    const split = autoSplit(r.work, planned, taken, protect);
    const ok = (days: number[]) => autoSplit(days, planned, taken, protect).missing.length === 0;
    const alt = split.missing.length > 0 ? fits(r, ok) : {};
    const back = returnDay({ end: r.run.end }, st.days, new Set([...leaveSet, ...r.work]), dayOf(coveredYears()[coveredYears().length - 1], 12, 31));
    return (
      <RangeInspector
        key={`${selection.start}-${selection.end}-${r.work.length}`}
        range={r}
        today={today}
        back={back?.day}
        split={split}
        kinds={kinds}
        plannedLeave={r.planned.filter((d) => !pinSet.has(d)).map((d) => ({ day: d, category: leaveKinds.get(d)! }))}
        pinned={r.planned.filter((d) => pinSet.has(d))}
        can={can}
        shorter={alt.shorter}
        later={alt.later}
        protective={protectiveOn}
        restWord={restWord}
        actions={actions}
      />
    );
  })();

  const leaveIn = (breaks: readonly Window[]) => (plan?.leave ?? []).filter((l) => breaks.some((b) => l.day >= b.start && l.day <= b.end));
  const altLeave = (w: Window) => w.leave.map((day) => ({ day, category: leaveKinds.get(day) ?? ("vacation" as Category) }));

  // what qualifies the numbers sits under them; the rest waits at the bottom
  const caveats = range?.caveats ?? [];
  const pending = range?.notes ?? [];
  const tentativeAny = allBreaks.some((w) => w.tentative);
  const hasTentative = HOLIDAYS.some((h) => h.status === "tentative");
  const info = strategyInfo(effective);
  const kindsSpent = plan ? CATEGORIES.filter((c) => (plan.byCategory[c] ?? 0) > 0).map((c) => [c, plan.byCategory[c]!] as [Category, number]) : [];
  const composition = kindsSpent.length > 1 ? kindsSpent.map(([c, n]) => `${n} ${CATEGORY[c].short}`).join(" + ") : undefined;

  // the month rows: the range, stretched to include any break that runs past it
  const rows = useMemo(() => {
    if (!range) return [];
    let last = range.to;
    for (const w of [...allBreaks, ...(focused ? [focused] : [])]) last = Math.max(last, w.end);
    return monthsBetween(Math.min(range.from, focused?.start ?? range.from), last);
  }, [range, allBreaks, focused]);
  const weeks = useMemo(() => {
    if (!range) return { first: 0, count: 0 };
    const first = range.from - mondayIndex(range.from);
    return { first, count: Math.ceil((range.to - first + 1) / 7) };
  }, [range]);
  const marks = useMemo(() => {
    const set = new Set<Mark>();
    if (!range) return set;
    for (let d = range.from; d <= range.to; d++) {
      const day = byDay.get(d);
      if (day) set.add(markOf(day, leaveKinds));
    }
    return set;
  }, [byDay, leaveKinds, range]);

  const weather: WeatherFacts | null = useMemo(() => {
    if (!focused || !plan || today === null) return null;
    const before = allBreaks.filter((b) => b.end < focused.start).pop();
    return {
      w: focused,
      before: focused.start - (before ? before.end + 1 : (range?.from ?? today)),
      holidays: focused.holidays.map((h) => h.name),
      birthday: focused.leave.some((d) => leaveKinds.get(d) === "birthday"),
      soon: focused.start - today,
      monday: focused.leave.some((d) => weekday(d) === 1),
    };
  }, [focused, plan, today, range, leaveKinds, allBreaks]);
  const birthdayIn = focused?.leave.find((d) => leaveKinds.get(d) === "birthday");

  const destId = destination?.id;
  const focusedWeather = useMemo(() => (activity && focused && today !== null ? breakWeather(destId, activity, focused.start, focused.end, today, forecast) : null), [activity, focused, today, destId, forecast]);
  const real: RealWeather | undefined =
    activity && focusedWeather && weatherOn
      ? { place: placeName, activity, bw: focusedWeather, sky: skyOf(focusedWeather, destId), dest: destId, fetched: forecast?.at, stale: forecastState.status === "ready" && forecastState.stale }
      : undefined;
  const skyMap = useMemo(() => {
    if (!activity || !focused || today === null || !weatherOn) return undefined;
    const map = new Map<number, { glyph: string; level: string; horizon: string; label: string }>();
    for (let d = focused.start - 2; d <= focused.end + 2; d++) {
      const v = dayView(destId, activity, d, today, forecast);
      map.set(d, { glyph: skyGlyph(v), level: v.judgement.level, horizon: v.horizon, label: `${v.horizon === "seasonal" ? "seasonally" : v.horizon === "outlook" ? "outlook" : "forecast"} ${LEVEL_WORD[v.judgement.level].toLowerCase()}` });
    }
    return map;
  }, [activity, focused, today, destId, forecast, weatherOn]);
  const seasons = useMemo(() => {
    if (!activity || !destId) return undefined;
    const levels = seasonalLevels(destId, activity);
    const map = new Map<string, { block: string; level: string; word: string }>();
    for (const row of monthsBetween(range?.from ?? 0, (range?.to ?? 0) + 40)) {
      const level = levels(dayOf(row.year, row.month, 15));
      map.set(`${row.year}-${row.month}`, { block: LEVEL_BLOCK[level], level, word: `${MONTHS[row.month - 1]}: historically ${LEVEL_WORD[level].toLowerCase()} for ${PREFERENCES.find((x) => x.id === activity)!.name}` });
    }
    return map;
  }, [activity, destId, range]);
  /** A break on the seasonal basis: the same for every candidate, near or far. */
  const seasonalOfWindow = useCallback(
    (w: { start: number; end: number }) => {
      if (!weatherInput) return "unknown" as const;
      const levels: Level[] = [];
      for (let d = w.start; d <= w.end; d++) levels.push(weatherInput.levelOf(d));
      return judgeRun(levels).level;
    },
    [weatherInput],
  );
  const focusedSeasonal = focused && weatherInput ? seasonalOfWindow(focused) : null;
  // "find a better window" moves the optimizer's dates only: with dates fixed by hand it steps aside
  const canImprove = !!weatherInput && !!focused && !alternative && focused.leave.length > 0 && pins.size === 0 && focusedSeasonal !== null && RANK[focusedSeasonal] <= RANK.mixed;
  const alternatives = useMemo(
    () => (better === fkey && canImprove && st && plan && focused ? betterWindows(st, plan, k, focused, seasonalOfWindow, (l) => RANK[l]) : null),
    [better, fkey, canImprove, st, plan, k, focused, seasonalOfWindow],
  );
  const trade = useMemo(() => (st && st.weather && effective === "fugitive" ? tradeOffs(st, k) : []), [st, effective, k]);
  const reviewData = useMemo(
    () => (st && plan && ledgerData ? review(st, { ...plan, breaks: allBreaks, days: ledgerData.total }, preset, totalCredits, arranged?.fixed.length ?? 0) : null),
    [st, plan, allBreaks, ledgerData, preset, totalCredits, arranged],
  );

  // Exhibit A of the review: every weekday of the period, at the desk, on leave, or the office closed
  const desk = useMemo(() => {
    if (!range) return undefined;
    const out: DeskDay[] = [];
    for (let day = range.from; day <= range.to; day++) {
      const wd = weekdayOf(day);
      if (wd === 0 || wd === 6) continue;
      out.push({ day, weekday: wd, k: leaveSet.has(day) ? "leave" : byDay.get(day)?.off ? "off" : "work" });
    }
    return out;
  }, [range, byDay, leaveSet]);

  // what else the plan turned up: computed from what is already on the page, nothing new asked
  const kept = useMemo(() => {
    const out: Partial<Record<Category, { count: number; last: number }>> = {};
    if (!range) return out;
    const eff = withPreset(arsenal, preset);
    for (const c of CATEGORIES) {
      const config = eff.leave[c];
      if (!config.on || config.reserved <= 0 || !config.expires) continue;
      const last = Math.min(range.to, toDay(config.expires));
      if (last >= range.from) out[c] = { count: config.reserved, last };
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [arsenalKey, preset, range]);
  const common = useMemo(() => (range ? breaksOf(classify({ workdays: [1, 2, 3, 4, 5], holidays: HOLIDAYS }, range.from - 7, range.to + 7), new Set(), range.from, range.to, true) : []), [range]);
  const tripTo = choice.where !== "none" && choice.where !== "here" && choice.where !== "home" ? destinationOf(choice.where)?.id : undefined;
  const radar = useMemo(() => {
    if (!plan || !range || today === null) return [];
    const working = (day: number) => {
      const x = byDay.get(day);
      return !!x && !x.off;
    };
    return disruptionsFor(DISRUPTIONS.events, { workplace: settings.workplace ?? undefined, destination: tripTo }, allBreaks, working, range.from, range.to, today);
  }, [plan, allBreaks, range, today, byDay, settings.workplace, tripTo]);
  const intel = useMemo(() => {
    if (!st || !plan || !ground || !autoPlan || today === null) return null;
    const gst = ground.st;
    const shown = { ...plan, breaks: allBreaks };
    return rank([
      workplace && nationalPlan ? unclaimed(st, plan, nationalPlan, workplace.name) : null,
      ground.k + otherPlanned > 0 ? oneCredit(gst, autoPlan, ground.k) : null,
      ...rescue(gst, autoPlan, ground.k, ground.pools, kept, today),
      depth >= 1 ? sentence(gst, autoPlan, ground.k) : null,
      collisions(st),
      softReentries(st, shown),
      paydays.length > 0 ? paydayAligned(shown, paydays) : null,
      crowded(shown, common),
      reserves(balances),
      pins.size === 0 ? diminishing(points, k) : null,
      ...radar,
      plan.strategy !== "government" ? government(solve(gst, "government", ground.k), { ...plan, days: ledgerData?.total ?? plan.days }) : null,
      partTimer(plan),
      managementMonth(plan),
      depth >= 1 ? incident(st, plan) : null,
      ground.k > 0 ? sabbatical(solve(gst, "witness", ground.k), shown) : null,
    ]);
  }, [st, plan, ground, autoPlan, today, workplace, nationalPlan, otherPlanned, kept, depth, paydays, common, radar, allBreaks, balances, points, k, pins.size, ledgerData]);
  const metro = workplace?.area === "Metro Manila" || tripTo === "manila";

  const lastCovered = dayOf(coveredYears()[coveredYears().length - 1], 12, 31);
  const backOf = useCallback((w: Window) => (st ? returnDay(w, st.days, leaveSet, lastCovered)?.day : undefined), [st, leaveSet, lastCovered]);
  const backOfFocused = st && focused ? returnDay(focused, st.days, new Set(alternative ? focused.leave : leaveKinds.keys()), lastCovered) : undefined;
  const describe = useCallback(
    (n: number) => {
      if (!st || n < 0 || n > st.top) return undefined;
      const x = solve(st, effective === "government" ? lastPaid : effective, n);
      return { days: x.days, spent: x.credits, breaks: x.breaks.length, longest: x.breaks.reduce((m, b) => Math.max(m, b.length), 0) };
    },
    [st, effective, lastPaid],
  );
  // after a change of strategy: what the new one gains and gives up against the old, same budget, same fixed dates
  const shiftNote = useMemo(() => {
    if (!plan || !previous || previous === effective) return null;
    const before = options.find((o) => o.id === previous);
    if (!before) return null;
    return shiftText(shift(before.plan, arrange(st!, ground!, effective, k, null).plan), strategyInfo(previous).name);
  }, [plan, previous, effective, options, st, ground, k]);

  const holidaysYear = (() => {
    const word = parsed.words.find((w) => /^20\d\d$/.test(w));
    const years = coveredYears();
    if (word) return Number(word);
    if (today === null) return years[0];
    return years.find((y) => y >= yearOf(today)) ?? yearOf(today);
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

  const paySet = useMemo(() => new Set(paydays.map((x) => x.day)), [paydays]);
  const liquid = focused && !alternative ? liquidity(focused.start, paydays) : null;
  const backInfo = st && focused ? reentry(focused, st.days, new Set(alternative ? focused.leave : leaveKinds.keys())) : undefined;
  const backNote = backInfo && backInfo.workdays > 0 && backInfo.workdays <= 3 ? `${plural(backInfo.workdays, "working day")}, then a day off` : undefined;
  const lensRadar = focused && !alternative ? radar.filter((d) => toDay(d.event.start) <= (backInfo?.back ?? focused.end) && toDay(d.event.end) >= focused.start - 1) : [];
  const exceptions = companyOff.days.length + companyWork.days.length + blocked.days.length > 0;
  const prefName = activity ? PREFERENCES.find((x) => x.id === activity)!.name : "no weather";

  // the change an edit made, said once, from real numbers
  const deltas = feedback && ledgerData && plan ? deltaParts(feedback.before, snapshot(), (kind) => CATEGORY[kind as Category]?.short ?? kind) : [];
  const idealGain = useMemo(() => {
    if (!st || !arranged || edits.held === null) return null;
    const ideal = new Set([...arranged.fixed, ...arranged.ideal].map((x) => x.day));
    const same = ideal.size === leaveSet.size && [...ideal].every((d) => leaveSet.has(d));
    if (same) return null;
    return { away: everyBreak(st, ideal).reduce((n, b) => n + b.length, 0) - (ledgerData?.total ?? 0), credits: ideal.size - leaveSet.size };
  }, [st, arranged, edits.held, leaveSet, ledgerData]);

  // the preset, in credits: what the optimizer may place and what stays protected
  const presetSummary = (() => {
    const parts = CATEGORIES.filter((c) => (balances[c]?.cap ?? 0) > 0).map((c) => `${balances[c]!.cap} ${CATEGORY[c].short}`);
    const cap = CATEGORIES.reduce((n, c) => n + (balances[c]?.cap ?? 0), 0);
    const kept2 = (["sick", "emergency"] as Category[]).filter((c) => arsenal.leave[c].on && !arsenal.leave[c].shared && (balances[c]?.total ?? 0) - (balances[c]?.cap ?? 0) > 0);
    const keptText = kept2.map((c) => `${balances[c]!.total - balances[c]!.cap} ${CATEGORY[c].short}`).join(" and ");
    if (!protectiveOn) return "Add sick or emergency leave below to set how much the plan can use.";
    return (
      <>
        The plan may use up to {plural(cap, "credit")}: {parts.join(" + ") || "none"}.{keptText ? ` ${keptText} stay protected.` : ""}
      </>
    );
  })();

  const destinationPanel = (
    <Destination
      value={choice}
      onChange={(w) => {
        update({ weather: w });
        setBetter(null);
      }}
      here={here}
      onAsk={askHere}
      forecast={forecastState}
      hasRecord={!!destination}
    />
  );
  const payPanel = (
    <div className={s.payPanel}>
      <Choices label="Paydays" value={settings.pay} options={PAY_CHOICES} onChange={(pay) => update({ pay })} />
      <p className={s.footnote}>
        {settings.pay === "auto" && !payRule ? (
          <>
            Nothing set in /payday yet, so no paydays here. <Cmd to="/payday">Set your own rule there</Cmd>, or pick a common schedule.
          </>
        ) : basis?.source === "payday" ? (
          "Your /payday rule, with its own weekend and holiday moves. Only ever context: never a reason to spend a credit."
        ) : (
          "Scheduled dates only: what your employer does when one lands on a weekend isn't known here. Only ever context: never a reason to spend a credit."
        )}
      </p>
    </div>
  );
  const setupItems = (r: NonNullable<typeof range>): SetupItem[] => {
    const holidayWords = workplace ? `${workplace.name}'s holidays too` : "Philippine holidays";
    const leaveWords = CATEGORIES.filter((c) => arsenal.leave[c].on && (c === "vacation" || (balances[c]?.total ?? 0) > 0 || c === "birthday"))
      .map((c) => (c === "birthday" ? "birthday" : arsenal.leave[c].shared ? `${CATEGORY[c].short} (shared)` : `${arsenal.leave[c].credits} ${CATEGORY[c].short}`))
      .join(" · ");
    const items: SetupItem[] = [
      {
        id: "goal",
        kicker: "compare plans",
        label: WANTS[effective],
        name: `Compare plans: ${WANTS[effective]}`,
        panel: (
          <>
            <Strategies options={options} value={effective} onChange={changeStrategy} weeks={weeks} />
            <p className={s.footnote}>{info.name} · {info.objective}</p>
          </>
        ),
      },
      {
        id: "range",
        kicker: "date range",
        label: r.label,
        name: `Planning range: ${r.label}`,
        panel: (
          <>
          <p className={s.choices} role="group" aria-label="Which stretch of the calendar">
            {rangeChoices(today!).map((c) => {
              const on = rangeWord === null ? (c.value === "" ? r.label.startsWith("now") || r.label === "the next 12 months" : r.year === Number(c.value)) : rangeWord === c.value;
              return (
                <button key={c.value} type="button" className={s.rangeChoice} aria-pressed={on} onClick={() => {
                  setRangeWord(c.value);
                  setRangeFrom(null);
                  setSelection(null);
                }}>
                  {c.label}
                </button>
              );
            })}
          </p>
          <p className={s.monthsLabel}>or just one month</p>
          <Months
            choices={monthChoices(today!)}
            value={r.month ? `${r.month.year}-${String(r.month.month).padStart(2, "0")}` : null}
            infoOf={monthInfo}
            onPick={(value) => {
              setRangeWord(value);
              setRangeFrom(null);
              setSelection(null);
            }}
          />
          </>
        ),
      },
      {
        id: "calendar",
        kicker: "work week",
        label: (
          <>
            {workweekLabel(settings.workdays)} · {holidayWords}
            {exceptions ? " · your exceptions" : ""}
          </>
        ),
        name: `Work week and holidays: ${workweekLabel(settings.workdays)}, ${holidayWords}`,
        panel: (
          <>
            {localData ? (
              <Workplace
                data={localData}
                value={settings.workplace}
                onChange={(id) => update({ workplace: id, localOff: [] })}
                days={local?.days.filter((d) => d.day >= r.from && d.day <= r.to) ?? []}
                notCounted={local?.notCounted.filter((d) => d.day >= r.from && d.day <= r.to) ?? []}
                excluded={local?.excluded.filter((d) => d.day >= r.from && d.day <= r.to) ?? []}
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
        id: "leave",
        kicker: "leave types",
        label: leaveWords,
        name: `Your leave: ${leaveWords}`,
        panel: (
          <>
            <Presets value={preset} onChange={(x) => update({ preset: x, arsenal: x === "custom" ? withPreset(arsenal, preset) : arsenal })} summary={presetSummary} />
            <Allocation
              value={arsenal}
              onChange={(a) => update({ arsenal: a })}
              preset={preset}
              onCustom={(a) => update({ arsenal: a, preset: "custom" })}
              balances={balances}
              notes={pools?.notes ?? []}
            />
          </>
        ),
      },
    ];
    const weatherLabel = choice.where !== "none" ? `${placeName || "your location"} · ${prefName}` : "Add destination";
    const payLabel = basis ? (basis.source === "payday" ? "from /payday" : PAY_CHOICES.find((c) => c.id === settings.pay)!.label) : "Add schedule";
    items.push(
      { id: "weather", kicker: "weather", label: weatherLabel, name: `Weather: ${weatherLabel}`, panel: destinationPanel },
      { id: "pay", kicker: "paydays", label: payLabel, name: `Paydays: ${payLabel}`, panel: payPanel },
    );
    return items;
  };

  // the suggestion open in the inspector stays drawn on the calendar until it is accepted or let go
  const openPick = selection && selection.start === selection.end ? picks[chanceAt(selection.start)] : undefined;
  const pendingChance = openPick ? { band: { start: openPick.run.start, end: openPick.run.end }, add: openPick.take.map((t) => t.day), release: openPick.release.map((r) => r.day) } : undefined;

  const ready = !!range && !!st && !!plan && !!pools && !localWaiting && !!arranged && !!ledgerData;
  useEffect(() => {
    if (!moveFocus.current || (!guiding && !ready)) return;
    moveFocus.current = false;
    const target = planStart.current;
    if (!target) return;
    target.focus({ preventScroll: true });
    if (target.getBoundingClientRect().top < 0) target.scrollIntoView({ block: "start", behavior: reducedMotion() ? "auto" : "smooth" });
  }, [guiding, ready]);
  const conflicts = ground?.conflicts ?? [];
  const pinnedCount = arranged?.fixed.length ?? 0;
  const toolbar = (
    <div className={p.toolbar}>
      <p className={p.toolHint} aria-live="polite">
        {notice ? (
          <b>{notice}</b>
        ) : rangeFrom !== null ? (
          <>
            <b>Range from {dayTitle(rangeFrom, today!)}.</b> Now choose its last day.
          </>
        ) : feedback ? (
          <>
            <b>{feedback.label}.</b>{" "}
            {deltas.length > 0 ? (
              <span className={p.deltas}>
                {deltas.map((d) => (
                  <span key={d.text} data-sign={d.up ? "up" : "down"}>
                    {d.text}
                  </span>
                ))}
              </span>
            ) : (
              <span className={p.dim}>Same totals.</span>
            )}
            {arranged && arranged.gaveWay.length > 0 && (
              <span className={p.dim}>
                {" "}
                {arranged.gaveWay.length === 1 ? `The optimizer's ${dayTitle(arranged.gaveWay[0], today!)} gave way: its credit went here.` : `${arranged.gaveWay.length} of the optimizer's dates gave way: their credits went here.`}
              </span>
            )}
            {deltas.length > 0 && <span className={p.remark}> {editRemark(feedback.before, snapshot(), feedback.n)}</span>}
          </>
        ) : pinnedCount > 0 ? (
          `${plural(pinnedCount, "date")} fixed by you. The plan works around ${pinnedCount === 1 ? "it" : "them"}.`
        ) : (
          <span className={p.dim}>
            <span className={p.mouseHint}>Tap a date, drag a range.</span>
            <span className={p.touchHint}>Tap a date.</span>
          </span>
        )}
        {hazardBreak && (
          <span className={p.discovery} data-alarm>
            {" "}
            Severe weather in the forecast during one of your breaks.{" "}
            <button type="button" className={p.link} onClick={() => showOnCalendar({ start: hazardDay!, end: hazardDay!, anchor: hazardDay! })}>
              see
            </button>
          </span>
        )}
        {picks.length > 0 && (
          <span className={p.discovery}>
            {" "}
            {freshForecast && !(planBasis && planBasis.key === freshForecast.key && planBasis.at === freshForecast.at) && !played ? <span className={p.dim}>The weather has other plans. </span> : null}
            <button type="button" className={p.discoverButton} onClick={() => openChance(0)}>
              <span aria-hidden="true">* </span>
              {picks.length === 1 ? "1 suspiciously convenient opportunity" : `${picks.length} suspiciously convenient opportunities`}{" "}
              {picks.every((c) => c.take[0].day <= today! + 6) ? "this week" : "within two weeks"}
            </button>
          </span>
        )}
      </p>
      <p className={p.tools} role="group" aria-label="Calendar tools">
        {idealGain && (
          <button
            type="button"
            className={p.primarySmall}
            onClick={() => {
              edit({ type: "optimize" }, "Optimized around your dates");
              // asked for: the plan is made again with the forecast on hand
              setBasisFor({ q: planKey, f: freshForecast });
            }}
          >
            Optimize the rest
            {idealGain.away !== 0 && <span className={p.gain}> {idealGain.away > 0 ? "+" : "−"}{plural(Math.abs(idealGain.away), "day")}</span>}
          </button>
        )}
        {(pins.size > 0 || edits.guards.size > 0 || edits.held !== null) && (
          <button type="button" className={p.tool} onClick={() => edit({ type: "reset" }, "Back to the recommended plan")}>
            reset
          </button>
        )}
        <button
          type="button"
          className={p.toggleTool}
          aria-pressed={showOpps}
          aria-label={`Best deals: dates where a credit buys the most days away${showOpps && opps ? `, ${oppCount} marked, ${oppTaken} already in the plan` : ""}`}
          onClick={() => setShowOpps(!showOpps)}
        >
          <span className={p.oppDot} aria-hidden="true" /> Best deals
          {showOpps && opps && <span className={p.gain}>{oppCount ? `${oppTaken}/${oppCount} taken` : "none found"}</span>}
        </button>
      </p>
      {(history.past.length > 0 || history.future.length > 0) && (
        <div className={p.history} role="group" aria-label="Edit history">
          <span>{plural(ledgerData?.total ?? 0, "day")} away</span>
          <button type="button" className={p.tool} disabled={history.past.length === 0} onClick={() => commit(undo(history), "Undone")} aria-label="Undo">
            ↶ undo
          </button>
          <button type="button" className={p.tool} disabled={history.future.length === 0} onClick={() => commit(redo(history), "Redone")} aria-label="Redo">
            ↷ redo
          </button>
        </div>
      )}
    </div>
  );

  return (
    <div className={s.escape} data-escape ref={planStart} tabIndex={-1}>
      <Top name="Strategic Disappearance Plan">{TAGLINE}</Top>

      {guiding && loaded ? (
        <Journey
          balance={arsenal.leave.vacation.credits}
          reserved={arsenal.leave.vacation.reserved}
          otherLeave={CATEGORIES.some((c) => c !== "vacation" && arsenal.leave[c].on && !arsenal.leave[c].shared && arsenal.leave[c].credits > 0)}
          fixed={stored.fixed.pins.length}
          calendar={`${workweekLabel(settings.workdays)} · PH holidays`}
          onFinish={finishJourney}
          onSkip={() => finishJourney()}
        />
      ) : perspective === "holidays" ? (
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
            if (almanacYear !== null || start.perspective === "holidays") setRangeWord(String(shownYear));
            setPerspective("plan");
          }}
        />
      ) : !ready ? (
        <div className={s.waiting} aria-busy="true">
          <p className={s.kicker}>Reading the calendar…</p>
        </div>
      ) : (
        <>
          <section className={s.result} aria-label={info.name}>
            <div className={s.planLine}>
              <p className={s.kicker}>
                {info.name} <span className={s.dim}>· {range.label}</span>
                {pinnedCount > 0 && <span className={p.dim}> · around {plural(pinnedCount, "date")} you fixed</span>}
              </p>
              <span className={s.planActions}>
                <button
                  type="button"
                  className={s.action}
                  aria-expanded={customizing}
                  title="Dates, work week, leave, weather & paydays"
                  onClick={() => {
                    setPanel(null);
                    setDetails(false);
                    setCustomizing(!customizing);
                  }}
                >
                  {customizing ? "done adjusting" : "adjust plan"}
                </button>
                <button type="button" className={s.action} onClick={() => {
                  setCustomizing(false);
                  setDetails(false);
                  setPanel(null);
                  moveFocus.current = true;
                  setRoute("guide");
                }}>plan again</button>
              </span>
            </div>
            {customizing && <SetupLine items={setupItems(range)} open={panel} onOpen={setPanel} />}
            <Ledger
              data={ledgerData}
              spent={plan.credits}
              available={totalCredits}
              balance={<Days value={arsenal.leave.vacation.credits} onChange={changeBudget} max={60} />}
              restWord={restWord}
              tentative={tentativeAny}
              protectedCredits={range.month ? totalCredits - plan.credits : CATEGORIES.reduce((n, c) => n + (balances[c]?.kept ?? 0), 0)}
              protectedWord={range.month ? "kept for other months" : undefined}
              spend={
                range.month && kFull > 0 ? (
                  <p className={s.spend}>
                    <span className={s.spendLabel}>spend</span>
                    <button type="button" className={s.spendStep} aria-label="One credit fewer" disabled={k <= 0} onClick={() => setSpendFor({ range: range.label, n: k - 1 })}>
                      −
                    </button>
                    <b className={s.spendNum} aria-live="polite">
                      {k}
                    </b>
                    <button type="button" className={s.spendStep} aria-label="One credit more" disabled={k >= kFull} onClick={() => setSpendFor({ range: range.label, n: k + 1 })}>
                      +
                    </button>
                    <span className={s.dim}>
                      of {kFull} in {range.label.split(" ")[0]}.{" "}
                      {k === knee ? "Past this, a credit buys only itself." : k > knee ? `Past ${knee}, each credit buys only itself.` : `${knee} is where credits stop bringing free days.`}
                    </span>
                    {spendChosen !== null && spendChosen !== knee && (
                      <button type="button" className={s.spendReset} onClick={() => setSpendFor(null)}>
                        back to {knee}
                      </button>
                    )}
                  </p>
                ) : undefined
              }
              remark={depth >= 1 ? ledgerLine({ days: ledgerData.total, credits: plan.credits, breaks: allBreaks.length, ratio: ledgerData.perCredit, longest: longestBreak?.length ?? 0 }, model.id) : undefined}
              ribbon={
                allBreaks.length > 0 && (
                  <Ribbon
                    days={st.days}
                    from={range.from}
                    to={range.to}
                    breaks={allBreaks}
                    leave={leaveSet}
                    selected={alternative || !focused ? undefined : focused.start}
                    onSelect={(startDay) => setFocus({ key: fkey, f: { kind: "plan", start: startDay } })}
                    onShow={(day) => showOnCalendar({ start: day, end: day, anchor: day })}
                    expanded={details}
                    onDetails={() => {
                      setDetails(!details);
                      setCustomizing(false);
                      setPanel(null);
                    }}
                    names={nameOf}
                    today={today!}
                  />
                )
              }
              adds={
                <>
                  {(composition || pinnedCount > 0) && (
                    <p className={s.footnote}>
                      {composition ? `Spends ${composition}` : `Spends ${plural(plan.credits, "credit")}`}
                      {pinnedCount > 0 ? `, ${pinnedCount} on dates you fixed` : ""}
                      {ledgerData.single.days > 0 ? `; ${plural(ledgerData.single.days, "day")} of leave stand${ledgerData.single.days === 1 ? "s" : ""} alone` : ""}.
                    </p>
                  )}
                  {pinnedCount === 0 ? (
                    <Ruler
                      points={points}
                      budget={k}
                      onChange={(n) => changeBudget(n + (arsenal.leave.vacation.credits - k))}
                      idle={effective === "government" && k > 0}
                      label={`What ${k === 0 ? "a few" : "more or fewer"} vacation days would get you${otherPlanned > 0 ? `, with your ${plural(otherPlanned, "other leave day")}` : ""}`}
                      maybe={0}
                      describe={describe}
                    />
                  ) : (
                    <p className={s.footnote}>The credit ruler steps aside while you have dates fixed by hand.</p>
                  )}
                </>
              }
            >
              {allBreaks.length === 0 && (
                <p className={s.caveat}>{effective === "government" ? "No long weekends in that range. The calendar has been unkind." : "Nothing fits those credits in that range. One more usually does it."}</p>
              )}
              {effective === "fourday" && allBreaks.length > 0 && (
                <p className={s.dim}>
                  {plural(plan.weeks.total, "short week")}: {plan.weeks.base} already short thanks to holidays, {plan.weeks.total - plan.weeks.base} made with leave.
                </p>
              )}
              {weatherInput && plan.fair !== null && activity && allBreaks.length > 0 && (
                <p className={s.dim}>
                  {plan.fair} of these days look favorable for {PREFERENCES.find((x) => x.id === activity)!.name} in {placeName} ({planBasis ? "two weeks of forecast, then 1991–2020 averages" : "1991–2020 averages"}: a guide, not a promise).
                </p>
              )}
              {tentativeAny && <p className={s.dim}>† Leans on a holiday that isn't proclaimed yet.</p>}
              {!plan.exact && <p className={s.caveat}>With this many credits I plan with a shortcut: the result is valid, just not proven to be the very best.</p>}
              {caveats.map((note) => (
                <p key={note} className={s.caveat}>
                  {note}
                </p>
              ))}
            </Ledger>
          </section>

          {customizing && effective === "fugitive" && trade.length > 1 && activity && (
            <div className={s.trade}>
              <p className={s.dim}>Days away against days in favorable conditions for {PREFERENCES.find((x) => x.id === activity)!.name} in {placeName} ({planBasis ? "the forecast where it reaches, monthly averages beyond" : "monthly averages"}), same leave. None of these is better at both.</p>
              <table className={s.tradeTable}>
                <thead>
                  <tr>
                    <th scope="col">plan</th>
                    <th scope="col">days away</th>
                    <th scope="col">in fair weather</th>
                    <th scope="col">leave</th>
                  </tr>
                </thead>
                <tbody>
                  {trade.map((t) => (
                    <tr key={t.id} data-on={t.id === "weather" || undefined}>
                      <th scope="row">{t.id === "calendar" ? "The Annual Vanishing" : t.id === "weather" ? "Fair Weather Fugitive" : "Half and half"}</th>
                      <td>{t.plan.days}</td>
                      <td>{t.plan.fair}</td>
                      <td>{t.plan.credits}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {shiftNote && (
            <p className={s.shift} aria-live="polite">
              {shiftNote}
            </p>
          )}

          {focused && details && (
            <div className={s.lensWrap}>
              <Lens
                w={focused}
                byDay={byDay}
                today={today!}
                kicker={alternative ? "What if, instead" : nameOf(focused)}
                alternative={alternative}
                restWord={restWord}
                onBack={() => setFocus(null)}
                categoryOf={categoryOf}
                sky={skyMap}
                paydays={paySet}
                backNote={backNote}
                back={backOfFocused}
                discover={
                  found.length > 1 && (
                    <p className={s.discover} role="group" aria-label="Which escape to look at">
                      {found.map((d) => (
                        <button key={d.id} type="button" className={s.discoverWord} aria-pressed={!alternative && focused.start === d.w.start} onClick={() => setFocus({ key: fkey, f: { kind: "plan", start: d.w.start } })}>
                          {DISCOVERY_WORDS[d.id]}
                        </button>
                      ))}
                    </p>
                  )
                }
                annotation={
                  <>
                    {birthdayIn !== undefined && arsenal.birthday && !alternative && <Respawn day={birthdayIn} birthday={arsenal.birthday} model={model.id} />}
                    {depth >= 1 && weather && !alternative && real && <Advisory facts={weather} model={model.id} real={real} />}
                    {liquid && basis && (
                      <p className={s.lensNote}>
                        <span className={s.lensGlyph} aria-hidden="true">
                          ₱
                        </span>{" "}
                        {liquid.gap === 0 ? "Begins on payday" : `Begins ${plural(liquid.gap, "day")} after payday`}, {shortDate(liquid.payday.day)}
                        {basis.source === "preset" ? " (a scheduled date, not a confirmed deposit)" : liquid.payday.reason ? ` (moved from ${shortDate(liquid.payday.nominal)} by your /payday rule)` : " (calculated by your /payday rule, not a confirmed deposit)"}.
                        {depth >= 1 && <span className={s.dim}> {voice(INSIGHT_LINES.payday, model.id, focused.start)}</span>}
                      </p>
                    )}
                    {lensRadar.map((d) => (
                      <p key={d.key} className={s.lensNote} data-serious={d.serious || undefined}>
                        <span className={s.lensGlyph} aria-hidden="true">
                          ≈
                        </span>{" "}
                        {d.text.charAt(0).toUpperCase() + d.text.slice(1)}{" "}
                        <a href={d.url} target="_blank" rel="noreferrer">
                          {d.source}
                        </a>
                      </p>
                    ))}
                  </>
                }
                actions={
                  <>
                    <p className={p.lensTools}>
                      <button type="button" className={p.secondary} onClick={() => showOnCalendar({ start: focused.leave[0] ?? focused.start, end: focused.leave[0] ?? focused.start, anchor: focused.leave[0] ?? focused.start })}>
                        Show on calendar
                      </button>
                      {alternative && focused.leave.length > 0 && (
                        <button type="button" className={p.primarySmall} onClick={() => showOnCalendar({ start: focused.start, end: focused.end, anchor: focused.start })}>
                          Plan these dates
                        </button>
                      )}
                    </p>
                    <Exports
                      one={focused}
                      oneLeave={alternative ? altLeave(focused) : leaveIn([focused])}
                      all={allBreaks}
                      allLeave={plan.leave}
                      selected={selection && selection.end > selection.start ? { start: selection.start, end: selection.end } : undefined}
                      backOf={backOf}
                    />
                    {canImprove && (
                      <p className={s.actions}>
                        <button type="button" className={s.action} aria-expanded={better === fkey} onClick={() => setBetter(better === fkey ? null : fkey)}>
                          find a better window ↗
                        </button>
                      </p>
                    )}
                  </>
                }
                footer={
                  alternatives &&
                  focused &&
                  activity && (
                    <div className={s.better} aria-live="polite">
                      {alternatives.length === 0 ? (
                        <p className={s.dim}>
                          No window with the same leave or less, about as long, in better conditions for {PREFERENCES.find((x) => x.id === activity)!.name}. The atmosphere wins this round.
                        </p>
                      ) : (
                        <>
                          <p className={s.dim}>“{voice(BETTER_LINES, model.id, focused.start)}” Compared for {placeName} on {planBasis ? "the forecast where it reaches and monthly averages beyond" : "monthly averages, the same basis for every date"}:</p>
                          <ol className={s.betterList}>
                            {alternatives.map((a) => (
                              <li key={a.w.start}>
                                <span className={s.betterSpan}>{rangeLabel(a.w.start, a.w.end)}</span>{" "}
                                <span>
                                  {plural(a.w.length, "day")}, {plural(a.w.leave.length, "leave day")}: {LEVEL_WORD[a.level].toLowerCase()}, instead of {LEVEL_WORD[focusedSeasonal ?? "unknown"].toLowerCase()}.
                                </span>{" "}
                                <span className={s.dim}>
                                  Whole plan: {a.days === 0 ? "same days away" : `${Math.abs(a.days)} ${a.days > 0 ? "more" : "fewer"} day${Math.abs(a.days) === 1 ? "" : "s"} away`}, {a.credits === 0 ? "same leave" : `${-a.credits} credit${a.credits === -1 ? "" : "s"} kept`}.
                                </span>{" "}
                                <button
                                  type="button"
                                  className={s.action}
                                  onClick={() => {
                                    edit({ type: "adopt", days: a.plan.leave.map((l) => l.day) }, "Moved to better weather");
                                    setBetter(null);
                                  }}
                                >
                                  use this
                                </button>
                              </li>
                            ))}
                          </ol>
                        </>
                      )}
                    </div>
                  )
                }
              />
            </div>
          )}

          <section className={p.playground} aria-label="The year">
            {toolbar}
            {conflicts.length > 0 && (
              <div className={p.conflicts} role="status">
                <p>
                  {plural(conflicts.length, "date you fixed doesn't", "dates you fixed don't")} fit the plan as it is now:
                </p>
                <ul>
                  {conflicts.map((c) => (
                    <li key={c.day}>
                      <button type="button" className={p.link} onClick={() => showOnCalendar({ start: c.day, end: c.day, anchor: c.day })}>
                        {dayTitle(c.day, today!)}
                      </button>{" "}
                      ({CATEGORY[c.category].short}):{" "}
                      {c.why === "off" ? "it's a day off now, so it needs no leave" : c.why === "outside" ? "outside this plan's dates" : c.why === "blocked" ? "your employer's exceptions block leave on it" : c.why === "window" ? `${CATEGORY[c.category].name.toLowerCase()} can't be used on it` : `not enough ${CATEGORY[c.category].name.toLowerCase()} for it`}
                      .
                    </li>
                  ))}
                </ul>
                <p>
                  <button type="button" className={p.secondary} onClick={() => edit({ type: "remove", days: conflicts.map((c) => c.day), auto }, "Conflicts cleared")}>
                    Unfix {conflicts.length === 1 ? "it" : "them"}
                  </button>
                </p>
              </div>
            )}
            <Year
              key={`${range.from}-${range.to}`}
              stretch={workplace && localInRange > 0 ? `${plural(localInRange, `${workplace.name} local day`)} off` : undefined}
              byDay={byDay}
              rows={rows}
              chosen={allBreaks}
              leaveKinds={leaveKinds}
              windowDays={birthdayDays.size > 0 && birthdayDays.size <= 31 ? birthdayDays : undefined}
              seasons={seasons}
              focused={focused}
              peek={peek}
              opportunities={opps}
              pins={pinSet}
              guards={guards}
              today={today!}
              from={range.from}
              to={range.to}
              selection={selection}
              onSelect={onSelect}
              restWord={restWord}
              workdays={settings.workdays}
              names
              inspector={inspector}
              signals={signals}
              occasions={occasionAt}
              pending={pendingChance}
              fresh={freshDays}
              legend={
                <Legend
                  marks={marks}
                  heavy={!!opps && opps.size > 0}
                  restWord={restWord}
                  kinds={kindsSpent.map(([c]) => c)}
                  window={birthdayDays.size > 0 && birthdayDays.size <= 31}
                  pinned={pinSet.size > 0}
                  guarded={guards.size > 0}
                  chance={picks.length > 0}
                  hazard={hazards.size > 0}
                  rain={[...skies.values()].some((x) => x === "rain")}
                  occasions={occasions.length > 0}
                />
              }
            />
          </section>

          {intel && (
            <Insights
                from={range.from}
                to={range.to}
                lead={intel.lead.slice(0, 1)}
                more={depth >= 1 ? [...intel.lead.slice(1), ...intel.more] : intel.lead.slice(1)}
                restWord={restWord}
                model={model.id}
                seed={block.seed}
                actions={{
                  onBreak: (startDay) => {
                    setFocus({ key: fkey, f: { kind: "plan", start: startDay } });
                    showOnCalendar({ start: startDay, end: startDay, anchor: startDay });
                  },
                  onWindow: (w) => showOnCalendar({ start: w.start, end: w.end, anchor: w.start }),
                  onDays: (from, to) => showOnCalendar({ start: from, end: to, anchor: from }),
                  onUse: (next) => edit({ type: "adopt", days: next.leave.map((l) => l.day) }, "Suggestion adopted"),
                }}
              />
          )}

          {episodes.length > 0 && today !== null && (
            <details className={s.fold}>
              <summary>Your medical history <span className={s.dim}>(fabricated)</span></summary>
              <MedicalHistory
                episodes={episodes}
                from={range.from}
                to={range.to}
                today={today}
                cycle={settings.cycle}
                starts={cycleDays?.starts ?? []}
                onCycle={(cycle) => update({ cycle })}
              />
            </details>
          )}

          {depth >= 1 && reviewData && allBreaks.length > 0 && (
            <details className={s.fold}>
              <summary>Your Annual Performance Review</summary>
              <Review data={reviewData} model={model.id} depth={depth} period={rangeLabel(range.from, range.to)} desk={desk} />
            </details>
          )}

          <div className={s.notes}>
            {pending.map((note) => (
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
                  workplace && local && localInRange > 0
                    ? `${workplace.name}: ${plural(localInRange, "local day")} off in this stretch, from ${[...new Set(local.days.map((d) => d.entry.authority))].slice(0, 4).join(", ") || "no statute or proclamation yet"}. Checked ${localData ? shortDate(toDay(localData.version), true) : ""}. Only what a statute or proclamation declares for ${workplace.name}; festivals and anniversaries without one aren't days off.`
                    : undefined
                }
              />
            )}
            <p className={s.footnote}>
              <button
                type="button"
                className={s.action}
                onClick={() => {
                  setAlmanacYear(range.year ?? null);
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

      {!guiding && (
        <Next>
          <Cmd chip to="/payday">and payday?</Cmd>
          <Cmd chip to="/focus">until then, focus</Cmd>
        </Next>
      )}
    </div>
  );
}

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
        </div>
        {known && today !== null && (
          <Year
            byDay={byDay}
            rows={monthsBetween(from, to)}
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
        )}
        <Almanac year={year} today={today} depth={depth} local={local} />
      </section>
    </>
  );
}
