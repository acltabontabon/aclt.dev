import { useMemo, useRef, useState } from "react";
import { useBlock } from "@/terminal/context";
import { Cmd, Next, P, Section } from "@/terminal/present";
import { pick as pickOne } from "@/terminal/lib/seed";
import { modeOf, type SkillViewProps } from "../catalog";
import { download, useMounted } from "../hooks";
import { coveredYears, DATASET, HOLIDAYS, holidaysIn, yearInfo } from "../holidays/data";
import { Holidays } from "../holidays/Holidays";
import { flagNumber, parseArgs } from "../lib/args";
import { dayOf, daysInMonth, fromDay, isISODate, MONTH_NAMES, parseDateList, parseMonth, parseWeekdays, rangeLabel, shortDate, todayLocal, toDay, WEEKDAYS, yearOf } from "../lib/days";
import { calendar } from "../lib/ics";
import { isRecord, useStored } from "../lib/storage";
import { Button, Choice, CopyButton, Modes, Note, Stats, Stepper, TextField, Toggle, Toolbar, Top } from "../ui";
import { Legend, Strip, YearGrid } from "./Calendar";
import { efficiency, operation, parseStrategy, plan, STRATEGIES, verdict, type CalendarRules, type Strategy, type Window } from "./plan";
import k from "../skills.module.css";
import c from "./calendar.module.css";

interface Settings {
  budget: number;
  workdays: number[];
  blocked: string;
  companyOff: string;
  companyWork: string;
  tentative: boolean;
}

const DEFAULTS: Settings = { budget: 5, workdays: [1, 2, 3, 4, 5], blocked: "", companyOff: "", companyWork: "", tentative: false };

function clean(raw: unknown): Settings | undefined {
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
  "Resisting the urge to check Slack while on vacation is left as an exercise.",
  "Achieving eventual work-life balance.",
  "The backlog will still be there. That is the one guarantee in this industry.",
];

type Mode = "plan" | "weekends" | "holidays";
const MODES: { value: Mode; label: string }[] = [
  { value: "plan", label: "plan my leave" },
  { value: "weekends", label: "long weekends" },
  { value: "holidays", label: "holidays" },
];
const MODE_WORDS: Record<string, Mode> = { plan: "plan", weekends: "weekends", longweekends: "weekends", holidays: "holidays", holiday: "holidays" };
/** The ways to spend leave; free long weekends have a tab of their own. */
const PLANS = STRATEGIES.filter((s) => s.id !== "zero");

/** `/escape holidays 2027`, `/escape annual`, `/escape 2027 --budget 5`. */
function opening(args: readonly string[]): { mode: Mode; strategy?: Strategy; rest: string[] } {
  const { mode, restArgs } = modeOf(args, Object.keys(MODE_WORDS));
  if (mode) return { mode: MODE_WORDS[mode], rest: restArgs };
  const strategy = args[0] ? parseStrategy(args[0]) : undefined;
  if (strategy === "zero") return { mode: "weekends", rest: args.slice(1) };
  if (strategy) return { mode: "plan", strategy, rest: args.slice(1) };
  return { mode: "plan", rest: [...args] };
}

const PLANE = ["   __", "  _\\ \\________", " [___  o o o __)>", "      \\_\\"];

interface Range {
  from: number;
  to: number;
  label: string;
  notes: string[];
  /** A year to draw whole, when the range is one calendar year. */
  year?: number;
  /** The range has no holiday data at all: weekends only. */
  unproclaimed: boolean;
}

