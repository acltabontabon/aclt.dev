import { describe, expect, it } from "vitest";
import { fromDay, toDay } from "../lib/days";
import { daysRecorded, journal, move, periods, previousWorkday, recap, record, search, standup, summary, tickets, timeline, type Entry, type Kind } from "./journal";

const friday = "2027-01-01";
const monday = "2027-01-04";
const today = toDay(monday);
const local = (date: string) => new Date(date + "T09:00:00");
const note = (kind: Kind, text: string, date = friday): Entry => ({
  id: crypto.randomUUID(), history: [record(kind, text, local(date))],
});
const view = (...entries: Entry[]) => journal(timeline(entries), today);

describe("the work journal", () => {
  it("keeps local dates around midnight, weekends and year boundaries", () => {
    expect(record("done", "late", new Date(2026, 11, 31, 23, 59)).day).toBe(toDay("2026-12-31"));
    expect(record("next", "early", new Date(2027, 0, 1, 0, 1)).time).toBe("00:01");
    expect(fromDay(previousWorkday(today))).toBe(friday);
    expect(fromDay(previousWorkday(today - 1))).toBe(friday);
    expect(fromDay(previousWorkday(toDay(friday)))).toBe("2026-12-31");
    expect(periods(today)).toEqual({
      week: [today, today], last: [today - 7, today - 1], month: [today - 3, today],
    });
  });

  it("uses dated evidence after a gap, including weekend work when present", () => {
    const gap = note("done", "Delivered", "2026-12-24");
    expect(view(gap).last).toBe(toDay("2026-12-24"));
    expect(summary(standup(view(gap)), new Set())).toBe("Thu 24 Dec 2026:\n- Delivered");
    const weekend = view(gap, note("done", "Fixed"), note("done", "Tested", "2027-01-02"));
    expect(summary(standup(weekend), new Set())).toBe("Fri 1 Jan 2027:\n- Fixed\n\nSat 2 Jan 2027:\n- Tested");
    expect(standup(view())).toEqual([]);
  });

  it("never silently carries or completes plans, and keeps the original when continued", () => {
    const plan = note("next", "Deploy");
    expect(view(plan).carry).toHaveLength(1);
    expect(standup(view(plan))).toEqual([]);
    const continued = move(plan, "next", local(monday));
    expect(move(continued, "next", local(monday))).toBe(continued);
    expect(view(continued).next).toHaveLength(1);
    const done = move(continued, "done", local(monday));
    expect(view(done).carry).toHaveLength(0);
    expect(view(done).next).toHaveLength(0);
    expect(summary(standup(view(done)), new Set())).toBe("Today — completed:\n- Deploy");
    expect(plan.history).toHaveLength(1);
    expect(daysRecorded(timeline([done]))).toEqual([monday, friday]);
  });

  it("keeps blockers until explicitly resolved or dismissed and excludes private lines", () => {
    const block = note("blocked", "Waiting\nfor access", "2026-09-09");
    const privateNote = note("done", "Sensitive", monday);
    expect(summary(standup(view(block, privateNote)), new Set([privateNote.id]))).toBe("Blockers:\n- Waiting\n  for access");
    const resolved = view(move(block, "resolved", local(monday)));
    expect(resolved.blocked).toHaveLength(0);
    expect(resolved.resolved).toHaveLength(1);
    expect(standup(view(move(block, "dismissed", local(monday))))).toEqual([]);
  });

  it("filters the historical state by inclusive dates, text and ticket", () => {
    const entries = [
      note("done", "SKU-54 SKU-54 and SKU-12"),
      move(note("next", "SKU-12 Ship"), "done", local(monday)),
    ];
    expect(tickets(entries)).toEqual(["SKU-12", "SKU-54"]);
    const rows = timeline(entries);
    expect(search(rows, "ship sku-12", "next", periods(today).last)).toHaveLength(1);
    expect(search(rows, "ship", "done", periods(today).last)).toHaveLength(0);
    expect(recap(search(rows, "", "", [today, today]))).toBe("Mon 4 Jan 2027\n- Done · SKU-12 Ship");
  });
});
