import { describe, expect, it } from "vitest";
import { fromDay, toDay } from "../lib/days";
import {
  arrange, briefing, briefText, change, completion, CORRECTION_MS, journalText, leftOff, listItems, lookback, merge,
  move, noEdits, page, pages, parse, periods, previousWorkday, recap, record, relative, reorder, reword, segments,
  tickets, type Entry, type State,
} from "./journal";

const friday = "2027-01-01";
const monday = "2027-01-04";
const today = toDay(monday);
const local = (date: string, time = "09:00") => new Date(`${date}T${time}:00`);
const note = (state: State, text: string, date = friday, time = "09:00"): Entry => ({
  id: crypto.randomUUID(), history: [record(state, text, local(date, time))],
});
const brief = (entries: Entry[], quiet = new Set<string>()) => briefText(arrange(briefing(entries, today, quiet), noEdits));

describe("writing", () => {
  it("reads shorthand only at the start, and only as shorthand", () => {
    expect(parse("Fixed duplicate payment processing during retries")).toEqual({ kind: null, text: "Fixed duplicate payment processing during retries" });
    expect(parse("! Waiting for infrastructure access")).toEqual({ kind: "blocked", text: "Waiting for infrastructure access" });
    expect(parse("> Investigate duplicate Kafka events")).toEqual({ kind: "next", text: "Investigate duplicate Kafka events" });
    expect(parse("+ Fixed transaction retry handling")).toEqual({ kind: "done", text: "Fixed transaction retry handling" });
    expect(parse("todo: write the runbook").kind).toBe("next");
    expect(parse("Blocked: no VPN").kind).toBe("blocked");
    expect(parse("[ ] pair with Mika").kind).toBe("next");
    expect(parse("[x] pair with Mika").kind).toBe("done");
    // ordinary technical writing is left alone
    for (const text of ["!important override removed", "->map() refactor", ">= 3 retries now", "+1 to the RFC", "Waiting room UI shipped", "if (!ok) return"]) {
      expect(parse(text)).toEqual({ kind: null, text });
    }
    expect(parse("> first line\n> quoted").text).toBe("first line\n> quoted");
  });

  it("offers to split a pasted list, and nothing else", () => {
    expect(listItems("- Reviewed PAY-2260\n- [ ] Pair with Mika\n  on the export\n- ! Sandbox down")).toEqual([
      { kind: null, text: "Reviewed PAY-2260" },
      { kind: "next", text: "Pair with Mika\non the export" },
      { kind: "blocked", text: "Sandbox down" },
    ]);
    expect(listItems("1. one\n2) two")).toHaveLength(2);
    expect(listItems("Fixed it\nand tested it")).toBeNull();
    expect(listItems("- only one")).toBeNull();
    expect(listItems("Summary:\n- one\n- two")).toBeNull();
  });

  it("completes an issue key being typed, once it is unambiguous enough", () => {
    const known = ["PAY-2231", "OPS-4471"];
    expect(completion("Look into PAY-22", known)).toBe("31");
    expect(completion("look into pay-", known)).toBe("2231");
    expect(completion("Talked to Pa", known)).toBe("");
    expect(completion("OPS-4471", known)).toBe("");
    expect(completion("", known)).toBe("");
  });

  it("corrects a fresh mislabel, but records later changes with their own time", () => {
    const plan = note("next", "Deploy", monday, "09:00");
    const fixed = change(plan, "done", new Date(plan.history[0].at + CORRECTION_MS - 1));
    expect(fixed.history).toEqual([{ ...plan.history[0], state: "done" }]);
    const later = change(plan, "done", local(monday, "15:20"));
    expect(later.history.map(m => [m.state, m.time])).toEqual([["next", "09:00"], ["done", "15:20"]]);
    expect(change(later, "done")).toBe(later);
    // a correction can never make a first moment that isn't a kind
    expect(change(note("blocked", "VPN", monday), "resolved", local(monday, "09:01")).history).toHaveLength(2);
    expect(reword(later, " Deployed ").history.map(m => m.text)).toEqual(["Deployed", "Deployed"]);
  });
});

