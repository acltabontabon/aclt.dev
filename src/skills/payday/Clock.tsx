import { memo, useEffect, useState } from "react";
import { useVisible } from "../hooks";
import { split } from "./schedule";
import c from "./payday.module.css";

/**
 * The countdown. It is the only part of /payday that renders every second,
 * on the second; everything around it renders once a minute at most.
 */

/** The current time, ticking on each whole second while the tab is visible. */
function useSecond(): number | null {
  const [now, setNow] = useState<number | null>(null);
  const visible = useVisible();
  useEffect(() => {
    setNow(Date.now());
    if (!visible) return;
    let timer = 0;
    const step = () => {
      setNow(Date.now());
      timer = window.setTimeout(step, 1000 - (Date.now() % 1000) + 5);
    };
    timer = window.setTimeout(step, 1000 - (Date.now() % 1000) + 5);
    return () => window.clearTimeout(timer);
  }, [visible]);
  return now;
}

/** Characters that roll in when they change; each sits in its own fixed cell, so nothing ever shifts. */
function Digits({ text, className }: { text: string; className?: string }) {
  return (
    <span className={className} aria-hidden="true">
      {[...text].map((ch, i) =>
        /\d/.test(ch) ? (
          <span key={`${i}-${ch}`} className={c.digit}>
            {ch}
          </span>
        ) : (
          <span key={i} className={c.colon}>
            {ch}
          </span>
        ),
      )}
    </span>
  );
}

const two = (n: number) => String(n).padStart(2, "0");

export const Clock = memo(function Clock({ to, compact = false, onArrive }: { to: number | null; compact?: boolean; onArrive?: () => void }) {
  const now = useSecond();
  const left = to !== null && now !== null ? to - now : null;
  useEffect(() => {
    if (left !== null && left <= 0) onArrive?.();
  }, [left, onArrive]);

  if (left === null) {
    return (
      <p className={c.clock} data-compact={compact || undefined}>
        <Digits className={c.big} text="––" />
      </p>
    );
  }
  const { days, hours, minutes, seconds } = split(left);
  const hms = `${two(hours)}:${two(minutes)}:${two(seconds)}`;
  const unit = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
  // read aloud, the last minute counts seconds instead of saying "0 hours, 0 minutes"
  const spoken =
    days === 0 && hours === 0 && minutes === 0
      ? unit(seconds, "second")
      : `${days > 0 ? `${unit(days, "day")}, ` : ""}${unit(hours, "hour")}, ${unit(minutes, "minute")}`;

  if (compact) {
    return (
      <span className={c.inline} role="timer" aria-live="off" aria-label={spoken}>
        {days > 0 && (
          <>
            <Digits text={String(days)} />
            <span className={c.unitInline}>{days === 1 ? " day " : " days "}</span>
          </>
        )}
        <Digits text={hms} />
      </span>
    );
  }
  // in the last day the hours take the stage
  if (days === 0) {
    return (
      <p className={c.clock} data-final role="timer" aria-live="off" aria-label={spoken}>
        <Digits className={c.big} text={hms} />
      </p>
    );
  }
  return (
    <p className={c.clock} role="timer" aria-live="off" aria-label={spoken}>
      <Digits className={c.big} text={String(days)} />
      <span className={c.rest}>
        <span className={c.unit}>{days === 1 ? "day" : "days"}</span>
        <Digits className={c.hms} text={hms} />
      </span>
    </p>
  );
});
