import { dayOf, daysInMonth, MONTHS, monthOf, yearOf } from "../lib/days";
import type { Said } from "./Insights";
import s from "./escape.module.css";

/**
 * An insight at a glance: the plan's stretch as one thin line, months ticked
 * along it, and only what the insight is about marked on it (a span, a few
 * days, a deadline), so the words under it don't have to carry every date.
 * Or, for a share ("this much of it is free"), one bar split in two.
 */

type Mark = { from: number; to: number; tone: "leave" | "gap" | "faded" | "free" | "gift" } | { day: number; tone: "gift" | "alarm" | "leave" | "fg" } | { deadline: number };

function marks(i: Said): { marks: Mark[]; share?: [number, number, string, string] } | null {
  const span = (w: { start: number; end: number }, tone: "leave" | "gap" | "faded" | "free" | "gift") => ({ from: w.start, to: w.end, tone });
  switch (i.id) {
    case "local":
      return { marks: i.holidays.map((h) => ({ day: h.day, tone: h.onRest || h.shared ? ("fg" as const) : ("gift" as const) })) };
    case "one-credit":
      return { marks: [span(i.w, "leave"), { day: i.w.leave[0], tone: "gift" }] };
    case "rescue":
      return { marks: [...(i.suggestion ? [span(i.suggestion.w, "leave")] : []), { deadline: i.last }] };
    case "sentence":
      return { marks: [{ from: i.from, to: i.to, tone: "gap" }, ...(i.better ? [span(i.better.moved, "faded"), span(i.better.into, "leave")] : [])] };
    case "collision":
      return { marks: i.days.map((d) => ({ day: d.day, tone: d.why === "rest" ? ("fg" as const) : ("gift" as const) })) };
    case "reentry":
      return { marks: i.breaks.map((b) => span(b.w, "leave")) };
    case "payday":
      return { marks: i.breaks.flatMap((b) => [span(b.w, "leave"), { day: b.payday.day, tone: "gift" as const }]) };
    case "crowd":
      return { marks: i.breaks.map((w) => span(w, "free")) };
    case "sabbatical":
      return { marks: [span(i.w, "leave")] };
    case "month":
    case "incident":
      return { marks: [{ from: dayOf(i.year, i.month, 1), to: dayOf(i.year, i.month, daysInMonth(i.year, i.month)), tone: i.id === "month" ? "leave" : "gap" }] };
    case "government":
      return { marks: [], share: [i.given, i.total, "weekends & holidays", "leave"] };
    case "parttimer":
      return { marks: [], share: [i.base, i.total, "by holidays", "by your leave"] };
    default:
      return null;
  }
}

export function Glance({ said, from, to }: { said: Said; from: number; to: number }) {
  const m = marks(said);
  if (!m) return null;
  if (m.share) {
    const [part, whole, a, b] = m.share;
    const pct = whole > 0 ? Math.round((part / whole) * 100) : 0;
    return (
      <div className={s.glanceShare} aria-hidden="true">
        <span className={s.glanceBar}>
          <i data-tone="free" style={{ flexGrow: part }} />
          <i data-tone="leave" style={{ flexGrow: Math.max(0, whole - part) }} />
        </span>
        <span className={s.glanceKey}>
          <span data-tone="free">{pct}% {a}</span>
          <span data-tone="leave">{100 - pct}% {b}</span>
        </span>
      </div>
    );
  }
  const span = Math.max(1, to - from + 1);
  // positions as shares of the line, so it stays crisp and the same height at any width
  const at = (day: number) => `${((Math.min(to, Math.max(from, day)) - from) / span) * 100}%`;
  const width = (a: number, b: number) => `max(5px, ${((Math.min(to, b) - Math.max(from, a) + 1) / span) * 100}%)`;
  // a tick where each month begins, named every other month
  const ticks: { day: number; name: string }[] = [];
  for (let y = yearOf(from), mo = monthOf(from); ; ) {
    const d = dayOf(y, mo, 1);
    if (d > to) break;
    if (d >= from) ticks.push({ day: d, name: MONTHS[mo - 1] });
    mo += 1;
    if (mo > 12) {
      mo = 1;
      y += 1;
    }
  }
  return (
    <div className={s.glance} aria-hidden="true">
      {ticks.map((t, n) => (
        <span key={t.day} className={s.glanceTick} style={{ left: at(t.day) }}>
          {n % 2 === 0 && <span className={s.glanceMonth}>{t.name}</span>}
        </span>
      ))}
      {m.marks.map((k, n) =>
        "deadline" in k ? (
          <span key={n} className={s.glanceDeadline} style={{ left: at(k.deadline) }} />
        ) : "day" in k ? (
          <span key={n} className={s.glanceDot} data-tone={k.tone} style={{ left: at(k.day) }} />
        ) : (
          <span key={n} className={s.glanceSpan} data-tone={k.tone} style={{ left: at(k.from), width: width(k.from, k.to) }} />
        ),
      )}
    </div>
  );
}
