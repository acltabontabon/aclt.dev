import type { CSSProperties, ReactNode } from "react";
import { useTween } from "../hooks";
import type { Ledger as LedgerData, Parts } from "./tally";
import { plural } from "./words";
import s from "./escape.module.css";

/** Keep vacation balance, actual leave spent and total days away distinct. */
function Total({ value }: { value: number }) {
  const shown = useTween(value);
  return <span className={s.eqNum} aria-hidden="true">{shown}</span>;
}

/** A paper plane following a dotted route between the two numbers. */
function Flight({ trip }: { trip: number }) {
  // keyed by the total, so a new answer flies in once instead of the old one blinking
  return (
    <span className={s.flight} aria-hidden="true">
      <svg key={trip} viewBox="0 0 160 48" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
        <path className={s.route} strokeDasharray="1 5" d="M1 30C36 30 83 7 65 6C44 5 46 55 92 35L125 20" />
        <path className={s.plane} d="M126 17L157 5L143 33L138 21L126 17ZM138 21L157 5M138 21L136 29L141 26" />
      </svg>
      {/* where it's headed: a small island, a palm, the sun over it */}
      <svg key={`i${trip}`} className={s.island} viewBox="0 0 44 34" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round">
        <circle className={s.islandSun} cx="11" cy="9" r="3.4" />
        <path d="M5 27Q22 17 39 27" />
        <path className={s.palm} d="M24 23Q22.5 15 26 9M26 9Q20 6 15.5 10.5M26 9Q31 5 36 8.5M26 9Q22.5 11 21.5 16M26 9Q30.5 10 32 15" />
        <path className={s.islandWater} strokeDasharray="2 3" d="M1 31H43" />
      </svg>
    </span>
  );
}

/**
 * The arithmetic, drawn: (days away − days you'd have anyway) ÷ leave days =
 * what each leave day buys. Beside it, why that can be more than one: a
 * Friday of leave and a weekend are three days away.
 */
function Sum({ total, baseline, spent, each }: { total: number; baseline: number; spent: number; each: number }) {
  const term = (n: ReactNode, label: string, kind?: string) => (
    <span className={s.term} data-k={kind}>
      <b>{n}</b>
      <small>{label}</small>
    </span>
  );
  return (
    <div className={s.sum}>
      <p className={s.sumLine} role="img" aria-label={`(${total} days away minus ${baseline} you'd have anyway) divided by ${spent} leave days is ${each.toFixed(1)} days away per leave day`}>
        <span className={s.paren} aria-hidden="true">(</span>
        {term(total, "days away")}
        <span className={s.op} aria-hidden="true">−</span>
        {term(baseline, "yours anyway", "free")}
        <span className={s.paren} aria-hidden="true">)</span>
        <span className={s.op} aria-hidden="true">÷</span>
        {term(spent, spent === 1 ? "leave day" : "leave days", "leave")}
        <span className={s.op} aria-hidden="true">=</span>
        {term(each.toFixed(1), "per leave day", "each")}
      </p>
      <figure className={s.why} aria-label="Why: one leave day on a Friday plus a weekend is three days away">
        <svg viewBox="0 0 66 26" aria-hidden="true">
          <rect x="1" y="7" width="19" height="13" rx="2" className={s.whyLeave} />
          <rect x="23.5" y="7" width="19" height="13" rx="2" className={s.whyRest} />
          <rect x="46" y="7" width="19" height="13" rx="2" className={s.whyRest} />
          <text x="10.5" y="16.6">F</text>
          <text x="33" y="16.6">S</text>
          <text x="55.5" y="16.6">S</text>
          <path d="M1 3.5V1.5H65V3.5" className={s.whyBrace} />
        </svg>
        <figcaption>1 leave day + a weekend = 3 days away</figcaption>
      </figure>
    </div>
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
  restWord,
  protectedCredits = 0,
  tentative,
  remark,
  ribbon,
  adds,
  spend,
  protectedWord = "kept back",
  children,
}: {
  data: LedgerData;
  /** Credits the plan spends. */
  spent: number;
  /** Credits it could have spent. */
  available: number;
  restWord: string;
  /** Credits the plan leaves alone on purpose (kept back, or not worth spending). */
  protectedCredits?: number;
  tentative: boolean;
  remark?: string;
  /** The year, drawn. */
  ribbon?: ReactNode;
  /** More arithmetic, inside "how this adds up". */
  adds?: ReactNode;
  /** One month planned: how much of the balance it spends. */
  spend?: ReactNode;
  /** What credits left alone are called: "kept back", or "kept for other months". */
  protectedWord?: string;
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
      <div className={s.equation}>
        <p className={s.outcome} data-side="in">
          <Total value={spent} />
          <span className={s.eqUnit}>{spent === 1 ? "leave day" : "leave days"}</span>
        </p>
        <Flight trip={total} />
        <p className={s.outcome} aria-live="polite" aria-atomic="true">
          <Total value={total} />
          <span className={s.eqUnit}>
            <span className={s.sr}>{total} </span>
            {total === 1 ? "day away" : "days away"}
            {tentative && <sup className={s.dagger} title="Some days depend on a holiday that isn't proclaimed yet">†</sup>}
          </span>
          <span className={s.sr}> across {plural(breaks, "break")} using {plural(spent, "leave day")}</span>
        </p>
      </div>
      <p className={s.across}>
        <span>{plural(breaks, "break")}</span>
        {data.baseline > 0 && <span>{plural(data.baseline, "day")} already off without leave</span>}
        {protectedCredits > 0 && <span>{plural(protectedCredits, "credit")} {protectedWord}</span>}
        {available > spent + protectedCredits && <span>{available - spent - protectedCredits} unused</span>}
      </p>
      {spend}
      {ribbon}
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
          {data.perCredit !== null && spent > 0 && <Sum total={total} baseline={data.baseline} spent={spent} each={data.perCredit} />}
          {adds}
          {remark && <p className={s.remarkLine}>{remark}</p>}
        </details>
      )}
    </div>
  );
}
