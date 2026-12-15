import type { CSSProperties, ReactNode } from "react";
import { useTween } from "../hooks";
import type { Ledger as LedgerData, Parts } from "./tally";
import { plural } from "./words";
import s from "./escape.module.css";

/**
 * The opening result: what it costs and what it buys, set large, then
 * exactly where every day of it comes from. The anatomy under the numbers
 * is the arithmetic drawn: one tick per day away, grouped into the breaks
 * you file leave for and the long weekends that cost nothing, coloured and
 * textured by what each day is. Every date appears once, so the ticks add
 * up to the big number, and the ratio is said over the breaks it is
 * computed from, never over the free ones.
 */

function Figure({ value, unit, kind, pre }: { value: number; unit: ReactNode; kind: "leave" | "free" | "maybe"; pre?: string }) {
  const shown = useTween(value);
  return (
    <p className={s.figure} data-kind={kind}>
      <span className={s.num} aria-hidden="true">
        {pre}
        {shown}
      </span>
      <span className={s.unit}>
        <span className={s.sr}>
          {pre}
          {value}{" "}
        </span>
        {unit}
      </span>
    </p>
  );
}

type Kind = "leave" | "holiday" | "tentative" | "company" | "rest";

const segmentsOf = (p: Parts): [Kind, number][] =>
  (
    [
      ["leave", p.leave],
      ["holiday", p.holidays - p.tentative],
      ["tentative", p.tentative],
      ["company", p.company],
      ["rest", p.rest],
    ] as [Kind, number][]
  ).filter(([, n]) => n > 0);

function Group({ parts, label, quiet }: { parts: Parts; label: ReactNode; quiet?: boolean }) {
  return (
    <div className={s.anatGroup} style={{ "--g": parts.days } as CSSProperties} data-quiet={quiet || undefined}>
      <div className={s.anatBar} aria-hidden="true">
        {segmentsOf(parts).map(([kind, n]) => (
          <span key={kind} className={s.anatSeg} data-part={kind} style={{ "--n": n } as CSSProperties} />
        ))}
      </div>
      <p className={s.anatLabel}>{label}</p>
    </div>
  );
}

export function Ledger({
  kicker,
  data,
  spent,
  available,
  composition,
  range,
  restWord,
  possible,
  tentative,
  remark,
  children,
}: {
  kicker: ReactNode;
  data: LedgerData;
  /** Credits the plan spends. */
  spent: number;
  /** Credits it could have spent. */
  available: number;
  /** "13 vacation + 1 birthday", when more than one kind is spent. */
  composition?: string;
  /** "the next 12 months" */
  range: string;
  restWord: string;
  /** Conditional days on top: never in the totals. */
  possible?: number;
  tentative: boolean;
  remark?: string;
  children?: ReactNode;
}) {
  const { paid, free, total } = data;
  const breaks = paid.breaks + free.breaks;
  const all: Parts = {
    days: total,
    breaks,
    leave: paid.leave,
    rest: paid.rest + free.rest,
    holidays: paid.holidays + free.holidays,
    tentative: paid.tentative + free.tentative,
    company: paid.company + free.company,
  };
  const rest = restWord === "weekend" ? "weekend day" : "rest day";
  const key = (
    [
      ["leave", all.leave, plural(all.leave, "leave day")],
      ["holiday", all.holidays - all.tentative, plural(all.holidays - all.tentative, "holiday")],
      ["tentative", all.tentative, `${all.tentative} not proclaimed yet`],
      ["company", all.company, plural(all.company, "company day off", "company days off")],
      ["rest", all.rest, plural(all.rest, rest)],
    ] as [Kind, number, string][]
  ).filter(([, n]) => n > 0);
  return (
    <div className={s.ledger}>
      <div className={s.kicker}>{kicker}</div>
      <div className={s.figures} aria-live="polite" aria-atomic="true">
        <Figure value={spent} kind="leave" unit={<>{spent < available ? `of ${available} leave credits.` : spent === 1 ? "leave credit." : "leave credits."}</>} />
        <Figure
          value={total}
          kind="free"
          unit={
            <>
              {total === 1 ? "day away." : "days away."}
              {tentative && (
                <sup className={s.dagger} title="Some of these days rest on a holiday that isn't proclaimed yet">
                  †
                </sup>
              )}
            </>
          }
        />
        {possible !== undefined && possible > 0 && <Figure value={possible} pre="+" kind="maybe" unit={`possible day${possible === 1 ? "" : "s"}, if things happen.`} />}
      </div>
      {breaks > 0 && (
        <p className={s.across}>
          {breaks === 1 ? `In one unbroken stretch, ${range === "the next 12 months" ? "over the next 12 months" : `in ${range}`}.` : `Across ${breaks} separate breaks ${range === "the next 12 months" ? "over the next 12 months" : `in ${range}`}.`}
          {composition && <span className={s.dim}> Leave spent: {composition}.</span>}
        </p>
      )}
      {total > 0 && (
        <div className={s.anatomy}>
          <div className={s.anatGroups} role="img" aria-label={`${total} days away: ${key.map(([, , t]) => t).join(", ")}.`}>
            {paid.days > 0 && <Group parts={paid} label={<><b>{paid.days}</b> in {plural(paid.breaks, "break")} you file leave for</>} />}
            {free.days > 0 && <Group parts={free} quiet label={<><b>{free.days}</b> in {plural(free.breaks, "long weekend")} that {free.breaks === 1 ? "costs" : "cost"} nothing</>} />}
          </div>
          <p className={s.anatKey}>
            {key.map(([k, , text]) => (
              <span key={k} data-part={k}>
                <i aria-hidden="true" /> {text}
              </span>
            ))}
            <span className={s.dim}>every date counted once</span>
          </p>
        </div>
      )}
      {data.ratio !== null && paid.breaks > 0 && (
        <p className={s.ratio}>
          <b>{data.ratio.toFixed(1)}</b> days away for every credit
          <span className={s.dim}>
            {" "}
            ({paid.days} ÷ {spent}, over the {paid.breaks === 1 ? "break" : `${paid.breaks} breaks`} you file for{free.breaks > 0 ? "; the free long weekends aren't in it" : ""})
          </span>
        </p>
      )}
      {remark && <p className={s.remarkLine}>{remark}</p>}
      {children}
    </div>
  );
}
