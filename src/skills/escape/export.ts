import { rangeLabel, shortDate, yearOf } from "../lib/days";
import { calendar, type AllDayEvent } from "../lib/ics";
import { CATEGORY, type Category } from "./leave";
import type { LeaveDay } from "./optimize";
import type { Window } from "./plan";

/**
 * What leaves the page: dates as text and as calendar files. Built from the
 * very breaks and leave days on screen, so what is exported is what was
 * recommended. Discreet on purpose: no break names, no weather, no jokes,
 * nothing hypothetical, nothing medical. Just leave.
 */

export type TitleStyle = "kind" | "leave" | "ooo";

export const TITLE_STYLES: { id: TitleStyle; label: string }[] = [
  { id: "kind", label: "by kind (Vacation Leave)" },
  { id: "leave", label: "Leave" },
  { id: "ooo", label: "Out of Office" },
];

const title = (category: Category, style: TitleStyle) =>
  style === "ooo" ? "Out of Office" : style === "leave" ? "Leave" : CATEGORY[category].name.replace(/ leave$/, " Leave");

/** Consecutive days of the same kind: how leave is filed. */
export function leaveRuns(leave: readonly LeaveDay[]): { start: number; end: number; category: Category }[] {
  const runs: { start: number; end: number; category: Category }[] = [];
  for (const l of [...leave].sort((a, b) => a.day - b.day)) {
    const last = runs[runs.length - 1];
    if (last && last.category === l.category && l.day === last.end + 1) last.end = l.day;
    else runs.push({ start: l.day, end: l.day, category: l.category });
  }
  return runs;
}

const runText = (r: { start: number; end: number }) => (r.start === r.end ? shortDate(r.start, true) : `${shortDate(r.start)} – ${shortDate(r.end, true)}`);
const credits = (n: number) => `${n} day${n === 1 ? "" : "s"}`;

/** One line per break: when, how long, and what to file. Ready for a leave form or a message. */
export function datesText(breaks: readonly Window[], leave: readonly LeaveDay[]): string {
  return breaks
    .map((w) => {
      const inside = leave.filter((l) => l.day >= w.start && l.day <= w.end);
      const filing = leaveRuns(inside).map((r) => `${CATEGORY[r.category].short} leave ${runText(r)}`);
      return `${rangeLabel(w.start, w.end)}: ${credits(w.length)} away. ${filing.length ? `File ${filing.join("; ")} (${credits(inside.length)} of leave)` : "No leave needed"}${w.tentative ? ". Depends on a holiday that isn't proclaimed yet" : ""}.`;
    })
    .join("\n");
}

/** Every leave day of the plan, grouped by kind. */
export function leaveText(leave: readonly LeaveDay[]): string {
  const kinds = [...new Set(leave.map((l) => l.category))];
  return kinds
    .map((category) => {
      const days = leave.filter((l) => l.category === category);
      return `${CATEGORY[category].name} (${credits(days.length)}): ${leaveRuns(days).map(runText).join(", ")}`;
    })
    .join("\n");
}

/** The plan in one paragraph: credits by kind, days away, breaks. No names, no jokes. */
export function summaryText(leave: readonly LeaveDay[], breaks: readonly Window[], label: string): string {
  const byKind = new Map<Category, number>();
  for (const l of leave) byKind.set(l.category, (byKind.get(l.category) ?? 0) + 1);
  const parts = [...byKind].map(([category, n]) => `${n} ${CATEGORY[category].short}`);
  const days = breaks.reduce((sum, b) => sum + b.length, 0);
  const first = breaks[0];
  const last = breaks[breaks.length - 1];
  return [
    `Leave plan (${label})${first ? `, ${rangeLabel(first.start, last.end)}` : ""}.`,
    leave.length > 0 ? `Leave: ${credits(leave.length)}${parts.length > 1 ? ` (${parts.join(", ")})` : ` of ${CATEGORY[leave[0].category].short} leave`}.` : "No leave needed.",
    `Time away: ${credits(days)} in ${breaks.length} break${breaks.length === 1 ? "" : "s"}.`,
  ].join(" ");
}

/**
 * An iCalendar file. `leave` mode writes one all-day event per run of leave
 * days (only the days that need a leave form, never weekends or holidays);
 * `breaks` mode one event per break, spanning all of it, titled as away.
 */
export function icsFor(mode: "leave" | "breaks", breaks: readonly Window[], leave: readonly LeaveDay[], style: TitleStyle, now: number): string {
  const events: AllDayEvent[] =
    mode === "leave"
      ? leaveRuns(leave).map((r) => ({ start: r.start, end: r.end, summary: title(r.category, style), description: `${CATEGORY[r.category].name}: ${credits(r.end - r.start + 1)}.` }))
      : breaks.map((w) => {
          const inside = leave.filter((l) => l.day >= w.start && l.day <= w.end);
          return {
            start: w.start,
            end: w.end,
            summary: style === "kind" ? "Away" : title("vacation", style),
            description: `${credits(w.length)} away${inside.length ? `, ${credits(inside.length)} of leave` : ", no leave needed"}.${w.tentative ? " Depends on a holiday that isn't proclaimed yet." : ""}`,
          };
        });
  return calendar("Leave", events, now);
}

export function icsName(mode: "leave" | "breaks", breaks: readonly Window[]): string {
  const first = breaks[0];
  const last = breaks[breaks.length - 1];
  const span = first ? (yearOf(first.start) === yearOf(last.end) ? String(yearOf(first.start)) : `${yearOf(first.start)}-${yearOf(last.end)}`) : "plan";
  return `${mode === "leave" ? "leave" : "time-away"}-${breaks.length === 1 && first ? new Date(first.start * 86_400_000).toISOString().slice(0, 10) : span}.ics`;
}
