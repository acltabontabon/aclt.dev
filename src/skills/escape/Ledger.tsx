import type { CSSProperties, ReactNode } from "react";
import { useTween } from "../hooks";
import type { Ledger as LedgerData, Parts } from "./tally";
import { plural } from "./words";
import s from "./escape.module.css";

/**
 * The result, as an equation you can read from across the room: so many
 * leave days in, so many days away out. Under it, the year it buys, drawn
 * (the ribbon), and one line of facts. The arithmetic itself is folded
 * away: the anatomy (one tick per day away, grouped into the breaks you
 * file leave for and the long weekends that cost nothing, every date once),
 * the ratio said over the breaks it is computed from, and whatever else the
 * page wants to show there.
 */

function Num({ value, kind }: { value: number; kind: "leave" | "free" }) {
  const shown = useTween(value);
  return (
    <span className={s.eqNum} data-kind={kind} aria-hidden="true">
      {shown}
    </span>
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
  data,
  spent,
  available,
  range,
  restWord,
  protectedCredits = 0,
  tentative,
  remark,
  ribbon,
  adds,
  children,
}: {
  data: LedgerData;
  /** Credits the plan spends. */
  spent: number;
  /** Credits it could have spent. */
  available: number;
  /** "the next 12 months" */
  range: string;
  restWord: string;
  /** Credits the plan leaves alone on purpose (kept back, or not worth spending). */
  protectedCredits?: number;
  tentative: boolean;
  remark?: string;
  /** The year, drawn. */
  ribbon?: ReactNode;
  /** More arithmetic, inside "how this adds up". */
  adds?: ReactNode;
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
  const over = range === "the next 12 months" ? "over the next 12 months" : `in ${range}`;
  return (
    <div className={s.ledger}>
      <p className={s.equation} aria-live="polite" aria-atomic="true">
        <span className={s.eqSide}>
          <Num value={spent} kind="leave" />
          <span className={s.eqUnit}>
            <span className={s.sr}>{spent} </span>
            {spent === 1 ? "leave day" : "leave days"}
          </span>
        </span>
        <span className={s.eqArrow} aria-hidden="true">
          <i />
        </span>
        <span className={s.eqSide} data-out>
          <Num value={total} kind="free" />
          <span className={s.eqUnit}>
            <span className={s.sr}>become {total} </span>
            {total === 1 ? "day away" : "days away"}
            {tentative && (
              <sup className={s.dagger} title="Some of these days rest on a holiday that isn't proclaimed yet">
                †
              </sup>
            )}
          </span>
        </span>
      </p>
      {ribbon}
      {breaks > 0 && (
        <p className={s.across}>
          {breaks === 1 ? `One unbroken stretch ${over}` : `${breaks} breaks ${over}`}
          {data.baseline > 0 && (
            <>
              <span className={s.sep}> · </span>
              {data.baseline} of the days were yours anyway
            </>
          )}
          {data.perCredit !== null && spent > 0 && (
            <>
              <span className={s.sep}> · </span>
              each leave day added <b>{data.perCredit.toFixed(1)}</b>
            </>
          )}
          {protectedCredits > 0 && (
            <>
              <span className={s.sep}> · </span>
              {protectedCredits} {protectedCredits === 1 ? "credit" : "credits"} protected
            </>
          )}
          {available > spent + protectedCredits && (
            <>
              <span className={s.sep}> · </span>
              {available - spent - protectedCredits} unused
            </>
          )}
        </p>
      )}
      {remark && <p className={s.remarkLine}>{remark}</p>}
      {children}
      {total > 0 && (
        <details className={s.adds}>
          <summary>how this adds up</summary>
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
          {data.perCredit !== null && spent > 0 && (
            <p className={s.ratio}>
              <b>{data.perCredit.toFixed(1)}</b> = ({total} days away − {data.baseline} you'd have anyway) ÷ {spent} leave {spent === 1 ? "day" : "days"}
              <span className={s.dim}>
                {" "}
                A plain weekend is two days off but not a break; join a Friday to it and all three count, which is why a leave day can add more than itself.
                {data.ratio !== null && data.ratio.toFixed(1) !== data.perCredit.toFixed(1) && ` Counted over the breaks you file for alone it would be ${data.ratio.toFixed(1)}, but some of those days were in long weekends you had anyway.`}
              </span>
            </p>
          )}
          {adds}
        </details>
      )}
    </div>
  );
}
