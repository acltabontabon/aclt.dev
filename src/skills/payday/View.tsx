import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type RefObject } from "react";
import { useBlock } from "@/terminal/context";
import { Cmd } from "@/terminal/present";
import type { SkillViewProps } from "../catalog";
import { useMounted, useVisible } from "../hooks";
import { datedHolidays, isDayOff } from "../holidays/data";
import { shortDate, weekday } from "../lib/days";
import { useStored } from "../lib/storage";
import { Top } from "../ui";
import { Clock } from "./Clock";
import { Coast } from "./Coast";
import { cleanRule, dayMarks, endOfDay, locate, longWeekends, typicalLength, uncertainty, unproclaimed, type Cycle } from "./cycle";
import { RuleSentence } from "./Rule";
import { DEFAULT_RULE, WEEKDAY_NAMES, type Rule } from "./schedule";
import { Seascape } from "./Seascape";
import { hourLabel, hourPhrase, movedSentence, remarkFor, shiftLabel } from "./words";
import c from "./payday.module.css";

/**
 * Financial Respawn. One pay cycle is one day of the wallet: payday is
 * sunrise, the second half is night, the last 24 hours are the hour before
 * dawn. The countdown sits in that sky; the horizon under it is the cycle
 * itself; the coast below it is the paydays to come; the sentence under
 * that is the rule, editable where it stands.
 *
 * Everything is calculated from the rule (schedule.ts, cycle.ts): nothing
 * here knows, or implies, whether money has actually arrived.
 */

