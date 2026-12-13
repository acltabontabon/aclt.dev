import { useMemo } from "react";
import { useBlock } from "@/terminal/context";
import { Cmd, Next, P, Section } from "@/terminal/present";
import type { SkillViewProps } from "../catalog";
import { useMounted, useNow, useTicker } from "../hooks";
import { coveredYears } from "../holidays/data";
import { dateOf, fromDay, isISODate, monthOf, shortDate, todayLocal, toDay, WEEKDAYS, yearOf } from "../lib/days";
import { isRecord, useStored } from "../lib/storage";
import { Bar, Button, Choice, Flavor, Note, Stepper, Toggle } from "../ui";
import { DEFAULT_RULE, describeRule, previous, split, upcoming, WEEKDAY_NAMES, type Adjust, type Payday, type Rule, type Schedule } from "./schedule";
import k from "../skills.module.css";
import c from "./payday.module.css";

const FLAVOR = [
  "Calculating time until financial respawn...",
  "Checking remaining economic stamina...",
  "Subscription services are circling...",
  "Your next side project remains financially possible.",
  "Survival mode enabled until the next payroll event.",
  "Economic recovery remains eventually consistent...",
];

const SPIN = ["|", "/", "-", "\\"];

const isInt = (v: unknown, min: number, max: number): v is number => typeof v === "number" && Number.isInteger(v) && v >= min && v <= max;

function cleanSchedule(raw: unknown): Schedule | undefined {
  if (!isRecord(raw)) return undefined;
  const day = (v: unknown) => (v === "last" ? "last" : isInt(v, 1, 31) ? v : undefined);
  switch (raw.kind) {
    case "semi-monthly": {
      const first = isInt(raw.first, 1, 31) ? raw.first : undefined;
      const second = day(raw.second);
      return first !== undefined && second !== undefined ? { kind: "semi-monthly", first, second } : undefined;
    }
    case "monthly": {
      const d = day(raw.day);
      return d !== undefined ? { kind: "monthly", day: d } : undefined;
    }
    case "biweekly":
      return isInt(raw.anchor, 0, 200_000) ? { kind: "biweekly", anchor: raw.anchor } : undefined;
    case "weekly":
      return isInt(raw.weekday, 0, 6) ? { kind: "weekly", weekday: raw.weekday } : undefined;
    default:
      return undefined;
  }
}

/** Only the rule is stored: no amounts, no employer. */
function clean(raw: unknown): Rule | undefined {
  if (!isRecord(raw)) return undefined;
  const schedule = cleanSchedule(raw.schedule) ?? DEFAULT_RULE.schedule;
  const adjust: Adjust = raw.adjust === "previous" || raw.adjust === "next" || raw.adjust === "none" ? raw.adjust : DEFAULT_RULE.adjust;
  const restDays = Array.isArray(raw.restDays) ? [...new Set(raw.restDays.filter((d): d is number => isInt(d, 0, 6)))].sort() : DEFAULT_RULE.restDays;
  return {
    schedule,
    adjust,
    restDays: restDays.length < 7 ? restDays : DEFAULT_RULE.restDays,
    holidays: typeof raw.holidays === "boolean" ? raw.holidays : DEFAULT_RULE.holidays,
    hour: isInt(raw.hour, 0, 23) ? raw.hour : DEFAULT_RULE.hour,
  };
}

/** The moment a payday "arrives", in the visitor's own clock. */
const arrival = (day: number, hour: number) => new Date(yearOf(day), monthOf(day) - 1, dateOf(day), hour).getTime();

function movedNote(p: Payday): string | null {
  if (p.day === p.nominal) return null;
  return `moved from ${shortDate(p.nominal)} (${p.reason})`;
}

