import { useCallback, useMemo, useRef, useState, type CSSProperties } from "react";
import { useBlock } from "@/terminal/context";
import { Cmd, Next } from "@/terminal/present";
import { pick as pickOne } from "@/terminal/lib/seed";
import { modeOf, type SkillViewProps } from "../catalog";
import { download, reducedMotion, useMounted } from "../hooks";
import { coveredYears, HOLIDAYS, holidaysIn } from "../holidays/data";
import { flagNumber, parseArgs } from "../lib/args";
import { dateOf, dayOf, fromDay, toDay, MONTHS, monthOf, parseDateList, parseWeekdays, shortDate, todayIn, weekday, yearOf } from "../lib/days";
import { isRecord, useStored } from "../lib/storage";
import { localFor, workplaceFrom } from "../holidays/local";
import { rememberedPlace, useLocal } from "../holidays/useLocal";
import { cleanRule } from "../payday/cycle";
import type { Rule as PayRule } from "../payday/schedule";
import { Top } from "../ui";
import { Almanac, type AlmanacLocal } from "./Almanac";
import { Arsenal } from "./Arsenal";
import { monthsBetween, nextHoliday } from "./calendar";
import { Advisory, Respawn, Review, type RealWeather } from "./Editorial";
import { Destination } from "./Destination";
import { cleanWeather, NO_WEATHER, type WeatherChoice } from "./weather/choice";
import { destinationOf } from "./weather/climate";
import { rounded, FORECAST_DAYS } from "./weather/forecast";
import { breakWeather, dayView, LEVEL_BLOCK, seasonalLevels, skyGlyph, skyOf } from "./weather/model";
import { judgeRun, LEVEL_WORD, PREFERENCES, RANK, type Activity, type Level } from "./weather/suitability";
import { useForecast, useHere } from "./weather/useWeather";
import { datesText, icsFor, icsName, leaveText, summaryText, TITLE_STYLES, type TitleStyle } from "./export";
import { BETTER_LINES, breakNames, COMMENTARY, INSIGHT_LINES, STRATEGY_LINES, TAGLINE, voice, type WeatherFacts } from "./flavor";
import { Hero } from "./Hero";
import { CATEGORIES, CATEGORY, cleanArsenal, conditionalPools, defaultArsenal, isConditional, MODES, plannedPools, poolsFor, type Arsenal as ArsenalValue, type Category, type Mode } from "./leave";
import { CopyAction, Lens } from "./Lens";
import { markOf, mondayIndex, type Mark } from "./marks";
import { ModeLine } from "./ModeLine";
import { betterWindows, curve, explore, extend, leftoverPools, opportunity, parseStrategy, planOf, scenario, setup, solve, STRATEGIES, strategyInfo, tradeOffs, type Plan, type StrategyId, type WeatherInput } from "./optimize";
import { classify, returnDay, type CalendarRules, type Window } from "./plan";
import { rangeChoices, rangeFor } from "./range";
import { review } from "./review";
import { Ruler } from "./Ruler";
import { Scenario } from "./Scenario";
import { Settings as CalendarPanel, type CalendarSettings } from "./Settings";
import { Choices, SetupLine, type SetupItem } from "./Setup";
import { Workplace } from "./Workplace";
import { Insights } from "./Insights";
import { Sources } from "./Sources";
import { collisions, crowded, oneCredit, paydayAligned, rank, reentry, rescue, sentence, softReentries, unclaimed } from "./intel";
import { DISRUPTIONS, disruptionsFor, linksFor } from "./disruptions";
import { liquidity, PAY_CHOICES, payBasis, paydaysIn, type PayChoice } from "./payday";
import { breaksOf } from "./plan";
import { Shapes } from "./Shapes";
import { Taffy } from "./Taffy";
import { workweekLabel } from "./words";
import { Legend, Year } from "./Year";
import s from "./escape.module.css";

/**
 * The Strategic Disappearance Plan. One calendar, seen three ways: what your
 * leave buys (the plan), what costs nothing (free days only, which is what
 * /longweekends opens), and the holidays themselves (/holidays). The
 * arithmetic is in optimize.ts; this file only decides what to show.
 */

interface Stored extends CalendarSettings {
  arsenal: ArsenalValue;
  mode: Mode;
  /** Where to and what for: never coordinates, only the choice. */
  weather: WeatherChoice;
  /** Where you work, for its local days off (holidays/local.json): an id, never a position. */
  workplace: string | null;
  /** Local entries the employer doesn't observe. */
  localOff: string[];
  /** Whose paydays: /payday's own rule ("auto"), a common schedule, or none. */
  pay: PayChoice;
}

const DEFAULTS: Stored = { arsenal: defaultArsenal(5), mode: "model", weather: NO_WEATHER, workplace: null, localOff: [], pay: "auto", workdays: [1, 2, 3, 4, 5], blocked: "", companyOff: "", companyWork: "", tentative: false };

