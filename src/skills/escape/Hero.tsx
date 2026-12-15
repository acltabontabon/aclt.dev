import type { ReactNode } from "react";
import { useTween } from "../hooks";
import s from "./escape.module.css";

function Figure({ value, unit, kind, mark, prefix = "" }: { value: number; unit: string; kind: "leave" | "free" | "maybe"; mark?: ReactNode; prefix?: string }) {
  const shown = useTween(value);
  return (
    <p className={s.figure} data-kind={kind}>
      <span className={s.num} aria-hidden="true">
        {prefix}
        {shown}
      </span>
      <span className={s.unit} aria-hidden="true">
        {unit}
        {mark}
      </span>
      <span className={s.sr}>
        {prefix}
        {value} {unit}
      </span>
    </p>
  );
}

/**
 * The two numbers that matter, set large: what it costs and what it buys.
 * Everything else on the page explains these two. HR's Final Boss adds a
 * third, dotted and smaller, that is only ever a what-if.
 */
export function Hero({
  kicker,
  leave,
  days,
  tentative,
  composition,
  possible,
  children,
}: {
  kicker: ReactNode;
  leave: number;
  days: number;
  /** Some of the days rest on a holiday that isn't proclaimed yet. */
  tentative: boolean;
  /** "13 vacation + 1 birthday", when more than one kind is spent. */
  composition?: string;
  /** Conditional days on top: never part of the totals. */
  possible?: number;
  children?: ReactNode;
}) {
  return (
    <div className={s.hero}>
      <p className={s.kicker}>{kicker}</p>
      <div className={s.figures} aria-live="polite" aria-atomic="true">
        <Figure value={leave} unit={leave === 1 ? "day of leave." : "days of leave."} kind="leave" />
        {composition && (
          <p className={s.composition}>
            <span />
            <span>{composition}</span>
          </p>
        )}
        <Figure
          value={days}
          unit={days === 1 ? "day of freedom." : "days of freedom."}
          kind="free"
          mark={
            tentative ? (
              <sup className={s.dagger} title="Some of these days rest on a holiday that isn't proclaimed yet">
                †
              </sup>
            ) : undefined
          }
        />
        {possible !== undefined && possible > 0 && <Figure value={possible} prefix="+" unit={`possible day${possible === 1 ? "" : "s"}, if things happen.`} kind="maybe" />}
      </div>
      {children && <div className={s.heroNote}>{children}</div>}
    </div>
  );
}
