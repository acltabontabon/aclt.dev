import type { ReactNode } from "react";
import { useTween } from "../hooks";
import s from "./escape.module.css";

function Figure({ value, unit, kind, mark }: { value: number; unit: string; kind: "leave" | "free"; mark?: ReactNode }) {
  const shown = useTween(value);
  return (
    <p className={s.figure} data-kind={kind}>
      <span className={s.num} aria-hidden="true">
        {shown}
      </span>
      <span className={s.unit} aria-hidden="true">
        {unit}
        {mark}
      </span>
      <span className={s.sr}>
        {value} {unit}
      </span>
    </p>
  );
}

/**
 * The two numbers that matter, set large: what it costs and what it buys.
 * Everything else on the page explains these two.
 */
export function Hero({
  kicker,
  leave,
  days,
  tentative,
  children,
}: {
  kicker: ReactNode;
  leave: number;
  days: number;
  /** Some of the days rest on a holiday that isn't proclaimed yet. */
  tentative: boolean;
  children?: ReactNode;
}) {
  return (
    <div className={s.hero}>
      <p className={s.kicker}>{kicker}</p>
      <div className={s.figures} aria-live="polite" aria-atomic="true">
        <Figure value={leave} unit={leave === 1 ? "day of leave." : "days of leave."} kind="leave" />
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
      </div>
      {children && <div className={s.heroNote}>{children}</div>}
    </div>
  );
}