/** Whatever is stored, as valid settings: older visits stored only `budget` and the calendar. */
function clean(raw: unknown): Stored | undefined {
  if (!isRecord(raw)) return undefined;
  const text = (value: unknown) => (typeof value === "string" ? value.slice(0, 2000) : "");
  const workdays = Array.isArray(raw.workdays) ? raw.workdays.filter((d): d is number => Number.isInteger(d) && d >= 0 && d <= 6) : DEFAULTS.workdays;
  return {
    arsenal: cleanArsenal(raw.arsenal, raw.budget),
    mode: MODES.some((m) => m.id === raw.mode) ? (raw.mode as Mode) : "model",
    workdays: workdays.length > 0 ? [...new Set(workdays)].sort() : DEFAULTS.workdays,
    blocked: text(raw.blocked),
    companyOff: text(raw.companyOff),
    companyWork: text(raw.companyWork),
    tentative: raw.tentative === true,
    weather: cleanWeather(raw.weather),
    workplace: typeof raw.workplace === "string" && /^[a-z0-9-]{2,40}$/.test(raw.workplace) ? raw.workplace : null,
    localOff: Array.isArray(raw.localOff) ? raw.localOff.filter((x): x is string => typeof x === "string" && x.length < 80).slice(0, 50) : [],
    pay: PAY_CHOICES.some((c) => c.id === raw.pay) ? (raw.pay as PayChoice) : "auto",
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

/** "24–27 Dec", "30 Dec – 3 Jan" */
function shortSpan(start: number, end: number): string {
  if (monthOf(start) === monthOf(end)) return `${dateOf(start)}–${dateOf(end)} ${MONTHS[monthOf(end) - 1]}`;
  return `${dateOf(start)} ${MONTHS[monthOf(start) - 1]} – ${dateOf(end)} ${MONTHS[monthOf(end) - 1]}`;
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

type Focus = { kind: "plan"; start: number } | { kind: "alt"; w: Window };

export default function EscapeView({ args }: SkillViewProps) {
  const { block, depth, model } = useBlock();
  const mounted = useMounted();
  const start = useMemo(() => opening(args), [args]);
  const parsed = useMemo(() => parseArgs(start.rest), [start.rest]);
  const [perspective, setPerspective] = useState<Perspective>(start.perspective);
  const [stored, setStored] = useStored<Stored>("act.escape", DEFAULTS, clean);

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
    arsenal: vacationArg ? { ...stored.arsenal, leave: { ...stored.arsenal.leave, vacation: { ...stored.arsenal.leave.vacation, credits: budgetArg + stored.arsenal.leave.vacation.reserved } } } : stored.arsenal,
    workdays: workweekArg && !touched.current.has("workdays") ? workweekArg : stored.workdays,
  };
  const update = (patch: Partial<Stored>) => {
    for (const key of Object.keys(patch)) touched.current.add(key);
    if (patch.arsenal) touched.current.add("budget");
    setStored((current) => ({ ...current, ...patch }));
  };
  const arsenal = settings.arsenal;
  const mode = settings.mode;

  const [rangeWord, setRangeWord] = useState<string | null>(null);
  /** Which word of the settings line is open. */
  const [panel, setPanel] = useState<string | null>(null);
  const [focus, setFocus] = useState<{ key: string; f: Focus } | null>(null);
  const [titles, setTitles] = useState<TitleStyle>("kind");
  const [picks, setPicks] = useState<Map<number, Category>>(new Map());
  const [picking, setPicking] = useState(false);
  const [pickKind, setPickKind] = useState<Category>("sick");
  const [replan, setReplan] = useState<string | null>(null);
  const [here, askHere] = useHere();
  const [better, setBetter] = useState<string | null>(null);
  /** A break the visitor moved by hand: kept until they undo it or the plan itself changes. */
  const [swap, setSwap] = useState<{ key: string; days: number[]; start: number } | null>(null);
  const lensRef = useRef<HTMLDivElement>(null);

  // a Philippine calendar: today is Manila's today, wherever the visitor's clock is
  const today = mounted ? todayIn("Asia/Manila") : null;
  const range = useMemo(() => {
    if (today === null) return null;
    return rangeWord === null ? rangeFor(parsed.words, parsed.flags, today) : rangeFor(rangeWord ? [rangeWord] : [], {}, today);
  }, [today, parsed, rangeWord]);

  // the workplace's local days: loaded only once one is named (or the chooser opens)
  const localState = useLocal(!!settings.workplace || panel === "calendar");
  const localData = localState.status === "ready" ? localState.data : null;
  const workplace = localData?.places.find((p) => p.id === settings.workplace) ?? null;
  const localWaiting = !!settings.workplace && (localState.status === "idle" || localState.status === "loading");
  const localKey = `${settings.workplace}|${settings.localOff.join()}|${localData ? "y" : "n"}`;
  const local = useMemo(
    () => (localData && settings.workplace && range ? localFor(localData, settings.workplace, range.from - 60, range.to + 60, new Set(settings.localOff)) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [localKey, range],
  );
  const [suggested] = useState(() => (typeof window === "undefined" ? null : rememberedPlace()));

  const blocked = parseDateList(`${settings.blocked} ${typeof parsed.flags.exclude === "string" ? parsed.flags.exclude : ""}`);
  const companyOff = parseDateList(settings.companyOff);
  const companyWork = parseDateList(settings.companyWork);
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
  const rules: CalendarRules = useMemo(() => (local && local.holidays.length > 0 ? { ...nationalRules, holidays: [...HOLIDAYS, ...local.holidays] } : nationalRules), [nationalRules, local]);

  // the arsenal as pools of credits with the days they may be used on
  const arsenalKey = JSON.stringify(arsenal);
  const poolsWith = useCallback(
    (r: CalendarRules) => {
      if (!range) return null;
      const base = classify(r, range.from - 1, range.to + 30);
      const working = (day: number) => {
        const info = base[day - base[0].day];
        return info ? !info.off : weekday(day) !== 0 && weekday(day) !== 6;
      };
      return poolsFor(arsenal, range.from, range.to, working);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [range, arsenalKey],
  );
  const pools = useMemo(() => poolsWith(rules), [poolsWith, rules]);
  const planned = useMemo(() => (pools ? plannedPools(pools.pools, mode) : []), [pools, mode]);
  const k = planned.find((p) => p.primary)?.count ?? 0;
  const otherPlanned = planned.filter((p) => !p.primary).reduce((sum, p) => sum + p.count, 0);
  const top = rulerTop(k);
  // the primary pool's count is the ruler's business, so it isn't part of what the setup depends on
  const shapeKey = JSON.stringify(planned.map((p) => (p.primary ? { ...p, count: 0 } : p)));
  // where to, and what for: only ever a tie-breaker (or the Fugitive's objective), on the seasonal record
  const choice = settings.weather;
  const located = (choice.where === "here" || choice.where === "home") && here.status === "found" ? here : null;
  const destination = destinationOf(choice.where) ?? located?.near;
  const activity: Activity | null = choice.where !== "none" && choice.activity !== "none" ? choice.activity : null;
  const weatherOn = !!activity && (!!destination || !!located);
  const weatherInput: WeatherInput | undefined = useMemo(
    () => (activity && destination ? { id: `${destination.id}:${activity}`, levelOf: seasonalLevels(destination.id, activity) } : undefined),
    [activity, destination],
  );
  const placeName = destination && choice.where !== "here" && choice.where !== "home" ? destination.name : (located?.place ?? destination?.name ?? "");
  const st = useMemo(() => (range && pools ? setup(rules, range.from, range.to, planned, top, weatherInput) : null), [range, rules, shapeKey, top, weatherInput]); // eslint-disable-line react-hooks/exhaustive-deps

  const plannable = k + otherPlanned;
  const effective: StrategyId = plannable === 0 ? "government" : strategy === "fugitive" && !weatherInput ? "annual" : strategy;
  const options = useMemo(() => (st ? STRATEGIES.filter((info) => !info.weather || !!st.weather).map((info) => ({ ...info, plan: solve(st, info.id, k) })) : []), [st, k]);
  const basePlan: Plan | undefined = options.find((o) => o.id === effective)?.plan;
  const baseKey = `${k}|${effective}|${mode}|${range?.from}|${range?.to}|${rulesKey}|${shapeKey}|${weatherInput?.id ?? ""}`;
  // a hand-moved break, revalidated as a whole plan on every render; dropped if it no longer fits
  const swapped = useMemo(() => (st && swap && swap.key === baseKey ? planOf(st, effective, k, swap.days) : null), [st, swap, baseKey, effective, k]);
  const plan: Plan | undefined = swapped ?? basePlan;
  const points = useMemo(() => (st ? curve(st, effective === "government" ? lastPaid : effective) : []), [st, effective, lastPaid]);
  const value = useMemo(() => (st ? opportunity(st, k) : new Map<number, number>()), [st, k]);
  const byDay = useMemo(() => new Map((st?.days ?? []).map((d) => [d.day, d])), [st]);
  const exploreAt = useCallback((day: number) => (st ? explore(st, k, day) : undefined), [st, k]);

  // the same plan on national holidays only: what the workplace's local days are really worth
  const localInRange = range && local ? local.days.filter((d) => d.day >= range.from && d.day <= range.to).length : 0;
  const baseline = useMemo(() => {
    if (!range || localInRange === 0 || rules === nationalRules) return null;
    const p = poolsWith(nationalRules);
    if (!p) return null;
    const plannedN = plannedPools(p.pools, mode);
    return solve(setup(nationalRules, range.from, range.to, plannedN, top, weatherInput), effective, plannedN.find((x) => x.primary)?.count ?? 0);
  }, [range, localInRange, rules, nationalRules, poolsWith, mode, top, weatherInput, effective]);

  // paydays: /payday's own rule when there is one, or a common schedule, or none
  const [payRule] = useStored<PayRule | null>("act.payday", null, cleanRule);
  const basis = payBasis(settings.pay, payRule);
  const basisKey = basis ? JSON.stringify(basis.rule) : "";
  const paydays = useMemo(() => (basis && range ? paydaysIn(basis.rule, range.from - 5, range.to + 40) : []), [basisKey, range]); // eslint-disable-line react-hooks/exhaustive-deps

  // conditional leave: only ever a what-if, only for HR's Final Boss
  const conditionalKinds = useMemo(() => (arsenal ? (["sick", "emergency"] as Category[]).concat(["wellness", "compensatory", "other"] as Category[]).filter((c) => arsenal.leave[c].on && isConditional(c, arsenal.leave[c])) : []), [arsenal]);
  const condPools = useMemo(() => {
    if (!st || !plan || !pools || mode !== "boss") return [];
    return [...conditionalPools(pools.pools, mode), ...(pools.shared.length > 0 ? leftoverPools(st, plan, pools.shared[0], k) : [])];
  }, [st, plan, pools, mode, k]);
  const extension = useMemo(() => (st && plan && mode === "boss" ? extend(st, plan, condPools) : null), [st, plan, condPools, mode]);
  const balance = useMemo(() => {
    const out: Partial<Record<Category, number>> = {};
    for (const c of conditionalKinds) out[c] = arsenal.leave[c].shared ? 0 : Math.max(0, arsenal.leave[c].credits - arsenal.leave[c].reserved);
    if (plan) out.vacation = Math.max(0, k - (plan.byCategory.vacation ?? 0));
    for (const c of pools?.shared ?? []) out[c] = out.vacation;
    return out;
  }, [conditionalKinds, arsenal, plan, k, pools]);
  const kind = conditionalKinds.includes(pickKind) ? pickKind : (conditionalKinds[0] ?? "sick");
  const what = useMemo(() => (st && plan && mode === "boss" && picks.size > 0 ? scenario(st, plan, [...picks].map(([day, category]) => ({ day, category })), balance, pools?.shared ?? []) : null), [st, plan, mode, picks, balance, pools]);
  const replanKey = what ? what.counted.map((p) => p.day).join() : "";
  const replanned = useMemo(() => {
    if (!what || replan !== replanKey || !range || !pools) return null;
    const overrides = { ...rules.overrides };
    for (const p of what.counted) overrides[fromDay(p.day)] = "off";
    const again = setup({ ...rules, overrides }, range.from, range.to, planned, top);
    return solve(again, effective, k);
  }, [what, replan, replanKey, range, pools, rules, planned, top, effective, k]);

  const maybe = useMemo(() => {
    const map = new Map<number, Category>();
    if (mode !== "boss") return map;
    for (const l of extension?.leave ?? []) map.set(l.day, l.category);
    for (const p of what?.counted ?? []) map.set(p.day, p.category);
    return map;
  }, [extension, what, mode]);

  const leaveKinds = useMemo(() => new Map((plan?.leave ?? []).map((l) => [l.day, l.category])), [plan]);
  const categoryOf = useCallback((day: number) => leaveKinds.get(day), [leaveKinds]);
  const birthdayDays = useMemo(() => {
    const set = new Set<number>();
    for (const p of planned) if (p.category === "birthday") for (let d = p.first; d <= p.last; d++) set.add(d);
    return set;
  }, [planned]);

  const key = `${baseKey}|${swapped ? swap!.days.join() : ""}`;
  const f = focus && focus.key === key ? focus.f : null;
  const longestBreak = plan?.breaks.reduce<Window | undefined>((best, b) => (!best || b.length > best.length ? b : best), undefined);
  const paidFirst = plan?.breaks.filter((b) => b.leave.length > 0) ?? [];
  const pick = paidFirst.length > 0 ? paidFirst.reduce((best, b) => (b.length > best.length ? b : best)) : longestBreak;
  const focused: Window | undefined = f?.kind === "alt" ? f.w : (plan?.breaks.find((w) => w.start === (f?.kind === "plan" ? f.start : -1)) ?? pick);
  const alternative = f?.kind === "alt";
  const restWord = workweekLabel(settings.workdays) === "Mon–Fri" ? "weekend" : "rest day";

  const names = useMemo(
    () =>
      breakNames(
        (plan?.breaks ?? []).map((w) => ({
          w,
          holidays: w.holidays.map((h) => h.name),
          birthday: w.leave.some((d) => leaveKinds.get(d) === "birthday"),
          longest: w === longestBreak,
        })),
      ),
    [plan, leaveKinds, longestBreak],
  );
  const nameOf = (w: Window) => names[plan?.breaks.indexOf(w) ?? -1] ?? "What if, instead";

  const setVacation = (n: number) => {
    const v = arsenal.leave.vacation;
    update({ arsenal: { ...arsenal, leave: { ...arsenal.leave, vacation: { ...v, credits: Math.min(60, n + v.reserved) } } } });
  };
  const changeBudget = (b: number) => {
    setVacation(b);
    if (strategy === "government") setStrategy(lastPaid);
  };
  const changeStrategy = (id: StrategyId) => {
    setStrategy(id);
    if (id !== "government") setLastPaid(id);
    if (id !== "government" && plannable === 0) setVacation(1);
  };
  const showLens = () => {
    const el = lensRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.top < 0 || rect.top > window.innerHeight * 0.6) el.scrollIntoView({ block: "start", behavior: reducedMotion() ? "auto" : "smooth" });
  };
  const onPick = (day: number) => {
    if (!plan) return;
    if (picking && mode === "boss") {
      if (today !== null && day < today) return;
      setPicks((current) => {
        const next = new Map(current);
        if (next.has(day)) next.delete(day);
        else next.set(day, kind);
        return next;
      });
      setReplan(null);
      return;
    }
    const inside = plan.breaks.find((w) => day >= w.start && day <= w.end);
    if (inside) setFocus({ key, f: { kind: "plan", start: inside.start } });
    else {
      const alt = exploreAt(day);
      if (!alt) return;
      setFocus({ key, f: { kind: "alt", w: alt } });
    }
    showLens();
  };
  const leaveIn = (breaks: readonly Window[]) => (plan?.leave ?? []).filter((l) => breaks.some((b) => l.day >= b.start && l.day <= b.end));
  const altLeave = (w: Window) => w.leave.map((day) => ({ day, category: leaveKinds.get(day) ?? ("vacation" as Category) }));
  const save = (kindOf: "leave" | "breaks", breaks: readonly Window[], leave = leaveIn(breaks)) => download(icsName(kindOf, breaks), icsFor(kindOf, breaks, leave, titles, Date.now()), "text/calendar;charset=utf-8");

  // what qualifies the numbers sits under them; the rest waits at the bottom
  const caveats = range?.caveats ?? [];
  const pending = range?.notes ?? [];
  const tentativeAny = !!plan?.breaks.some((w) => w.tentative);
  const hasTentative = HOLIDAYS.some((h) => h.status === "tentative");
  const info = strategyInfo(effective);
  const paid = plan?.paid ?? { days: 0, breaks: 0 };
  const ratio = plan?.ratio ? plan.ratio.num / plan.ratio.den : null;
  const kindsSpent = plan ? CATEGORIES.filter((c) => (plan.byCategory[c] ?? 0) > 0).map((c) => [c, plan.byCategory[c]!] as [Category, number]) : [];
  const composition = kindsSpent.length > 1 ? kindsSpent.map(([c, n]) => `${n} ${CATEGORY[c].short}`).join(" + ") : undefined;
  const sameAsModel = mode !== "model" && otherPlanned === 0 && conditionalKinds.length === 0;

  // the month rows: the range, stretched to include any break that runs past it
  const rows = useMemo(() => {
    if (!range) return [];
    let last = range.to;
    for (const w of [...(plan?.breaks ?? []), ...(focused ? [focused] : [])]) last = Math.max(last, w.end);
    return monthsBetween(Math.min(range.from, focused?.start ?? range.from), last);
  }, [range, plan, focused]);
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
    const previous = plan.breaks.filter((b) => b.end < focused.start).pop();
    return {
      w: focused,
      before: focused.start - (previous ? previous.end + 1 : (range?.from ?? today)),
      holidays: focused.holidays.map((h) => h.name),
      birthday: focused.leave.some((d) => leaveKinds.get(d) === "birthday"),
      soon: focused.start - today,
      monday: focused.leave.some((d) => weekday(d) === 1),
    };
  }, [focused, plan, today, range, leaveKinds]);
  const birthdayIn = focused?.leave.find((d) => leaveKinds.get(d) === "birthday");

  // the forecast, only when a break is close enough for it to reach
  const point = destination && choice.where !== "here" && choice.where !== "home" ? rounded(destination, 2) : (located?.point ?? null);
  const forecastNeeded = weatherOn && today !== null && !!plan && [...plan.breaks, ...(focused ? [focused] : [])].some((b) => b.start < today + FORECAST_DAYS);
  const forecastState = useForecast(point, forecastNeeded);
  const forecast = forecastState.status === "ready" ? forecastState.forecast : null;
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
      map.set(`${row.year}-${row.month}`, { block: LEVEL_BLOCK[level], level, word: `${MONTHS[row.month - 1]}: historically ${LEVEL_WORD[level].toLowerCase()} for ${PREFERENCES.find((p) => p.id === activity)!.name}` });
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
  const canImprove = !!weatherInput && !!focused && !alternative && focused.leave.length > 0 && focusedSeasonal !== null && RANK[focusedSeasonal] <= RANK.mixed;
  const alternatives = useMemo(
    () => (better === key && canImprove && st && plan && focused ? betterWindows(st, plan, k, focused, seasonalOfWindow, (l) => RANK[l]) : null),
    [better, key, canImprove, st, plan, k, focused, seasonalOfWindow],
  );
  const trade = useMemo(() => (st && st.weather && effective === "fugitive" ? tradeOffs(st, k) : []), [st, effective, k]);
  const reviewData = useMemo(
    () => (st && plan ? review(st, plan, mode, plannable, conditionalKinds.reduce((sum, c) => sum + (balance[c] ?? 0), 0)) : null),
    [st, plan, mode, plannable, conditionalKinds, balance],
  );

  // what else the plan turned up: computed from what is already on the page, nothing new asked
  const kept = useMemo(() => {
    const out: Partial<Record<Category, { count: number; last: number }>> = {};
    if (!range) return out;
    for (const c of CATEGORIES) {
      const config = arsenal.leave[c];
      if (!config.on || config.reserved <= 0 || !config.expires) continue;
      const last = Math.min(range.to, toDay(config.expires));
      if (last >= range.from) out[c] = { count: config.reserved, last };
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [arsenalKey, range]);
  const common = useMemo(() => (range ? breaksOf(classify({ workdays: [1, 2, 3, 4, 5], holidays: HOLIDAYS }, range.from - 7, range.to + 7), new Set(), range.from, range.to, true) : []), [range]);
  const tripTo = choice.where !== "none" && choice.where !== "here" && choice.where !== "home" ? destinationOf(choice.where)?.id : undefined;
  const radar = useMemo(() => {
    if (!plan || !range || today === null) return [];
    const working = (day: number) => {
      const info = byDay.get(day);
      return !!info && !info.off;
    };
    return disruptionsFor(DISRUPTIONS.events, { workplace: settings.workplace ?? undefined, destination: tripTo }, plan.breaks, working, range.from, range.to, today);
  }, [plan, range, today, byDay, settings.workplace, tripTo]);
  const intel = useMemo(() => {
    if (!st || !plan || today === null) return null;
    return rank([
      workplace && baseline ? unclaimed(st, plan, baseline, workplace.name) : null,
      k + otherPlanned > 0 ? oneCredit(st, plan, k) : null,
      ...rescue(st, plan, k, planned, kept, today),
      depth >= 1 ? sentence(st, plan, k) : null,
      collisions(st),
      softReentries(st, plan),
      paydays.length > 0 ? paydayAligned(plan, paydays) : null,
      crowded(plan, common),
      ...radar,
    ]);
  }, [st, plan, today, workplace, baseline, k, otherPlanned, planned, kept, depth, paydays, common, radar]);
  const metro = workplace?.area === "Metro Manila" || tripTo === "manila";

  const holidaysYear = (() => {
    const word = parsed.words.find((w) => /^20\d\d$/.test(w));
    const years = coveredYears();
    if (word) return Number(word);
    if (today === null) return years[0];
    return years.find((y) => y >= yearOf(today)) ?? years[years.length - 1];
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

  const paySet = useMemo(() => new Set(paydays.map((p) => p.day)), [paydays]);
  const liquid = focused && !alternative ? liquidity(focused.start, paydays) : null;
  const backInfo = st && focused ? reentry(focused, st.days, new Set(alternative ? focused.leave : leaveKinds.keys())) : undefined;
  const backNote = backInfo && backInfo.workdays > 0 && backInfo.workdays <= 3 ? `${plural(backInfo.workdays, "working day")}, then a day off` : undefined;
  const lensRadar = focused && !alternative ? radar.filter((d) => toDay(d.event.start) <= (backInfo?.back ?? focused.end) && toDay(d.event.end) >= focused.start - 1) : [];
  const exceptions = companyOff.days.length + companyWork.days.length + blocked.days.length > 0;
  const prefName = activity ? PREFERENCES.find((p) => p.id === activity)!.name : "no weather";
  const destinationPanel = (
    <Destination
      value={choice}
      onChange={(w) => {
        update({ weather: w });
        setSwap(null);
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
    const creditWords = otherPlanned > 0 ? `${k} vacation + ${otherPlanned} other credits` : plural(k, "vacation credit");
    const holidayWords = workplace ? `${workplace.name}: national + local holidays` : "national holidays";
    const items: SetupItem[] = [
      {
        id: "leave",
        label: creditWords,
        name: `Leave credits: ${creditWords}`,
        panel: <Arsenal bare value={arsenal} onChange={(a) => update({ arsenal: a })} used={plan?.byCategory ?? {}} mode={mode} notes={pools?.notes ?? []} />,
      },
      {
        id: "mode",
        label: MODES.find((m) => m.id === mode)!.name,
        name: `Planning mode: ${MODES.find((m) => m.id === mode)!.name}`,
        panel: (
          <>
            <ModeLine value={mode} onChange={(m) => update({ mode: m })} model={model.id} seed={block.seed} />
            {sameAsModel && <p className={s.footnote}>Same plan as a Model Employee for now: vacation leave is all there is in your arsenal. Add what your employer gives you under the credits.</p>}
          </>
        ),
      },
      {
        id: "calendar",
        label: (
          <>
            {workweekLabel(settings.workdays)} · {holidayWords}
            {exceptions ? " · your exceptions" : ""}
            {!workplace && <span className={s.dim}> + workplace</span>}
          </>
        ),
        name: `Work week and holidays: ${workweekLabel(settings.workdays)}, ${holidayWords}`,
        panel: (
          <>
            {localData ? (
              <Workplace
                data={localData}
                value={settings.workplace}
                onChange={(id) => {
                  update({ workplace: id, localOff: [] });
                  setSwap(null);
                }}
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
        id: "range",
        label: r.label,
        name: `Planning range: ${r.label}`,
        panel: (
          <p className={s.choices} role="group" aria-label="Which stretch of the calendar">
            {rangeChoices(today!).map((c) => {
              const on = rangeWord === null ? (c.value === "" ? r.label.startsWith("now") || r.label === "the next 12 months" : r.year === Number(c.value)) : rangeWord === c.value;
              return (
                <button key={c.value} type="button" className={s.rangeChoice} aria-pressed={on} onClick={() => setRangeWord(c.value)}>
                  {c.label}
                </button>
              );
            })}
          </p>
        ),
      },
    ];
    const weatherShown = choice.where !== "none";
    if (weatherShown) items.push({ id: "weather", label: `${placeName || "your location"} · ${prefName}`, name: `Weather: ${placeName || "your location"}, ${prefName}`, panel: destinationPanel });
    if (basis) items.push({ id: "pay", label: basis.source === "payday" ? "paydays from /payday" : `paid ${PAY_CHOICES.find((c) => c.id === settings.pay)!.label}`, name: "Paydays", panel: payPanel });
    if (!weatherShown || !basis)
      items.push({
        id: "more",
        label: "fine-tune my disappearance",
        name: "Fine-tune: weather and paydays",
        quiet: true,
        panel: (
          <>
            {!weatherShown && destinationPanel}
            {!basis && payPanel}
          </>
        ),
      });
    return items;
  };

  return (
    <div className={s.escape} data-mode={perspective === "plan" ? mode : undefined}>
      <Top name="Strategic Disappearance Plan">{TAGLINE}</Top>

      {perspective === "holidays" ? (
        <HolidaysPerspective year={shownYear} setYear={setAlmanacYear} today={today} depth={depth} rules={almanacRules} local={almanacLocal} restWord={restWord} workdays={settings.workdays} onPlan={() => setPerspective("plan")} />
      ) : !range || !st || !plan || !pools || localWaiting ? (
        <div className={s.waiting} aria-busy="true">
          <p className={s.kicker}>Reading the calendar…</p>
        </div>
      ) : (
        <>
          <div className={s.top}>
            <Hero
              kicker={info.name}
              leave={plan.credits}
              days={plan.days}
              tentative={tentativeAny}
              composition={composition}
              possible={mode === "boss" ? (extension?.days ?? 0) : undefined}
            >
              {plan.breaks.length === 0 ? (
                <p>{effective === "government" ? "No long weekends in that range. The calendar has been unkind." : "Nothing fits those credits in that range. One more usually does it."}</p>
              ) : (
                <>
                  {plan.credits > 0 && ratio !== null && <Taffy ratio={ratio} />}
                  <p>
                    {plan.credits > 0 ? (
                      <>
                        Each planned credit returns {ratio!.toFixed(1)} days away
                        {paid.breaks > 0 && (
                          <>
                            {" "}
                            across {plural(paid.breaks, "strategically engineered disappearance")}
                          </>
                        )}
                        .
                      </>
                    ) : (
                      "Not a single credit spent."
                    )}
                    {info.free && plan.breaks.length > paid.breaks && plan.credits > 0 && <span className={s.dim}> Plus {plural(plan.breaks.length - paid.breaks, "free long weekend")}, counted in the days but never in that ratio.</span>}
                  </p>
                  {effective === "fourday" && (
                    <p>
                      {plural(plan.weeks.total, "short week")}: {plan.weeks.base} already short thanks to holidays, {plan.weeks.total - plan.weeks.base} made with leave.
                    </p>
                  )}
                  {weatherInput && plan.fair !== null && activity && (
                    <p>
                      {plan.fair} of these days fall in months that are historically favorable for {PREFERENCES.find((p) => p.id === activity)!.name} in {placeName}
                      <span className={s.dim}> (monthly averages, 1991–2020: a guide, not a forecast).</span>
                    </p>
                  )}
                  {swapped && (
                    <p className={s.caveat}>
                      You moved a break by hand; this is that plan, checked again from scratch.{" "}
                      <button type="button" className={s.action} onClick={() => setSwap(null)}>
                        back to the optimizer's plan
                      </button>
                    </p>
                  )}
                  {depth >= 1 && <p className={s.dim}>{voice(STRATEGY_LINES[effective], model.id, block.seed)}</p>}
                  {tentativeAny && <p className={s.dim}>† Leans on a holiday that isn't proclaimed yet.</p>}
                  {!plan.exact && <p className={s.caveat}>With this many credits I plan with a shortcut: the result is valid, just not proven to be the very best.</p>}
                  {depth >= 1 && (
                    <details className={s.adds}>
                      <summary>how this adds up</summary>
                      <dl>
                        <div>
                          <dt>Planned credits available</dt>
                          <dd>
                            {plannable}
                            {otherPlanned > 0 && ` (${k} vacation + ${otherPlanned} other)`}
                          </dd>
                        </div>
                        <div>
                          <dt>Spent by this plan</dt>
                          <dd>{plan.credits}{composition ? `: ${composition}` : ""}</dd>
                        </div>
                        <div>
                          <dt>Left over</dt>
                          <dd>
                            {Math.max(0, plannable - plan.credits)}
                            {arsenal.leave.vacation.reserved > 0 && `, plus ${arsenal.leave.vacation.reserved} vacation kept back`}
                          </dd>
                        </div>
                        <div>
                          <dt>Days away</dt>
                          <dd>
                            {plan.days}, in {plural(plan.breaks.length, "break")}; every date counted once
                          </dd>
                        </div>
                        {plan.credits > 0 && (
                          <div>
                            <dt>Days per credit</dt>
                            <dd>
                              {paid.days} days in the breaks with leave ÷ {plan.credits} credits = {ratio!.toFixed(2)}
                            </dd>
                          </div>
                        )}
                        {mode === "boss" && (
                          <div>
                            <dt>What-ifs (not counted)</dt>
                            <dd>{extension && extension.days > 0 ? `+${extension.days} days if ${plural(extension.leave.length, "conditional day")} happened next to these breaks` : "none"}</dd>
                          </div>
                        )}
                      </dl>
                    </details>
                  )}
                </>
              )}
              {caveats.map((note) => (
                <p key={note} className={s.caveat}>
                  {note}
                </p>
              ))}
            </Hero>
            <Ruler
              points={points}
              budget={k}
              onChange={changeBudget}
              idle={effective === "government"}
              label={otherPlanned > 0 ? `vacation credits, with ${plural(otherPlanned, "other credit")}` : "vacation credits"}
              maybe={mode === "boss" ? (extension?.days ?? 0) : 0}
            />
          </div>

          <SetupLine items={setupItems(range)} open={panel} onOpen={setPanel} />

          <div ref={lensRef} className={s.lensWrap}>
            {focused ? (
              <Lens
                w={focused}
                byDay={byDay}
                kicker={alternative ? "What if, instead" : nameOf(focused)}
                alternative={alternative}
                restWord={restWord}
                onBack={() => setFocus(null)}
                categoryOf={categoryOf}
                maybe={maybe}
                sky={skyMap}
                paydays={paySet}
                backNote={backNote}
                back={st && focused ? returnDay(focused, st.days, new Set(alternative ? focused.leave : leaveKinds.keys()), dayOf(coveredYears()[coveredYears().length - 1], 12, 31)) : undefined}
                annotation={
                  <>
                    {birthdayIn !== undefined && arsenal.birthday && !alternative && <Respawn day={birthdayIn} birthday={arsenal.birthday} model={model.id} />}
                    {depth >= 1 && weather && !alternative && (mode === "boss" || real) && <Advisory facts={weather} model={model.id} real={real} />}
                    {liquid && basis && (
                      <p className={s.lensNote}>
                        <span className={s.lensGlyph} aria-hidden="true">
                          ₱
                        </span>{" "}
                        Begins {liquid.gap === 0 ? "on payday" : `${plural(liquid.gap, "day")} after payday`}, {shortDate(liquid.payday.day)}
                        {basis.source === "preset" ? " (scheduled)" : liquid.payday.reason ? ` (moved from ${shortDate(liquid.payday.nominal)} by your /payday rule)` : ""}.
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
                    <CopyAction text={datesText([focused], alternative ? altLeave(focused) : leaveIn([focused]))}>copy the dates</CopyAction>
                    {focused.leave.length > 0 && (
                      <button type="button" className={s.action} onClick={() => save("leave", [focused], alternative ? altLeave(focused) : undefined)}>
                        leave days (.ics)
                      </button>
                    )}
                    <button type="button" className={s.action} onClick={() => save("breaks", [focused], alternative ? altLeave(focused) : undefined)}>
                      whole break (.ics)
                    </button>
                    {canImprove && (
                      <button type="button" className={s.action} aria-expanded={better === key} onClick={() => setBetter(better === key ? null : key)}>
                        find a better window ↗
                      </button>
                    )}
                  </>
                }
                itinerary={
                  plan.breaks.length > 1 && (
                    <ol className={s.itinerary} aria-label="The breaks in this plan">
                      {plan.breaks.map((w, i) => {
                        const on = !alternative && focused.start === w.start;
                        return (
                          <li key={w.start} style={{ "--i": i } as CSSProperties}>
                            <button type="button" className={s.stop} aria-current={on || undefined} title={nameOf(w)} onClick={() => setFocus({ key, f: { kind: "plan", start: w.start } })}>
                              <span className={s.stopSpan}>{shortSpan(w.start, w.end)}</span>
                              <span className={s.stopLen} aria-label={`${w.length} days, ${w.leave.length === 0 ? "no leave" : `${w.leave.length} leave`}`}>
                                <span aria-hidden="true">{w.length}</span>
                                <span className={s.ticks} aria-hidden="true">
                                  {w.leave.map((d) => (
                                    <i key={d} data-kind={leaveKinds.get(d)} />
                                  ))}
                                </span>
                              </span>
                            </button>
                          </li>
                        );
                      })}
                    </ol>
                  )
                }
                footer={
                  plan.breaks.length > 0 && (
                    <div className={s.exports}>
                      {alternatives && focused && activity && (
                        <div className={s.better} aria-live="polite">
                          {alternatives.length === 0 ? (
                            <p className={s.dim}>
                              No window with the same leave or less, about as long, in a historically better month for {PREFERENCES.find((p) => p.id === activity)!.name}. The atmosphere wins this round.
                            </p>
                          ) : (
                            <>
                              <p className={s.dim}>“{voice(BETTER_LINES, model.id, focused.start)}” Compared on monthly averages for {placeName}, the same basis for every date:</p>
                              <ol className={s.betterList}>
                                {alternatives.map((a) => (
                                  <li key={a.w.start}>
                                    <span className={s.betterSpan}>{shortSpan(a.w.start, a.w.end)}</span>{" "}
                                    <span>
                                      {a.w.length} days, {a.w.leave.length} leave: historically {LEVEL_WORD[a.level].toLowerCase()}, instead of {LEVEL_WORD[focusedSeasonal ?? "unknown"].toLowerCase()}.
                                    </span>{" "}
                                    <span className={s.dim}>
                                      Whole plan: {a.days === 0 ? "same days away" : `${Math.abs(a.days)} ${a.days > 0 ? "more" : "fewer"} day${Math.abs(a.days) === 1 ? "" : "s"} away`}, {a.credits === 0 ? "same leave" : `${-a.credits} credit${a.credits === -1 ? "" : "s"} kept`}.
                                    </span>{" "}
                                    <button
                                      type="button"
                                      className={s.action}
                                      onClick={() => {
                                        setSwap({ key: baseKey, days: a.plan.leave.map((l) => l.day), start: a.w.start });
                                        setBetter(null);
                                        setFocus({ key: `${baseKey}|${a.plan.leave.map((l) => l.day).join()}`, f: { kind: "plan", start: a.plan.breaks.find((b) => b.start <= a.w.start && b.end >= a.w.end)?.start ?? a.w.start } });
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
                      )}
                      <p className={s.actions} data-plan>
                        <span className={s.dim}>The whole plan:</span>
                        <CopyAction text={datesText(plan.breaks, plan.leave)}>copy every break</CopyAction>
                        {plan.leave.length > 0 && <CopyAction text={leaveText(plan.leave)}>copy the leave dates</CopyAction>}
                        <CopyAction text={summaryText(plan.leave, plan.breaks, info.label)}>copy a summary</CopyAction>
                        {plan.leave.length > 0 && (
                          <button type="button" className={s.action} onClick={() => save("leave", plan.breaks)}>
                            leave days (.ics)
                          </button>
                        )}
                        <button type="button" className={s.action} onClick={() => save("breaks", plan.breaks)}>
                          whole breaks (.ics)
                        </button>
                      </p>
                      <p className={s.actions}>
                        <span className={s.dim}>Calendar events titled</span>
                        <button type="button" className={s.action} onClick={() => setTitles(TITLE_STYLES[(TITLE_STYLES.findIndex((x) => x.id === titles) + 1) % TITLE_STYLES.length].id)} aria-label={`Calendar event titles: ${TITLE_STYLES.find((x) => x.id === titles)!.label}. Change`}>
                          {TITLE_STYLES.find((x) => x.id === titles)!.label}
                        </button>
                        <span className={s.dim}>· no names, no jokes, no what-ifs</span>
                      </p>
                    </div>
                  )
                }
              />
            ) : (
              <p className={s.footnote}>{effective === "government" ? "No long weekends in that range. The calendar has been unkind." : "Nothing fits those credits in that range. One more usually does it."}</p>
            )}
          </div>

          {intel && (
            <Insights
              lead={intel.lead}
              more={depth >= 1 ? intel.more : []}
              restWord={restWord}
              model={model.id}
              seed={block.seed}
              actions={{
                onBreak: (start) => {
                  setFocus({ key, f: { kind: "plan", start } });
                  showLens();
                },
                onWindow: (w) => {
                  setFocus({ key, f: { kind: "alt", w } });
                  showLens();
                },
                onUse: (next, around) => {
                  const days = next.leave.map((l) => l.day);
                  setSwap({ key: baseKey, days, start: around });
                  setFocus({ key: `${baseKey}|${days.join()}`, f: { kind: "plan", start: next.breaks.find((b) => b.start <= around && b.end >= around)?.start ?? around } });
                  showLens();
                },
              }}
            />
          )}

          {mode === "boss" && (
            <Scenario
              kinds={conditionalKinds}
              kind={kind}
              onKind={setPickKind}
              picking={picking}
              onPicking={setPicking}
              result={what}
              extension={extension}
              replanned={replanned}
              onReplan={() => setReplan(replanKey)}
              onReset={() => {
                setPicks(new Map());
                setPicking(false);
                setReplan(null);
              }}
              balance={balance}
            />
          )}

          {depth >= 1 && (
            <section className={s.section} aria-label="Ways to spend them">
              <p className={s.sectionHead}>
                <span>disappearance strategies</span>
                <span className={s.dim}>{info.objective}</span>
              </p>
              <Shapes options={options} value={effective} onChange={changeStrategy} weeks={weeks} />
              {trade.length === 1 && activity && (
                <p className={s.footnote}>
                  No trade-off here: the plan with the most days away is also the one with the most days in historically favorable months for {PREFERENCES.find((p) => p.id === activity)!.name} in {placeName}.
                </p>
              )}
              {trade.length > 1 && activity && (
                <div className={s.trade}>
                  <p className={s.dim}>Days away against days in historically favorable months for {PREFERENCES.find((p) => p.id === activity)!.name} in {placeName}, same leave budget. None of these is better at both.</p>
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
                  {(() => {
                    const a = trade.find((t) => t.id === "calendar")!.plan;
                    const b = trade.find((t) => t.id === "weather")?.plan;
                    if (!b) return null;
                    const fewer = a.days - b.days;
                    const credits = a.credits - b.credits;
                    return (
                      <p>
                        {fewer === 0 ? "Same days away" : `${fewer} ${fewer > 0 ? "fewer" : "more"} day${Math.abs(fewer) === 1 ? "" : "s"} away`}. {credits === 0 ? "Same leave budget" : `${Math.abs(credits)} ${credits > 0 ? "fewer" : "more"} credit${Math.abs(credits) === 1 ? "" : "s"}`}.{" "}
                        {(b.fair ?? 0) - (a.fair ?? 0)} more day{(b.fair ?? 0) - (a.fair ?? 0) === 1 ? "" : "s"} in historically favorable conditions.
                      </p>
                    );
                  })()}
                </div>
              )}
            </section>
          )}

          {depth >= 1 && (
            <section className={s.section} aria-label="The year">
              <p className={s.sectionHead}>
                <span>the year</span>
                <span className={s.dim}>
                  {range.label}
                  {workplace ? ` · ${workplace.name}'s local days marked` : ""}
                </span>
              </p>
              {picking && mode === "boss" && <p className={s.picking}>Marking what-if {CATEGORY[kind].short} days: choose working days on the calendar. Choose one again to unmark it.</p>}
              <Year
                byDay={byDay}
                rows={rows}
                chosen={plan.breaks}
                leaveKinds={leaveKinds}
                maybe={maybe}
                windowDays={birthdayDays.size > 0 && birthdayDays.size <= 31 ? birthdayDays : undefined}
                seasons={seasons}
                picking={picking && mode === "boss"}
                focused={focused}
                explore={exploreAt}
                opportunity={value}
                today={today!}
                from={range.from}
                to={range.to}
                onPick={onPick}
                restWord={restWord}
                workdays={settings.workdays}
                names
                legend={
                  <Legend
                    marks={marks}
                    heavy={[...value.values()].some((v) => v >= 3)}
                    restWord={restWord}
                    kinds={kindsSpent.map(([c]) => c)}
                    whatIfs={[...new Set(maybe.values())]}
                    window={birthdayDays.size > 0 && birthdayDays.size <= 31}
                  />
                }
              />
            </section>
          )}

          {depth >= 1 && reviewData && <Review data={reviewData} model={model.id} depth={depth} />}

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
                  workplace && local
                    ? `${workplace.name}: ${plural(localInRange, "local day")} off in this stretch, from ${[...new Set(local.days.map((d) => d.entry.authority))].slice(0, 4).join(", ") || "no statute or proclamation yet"}. Checked ${localData?.version}. Only what a statute or proclamation declares for ${workplace.name}; festivals and anniversaries without one aren't days off.`
                    : undefined
                }
              />
            )}
            <p className={s.footnote}>
              <button type="button" className={s.action} onClick={() => setPerspective("holidays")}>
                every holiday, with its proclamation
              </button>
            </p>
            {/* commentary is the personality's business: Unhinged can't keep it in */}
            {model.commentary && depth >= 1 && <p className={s.flavor}>{pickOne(COMMENTARY, block.seed)}</p>}
          </div>
        </>
      )}

      <Next>
        <Cmd chip to="/payday">
          and payday?
        </Cmd>
        <Cmd chip to="/focus">
          until then, focus
        </Cmd>
      </Next>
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
  const next = today === null ? undefined : nextHoliday(today);
  const years = coveredYears();
  const from = dayOf(year, 1, 1);
  const to = dayOf(year, 12, 31);
  const days = useMemo(() => classify(rules, from, to), [rules, from, to]);
  const byDay = useMemo(() => new Map(days.map((d) => [d.day, d])), [days]);
  const marks = useMemo(() => new Set(days.map((d) => markOf(d, new Set()))), [days]);
  const known = holidaysIn(year).length > 0;
  const none = useCallback(() => undefined, []);
  const empty = useMemo(() => new Map<number, Category>(), []);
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
                <span className={s.num}>{next.day - today}</span>
                <span className={s.unit}>
                  {next.day === today ? "Today: " : next.day - today === 1 ? "day until " : "days until "}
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
          <p className={s.footnote}>No more proclaimed holidays in my data. The next proclamation hasn't been added yet.</p>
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
            leaveKinds={empty}
            maybe={empty}
            explore={none}
            opportunity={new Map()}
            today={today}
            from={from}
            to={to}
            onPick={() => undefined}
            restWord={restWord}
            workdays={workdays}
            names={false}
            holidaysOnly
            legend={<Legend marks={marks} heavy={false} restWord={restWord} />}
          />
        )}
        <Almanac year={year} today={today} depth={depth} local={local} />
      </section>
    </>
  );
}
