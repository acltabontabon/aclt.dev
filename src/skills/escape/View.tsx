import { useCallback, useMemo, useRef, useState, type CSSProperties } from "react";
import { useBlock } from "@/terminal/context";
import { Cmd, Next } from "@/terminal/present";
import { pick as pickOne } from "@/terminal/lib/seed";
import { modeOf, type SkillViewProps } from "../catalog";
import { download, reducedMotion, useMounted } from "../hooks";
import { coveredYears, DATASET, HOLIDAYS, holidaysIn } from "../holidays/data";
import { flagNumber, parseArgs } from "../lib/args";
import { dateOf, dayOf, fromDay, MONTHS, monthOf, parseDateList, parseWeekdays, shortDate, todayLocal, weekday, yearOf } from "../lib/days";
import { isRecord, useStored } from "../lib/storage";
import { Top } from "../ui";
import { Almanac } from "./Almanac";
import { monthsBetween, nextHoliday } from "./calendar";
import { datesText, icsFor } from "./export";
import { Hero } from "./Hero";
import { CopyAction, Lens } from "./Lens";
import { markOf, mondayIndex, type Mark } from "./marks";
import { choose, curve, explore, operation, opportunity, parseStrategy, prepare, STRATEGIES, verdict, type CalendarRules, type Strategy, type Window } from "./plan";
import { rangeChoices, rangeFor } from "./range";
import { Ruler } from "./Ruler";
import { Settings as CalendarPanel, type CalendarSettings } from "./Settings";
import { workweekLabel } from "./words";
import { Shapes } from "./Shapes";
import { Legend, Year } from "./Year";
import { Taffy } from "./Taffy";
import s from "./escape.module.css";

/**
 * The Strategic Disappearance Plan. One calendar, seen three ways: what your
 * leave credits buy (the plan), what costs nothing (free days only, which is
 * what /longweekends opens), and the holidays themselves (/holidays). The
 * arithmetic is in plan.ts; this file only decides what to show.
 */

interface Stored extends CalendarSettings {
  budget: number;
}

const DEFAULTS: Stored = { budget: 5, workdays: [1, 2, 3, 4, 5], blocked: "", companyOff: "", companyWork: "", tentative: false };

function clean(raw: unknown): Stored | undefined {
  if (!isRecord(raw)) return undefined;
  const text = (value: unknown) => (typeof value === "string" ? value.slice(0, 2000) : "");
  const budget = typeof raw.budget === "number" && Number.isInteger(raw.budget) && raw.budget >= 0 && raw.budget <= 60 ? raw.budget : DEFAULTS.budget;
  const workdays = Array.isArray(raw.workdays) ? raw.workdays.filter((d): d is number => Number.isInteger(d) && d >= 0 && d <= 6) : DEFAULTS.workdays;
  return {
    budget,
    workdays: workdays.length > 0 ? [...new Set(workdays)].sort() : DEFAULTS.workdays,
    blocked: text(raw.blocked),
    companyOff: text(raw.companyOff),
    companyWork: text(raw.companyWork),
    tentative: raw.tentative === true,
  };
}

const COMMENTARY = [
  "Corporate loyalty remains unaffected. Allegedly.",
  "Your manager has been informed by nobody.",
  "Out-of-office message drafted in your heart.",
  "Slack will survive. It always has.",
  "The backlog will still be there. That is the one guarantee in this industry.",
];

type Perspective = "plan" | "holidays";
const MODE_WORDS: Record<string, "plan" | "weekends" | "holidays"> = { plan: "plan", weekends: "weekends", longweekends: "weekends", holidays: "holidays", holiday: "holidays" };

