import { fromDay } from "./days";

/**
 * A minimal iCalendar (RFC 5545) writer for all-day and timed events.
 * Lines end in CRLF and are folded at 75 octets, text is escaped, and UIDs
 * are derived from the content so exporting twice doesn't duplicate events.
 */

export interface AllDayEvent {
  /** First day, as a day number. */
  start: number;
  /** Last day, inclusive. Written as the exclusive DTEND the format wants. */
  end: number;
  summary: string;
  description?: string;
  /** RFC 5545 STATUS: TENTATIVE for a plan nobody has approved yet. */
  status?: "TENTATIVE" | "CONFIRMED";
}

export interface TimedEvent {
  /** Epoch milliseconds, written in UTC. */
  startMs: number;
  endMs: number;
  summary: string;
  description?: string;
}

function escapeText(text: string): string {
  return text.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

/** Folds a content line to 75 octets, never splitting a UTF-8 character. */
function fold(line: string): string {
  const encoder = new TextEncoder();
  const parts: string[] = [];
  let current = "";
  let size = 0;
  for (const char of line) {
    const bytes = encoder.encode(char).length;
    const limit = parts.length === 0 ? 75 : 74; // continuation lines start with a space
    if (size + bytes > limit) {
      parts.push(current);
      current = "";
      size = 0;
    }
    current += char;
    size += bytes;
  }
  parts.push(current);
  return parts.join("\r\n ");
}

const compactDate = (day: number) => fromDay(day).replace(/-/g, "");
const compactTime = (ms: number) => new Date(ms).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

function uid(seed: string): string {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  // The UID domain stays the old one on purpose: re-importing a plan must update its events, not duplicate them.
  return `${(h >>> 0).toString(16)}-${seed.length}@acltabontabon.com`;
}

export function calendar(name: string, events: (AllDayEvent | TimedEvent)[], stampMs: number): string {
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//aclt.dev//After Hours//EN", "CALSCALE:GREGORIAN", `X-WR-CALNAME:${escapeText(name)}`];
  for (const event of events) {
    const timed = "startMs" in event;
    const key = timed ? `${event.startMs}-${event.endMs}-${event.summary}` : `${event.start}-${event.end}-${event.summary}`;
    lines.push("BEGIN:VEVENT", `UID:${uid(key)}`, `DTSTAMP:${compactTime(stampMs)}`);
    if (timed) {
      lines.push(`DTSTART:${compactTime(event.startMs)}`, `DTEND:${compactTime(event.endMs)}`);
    } else {
      lines.push(`DTSTART;VALUE=DATE:${compactDate(event.start)}`, `DTEND;VALUE=DATE:${compactDate(event.end + 1)}`, "TRANSP:TRANSPARENT");
    }
    if (!timed && event.status) lines.push(`STATUS:${event.status}`);
    lines.push(`SUMMARY:${escapeText(event.summary)}`);
    if (event.description) lines.push(`DESCRIPTION:${escapeText(event.description)}`);
    lines.push("END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return lines.map(fold).join("\r\n") + "\r\n";
}