/** The time, refreshed every 30 seconds while visible: enough for everything but the clock itself. */
function useNowish(active: boolean) {
  const [now, setNow] = useState<number | null>(null);
  const visible = useVisible();
  useEffect(() => {
    if (!active) return;
    setNow(Date.now());
    if (!visible) return;
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, [active, visible]);
  const refresh = useCallback(() => setNow(Date.now() + 20), []);
  return [now, refresh] as const;
}

const SHOWN = [3, 5, 7, 7];

export default function PaydayView({ args }: SkillViewProps) {
  const { depth } = useBlock();
  const mounted = useMounted();
  const [rule, setStored] = useStored<Rule>("act.payday", DEFAULT_RULE, cleanRule);
  const [preview, setPreview] = useState<Rule | null>(null);
  const shown = preview ?? rule;
  const configure = /^(configure|config|setup|settings|rule)$/i.test(args[0] ?? "");
  const [now, refresh] = useNowish(mounted);
  const quiet = useRef<HTMLDivElement>(null);
  const [pointed, setPointed] = useState<number | null>(null);

  const cycle: Cycle | null = useMemo(() => (now === null ? null : locate(shown, now, 10)), [shown, now]);
  // the rule's own next payday, whatever is being previewed: new rules start from it
  const nextDay = useMemo(() => (now === null ? null : locate(rule, now, 1).next.nominal), [rule, now]);
  // opening a panel focuses (and so previews) the current choice: that isn't a preview of anything
  const ruleKey = JSON.stringify(rule);
  const previewRule = useCallback((next: Rule | null) => setPreview(next && JSON.stringify(next) !== ruleKey ? next : null), [ruleKey]);
  const setRule = useCallback(
    (next: Rule) => {
      setPreview(null);
      setStored(next);
    },
    [setStored],
  );

  return (
    <div className={c.payday}>
      <Top name="Financial Respawn" />
      {cycle ? (
        <Composition cycle={cycle} rule={shown} depth={depth} quiet={quiet} pointed={pointed} setPointed={setPointed} onArrive={refresh} previewing={preview !== null} />
      ) : (
        <div className={c.scene} aria-busy="true">
          <div className={c.canvasHold} />
          <div className={c.overlay}>
            <p className={c.kicker}>Next payday</p>
            <Clock to={null} />
          </div>
        </div>
      )}

      <RuleSentence rule={rule} setRule={setRule} onPreview={previewRule} today={cycle?.today ?? null} nextDay={nextDay} initiallyOpen={configure} />

      {cycle && <Ahead cycle={cycle} rule={shown} depth={depth} />}

      <div className={c.notes}>
        <p className={c.note}>
          A date calculated from your rule, not a deposit: whether it has landed is between you and your bank. Counting to {hourPhrase(rule.hour)}, on your clock.
        </p>
        {depth >= 2 && (
          <p className={c.note}>
            A day past the month's end means its last day: the 30th is the 28th in February, or the 29th in a leap year. Only proclaimed holidays move a payday;
            special working days are business days. Your employer's cut-off may differ.
          </p>
        )}
        <p className={c.note}>
          Only this rule is saved, in this browser. Never an amount, never an employer. <Cmd to="/privacy" className={c.link}>What's stored</Cmd>
        </p>
      </div>
    </div>
  );
}

function Composition({
  cycle,
  rule,
  depth,
  quiet,
  pointed,
  setPointed,
  onArrive,
  previewing,
}: {
  cycle: Cycle;
  rule: Rule;
  depth: number;
  quiet: RefObject<HTMLDivElement | null>;
  pointed: number | null;
  setPointed: (day: number | null) => void;
  onArrive: () => void;
  previewing: boolean;
}) {
  const { prev, next, stage, today, length } = cycle;
  const days = useMemo(() => dayMarks(rule, prev.day, next.day - 1), [rule, prev.day, next.day]);
  const marks = useMemo(() => days.map((d) => d.mark), [days]);
  const typical = typicalLength([cycle.length, ...cycle.later.map((p, i) => p.day - (i === 0 ? next.day : cycle.later[i - 1].day))]);
  const moved = shiftLabel(next);
  const unsure = unproclaimed(rule, next.day);

  const kicker =
    stage === "payday" ? (
      <>
        {shortDate(prev.day)} <span className={c.dim}>· by your rule</span>
      </>
    ) : (
      <>
        {stage === "eve" ? (next.day === today ? "Payday today" : "Payday tomorrow") : "Next payday"}
        <span className={c.dim}> · </span>
        <span className={c.nowrap}>{shortDate(next.day)}</span>
        {rule.hour > 0 && <span className={c.dim}>, {hourLabel(rule.hour)}</span>}
        {moved && (
          <span className={c.moved} title={movedSentence(next) ?? undefined}>
            {" "}
            · moved from {shortDate(next.nominal)}
          </span>
        )}
        {unsure && (
          <span className={c.unsure} title="That year's holidays aren't proclaimed yet: it may still move.">
            {" "}
            ?
          </span>
        )}
      </>
    );

  // the caption under the horizon: the day pointed at, or where today is
  const at = (day: number) => Math.min(1, Math.max(0, (day + 0.5 - prev.day) / length));
  const pointedInfo = (() => {
    if (pointed === null) return null;
    if (pointed === next.day) return { day: pointed, text: `${shortDate(pointed)} · the next payday` };
    if (pointed === prev.day) return { day: pointed, text: `${shortDate(pointed)} · ${stage === "payday" ? "payday, today" : "the last payday"}` };
    const info = days[pointed - prev.day];
    const what = pointed === today ? "today" : info?.mark === "holiday" ? info.name : info?.mark === "rest" ? `a rest day (${WEEKDAY_NAMES[weekday(pointed)]})` : "a business day";
    return { day: pointed, text: `${shortDate(pointed)} · ${what}` };
  })();
  const captionAt = pointedInfo ? at(pointedInfo.day) : cycle.progress;

  return (
    <section className={c.piece} data-stage={stage} data-previewing={previewing || undefined} aria-label="Next payday">
      <Seascape
        prevAt={cycle.prevAt}
        nextAt={cycle.nextAt}
        paydayEnd={endOfDay(prev.day)}
        firstDay={prev.day}
        length={length}
        marks={marks}
        quiet={quiet}
        onPoint={setPointed}
      >
        <div ref={quiet} className={c.overlay}>
          <p className={c.kicker}>{kicker}</p>
          {stage === "payday" ? (
            <>
              <p className={c.payword}>Payday.</p>
              {/* a div: the clock is a paragraph of its own */}
              <div className={c.after}>
                Next, {shortDate(next.day)}: <Clock to={cycle.nextAt} compact onArrive={onArrive} />
              </div>
            </>
          ) : (
            <Clock to={cycle.nextAt} onArrive={onArrive} />
          )}
        </div>
      </Seascape>
      <p className={c.caption}>
        <span className={c.capEnd}>
          {shortDate(prev.day)}
        </span>
        <span className={c.capMid} style={{ "--x": captionAt } as CSSProperties}>
          {pointedInfo ? pointedInfo.text : stage === "payday" ? "day 1, sunrise" : `day ${cycle.dayIndex} of ${length}`}
        </span>
        <span className={c.capEnd} data-next>
          {shortDate(next.day)}
        </span>
      </p>
      {depth >= 1 && <p className={c.remark}>{remarkFor(cycle, typical)}</p>}
    </section>
  );
}

/** The coast: the paydays after this one, and what's around them. */
function Ahead({ cycle, rule, depth }: { cycle: Cycle; rule: Rule; depth: number }) {
  const count = SHOWN[Math.min(3, depth)];
  const paydays = useMemo(() => [cycle.prev, cycle.next, ...cycle.later.slice(0, count)], [cycle.prev, cycle.next, cycle.later, count]);
  const first = paydays[0].day;
  const last = paydays[paydays.length - 1].day;
  const lengths = [cycle.length, ...cycle.later.map((p, i) => p.day - (i === 0 ? cycle.next.day : cycle.later[i - 1].day))];
  const typical = typicalLength(lengths);
  const breaks = useMemo(() => longWeekends(rule, first, last), [rule, first, last]);
  const holidays = useMemo(
    () => (rule.holidays ? datedHolidays().filter((h) => h.status === "confirmed" && isDayOff(h) && h.day >= first && h.day <= last).map((h) => ({ day: h.day, name: h.name })) : []),
    [rule.holidays, first, last],
  );
  const doubt = uncertainty(rule, cycle.today, last);
  const unsure = useCallback((day: number) => unproclaimed(rule, day), [rule]);

  return (
    <>
      <Coast paydays={paydays} today={cycle.today} typical={typical} breaks={breaks} holidays={holidays} unsure={unsure} />
      {(doubt.pending.length > 0 || doubt.beyond !== null) && (
        <p className={c.doubt}>
          {doubt.pending.map((p) => (
            <span key={p.year}>
              {p.names.length > 1 ? `${p.names.slice(0, -1).join(", ")} and ${p.names[p.names.length - 1]}` : p.names[0]} {p.year} {p.names.length === 1 ? "still awaits its date" : "still await their dates"}: a payday beside{" "}
              {p.names.length === 1 ? "it" : "one"} may yet move.{" "}
            </span>
          ))}
          {doubt.beyond !== null && <span>Holidays after {doubt.beyond} aren't proclaimed yet, so paydays marked ? only step around rest days. </span>}
          <Cmd to="/holidays" className={c.link}>
            The proclamations
          </Cmd>
        </p>
      )}
    </>
  );
}