function Config({ rule, setRule, today }: { rule: Rule; setRule: (patch: Partial<Rule>) => void; today: number | null }) {
  const s = rule.schedule;
  const setSchedule = (schedule: Schedule) => setRule({ schedule });
  const switchKind = (kind: Schedule["kind"]) => {
    if (kind === s.kind) return;
    if (kind === "semi-monthly") setSchedule({ kind, first: 15, second: "last" });
    else if (kind === "monthly") setSchedule({ kind, day: "last" });
    else if (kind === "weekly") setSchedule({ kind, weekday: 5 });
    else setSchedule({ kind, anchor: today ?? toDay("2027-01-08") });
  };
  return (
    <div className={c.config}>
      <Choice
        label="Schedule"
        value={s.kind}
        onChange={switchKind}
        options={[
          { value: "semi-monthly", label: "twice a month", hint: "Two fixed days every month, like the 15th and the last day." },
          { value: "monthly", label: "monthly", hint: "One fixed day every month." },
          { value: "biweekly", label: "every 2 weeks", hint: "Every 14 days, counted from a payday you know." },
          { value: "weekly", label: "weekly", hint: "The same weekday every week." },
        ]}
      />
      {s.kind === "semi-monthly" && (
        <div className={c.row}>
          <Stepper label="First payday" value={s.first} min={1} max={s.second === "last" ? 30 : s.second - 1} onChange={(v) => setSchedule({ ...s, first: v })} />
          <Choice
            label="Second payday"
            compact
            value={s.second === "last" ? "last" : "day"}
            onChange={(v) => setSchedule({ ...s, second: v === "last" ? "last" : Math.min(31, Math.max(s.first + 1, 25)) })}
            options={[
              { value: "last", label: "last day" },
              { value: "day", label: "a fixed day" },
            ]}
          />
          {s.second !== "last" && <Stepper label="Second day" value={s.second} min={s.first + 1} max={31} onChange={(v) => setSchedule({ ...s, second: v })} />}
        </div>
      )}
      {s.kind === "monthly" && (
        <div className={c.row}>
          <Choice
            label="Payday"
            compact
            value={s.day === "last" ? "last" : "day"}
            onChange={(v) => setSchedule({ kind: "monthly", day: v === "last" ? "last" : 25 })}
            options={[
              { value: "last", label: "last day" },
              { value: "day", label: "a fixed day" },
            ]}
          />
          {s.day !== "last" && <Stepper label="Day" value={s.day} min={1} max={31} onChange={(v) => setSchedule({ kind: "monthly", day: v })} />}
        </div>
      )}
      {s.kind === "biweekly" && (
        <label className={k.field}>
          <span className={k.label}>A payday you know</span>
          <input
            className={c.date}
            type="date"
            value={fromDay(s.anchor)}
            onChange={(e) => isISODate(e.target.value) && setSchedule({ kind: "biweekly", anchor: toDay(e.target.value) })}
          />
          <span className={k.hint}>Any past or future payday. The rest are every 14 days from it.</span>
        </label>
      )}
      {s.kind === "weekly" && (
        <Choice
          label="Payday"
          compact
          value={String(s.weekday)}
          onChange={(v) => setSchedule({ kind: "weekly", weekday: Number(v) })}
          options={[1, 2, 3, 4, 5, 6, 0].map((d) => ({ value: String(d), label: WEEKDAYS[d] }))}
        />
      )}

      <Choice
        label="When it lands on a rest day or holiday"
        value={rule.adjust}
        onChange={(adjust) => setRule({ adjust })}
        options={[
          { value: "previous", label: "business day before", hint: "Common in the Philippines: paid early rather than late." },
          { value: "next", label: "business day after", hint: "Paid on the first business day after." },
          { value: "none", label: "don't move it", hint: "Paid on the date itself, rest day or not (some banks credit on weekends)." },
        ]}
      />
      <div className={k.field}>
        <span className={k.label}>Rest days</span>
        <div className={c.weekdays} role="group" aria-label="Rest days">
          {[1, 2, 3, 4, 5, 6, 0].map((wd) => {
            const on = rule.restDays.includes(wd);
            return (
              <Button
                key={wd}
                pressed={on}
                label={`${WEEKDAY_NAMES[wd]} is ${on ? "a rest day" : "a business day"}`}
                onClick={() => {
                  const next = on ? rule.restDays.filter((d) => d !== wd) : [...rule.restDays, wd].sort();
                  if (next.length < 7) setRule({ restDays: next });
                }}
              >
                {WEEKDAYS[wd].slice(0, 2)}
              </Button>
            );
          })}
        </div>
      </div>
      <Toggle checked={rule.holidays} onChange={(holidays) => setRule({ holidays })}>
        Philippine regular holidays and special non-working days aren't business days
      </Toggle>
      <Stepper label="Money usually arrives at" value={rule.hour} min={0} max={23} onChange={(hour) => setRule({ hour })} unit=":00" />
    </div>
  );
}