function rangeFor(words: string[], flags: Record<string, string | true>, today: number): Range {
  const thisYear = yearOf(today);
  const notes: string[] = [];
  const word = words.find((w) => /^(20\d\d|next|this)$/i.test(w))?.toLowerCase();
  const year = word === "next" ? thisYear + 1 : word === "this" ? thisYear : word ? Number(word) : undefined;
  const month = typeof flags.month === "string" ? parseMonth(flags.month) : undefined;
  if (typeof flags.month === "string" && !month) notes.push(`"${flags.month}" isn't a month I recognise, so I ignored it.`);

  let from: number;
  let to: number;
  let label: string;
  let wholeYear: number | undefined;
  if (typeof flags.from === "string" && isISODate(flags.from) && typeof flags.to === "string" && isISODate(flags.to) && toDay(flags.to) >= toDay(flags.from)) {
    from = toDay(flags.from);
    to = Math.min(toDay(flags.to), from + 400);
    label = rangeLabel(from, to);
  } else if (month) {
    const y = year ?? (month >= Number(fromDay(today).slice(5, 7)) ? thisYear : thisYear + 1);
    from = dayOf(y, month, 1);
    to = dayOf(y, month, daysInMonth(y, month));
    label = `${MONTH_NAMES[month - 1]} ${y}`;
  } else if (year) {
    from = dayOf(year, 1, 1);
    to = dayOf(year, 12, 31);
    label = String(year);
    wholeYear = year;
  } else {
    from = today;
    to = today + 364;
    label = "the next 12 months";
  }
  if (to < today) notes.push("That's in the past. The plan is still correct; it's just too late to file it.");
  else if (from < today) from = today;

  const covered = coveredYears();
  const last = dayOf(covered[covered.length - 1], 12, 31);
  const first = dayOf(covered[0], 1, 1);
  let unproclaimed = false;
  if (from > last || to < first) {
    unproclaimed = true;
    notes.push(
      `No holidays have been proclaimed for ${yearOf(from)}${yearOf(to) !== yearOf(from) ? `–${yearOf(to)}` : ""} yet. This plan uses weekends only. It will improve once the proclamation is out.`,
    );
  } else if (to > last && !year) {
    to = last;
    label = `${label === "the next 12 months" ? "now" : rangeLabel(from, from)} until ${shortDate(last, true)}`;
    notes.push(`Holidays for ${yearOf(last) + 1} aren't proclaimed yet, so I stopped at the end of ${yearOf(last)} rather than guess.`);
  }
  for (let y = yearOf(from); y <= yearOf(to); y++) {
    const info = yearInfo(y);
    const pending = holidaysIn(y).filter((h) => h.status === "pending");
    if (info && pending.length > 0) {
      notes.push(`${pending.map((h) => h.name).join(" and ")} ${y} ${pending.length > 1 ? "are" : "is"} still awaiting a separate proclamation, so ${pending.length > 1 ? "they are" : "it is"} not counted.`);
    }
  }
  return { from, to, label, notes, year: wholeYear, unproclaimed };
}

function leaveList(w: Window): string {
  return w.leave.map((d) => shortDate(d)).join(", ");
}

function WindowCard({ w, days, isLongest, animate, depth }: { w: Window; days: ReturnType<typeof plan>["days"]; isLongest: boolean; animate: boolean; depth: number }) {
  const ratio = efficiency(w);
  return (
    <div className={c.window}>
      <div className={c.windowHead}>
        <span className={c.windowTitle}>
          {rangeLabel(w.start, w.end)} · {w.length} days off
        </span>
        <span className={c.windowMeta}>
          {operation(w, isLongest)} · {w.leave.length === 0 ? "no leave" : `${w.leave.length} leave · ${ratio!.toFixed(1)} days per credit`}
          {w.tentative && " · depends on a tentative holiday"}
        </span>
      </div>
      {depth >= 1 && <Strip days={days} window={w} animate={animate} />}
      {w.leave.length > 0 && (
        <p>
          <span className={k.muted}>file leave on </span>
          <span className={k.tint}>{leaveList(w)}</span>
        </p>
      )}
      {depth >= 2 && w.holidays.length > 0 && <p className={k.muted}>Thanks to {[...new Set(w.holidays.map((h) => h.name))].join(", ")}.</p>}
    </div>
  );
}

export default function EscapeView({ args }: SkillViewProps) {
  const start = useMemo(() => opening(args), [args]);
  const [mode, setMode] = useState<Mode>(start.mode);
  return (
    <>
      <Top name="Strategic Disappearance Plan" />
      <Modes label="Views" value={mode} options={MODES} onChange={setMode}>
        {mode === "holidays" ? <Holidays word={start.mode === "holidays" ? (start.rest[0] ?? "").toLowerCase() : ""} /> : <Planner args={start.rest} weekends={mode === "weekends"} initial={start.strategy} />}
      </Modes>
      <Next>
        <Cmd chip to="/payday">
          and payday?
        </Cmd>
        <Cmd chip to="/focus">
          until then, focus
        </Cmd>
      </Next>
    </>
  );
}

