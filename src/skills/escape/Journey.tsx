import { useEffect, useId, useRef, useState } from "react";
import { wholeCredits } from "./leave";
import type { StrategyId } from "./optimize";
import { plural } from "./words";
import s from "./escape.module.css";
import j from "./journey.module.css";

const GOALS = [
  ["annual", "Get the most days away", "Stack leave around days off."],
  ["witness", "Take one long vacation", "Disappear long enough to forget my password."],
  ["intermittent", "Spread my breaks out", "Give me something to look forward to every month."],
  ["government", "Save my leave", "Just show me the free long weekends."],
] as const;

// A little coastal print. The sun rises as the balance goes up. Only the
// plane moves on to the next question, so the horizon stays put.
function Coast({ days, flying }: { days: number; flying: boolean }) {
  const id = useId();
  return (
    <svg className={j.coast} viewBox="0 0 480 292" fill="none" aria-hidden="true">
      <defs>
        <pattern id={id} width="4" height="4" patternUnits="userSpaceOnUse">
          <circle cx="2" cy="2" r="0.9" fill="currentColor" />
        </pattern>
      </defs>
      <g className={j.sun} style={{ transform: `translateY(${Math.round(32 - 62 * days / (days + 7))}px)` }}>
        <circle cx="307" cy="126" r="58" fill={`url(#${id})`} />
        <circle cx="307" cy="126" r="63" stroke="currentColor" strokeDasharray="1 4" />
      </g>
      <path d="M8 178L89 135L127 149L172 124L227 152L276 163L347 142L388 113L476 168V191H8Z" fill="var(--bg)" />
      <path d="M8 178L89 135L127 149L172 124L227 152L276 163L347 142L388 113L476 168V191H8Z" fill={`url(#${id})`} opacity=".28" />
      <path d="M4 191L72 170L106 140L159 170L194 177L247 191M331 191L392 161L426 155L479 190" fill="var(--bg)" stroke="var(--leave)" strokeLinejoin="round" />
      <path d="M4 191L72 170L106 140L159 170L194 177L247 191M331 191L392 161L426 155L479 190" fill={`url(#${id})`} color="var(--leave)" />
      <path d="M1 191H479" stroke="currentColor" opacity=".55" />
      {Array.from({ length: 16 }, (_, i) => (
        <g key={i} transform={`translate(0 ${197 + i * 5})`} opacity={0.7 - i * 0.04}>
          <path d={`M${20 + (i * 37) % 89} 0h320`} stroke="currentColor" strokeDasharray="14 9 5 3 35 19 9 15" strokeDashoffset={i * 23} />
          <path d={`M${278 + 14 * Math.sin(i * 4)} 0h${62 - i * 3}`} stroke="var(--gift)" strokeWidth="2" strokeDasharray="19 4 10 2" />
        </g>
      ))}
      <path d="M160 216h44l-8 6h-30zM181 180v33h-17zM185 192v21h12z" fill="var(--fg-2)" />
      <path d="M20 108C137 104 204 12 146 27S134 141 254 69Q337 20 408 37" stroke="var(--fg-3)" strokeDasharray="1 6" strokeWidth="2" strokeLinecap="round" />
      <g className={j.plane} style={{ transform: flying ? "translate(410px, 37px) rotate(32deg)" : "translate(213px, 88px)" }}>
        <path d="M-12 0L23 -13L7 16L2 4L-12 0ZM2 4L23 -13M2 4L0 12L5 9" fill="var(--bg)" stroke="var(--gift)" strokeWidth="1.6" strokeLinejoin="round" />
      </g>
    </svg>
  );
}

interface JourneyProps {
  balance: number;
  reserved: number;
  otherLeave: boolean;
  fixed: number;
  calendar: string;
  onFinish: (days: number, goal: StrategyId) => void;
  onSkip: () => void;
}

export function Journey({ balance, reserved, otherLeave, fixed, calendar, onFinish, onSkip }: JourneyProps) {
  const [input, setInput] = useState<string | null>(null);
  const [goals, setGoals] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);
  const text = input ?? String(balance);
  const { value: days, note } = wholeCredits(text, 60);
  const invalid = !text.trim() || !!note || !/^\d+$/.test(text.trim());
  const freeOnly = days <= reserved && !otherLeave;
  const go = (next: boolean) => {
    moved.current = true;
    setGoals(next);
  };
  useEffect(() => {
    if (moved.current) heading.current?.focus({ preventScroll: true });
  }, [goals]);
  const step = (delta: number) => setInput(String(Math.min(60, Math.max(0, days + delta))));
  return (
    <section className={j.guide} aria-label="Plan a break">
      <Coast days={days} flying={goals} />
      <div className={j.question} key={String(goals)}>
        <p className={j.progress}>
          <span>{goals ? "02" : "01"} / 02</span>
          {goals ? plural(days, "vacation day") : calendar}
        </p>
        <h2 ref={heading} tabIndex={-1}>
          {goals ? "What kind of escape?" : "How many vacation days do you have left?"}
        </h2>
        {goals ? (
          <>
            <div className={j.routes}>
              {GOALS.map(([goal, title, hint]) => (
                <button key={goal} type="button" onClick={() => onFinish(days, goal)}>
                  <span>{title}<small>{goal === "government" && fixed ? "Keep my fixed dates. Add no new leave." : hint}</small></span>
                  <span aria-hidden="true">→</span>
                </button>
              ))}
            </div>
            <button type="button" className={s.action} onClick={() => go(false)}>← change balance</button>
          </>
        ) : (
          <form className={j.form} onSubmit={(event) => {
            event.preventDefault();
            if (invalid) return;
            if (freeOnly) onFinish(days, "government");
            else go(true);
          }}>
            <div className={s.days}>
              <button className={s.stepBtn} type="button" aria-label="One day fewer" disabled={!days} onClick={() => step(-1)}>−</button>
              <input
                className={s.daysInput}
                aria-label="Vacation days you have left"
                aria-invalid={invalid}
                inputMode="numeric"
                autoComplete="off"
                value={text}
                onFocus={(event) => event.currentTarget.select()}
                onChange={(event) => setInput(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Escape") setInput(null);
                  if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
                  event.preventDefault();
                  step(event.key === "ArrowUp" ? 1 : -1);
                }}
              />
              <button className={s.stepBtn} type="button" aria-label="One day more" disabled={days >= 60} onClick={() => step(1)}>+</button>
            </div>
            <p className={j.hint} role="status">
              {invalid ? note ?? "Enter a whole number from 0 to 60." :
                freeOnly ? (days ? "Your days are reserved. Let’s start with free weekends." : "Zero? The holidays have your back.") :
                otherLeave ? "Your other leave settings still apply." :
                reserved ? `${plural(reserved, "day")} held in reserve.` : "An estimate is fine. You can change it anytime."}
            </p>
            <div className={j.actions}>
              <button className={j.primary} disabled={invalid}>
                {freeOnly ? "Find free weekends" : "Choose my escape"} <span aria-hidden="true">→</span>
              </button>
              <button type="button" className={s.action} onClick={onSkip}>{fixed ? "Resume my calendar" : "Skip to calendar"}</button>
            </div>
          </form>
        )}
      </div>
    </section>
  );
}