export default function PaydayView({ args }: SkillViewProps) {
  const { depth } = useBlock();
  const mounted = useMounted();
  const [rule, setStored] = useStored<Rule>("act.payday", DEFAULT_RULE, clean);
  const setRule = (patch: Partial<Rule>) => setStored((r) => ({ ...r, ...patch }));
  const configure = /^(configure|config|setup|settings)$/i.test(args[0] ?? "");
  const now = useNow(1000);
  const spin = useTicker(250, mounted);

  const today = mounted && now !== null ? todayLocal(new Date(now)) : null;
  const list = useMemo(() => (today === null ? [] : upcoming(rule, today - 1, 8)), [rule, today]);

  // the next payday that hasn't arrived yet, and the one before it
  const nextIndex = now === null ? -1 : list.findIndex((p) => arrival(p.day, rule.hour) > now);
  const next = nextIndex >= 0 ? list[nextIndex] : undefined;
  const prev = nextIndex > 0 ? list[nextIndex - 1] : next && today !== null ? previous(rule, next.day) : undefined;
  const nextAt = next ? arrival(next.day, rule.hour) : null;
  const prevAt = prev ? arrival(prev.day, rule.hour) : null;
  const left = nextAt !== null && now !== null ? split(nextAt - now) : null;
  const cycle = nextAt !== null && prevAt !== null && now !== null ? Math.min(1, Math.max(0, (now - prevAt) / (nextAt - prevAt))) : null;
  const paidToday = today !== null && list.some((p) => p.day === today && now !== null && arrival(p.day, rule.hour) <= now);

  const lastCovered = Math.max(...coveredYears());
  const beyondData = rule.holidays && next && yearOf(next.day) > lastCovered;
  const later = nextIndex >= 0 ? list.slice(nextIndex + 1, nextIndex + (depth >= 2 ? 7 : 4)) : [];

  return (
    <>
      <div>
        <p className={k.banner}>FINANCIAL RESPAWN</p>
        <p className={k.muted}>Counts down to your next payday, by the rule you set. No amounts, no employer, nothing leaves your browser.</p>
      </div>

      {!left || !next ? (
        <P dim>Checking the calendar…</P>
      ) : (
        <section className={c.hero} aria-label="Next payday">
          {paidToday && <Note tone="ok">Payday is today. Respawn complete.</Note>}
          <p className={k.muted}>Next payday in</p>
          <p className={c.countdown} role="timer" aria-live="off" aria-label={`${left.days} days, ${left.hours} hours, ${left.minutes} minutes`}>
            <span>
              {left.days}
              <span className={c.unit}>d</span>
            </span>
            <span>
              {String(left.hours).padStart(2, "0")}
              <span className={c.unit}>h</span>
            </span>
            <span>
              {String(left.minutes).padStart(2, "0")}
              <span className={c.unit}>m</span>
            </span>
            {depth >= 1 && (
              <span>
                {String(left.seconds).padStart(2, "0")}
                <span className={c.unit}>s</span>
              </span>
            )}
          </p>
          <p className={c.when}>
            {shortDate(next.day, true)}
            {rule.hour > 0 && <span className={k.muted}> · around {String(rule.hour).padStart(2, "0")}:00</span>}
            {movedNote(next) && <span className={c.moved}> · {movedNote(next)}</span>}
          </p>

          {cycle !== null && prev && depth >= 1 && (
            <div className={c.respawn} aria-label={`${Math.round(cycle * 100)}% through the pay cycle that started ${shortDate(prev.day)}`} role="img">
              <span className={c.meter} aria-hidden="true">
                <span className={c.meterLabel}>RESPAWN</span>
                <Bar value={cycle} max={1} width={20} />
                <span className={c.meterValue}>
                  {Math.floor(cycle * 100)}%
                  {mounted && (
                    <>
                      {" "}
                      <span className={c.spinner}>{SPIN[spin % SPIN.length]}</span>
                    </>
                  )}
                </span>
              </span>
              <span className={c.meter} aria-hidden="true">
                <span className={c.meterLabel}>STAMINA</span>
                <span className={`${k.bar} ${c.stamina}`}>[{"=".repeat(Math.round((1 - cycle) * 18)).padEnd(18, "-")}]</span>
                <span className={c.meterValue}>since {shortDate(prev.day)}</span>
              </span>
            </div>
          )}
        </section>
      )}

      <p className={c.rule}>
        <span className={k.label}>Rule </span>
        {describeRule(rule)}
      </p>
      {beyondData && (
        <Note tone="warn">
          Philippine holidays after {lastCovered} haven't been proclaimed yet, so this payday only accounts for rest days. It may still move.
        </Note>
      )}

      <details className={c.details} open={configure || undefined}>
        <summary>Configure the rule</summary>
        <Config rule={rule} setRule={setRule} today={today} />
        <P dim>Only this rule is saved, in your browser. It never asks how much, or who pays.</P>
      </details>

      {depth >= 1 && later.length > 0 && (
        <Section label="after that">
          <ul className={c.list}>
            {later.map((p) => (
              <li key={p.day}>
                <span className={c.listDate}>{shortDate(p.day, true)}</span>
                {movedNote(p) && <span className={c.moved}>{movedNote(p)}</span>}
              </li>
            ))}
          </ul>
        </Section>
      )}

      {depth >= 2 && (
        <P dim>
          Days past a month's end mean its last day (the 30th in February is the 28th, or the 29th in a leap year). Special working days count as business days.
          Holidays still awaiting a proclamation aren't counted until they have a date.
        </P>
      )}
      {depth >= 1 && <Flavor lines={FLAVOR.slice(0, 3)} />}
      {depth >= 3 && <Flavor lines={FLAVOR.slice(3)} salt={4} />}

      <Next>
        {!configure && (
          <Cmd chip to="/payday configure">
            change the rule
          </Cmd>
        )}
        <Cmd chip to="/holidays next">
          next holiday
        </Cmd>
        <Cmd chip to="/escape">
          plan the escape it funds
        </Cmd>
      </Next>
    </>
  );
}