function Planner({ args, weekends, initial }: { args: string[]; weekends: boolean; initial?: Strategy }) {
  const { block, depth } = useBlock();
  const mounted = useMounted();
  const [settings, setSettings] = useStored<Settings>("act.escape", DEFAULTS, clean);
  const parsed = useMemo(() => parseArgs(args), [args]);
  const flagStrategy = typeof parsed.flags.strategy === "string" ? parseStrategy(parsed.flags.strategy) : undefined;
  const [chosenStrategy, setStrategy] = useState<Strategy>(initial ?? (flagStrategy && flagStrategy !== "zero" ? flagStrategy : "ghost"));
  const strategy: Strategy = weekends ? "zero" : chosenStrategy;
  const [budgetOverride] = useState(() => flagNumber(parsed.flags.budget, 0, 60));
  const [workweekOverride] = useState(() => (typeof parsed.flags.workweek === "string" ? parseWeekdays(parsed.flags.workweek) : undefined));
  const [selected, setSelected] = useState<Set<number> | null>(null);
  const [exported, setExported] = useState(false);

  // arguments win for this block until a control is changed; changes are saved
  const touched = useRef(new Set<string>());
  const effective: Settings = {
    ...settings,
    budget: budgetOverride !== undefined && !touched.current.has("budget") ? budgetOverride : settings.budget,
    workdays: workweekOverride && !touched.current.has("workdays") ? workweekOverride : settings.workdays,
  };
  const update = (patch: Partial<Settings>) => {
    for (const key of Object.keys(patch)) touched.current.add(key);
    setSettings((current) => ({ ...current, ...patch }));
  };

  const today = mounted ? todayLocal() : null;
  const range = useMemo(() => (today === null ? null : rangeFor(parsed.words, parsed.flags, today)), [today, parsed]);

  const blocked = parseDateList(`${effective.blocked} ${typeof parsed.flags.exclude === "string" ? parsed.flags.exclude : ""}`);
  const companyOff = parseDateList(effective.companyOff);
  const companyWork = parseDateList(effective.companyWork);
  const invalid = [...blocked.invalid, ...companyOff.invalid, ...companyWork.invalid];

  const rules: CalendarRules = useMemo(() => {
    const overrides: Record<string, "off" | "work"> = {};
    for (const d of companyWork.days) overrides[fromDay(d)] = "work";
    for (const d of companyOff.days) overrides[fromDay(d)] = "off";
    return { workdays: effective.workdays, holidays: HOLIDAYS, overrides, includeTentative: effective.tentative, blocked: blocked.days };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [effective.workdays.join(), effective.tentative, effective.blocked, effective.companyOff, effective.companyWork, parsed.flags.exclude]);

  const result = useMemo(
    () => (range ? plan({ rules, from: range.from, to: range.to, budget: effective.budget, strategy }) : null),
    [range, rules, effective.budget, strategy],
  );

  const objective = STRATEGIES.find((s) => s.id === strategy)!;
  const chosen = result?.chosen ?? [];
  const exportSet = selected ?? new Set(chosen.map((w) => w.start));
  const toExport = chosen.filter((w) => exportSet.has(w.start));
  const isLongest = (w: Window) => !!result?.longest && result.longest.start === w.start && result.longest.end === w.end;
  const pick = result?.pick;
  const efficientFind = pick && (efficiency(pick) ?? 0) >= 3.5;

  const exportICS = () => {
    const text = calendar(
      "Strategic Disappearance Plan",
      toExport.map((w) => ({
        start: w.start,
        end: w.end,
        summary: `Away: ${w.length} days off (${operation(w, isLongest(w))})`,
        description:
          w.leave.length > 0
            ? `File leave on ${leaveList(w)}. ${w.leave.length} leave credit${w.leave.length > 1 ? "s" : ""}. Planned with acltabontabon.com/escape`
            : "No leave needed. Planned with acltabontabon.com/escape",
      })),
      Date.now(),
    );
    download(`strategic-disappearance-${range?.year ?? "plan"}.ics`, text, "text/calendar;charset=utf-8");
    setExported(true);
  };

  const copyable = chosen.map((w) => `${rangeLabel(w.start, w.end)}: ${w.length} days off${w.leave.length ? `, file leave on ${leaveList(w)}` : ", no leave needed"}`).join("\n");

  const workweek = (
    <div className={k.field}>
      <span className={k.label}>Workweek</span>
      <div className={c.weekdays} role="group" aria-label="Working days">
        {[1, 2, 3, 4, 5, 6, 0].map((wd) => {
          const on = effective.workdays.includes(wd);
          return (
            <Button
              key={wd}
              pressed={on}
              label={`${WEEKDAYS[wd]} is a ${on ? "working" : "rest"} day`}
              onClick={() => {
                const next = on ? effective.workdays.filter((d) => d !== wd) : [...effective.workdays, wd].sort();
                if (next.length > 0) update({ workdays: next });
              }}
            >
              {WEEKDAYS[wd].slice(0, 2)}
            </Button>
          );
        })}
      </div>
    </div>
  );

  return (
    <>
      {weekends ? (
        <p className={k.muted}>Long weekends that cost no leave at all.</p>
      ) : (
        <div className={c.controls}>
          <div className={c.controlRow}>
            <Stepper label="Leave credits" value={effective.budget} min={0} max={60} onChange={(v) => update({ budget: v })} unit="days" />
            <Choice label="aim for" compact value={strategy} options={PLANS.map((s) => ({ value: s.id, label: s.hint, hint: s.objective }))} onChange={(v) => (setStrategy(v), setSelected(null))} />
          </div>
          <p className={k.muted}>{objective.label}: {objective.objective.charAt(0).toLowerCase() + objective.objective.slice(1)}</p>
        </div>
      )}
      <details className={c.details}>
        <summary>Your workweek and your employer's calendar</summary>
        {workweek}
        <div className={k.grid}>
          <TextField
            label="Can't file leave on"
            value={effective.blocked}
            onChange={(v) => update({ blocked: v })}
            placeholder="2027-04-01..2027-04-05, 2027-06-30"
            hint="Release weeks, audits, a wedding you are in."
          />
          <TextField label="Company gives these off" value={effective.companyOff} onChange={(v) => update({ companyOff: v })} placeholder="2027-12-29" hint="Counted as days off." />
          <TextField
            label="You work these holidays"
            value={effective.companyWork}
            onChange={(v) => update({ companyWork: v })}
            placeholder="2027-08-21"
            hint="Some employers do. Counted as working days."
          />
        </div>
        <Toggle checked={effective.tentative} onChange={(v) => update({ tentative: v })}>
          count tentative holidays as days off (they are always marked)
        </Toggle>
        {invalid.length > 0 && <Note tone="warn">I couldn't read {invalid.map((x) => `"${x}"`).join(", ")}. Dates look like 2027-04-09, ranges like 2027-04-01..2027-04-05.</Note>}
      </details>

      {!range || !result ? (
        <P dim>Reading the calendar…</P>
      ) : (
        <>
          <p className={k.muted}>
            Searching {range.label} · {effective.workdays.length === 5 && !effective.workdays.includes(0) && !effective.workdays.includes(6) ? "Mon–Fri" : effective.workdays.map((d) => WEEKDAYS[d]).join(" ")} ·{" "}
            {strategy === "zero" ? "no leave" : `${effective.budget} leave credit${effective.budget === 1 ? "" : "s"}`}
          </p>
          {range.notes.map((note) => (
            <Note key={note} tone="warn">
              {note}
            </Note>
          ))}

          {depth === 0 ? (
            <div>
              <p className={k.big}>
                {chosen.length === 0
                  ? "Nothing fits that budget. Try one more credit."
                  : `Found ${chosen.length} ${chosen.length === 1 ? "opportunity" : "opportunities"}. ${chosen.some((w) => w.leave.length) ? "File these dates." : "No leave needed."}`}
              </p>
              <ul className={k.catalog}>
                {chosen.map((w) => (
                  <li key={w.start}>
                    {rangeLabel(w.start, w.end)} · {w.length} days
                    {w.leave.length > 0 && <span className={k.tint}> · leave {leaveList(w)}</span>}
                  </li>
                ))}
              </ul>
            </div>
          ) : !pick ? (
            <Note tone="warn">
              {strategy === "zero" ? "No long weekends in that range. The calendar has been unkind." : effective.budget === 0 ? "With no leave credits, only the free long weekends are left." : "Nothing fits that budget in that range. One more credit usually does it."}
            </Note>
          ) : (
            <section aria-label="Recommended operation">
              <p className={k.label}>Recommended operation</p>
              <div className={c.sky} aria-hidden="true">
                <pre className={c.plane} data-fly key={`${pick.start}-${strategy}`}>
                  {PLANE.join("\n")}
                </pre>
              </div>
              <p className={c.operation}>
                {operation(pick, isLongest(pick))}
                {efficientFind && (
                  <span className={c.sparkle} aria-hidden="true">
                    {"  "}* . *
                  </span>
                )}
              </p>
              <p className={k.big}>{rangeLabel(pick.start, pick.end)}</p>
              <Strip days={result.days} window={pick} />
              <Stats
                rows={[
                  ["Consecutive days off", pick.length],
                  ["Leave credits consumed", pick.leave.length],
                  strategy === "ghost" && ["Leave credits remaining", effective.budget - pick.leave.length],
                  pick.leave.length > 0 && ["Days off per credit", efficiency(pick)!.toFixed(1)],
                ]}
              />
              {pick.leave.length > 0 && (
                <p>
                  <span className={k.muted}>File leave on </span>
                  <span className={k.tint}>{leaveList(pick)}</span>
                </p>
              )}
              <p>
                <span className={k.muted}>Status: </span>
                {verdict(pick)}
              </p>
              {depth >= 3 && <p className={k.flavor}>{pickOne(COMMENTARY, block.seed)}</p>}
            </section>
          )}

          {depth >= 1 && chosen.length > 1 && (
            <Section label={strategy === "zero" ? "every free long weekend" : "the plan"} meta={`${result.totalDays} days off · ${result.leaveUsed} of ${effective.budget} credits`}>
              {strategy !== "zero" && (
                <Stats
                  rows={[
                    ["Days off in these breaks", result.totalDays],
                    ["Leave credits consumed", result.leaveUsed],
                    ["Leave credits remaining", effective.budget - result.leaveUsed],
                    result.leaveUsed > 0 && ["Free days attached", result.totalDays - result.leaveUsed],
                    ["Longest break", Math.max(...chosen.map((w) => w.length))],
                  ]}
                />
              )}
              {chosen.map((w) => (
                <WindowCard key={w.start} w={w} days={result.days} isLongest={isLongest(w)} animate={false} depth={depth} />
              ))}
            </Section>
          )}

          {depth >= 2 && range.year && (
            <Section label={`${range.year} at a glance`}>
              <YearGrid days={result.days} chosen={chosen} year={range.year} />
              <Legend />
            </Section>
          )}
          {depth >= 1 && depth < 2 && <Legend />}

          {chosen.length > 0 && (
            <Section label="take it with you">
              {chosen.length > 1 && (
                <div className={k.choice}>
                  {chosen.map((w) => (
                    <Toggle
                      key={w.start}
                      checked={exportSet.has(w.start)}
                      onChange={(on) => {
                        const next = new Set(exportSet);
                        if (on) next.add(w.start);
                        else next.delete(w.start);
                        setSelected(next);
                      }}
                    >
                      {rangeLabel(w.start, w.end)}
                    </Toggle>
                  ))}
                </div>
              )}
              <Toolbar label="Export">
                <Button primary onClick={exportICS} disabled={toExport.length === 0}>
                  export {toExport.length === 1 ? "this break" : `${toExport.length} breaks`} as .ics
                </Button>
                <CopyButton text={copyable} label="copy the dates" />
              </Toolbar>
              {exported && <P dim>Calendar file saved. Importing it is between you and your calendar app.</P>}
            </Section>
          )}

          {depth >= 2 && (
            <Section label="assumptions">
              <ul className={k.catalog}>
                <li>Regular holidays and special non-working days are days off. Special working days are working days.</li>
                <li>Holidays that fall on a rest day stay there; the proclamations don't move them, so neither do I.</li>
                <li>Only national holidays. Your city or province may have more; add them under your employer's calendar.</li>
                <li>
                  Source:{" "}
                  {Object.entries(DATASET.years).map(([year, info], i) => (
                    <span key={year}>
                      {i > 0 && ", "}
                      <a className={k.accent} href={info.url} target="_blank" rel="noreferrer">
                        {info.proclamation}
                      </a>{" "}
                      ({year})
                    </span>
                  ))}
                  . Checked {DATASET.version}.
                </li>
              </ul>
            </Section>
          )}
        </>
      )}
    </>
  );
}
