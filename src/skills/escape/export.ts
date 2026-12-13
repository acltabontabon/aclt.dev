import { rangeLabel, shortDate } from "../lib/days";
import { calendar } from "../lib/ics";
import { operation, type Window } from "./plan";

/**
 * What leaves the page: the dates as text and the breaks as a calendar file.
 * Both are built from the very windows on screen, so what is exported is
 * what was recommended.
 */

/** "Mon 21 Dec, Tue 22 Dec" */
export function leaveList(w: Window): string {
  return w.leave.map((d) => shortDate(d)).join(", ");
}

/** One line per break, ready to paste into a leave form or a chat with your manager. */
export function datesText(breaks: readonly Window[]): string {
  return breaks
    .map((w) => `${rangeLabel(w.start, w.end)}: ${w.length} days off${w.leave.length ? `. File leave on ${leaveList(w)} (${w.leave.length} credit${w.leave.length > 1 ? "s" : ""})` : ". No leave needed"}${w.tentative ? ". Depends on a holiday that isn't proclaimed yet" : ""}.`)
    .join("\n");
}

/** An iCalendar file with one all-day event per break, spanning the whole break. */
export function icsFor(breaks: readonly Window[], longestBreak: Window | undefined, now: number): string {
  return calendar(
    "Strategic Disappearance Plan",
    breaks.map((w) => ({
      start: w.start,
      end: w.end,
      summary: `Away: ${w.length} days off (${operation(w, longestBreak !== undefined && longestBreak.start === w.start && longestBreak.end === w.end)})`,
      description:
        (w.leave.length > 0
          ? `File leave on ${leaveList(w)}. ${w.leave.length} leave credit${w.leave.length > 1 ? "s" : ""}.`
          : "No leave needed.") +
        (w.tentative ? " Depends on a holiday that isn't proclaimed yet." : "") +
        " Planned with acltabontabon.com/escape",
    })),
    now,
  );
}