describe("days", () => {
  it("keeps local dates around midnight, weekends and year boundaries", () => {
    expect(record("done", "late", new Date(2026, 11, 31, 23, 59)).day).toBe(toDay("2026-12-31"));
    expect(record("next", "early", new Date(2027, 0, 1, 0, 1)).time).toBe("00:01");
    expect(fromDay(previousWorkday(today))).toBe(friday);
    expect(fromDay(previousWorkday(toDay(friday)))).toBe("2026-12-31");
    expect(periods(today)).toEqual({ week: [today, today], last: [today - 7, today - 1], month: [today - 3, today] });
    expect([today, today - 1, today - 3, today - 10].map(d => relative(d, today))).toEqual(["Today", "Yesterday", "Friday", "Fri 25 Dec"]);
  });

  it("sets each day's page in the order it was written, with where each entry came from and went", () => {
    const plan = move(note("next", "Ship the flag", friday, "16:00"), "done", local(monday, "11:00"));
    const morning = note("done", "Stand-up", monday, "09:30");
    const all = pages([plan, morning]);
    const fri = all.get(toDay(friday))!;
    expect(fri.map(l => [l.state, l.later?.state])).toEqual([["next", "done"]]);
    const mon = all.get(today)!;
    expect(mon.map(l => l.text)).toEqual(["Stand-up", "Ship the flag"]);
    expect(mon[1]).toMatchObject({ state: "done", since: toDay(friday) });
    const sameDay = change(note("next", "Deploy", monday, "09:00"), "done", local(monday, "15:00"));
    expect(page([sameDay], today)[0]).toMatchObject({ state: "done", then: { time: "15:00" } });
  });
});

describe("where you left off", () => {
  it("shows open things from the last day on record, blockers of any age, and older plans apart", () => {
    const plan = note("next", "Investigate duplicates");
    const old = note("next", "Write up the incident", "2026-12-20");
    const blocker = note("blocked", "Compliance decision", "2026-12-10");
    const done = note("done", "Delivered");
    const left = leftOff([plan, old, blocker, done], today);
    expect(left.day).toBe(toDay(friday));
    expect(left.recent.map(e => e.history[0].text)).toEqual(["Investigate duplicates", "Compliance decision"]);
    expect(left.earlier.map(e => e.history[0].text)).toEqual(["Write up the incident"]);
    expect(leftOff([plan], today, new Set([plan.id])).recent).toEqual([]);
    // picked up today, it's on today's page instead, and the original stays where it was
    const carried = move(plan, "next", local(monday));
    expect(leftOff([carried], today).recent).toEqual([]);
    expect(carried.history[0]).toEqual(plan.history[0]);
    expect(page([carried], toDay(friday))).toHaveLength(1);
    expect(page([carried], today)).toHaveLength(1);
  });

  it("goes back to the last day on record after time off, and never past it", () => {
    const gap = note("done", "Delivered", "2026-12-17");
    expect(lookback([gap], today)).toEqual([toDay("2026-12-17")]);
    const weekend = [gap, note("done", "Fixed"), note("done", "Tested", "2027-01-02")];
    expect(lookback(weekend, today).map(fromDay)).toEqual([friday, "2027-01-02"]);
    expect(lookback([], today)).toEqual([]);
    // a plan jotted down at the weekend doesn't hide the last working day
    const holiday = [note("done", "Shipped it", "2026-12-30"), note("next", "Copy for the launch", "2027-01-02")];
    expect(lookback(holiday, today).map(fromDay)).toEqual(["2026-12-30", "2027-01-02"]);
    expect(brief(holiday)).toBe("Wednesday\n- Shipped it\n\nToday\n- Copy for the launch");
  });
});

describe("the stand-up", () => {
  it("assembles a plain briefing from the journal, dated honestly", () => {
    const entries = [
      note("done", "Completed the payment inquiry integration"),
      note("next", "Continue the migration review\n- check the rollback script"),
      note("blocked", "Waiting for staging access", "2026-12-28"),
      note("done", "Triage", monday),
    ];
    expect(brief(entries)).toBe([
      "Friday", "- Completed the payment inquiry integration", "",
      "Done today", "- Triage", "",
      "Today", "- Continue the migration review\n  - check the rollback script", "",
      "Blockers", "- Waiting for staging access",
    ].join("\n"));
    expect(brief([note("done", "Delivered", "2026-12-17")])).toBe("Thu 17 Dec\n- Delivered");
    expect(briefing([], today)).toEqual([]);
  });

  it("never invents a day, and leaves out what was set aside", () => {
    const plan = note("next", "Deploy");
    expect(brief([plan])).toBe("Today\n- Deploy");
    expect(brief([plan], new Set([plan.id]))).toBe("");
    expect(brief([move(plan, "dismissed", local(monday))])).toBe("");
    const resolved = move(note("blocked", "VPN"), "resolved", local(monday));
    expect(brief([resolved])).toBe("Resolved\n- VPN");
  });

  it("keeps the briefing's own edits apart from the journal", () => {
    const a = note("done", "A", friday, "09:00");
    const b = note("done", "B", friday, "10:00");
    const c = note("done", "C", friday, "11:00");
    const groups = briefing([a, b, c], today);
    let edits = { ...noEdits, off: [b.id], words: { [c.id]: "C, reworded" } };
    edits = reorder(edits, arrange(groups, edits)[0], c.id, -1);
    edits = reorder(edits, arrange(groups, edits)[0], c.id, -1);
    expect(briefText(arrange(groups, edits))).toBe("Friday\n- C, reworded\n- A");
    expect(reorder(edits, arrange(groups, edits)[0], c.id, -1)).toBe(edits);
    expect(a.history[0].text).toBe("A");
  });
});

