import { yearOf } from "../lib/days";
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
  { id: "ooo", label: "Out of Office" },
  { id: "leave", label: "Leave" },
  { id: "kind", label: "by kind (Vacation Leave)" },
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

const credits = (n: number) => `${n} day${n === 1 ? "" : "s"}`;

const WEEKDAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTH_FULL = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
/** "Monday, 29 November 2027": the way a leave form spells a date. */
export const formalDate = (day: number) => {
  const iso = new Date(day * 86_400_000);
  return `${WEEKDAY_NAMES[iso.getUTCDay()]}, ${iso.getUTCDate()} ${MONTH_FULL[iso.getUTCMonth()]} ${iso.getUTCFullYear()}`;
};
const formalRun = (r: { start: number; end: number }) => (r.start === r.end ? formalDate(r.start) : `${formalDate(r.start)} to ${formalDate(r.end)}`);

/**
 * Ready to paste into a leave request or a message to a manager: what to
 * file, by kind, and the expected return. One block per break; breaks that
 * need no leave are left out (there is nothing to request), unless there is
 * nothing else. Plain words, no names, no jokes, nothing hypothetical.
 */
export function requestText(breaks: readonly Window[], leave: readonly LeaveDay[], backOf: (w: Window) => number | undefined): string {
  const blocks = breaks.map((w) => {
    const inside = leave.filter((l) => l.day >= w.start && l.day <= w.end);
    const back = backOf(w);
    const runs = leaveRuns(inside);
    const kinds = [...new Set(runs.map((r) => r.category))];
    const lines: string[] = [];
    if (runs.length === 0) lines.push(`No leave needed: ${formalRun(w)} is already a day off.`.replace("is already a day off", w.start === w.end ? "is already a day off" : "are already days off"));
    else {
      lines.push(kinds.length === 1 ? `${CATEGORY[kinds[0]].name.replace(/^./, (c) => c.toUpperCase())} request` : "Leave request");
      for (const r of runs) lines.push(`${kinds.length > 1 ? `${CATEGORY[r.category].name}: ` : ""}${formalRun(r)}${r.end > r.start ? ` (${credits(r.end - r.start + 1)})` : ""}`);
      if (runs.length > 1) lines.push(`Away: ${formalRun(w)}`);
    }
    if (back !== undefined) lines.push(`Expected return: ${formalDate(back)}`);
    if (w.tentative) lines.push("Depends on a holiday that isn't proclaimed yet.");
    return { paid: runs.length > 0, text: lines.join("\n") };
  });
  const paid = blocks.filter((b) => b.paid);
  return (paid.length > 0 ? paid : blocks).map((b) => b.text).join("\n\n");
}

/** Consecutive leave days whatever their kind: what a neutral title files as one event. */
function anyRuns(leave: readonly LeaveDay[]): { start: number; end: number; category: Category }[] {
  const runs: { start: number; end: number; category: Category }[] = [];
  for (const l of [...leave].sort((a, b) => a.day - b.day)) {
    const last = runs[runs.length - 1];
    if (last && l.day === last.end + 1) last.end = l.day;
    else runs.push({ start: l.day, end: l.day, category: l.category });
  }
  return runs;
}

/**
 * An iCalendar file. `leave` mode writes one all-day event per run of leave
 * days (only the days that need a leave form, never weekends or holidays);
 * `breaks` mode one event per break, spanning all of it, titled as away.
 * Unless the visitor asks for titles by kind, nothing in the file says which
 * kind of leave a day is: a calendar is often shared, and sick leave is
 * nobody's business.
 */
export function icsFor(mode: "leave" | "breaks", breaks: readonly Window[], leave: readonly LeaveDay[], style: TitleStyle, now: number): string {
  const byKind = style === "kind";
  const events: AllDayEvent[] =
    mode === "leave"
      ? (byKind ? leaveRuns(leave) : anyRuns(leave)).map((r) => ({
          start: r.start,
          end: r.end,
          summary: title(r.category, style),
          description: `${byKind ? `${CATEGORY[r.category].name}: ` : ""}${credits(r.end - r.start + 1)}. Planned, not yet approved.`,
          status: "TENTATIVE" as const,
        }))
      : breaks.map((w) => {
          const inside = leave.filter((l) => l.day >= w.start && l.day <= w.end);
          return {
            start: w.start,
            end: w.end,
            summary: style === "kind" ? "Away" : title("vacation", style),
            description: `${credits(w.length)} away${inside.length ? `, ${credits(inside.length)} of leave (planned, not yet approved)` : ", no leave needed"}.${w.tentative ? " Depends on a holiday that isn't proclaimed yet." : ""}`,
            status: inside.length > 0 || w.tentative ? ("TENTATIVE" as const) : undefined,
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
