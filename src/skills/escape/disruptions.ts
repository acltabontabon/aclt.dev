import { rangeLabel, toDay, type ISODate } from "../lib/days";
import raw from "./disruptions.json";

/**
 * The Disruption Radar: announced, dated public disruptions (rail shutdowns,
 * road closures, big events) from official sources, bundled with the page
 * and read by hand (disruptions.json; how to add one is in
 * holidays/LOCAL.md). It is not live: the page says when it was checked and
 * links the agencies that are.
 *
 * Rules: only an event an official source has dated counts; the date it was
 * published is not the date it happens; an event past its end, or
 * cancelled, stops counting by itself; last year's closure is never carried
 * into this year (a recurring event is a new entry each year, once
 * announced). A disruption is never a day off: it only ever says that a
 * commute or a trip might be harder. Near the workplace it is about
 * commuting on a working day; at the destination it is about the trip; an
 * event anywhere else is none of the plan's business.
 */

export interface DisruptionEvent {
  id: string;
  title: string;
  kind: "rail" | "road" | "event" | "strike" | "summit";
  /** Workplace ids (holidays/local.json) whose commute it touches. */
  workplaces: string[];
  /** Weather destination ids whose trips it touches. */
  destinations: string[];
  lines?: string[];
  roads?: string[];
  start: ISODate;
  end: ISODate;
  startTime?: string;
  endTime?: string;
  /**
   * confirmed: dated by an official source. expected: it has happened on
   * these dates every year (said why in `note`) but this year's isn't
   * announced; only ever said as such. cancelled: kept for the record.
   */
  status: "confirmed" | "expected" | "cancelled";
  /** When the source published it, if it says. Never the date it happens. */
  published?: ISODate;
  verified: ISODate;
  source: string;
  url: string;
  note?: string;
}

export interface AdvisoryLink {
  name: string;
  url: string;
  /** Workplace ids and destination ids it covers ("metro": all of Metro Manila); empty for nationwide. */
  places: string[];
}

export interface DisruptionData {
  version: ISODate;
  events: DisruptionEvent[];
  links: AdvisoryLink[];
}

export const DISRUPTIONS = raw as DisruptionData;

export interface Disruption {
  id: "disruption";
  key: string;
  weight: number;
  /** Serious (a strike, a summit lockdown): plain words, no jokes. */
  serious: boolean;
  context: "commute" | "trip";
  text: string;
  source: string;
  url: string;
  event: DisruptionEvent;
}

/** Whether an event still counts on `today`: not cancelled and not over. */
export function current(event: DisruptionEvent, today: number): boolean {
  return event.status !== "cancelled" && toDay(event.end) >= today;
}

/** How much a kind of disruption weighs: a closed rail line is worth saying; a Sunday road race rarely is. */
const WEIGHT: Record<DisruptionEvent["kind"], { trip: number; commute: number }> = {
  rail: { trip: 45, commute: 42 },
  road: { trip: 40, commute: 40 },
  strike: { trip: 45, commute: 50 },
  summit: { trip: 30, commute: 38 },
  event: { trip: 18, commute: 16 },
};

const when = (e: DisruptionEvent) => `${rangeLabel(toDay(e.start), toDay(e.end))}${e.startTime ? `, ${e.startTime}${e.endTime ? `–${e.endTime}` : ""}` : ""}`;

/**
 * The events that touch this plan: at the destination during a break (the
 * trip), or at the workplace on a scheduled working day in the plan (the
 * commute). `workingDay` says whether a date is one.
 */
export function disruptionsFor(
  events: readonly DisruptionEvent[],
  where: { workplace?: string; destination?: string },
  breaks: readonly { start: number; end: number }[],
  workingDay: (day: number) => boolean,
  from: number,
  to: number,
  today: number,
): Disruption[] {
  const out: Disruption[] = [];
  for (const e of events) {
    if (!current(e, today)) continue;
    const a = Math.max(toDay(e.start), from);
    const b = Math.min(toDay(e.end), to);
    if (a > b) continue;
    const serious = e.kind === "strike" || e.kind === "summit";
    const expected = e.status === "expected" ? " It has happened on these dates before; this year's isn't announced yet." : "";
    const what = [e.lines?.length ? e.lines.join(", ") : "", e.roads?.length ? e.roads.join(", ") : ""].filter(Boolean).join("; ");
    if (where.destination && e.destinations.includes(where.destination) && breaks.some((w) => w.start <= b && w.end >= a)) {
      out.push({ id: "disruption", key: `${e.id}-trip`, weight: WEIGHT[e.kind].trip - (expected ? 6 : 0), serious, context: "trip", text: `During your break, where you're going: ${e.title}, ${when(e)}${what ? ` (${what})` : ""}.${expected}`, source: e.source, url: e.url, event: e });
    }
    if (where.workplace && e.workplaces.includes(where.workplace)) {
      const days: number[] = [];
      for (let d = a; d <= b; d++) if (workingDay(d) && !breaks.some((w) => d >= w.start && d <= w.end)) days.push(d);
      if (days.length === 0) continue;
      const soon = days[0] - today <= 30;
      out.push({
        id: "disruption",
        key: `${e.id}-commute`,
        weight: WEIGHT[e.kind].commute - (soon ? 0 : 12) - (expected ? 6 : 0),
        serious,
        context: "commute",
        text: `Near your workplace on ${days.length === 1 ? "a working day" : `${days.length} working days`}: ${e.title}, ${when(e)}${what ? ` (${what})` : ""}.${expected} Not a day off; just a harder commute.`,
        source: e.source,
        url: e.url,
        event: e,
      });
    }
  }
  return out;
}

/** The agencies that do post live advisories for a place, for the page to link to. */
export function linksFor(links: readonly AdvisoryLink[], ids: readonly (string | undefined)[], metro: boolean): AdvisoryLink[] {
  const wanted = [...(ids.filter(Boolean) as string[]), ...(metro ? ["metro"] : [])];
  return links.filter((l) => l.places.length === 0 || l.places.some((p) => wanted.includes(p)));
}