describe("the archive", () => {
  it("finds issue keys and words, and recaps a period in the person's own words", () => {
    const entries = [
      note("done", "SKU-54 SKU-54 and SKU-12", "2026-12-29"),
      move(note("next", "SKU-12 Ship", "2026-12-29"), "done", local(monday)),
      note("blocked", "Waiting on DBA", "2026-12-30"),
      note("next", "Write it up", "2026-12-31"),
    ];
    expect(tickets(entries)).toEqual(["SKU-12", "SKU-54"]);
    expect(segments("Fix sku-12 in SKU-12", "fix")).toEqual([
      { text: "Fix", kind: "match" }, { text: " sku-12 in " }, { text: "SKU-12", kind: "ticket" },
    ]);
    // last week as it ended: what was finished this Monday was still open then
    expect(recap(pages(entries), periods(today).last, today)).toBe([
      "29–31 Dec 2026", "", "Done", "Tue 29 Dec", "- SKU-54 SKU-54 and SKU-12", "", "Left open", "- SKU-12 Ship", "- Write it up", "", "Blocked", "- Waiting on DBA",
    ].join("\n"));
    expect(recap(pages(entries), [today, today], today)).toBe("Mon 4 Jan 2027\n\nDone\n- SKU-12 Ship");
    expect(recap(pages(entries), [today + 1, today + 9], today)).toBe("");
    // each entry once, as it stands: done, reopened and done again isn't two things done
    const again = move(move(note("done", "Fix the login", "2026-12-28"), "next", local("2026-12-29")), "done", local("2026-12-30"));
    expect(recap(pages([again]), [-Infinity, Infinity], today)).toBe("28–30 Dec 2026\n\nDone\nWed 30 Dec\n- Fix the login");
    // and a filter for plans doesn't call a finished one open
    const plans = new Map([...pages([again])].map(([day, lines]) => [day, lines.filter(l => l.state === "next")] as const).filter(([, lines]) => lines.length));
    expect(recap(plans, [-Infinity, Infinity], today, pages([again]))).toBe("Tue 29 Dec 2026");
    expect(journalText(entries.slice(0, 1))).toBe("Tue 29 Dec 2026\n- 09:00 done: SKU-54 SKU-54 and SKU-12");
  });

  it("restores by adding only what's missing, keeping this journal's own version", () => {
    const mine = [note("done", "Mine")];
    const theirs = [{ ...mine[0], history: [{ ...mine[0].history[0], text: "Old" }] }, note("done", "From backup")];
    const merged = merge(mine, theirs);
    expect(merged.added).toBe(1);
    expect(merged.entries.map(e => e.history[0].text)).toEqual(["Mine", "From backup"]);
    expect(merged.updated).toBe(0);
  });

  it("takes what has happened to an entry since from the backup, and nothing away from it", () => {
    const plan = note("next", "Ship it");
    const finished = move(plan, "done", local(monday));
    expect(merge([plan], [finished])).toEqual({ entries: [finished], added: 0, updated: 1 });
    expect(merge([finished], [plan])).toEqual({ entries: [finished], added: 0, updated: 0 });
    // reworded here since: the words stay, the news comes in
    expect(merge([reword(plan, "Ship it, carefully")], [finished]).entries[0].history.map(m => [m.state, m.text])).toEqual([["next", "Ship it, carefully"], ["done", "Ship it, carefully"]]);
    // the two went different ways: this one stays as it is
    const elsewhere = move(plan, "dismissed", local(monday, "08:00"));
    expect(merge([elsewhere], [finished]).entries).toEqual([elsewhere]);
  });
});