/** `/escape holidays 2027`, `/escape weekends`, `/escape annual 2027 --budget 5`. */
function opening(args: readonly string[]): { perspective: Perspective; strategy?: Strategy; rest: string[] } {
  const { mode, restArgs } = modeOf(args, Object.keys(MODE_WORDS));
  if (mode) {
    const kind = MODE_WORDS[mode];
    return { perspective: kind === "holidays" ? "holidays" : "plan", strategy: kind === "weekends" ? "zero" : undefined, rest: restArgs };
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
  const [strategy, setStrategy] = useState<Strategy>(start.strategy ?? flagStrategy ?? "ghost");
  const [lastPaid, setLastPaid] = useState<Strategy>(strategy === "zero" ? "ghost" : strategy);
  const [budgetArg] = useState(() => flagNumber(parsed.flags.budget, 0, 60));
  const [workweekArg] = useState(() => (typeof parsed.flags.workweek === "string" ? parseWeekdays(parsed.flags.workweek) : undefined));
  const touched = useRef(new Set<string>());
  const settings: Stored = {
    ...stored,
    budget: budgetArg !== undefined && !touched.current.has("budget") ? budgetArg : stored.budget,
    workdays: workweekArg && !touched.current.has("workdays") ? workweekArg : stored.workdays,
  };
  const update = (patch: Partial<Stored>) => {
    for (const key of Object.keys(patch)) touched.current.add(key);
    setStored((current) => ({ ...current, ...patch }));
  };

  const [rangeWord, setRangeWord] = useState<string | null>(null);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [focus, setFocus] = useState<{ key: string; f: Focus } | null>(null);
  const lensRef = useRef<HTMLDivElement>(null);

  const today = mounted ? todayLocal() : null;
  const range = useMemo(() => {
    if (today === null) return null;
    return rangeWord === null ? rangeFor(parsed.words, parsed.flags, today) : rangeFor(rangeWord ? [rangeWord] : [], {}, today);
  }, [today, parsed, rangeWord]);

  const blocked = parseDateList(`${settings.blocked} ${typeof parsed.flags.exclude === "string" ? parsed.flags.exclude : ""}`);
  const companyOff = parseDateList(settings.companyOff);
  const companyWork = parseDateList(settings.companyWork);
  const invalid = [...blocked.invalid, ...companyOff.invalid, ...companyWork.invalid];
  const rulesKey = `${settings.workdays.join()}|${settings.tentative}|${blocked.days.join()}|${companyOff.days.join()}|${companyWork.days.join()}`;
  const rules: CalendarRules = useMemo(() => {
    const overrides: Record<string, "off" | "work"> = {};
    for (const d of companyWork.days) overrides[fromDay(d)] = "work";
    for (const d of companyOff.days) overrides[fromDay(d)] = "off";
    return { workdays: settings.workdays, holidays: HOLIDAYS, overrides, includeTentative: settings.tentative, blocked: blocked.days };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rulesKey]);

  const budget = settings.budget;
  const top = rulerTop(budget);
  const effective: Strategy = budget === 0 ? "zero" : strategy;
  const prepared = useMemo(() => (range ? prepare(rules, range.from, range.to, top) : null), [range, rules, top]);
  const options = useMemo(() => (prepared ? STRATEGIES.map((st) => ({ ...st, choice: choose(prepared, budget, st.id) })) : []), [prepared, budget]);
  const points = useMemo(() => (prepared ? curve(prepared, effective === "zero" ? lastPaid : effective, top) : []), [prepared, effective, lastPaid, top]);
  const value = useMemo(() => (prepared ? opportunity(prepared.candidates, budget) : new Map<number, number>()), [prepared, budget]);
  const byDay = useMemo(() => new Map((prepared?.days ?? []).map((d) => [d.day, d])), [prepared]);
  const exploreAt = useCallback((day: number) => (prepared ? explore(prepared.candidates, day, budget) : undefined), [prepared, budget]);

  const current = options.find((o) => o.id === effective)?.choice;
  const key = `${budget}|${effective}|${range?.from}|${range?.to}|${rulesKey}`;
  const f = focus && focus.key === key ? focus.f : null;
  const focused: Window | undefined = f?.kind === "alt" ? f.w : (current?.chosen.find((w) => w.start === (f?.kind === "plan" ? f.start : -1)) ?? current?.pick);
  const alternative = f?.kind === "alt";
  const restWord = workweekLabel(settings.workdays) === "Mon–Fri" ? "weekend" : "rest day";
  const isLongest = (w: Window) => !!current?.longest && current.longest.start === w.start && current.longest.end === w.end;

  const changeBudget = (b: number) => {
    update({ budget: b });
    if (strategy === "zero") setStrategy(lastPaid);
  };
  const changeStrategy = (id: Strategy) => {
    setStrategy(id);
    if (id !== "zero") setLastPaid(id);
    if (id !== "zero" && budget === 0) update({ budget: 1 });
  };
  const showLens = () => {
    const el = lensRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.top < 0 || rect.top > window.innerHeight * 0.6) el.scrollIntoView({ block: "start", behavior: reducedMotion() ? "auto" : "smooth" });
  };
  const onPick = (day: number) => {
    if (!current) return;
    const inside = current.chosen.find((w) => day >= w.start && day <= w.end);
    if (inside) setFocus({ key, f: { kind: "plan", start: inside.start } });
    else {
      const alt = exploreAt(day);
      if (!alt) return;
      setFocus({ key, f: { kind: "alt", w: alt } });
    }
    showLens();
  };
  const saveCalendar = (breaks: readonly Window[]) =>
    download(`strategic-disappearance-${range?.year ?? (breaks.length === 1 ? fromDay(breaks[0].start) : "plan")}.ics`, icsFor(breaks, current?.longest, Date.now()), "text/calendar;charset=utf-8");

  // what qualifies the numbers sits under them; the rest waits at the bottom
  const caveats = range?.caveats ?? [];
  const pending = range?.notes ?? [];
  const tentativeAny = !!current?.chosen.some((w) => w.tentative);
  const hasTentative = HOLIDAYS.some((h) => h.status === "tentative");
  const strategyInfo = STRATEGIES.find((st) => st.id === effective)!;

  // the month rows: the range, stretched to include any break that runs past it
  const rows = useMemo(() => {
    if (!range) return [];
    let last = range.to;
    for (const w of [...(current?.chosen ?? []), ...(focused ? [focused] : [])]) last = Math.max(last, w.end);
    return monthsBetween(Math.min(range.from, focused?.start ?? range.from), last);
  }, [range, current, focused]);
  const weeks = useMemo(() => {
    if (!range) return { first: 0, count: 0 };
    const first = range.from - mondayIndex(range.from);
    return { first, count: Math.ceil((range.to - first + 1) / 7) };
  }, [range]);
  const marks = useMemo(() => {
    const set = new Set<Mark>();
    const leave = new Set(current?.chosen.flatMap((w) => w.leave) ?? []);
    if (!range) return set;
    for (let d = range.from; d <= range.to; d++) {
      const info = byDay.get(d);
      if (info) set.add(markOf(info, leave));
    }
    return set;
  }, [byDay, current, range]);

  const holidaysYear = (() => {
    const word = parsed.words.find((w) => /^20\d\d$/.test(w));
    const years = coveredYears();
    if (word) return Number(word);
    if (today === null) return years[0];
    return years.find((y) => y >= yearOf(today)) ?? years[years.length - 1];
  })();
  const [almanacYear, setAlmanacYear] = useState<number | null>(null);
  const shownYear = almanacYear ?? holidaysYear;

  return (
    <div className={s.escape}>
      <Top name="Strategic Disappearance Plan" />

      {perspective === "holidays" ? (
        <HolidaysPerspective
          year={shownYear}
          setYear={setAlmanacYear}
          today={today}
          depth={depth}
          rules={rules}
          restWord={restWord}
          workdays={settings.workdays}
          onPlan={() => setPerspective("plan")}
        />
      ) : !range || !prepared || !current ? (
        <div className={s.waiting} aria-busy="true">
          <p className={s.kicker}>Reading the calendar…</p>
        </div>
      ) : (
        <>
          <div className={s.top}>
            <Hero kicker={`${strategyInfo.name} · ${range.label}`} leave={current.leaveUsed} days={current.totalDays} tentative={tentativeAny}>
              {current.chosen.length === 0 ? (
                <p>Nothing fits that budget in that range. One more credit usually does it.</p>
              ) : (
                <>
                  {current.leaveUsed > 0 && <Taffy ratio={current.totalDays / current.leaveUsed} breaks={current.chosen.length} />}
                  <p className={current.leaveUsed > 0 ? "visually-hidden" : undefined}>
                    {current.leaveUsed > 0 ? `Each credit buys ${(current.totalDays / current.leaveUsed).toFixed(1)} days` : "Not a single credit spent"}
                    {current.chosen.length > 1 ? `, across ${current.chosen.length} breaks.` : "."}
                  </p>
                  {tentativeAny && <p className={s.dim}>† Leans on a holiday that isn't proclaimed yet.</p>}
                </>
              )}
              {caveats.map((note) => (
                <p key={note} className={s.caveat}>
                  {note}
                </p>
              ))}
            </Hero>
            <Ruler points={points} budget={budget} onChange={changeBudget} idle={effective === "zero"} />
          </div>

          <div ref={lensRef} className={s.lensWrap}>
            {focused ? (
              <Lens
                w={focused}
                byDay={byDay}
                kicker={alternative ? "What if, instead" : operation(focused, isLongest(focused))}
                alternative={alternative}
                restWord={restWord}
                onBack={() => setFocus(null)}
                copy={datesText([focused])}
                onCalendar={() => saveCalendar([focused])}
                itinerary={
                  current.chosen.length > 1 && (
                    <ol className={s.itinerary} aria-label="The breaks in this plan">
                      {current.chosen.map((w, i) => {
                        const on = !alternative && focused.start === w.start;
                        return (
                          <li key={w.start} style={{ "--i": i } as CSSProperties}>
                            <button type="button" className={s.stop} aria-current={on || undefined} onClick={() => setFocus({ key, f: { kind: "plan", start: w.start } })}>
                              <span className={s.stopSpan}>{shortSpan(w.start, w.end)}</span>
                              <span className={s.stopLen} aria-label={`${w.length} days, ${w.leave.length === 0 ? "no leave" : `${w.leave.length} leave`}`}>
                                <span aria-hidden="true">{w.length}</span>
                                <span className={s.ticks} aria-hidden="true">
                                  {Array.from({ length: w.leave.length }, (_, t) => (
                                    <i key={t} />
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
                  <>
                    {depth >= 2 && !alternative && <p className={s.verdict}>{verdict(focused)}</p>}
                    {current.chosen.length > 1 && (
                      <p className={s.actions} data-plan>
                        <span className={s.dim}>All {current.chosen.length} breaks:</span>
                        <CopyAction text={datesText(current.chosen)}>copy</CopyAction>
                        <button type="button" className={s.action} onClick={() => saveCalendar(current.chosen)}>
                          add to calendar
                        </button>
                      </p>
                    )}
                  </>
                }
              />
            ) : (
              <p className={s.footnote}>
                {effective === "zero" ? "No long weekends in that range. The calendar has been unkind." : "Nothing fits that budget in that range. One more credit usually does it."}
              </p>
            )}
          </div>

          {depth >= 1 && (
            <section className={s.section} aria-label="Ways to spend them">
              <p className={s.sectionHead}>
                <span>ways to spend them</span>
                <span className={s.dim}>{strategyInfo.objective}</span>
              </p>
              <Shapes options={options} value={effective} onChange={changeStrategy} weeks={weeks} />
            </section>
          )}

          {depth >= 1 && (
            <section className={s.section} aria-label="The year">
              <div className={s.sectionHead}>
                <span className={s.ranges} role="group" aria-label="Which stretch of the calendar">
                  {rangeChoices(today!).map((choice) => {
                    const on = rangeWord === null ? (choice.value === "" ? range.label.startsWith("now") || range.label === "the next 12 months" : range.year === Number(choice.value)) : rangeWord === choice.value;
                    return (
                      <button key={choice.value} type="button" className={s.rangeChoice} aria-pressed={on} onClick={() => setRangeWord(choice.value)}>
                        {choice.label}
                      </button>
                    );
                  })}
                </span>
                <button type="button" className={s.action} aria-expanded={calendarOpen} onClick={() => setCalendarOpen((open) => !open)}>
                  {workweekLabel(settings.workdays)} · national holidays{companyOff.days.length + companyWork.days.length + blocked.days.length > 0 ? " · your exceptions" : ""}
                  <span className={s.dim}> {calendarOpen ? "−" : "+"}</span>
                </button>
              </div>
              {calendarOpen && <CalendarPanel value={settings} onChange={update} invalid={invalid} hasTentative={hasTentative} />}
              <Year
                byDay={byDay}
                rows={rows}
                chosen={current.chosen}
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
                legend={<Legend marks={marks} heavy={[...value.values()].some((v) => v >= 3)} restWord={restWord} />}
              />
            </section>
          )}

          <div className={s.notes}>
            {pending.map((note) => (
              <p key={note} className={s.footnote}>
                {note}
              </p>
            ))}
            {depth >= 2 && (
              <p className={s.footnote}>
                Regular holidays and special non-working days are days off; special working days aren't. A holiday on a weekend stays there: the
                proclamations don't move it, so neither do I. National holidays only; add your city's under your calendar. Source:{" "}
                {Object.entries(DATASET.years).map(([year, info], i) => (
                  <span key={year}>
                    {i > 0 && ", "}
                    <a href={info.url} target="_blank" rel="noreferrer">
                      {info.proclamation}
                    </a>
                  </span>
                ))}
                .
              </p>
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
}: {
  year: number;
  setYear: (year: number) => void;
  today: number | null;
  depth: number;
  rules: CalendarRules;
  restWord: string;
  workdays: readonly number[];
  onPlan: () => void;
}) {
  const next = today === null ? undefined : nextHoliday(today);
  const years = coveredYears();
  const from = dayOf(year, 1, 1);
  const to = dayOf(year, 12, 31);
  const days = useMemo(() => prepare(rules, from, to, 0).days, [rules, from, to]);
  const byDay = useMemo(() => new Map(days.map((d) => [d.day, d])), [days]);
  const marks = useMemo(() => new Set(days.filter((d) => d.day >= from && d.day <= to).map((d) => markOf(d, new Set()))), [days, from, to]);
  const known = holidaysIn(year).length > 0;
  const none = useCallback(() => undefined, []);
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
                <span className={s.unit}>{next.day === today ? "Today: " : next.day - today === 1 ? "day until " : "days until "}{next.name}.</span>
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
        <Almanac year={year} today={today} depth={depth} />
      </section>
    </>
  );
}
