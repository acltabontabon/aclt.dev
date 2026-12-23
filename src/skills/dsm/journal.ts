import { fromDay, MONTH_NAMES, rangeLabel, shortDate, todayLocal, weekday } from "../lib/days";

/**
 * The journal's arithmetic, pure. An entry is one note with its history:
 * every time its state changed, a moment with the local date and clock it
 * happened at. Nothing here ever changes a moment the person didn't touch.
 */

export const kinds = ["done", "next", "blocked"] as const;
export type Kind = typeof kinds[number];
export const labels = { done: "Done", next: "Next", blocked: "Blocked", resolved: "Resolved", dismissed: "Let go" };
export type State = keyof typeof labels;
export const states = Object.keys(labels) as State[];

/** The glyph each state is drawn with. Shape carries the meaning; colour only repeats it. */
export const marks: Record<State, string> = { done: "✓", next: "○", blocked: "!", resolved: "✓", dismissed: "–" };

export function isOpen(state: State) {
  return state === "next" || state === "blocked";
}

// Keep the local date and clock at capture, even after a flight or a DST change.
export interface Moment {
  at: number;
  day: number;
  time: string;
  state: State;
  text: string;
}
export interface Entry {
  id: string;
  history: Moment[];
}

export function record(state: State, text: string, now = new Date()): Moment {
  return { state, text: text.trim(), at: now.getTime(), day: todayLocal(now), time: now.toTimeString().slice(0, 5) };
}

export function current(entry: Entry) {
  return entry.history[entry.history.length - 1];
}

/** Brings an entry onto today's page without changing what it is. Once a day at most. */
export function move(entry: Entry, state: State, now = new Date()): Entry {
  const last = current(entry);
  if (state === last.state && last.day === todayLocal(now)) return entry;
  return { ...entry, history: [...entry.history, record(state, last.text, now)] };
}

/** A fresh entry put right within this long is corrected, not given a history. */
export const CORRECTION_MS = 10 * 60_000;

/**
 * Changes an entry's state. A note written a moment ago and then reclassified
 * was simply mislabelled, so its one moment is corrected; anything older
 * records the change with its own date and time.
 */
export function change(entry: Entry, state: State, now = new Date()): Entry {
  const last = current(entry);
  if (state === last.state) return entry;
  const fresh = entry.history.length === 1 && now.getTime() - last.at < CORRECTION_MS && last.day === todayLocal(now);
  if (fresh && (kinds as readonly State[]).includes(state)) return { ...entry, history: [{ ...last, state }] };
  return { ...entry, history: [...entry.history, record(state, last.text, now)] };
}

/** New wording for the whole entry, wherever it appears. Dates and states stay as they were. */
export function reword(entry: Entry, text: string): Entry {
  const clean = text.trim();
  return { ...entry, history: entry.history.map(m => ({ ...m, text: clean })) };
}

/** The ways an entry can go from where it is. */
export function choices(state: State): State[] {
  switch (state) {
    case "done": return ["done", "next", "blocked"];
    case "next": return ["done", "next", "blocked", "dismissed"];
    case "blocked": return ["resolved", "blocked", "next", "dismissed"];
    case "resolved": return ["resolved", "blocked"];
    case "dismissed": return ["dismissed", "next", "done"];
  }
}

// ───────── shorthand ─────────

// Only at the very start, and a symbol only with a space after it: "!important", "->" or "> 5ms" inside a
// sentence are left alone, and the mark beside the field always shows what Enter is about to do.
const SHORTHAND: [RegExp, Kind][] = [
  [/^\s*(?:[+✓✔](?=\s)|\[[xX]\](?=\s)|(?:done|did):)\s*/i, "done"],
  [/^\s*(?:>(?=\s)|\[ \](?=\s)|(?:next|todo|to do):)\s*/i, "next"],
  [/^\s*(?:!(?=\s)|(?:blocked|blocker|waiting):)\s*/i, "blocked"],
];

/** What a draft says about itself: its kind (if it names one) and its words without the shorthand. */
export function parse(draft: string): { kind: Kind | null; text: string } {
  for (const [pattern, kind] of SHORTHAND) {
    const match = pattern.exec(draft);
    if (match) return { kind, text: draft.slice(match[0].length).trim() };
  }
  return { kind: null, text: draft.trim() };
}

const BULLET = /^\s*(?:[-*•–]|\d{1,3}[.)])\s+/;
const ITEM = /^\s*(?:[-*•–+>!✓✔]|\d{1,3}[.)]|\[[ xX]\])\s+/;

/**
 * A pasted list, when every line is an item of one: its items, each read for
 * shorthand. An indented line continues the item above it. Anything else is
 * not a list (null) and stays one entry.
 */
export function listItems(draft: string): { kind: Kind | null; text: string }[] | null {
  const lines = draft.split(/\r?\n/).filter(line => line.trim());
  if (lines.length < 2 || !ITEM.test(lines[0])) return null;
  const items: string[] = [];
  for (const line of lines) {
    if (ITEM.test(line)) items.push(line);
    else if (/^\s+\S/.test(line)) items[items.length - 1] += "\n" + line.trim();
    else return null;
  }
  if (items.length < 2) return null;
  const parsed = items.map(item => parse(item.replace(BULLET, "")));
  return parsed.every(item => item.text) ? parsed : null;
}

// ───────── days ─────────

/** One entry as it stands on one day's page. */
export interface Line {
  entry: Entry;
  /** Its first moment that day: where it sits on the page. */
  moment: Moment;
  /** What it was when that day ended. */
  state: State;
  text: string;
  /** The day it was first written, when that was earlier. */
  since?: number;
  /** A later change the same day ("done 15:20"). */
  then?: Moment;
  /** What became of it after this day, when something did. */
  later?: Moment;
}

/** Every day's page in one pass, each in the order it was written. */
export function pages(entries: Entry[]): Map<number, Line[]> {
  const days = new Map<number, Line[]>();
  for (const entry of entries) {
    const now = current(entry);
    const byDay = new Map<number, Moment[]>();
    for (const moment of entry.history) {
      const list = byDay.get(moment.day);
      if (list) list.push(moment);
      else byDay.set(moment.day, [moment]);
    }
    for (const [day, moments] of byDay) {
      const first = moments[0];
      const last = moments[moments.length - 1];
      const line: Line = { entry, moment: first, state: last.state, text: now.text };
      if (entry.history[0].day < day) line.since = entry.history[0].day;
      if (moments.length > 1 && last.state !== first.state) line.then = last;
      if (now.day > day && now.state !== last.state) line.later = now;
      const list = days.get(day);
      if (list) list.push(line);
      else days.set(day, [line]);
    }
  }
  for (const lines of days.values()) lines.sort((a, b) => a.moment.at - b.moment.at || a.entry.id.localeCompare(b.entry.id));
  return days;
}

export function page(entries: Entry[], day: number): Line[] {
  return pages(entries).get(day) ?? [];
}

/** Days with anything recorded, newest first. */
export function activeDays(entries: Entry[]): number[] {
  return [...new Set(entries.flatMap(e => e.history.map(m => m.day)))].sort((a, b) => b - a);
}

export function previousWorkday(today: number) {
  let previous = today - 1;
  while ([0, 6].includes(weekday(previous))) previous--;
  return previous;
}

/**
 * The days a stand-up looks back on: the most recent weekday with anything in
 * the journal, and any weekend days written on since (a Saturday's note never
 * hides Friday's work). After time off that is simply the last day on record,
 * with its real date.
 */
export function lookback(entries: Entry[], today: number): number[] {
  const days = activeDays(entries).filter(day => day < today);
  if (!days.length) return [];
  const weekdays = days.filter(day => ![0, 6].includes(weekday(day)));
  const start = Math.min(previousWorkday(today), weekdays[0] ?? days[0]);
  return days.filter(day => day >= start).reverse();
}

/** "Tuesday 15 December 2026" */
export function longDate(day: number) {
  const [y, m, d] = fromDay(day).split("-").map(Number);
  const names = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  return `${names[weekday(day)]} ${d} ${MONTH_NAMES[m - 1]} ${y}`;
}

/** A line's own wording again, in place of the briefing's. */
export function unword(edits: Edits, id: string): Edits {
  const words = { ...edits.words };
  delete words[id];
  return { ...edits, words };
}

/** "Yesterday", "Friday", or a date when it's further back than a week. */
export function relative(day: number, today: number) {
  if (day === today) return "Today";
  if (day === today - 1) return "Yesterday";
  if (today - day < 7 && day < today) return ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][weekday(day)];
  return shortDate(day, today - day > 300);
}

/**
 * What is still open from before today and not on today's page yet: recent
 * plans and every open blocker first, older plans apart. Nothing here is
 * moved or copied; the person decides.
 */
export function leftOff(entries: Entry[], today: number, quiet: ReadonlySet<string> = new Set()) {
  const back = lookback(entries, today);
  const from = back[0] ?? today;
  const open = entries.filter(e => isOpen(current(e).state) && current(e).day < today && !quiet.has(e.id))
    .sort((a, b) => current(a).at - current(b).at);
  return {
    day: back.length ? back[back.length - 1] : undefined,
    // what was meant to happen next first, then what is still in the way
    recent: [
      ...open.filter(e => current(e).state === "next" && current(e).day >= from),
      ...open.filter(e => current(e).state === "blocked"),
    ],
    earlier: open.filter(e => current(e).state !== "blocked" && current(e).day < from),
  };
}

// ───────── the stand-up ─────────

export interface Group {
  key: string;
  title: string;
  /** The date or dates it covers, said in full. */
  note?: string;
  ids: string[];
  texts: Record<string, string>;
}

/** The morning's briefing, assembled from the journal. Only what was written; nothing invented. */
export function briefing(entries: Entry[], today: number, quiet: ReadonlySet<string> = new Set()): Group[] {
  const all = pages(entries);
  const back = lookback(entries, today);
  const groups: Group[] = [];
  const group = (key: string, title: string, lines: { entry: Entry; text: string }[], note?: string) => {
    const seen = new Set<string>();
    const unique = lines.filter(l => !seen.has(l.entry.id) && seen.add(l.entry.id));
    if (unique.length) groups.push({
      key, title, note, ids: unique.map(l => l.entry.id),
      texts: Object.fromEntries(unique.map(l => [l.entry.id, l.text])),
    });
  };
  for (const day of back) {
    group("day:" + day, relative(day, today), (all.get(day) ?? []).filter(l => l.state === "done"), shortDate(day, true));
  }
  const now = all.get(today) ?? [];
  group("done", "Done today", now.filter(l => l.state === "done"));
  const from = back[0] ?? today;
  const plans = entries.filter(e => current(e).state === "next" && current(e).day >= from && !quiet.has(e.id))
    .sort((a, b) => current(a).day - current(b).day || a.history[0].at - b.history[0].at);
  group("today", "Today", plans.map(entry => ({ entry, text: current(entry).text })));
  const blocked = entries.filter(e => current(e).state === "blocked" && !quiet.has(e.id)).sort((a, b) => a.history[0].at - b.history[0].at);
  group("blocked", "Blockers", blocked.map(entry => ({ entry, text: current(entry).text })));
  const resolved = entries.filter(e => current(e).state === "resolved" && current(e).day >= from)
    .sort((a, b) => current(a).at - current(b).at);
  group("resolved", "Resolved", resolved.map(entry => ({ entry, text: current(entry).text })));
  return groups;
}

/** What the person changed in this morning's briefing. Never written back unless they ask. */
export interface Edits {
  off: string[];
  order: Record<string, string[]>;
  words: Record<string, string>;
}
export const noEdits: Edits = { off: [], order: {}, words: {} };

export interface BriefLine {
  id: string;
  text: string;
  original: string;
  off: boolean;
}

export function arrange(groups: Group[], edits: Edits) {
  return groups.map(group => {
    const order = edits.order[group.key]?.filter(id => group.ids.includes(id)) ?? [];
    const ids = [...order, ...group.ids.filter(id => !order.includes(id))];
    const lines: BriefLine[] = ids.map(id => ({
      id, original: group.texts[id], text: edits.words[id]?.trim() || group.texts[id], off: edits.off.includes(id),
    }));
    return { ...group, lines };
  });
}

/** Moves one line up or down within its group. */
export function reorder(edits: Edits, group: ReturnType<typeof arrange>[number], id: string, by: number): Edits {
  const ids = group.lines.map(l => l.id);
  const from = ids.indexOf(id);
  const to = from + by;
  if (from < 0 || to < 0 || to >= ids.length) return edits;
  ids.splice(to, 0, ...ids.splice(from, 1));
  return { ...edits, order: { ...edits.order, [group.key]: ids } };
}

function bullet(text: string) {
  return "- " + text.replace(/\r?\n/g, "\n  ");
}

/** The briefing as plain text: headings and dashes, nothing else, ready for a chat or a meeting. */
export function briefText(groups: ReturnType<typeof arrange>) {
  return groups.map(({ title, lines }) => {
    const kept = lines.filter(l => !l.off).map(l => bullet(l.text));
    return kept.length ? [title, ...kept].join("\n") : "";
  }).filter(Boolean).join("\n\n");
}

// ───────── the archive ─────────

export const TICKET = /\b[A-Z][A-Z0-9]{1,14}-\d{1,12}\b/g;

/** Issue keys the person has written (PAY-1234), most used first; a tie goes to the most recent. */
export function tickets(entries: Entry[]) {
  const counts = new Map<string, number>();
  for (const entry of [...entries].sort((a, b) => current(b).at - current(a).at)) {
    for (const ticket of new Set(current(entry).text.match(TICKET))) counts.set(ticket, (counts.get(ticket) ?? 0) + 1);
  }
  return [...counts].sort((a, b) => b[1] - a[1]).map(([key]) => key);
}

/** The rest of a ticket key being typed at the end of a draft, if exactly one known key starts that way. */
export function completion(draft: string, known: string[]) {
  const word = /(?:^|\s)([A-Za-z][A-Za-z0-9]*-?\d*)$/.exec(draft)?.[1];
  if (!word || word.length < 2) return "";
  const upper = word.toUpperCase();
  const found = known.filter(t => t.startsWith(upper) && t !== upper);
  if (!found.length || (!word.includes("-") && word !== upper)) return "";
  return found[0].slice(word.length);
}

/** A line of text cut into plain words, issue keys and search matches, for drawing. Never HTML. */
export function segments(text: string, query = "") {
  const marks: { from: number; to: number; kind: "ticket" | "match" }[] = [];
  for (const m of text.matchAll(TICKET)) marks.push({ from: m.index, to: m.index + m[0].length, kind: "ticket" });
  const lower = text.toLowerCase();
  for (const word of words(query)) {
    for (let at = lower.indexOf(word); at >= 0 && word; at = lower.indexOf(word, at + word.length)) {
      marks.push({ from: at, to: at + word.length, kind: "match" });
    }
  }
  marks.sort((a, b) => a.from - b.from || (a.kind === "match" ? -1 : 1));
  const parts: { text: string; kind?: "ticket" | "match" }[] = [];
  let at = 0;
  for (const mark of marks) {
    if (mark.from < at) continue;
    if (mark.from > at) parts.push({ text: text.slice(at, mark.from) });
    parts.push({ text: text.slice(mark.from, mark.to), kind: mark.kind });
    at = mark.to;
  }
  if (at < text.length) parts.push({ text: text.slice(at) });
  return parts;
}

function words(query: string) {
  return query.trim().toLowerCase().split(/\s+/).filter(Boolean);
}

export function matches(line: Line, query: string, state: State | "") {
  if (state && line.state !== state) return false;
  const text = line.text.toLowerCase();
  return words(query).every(word => text.includes(word));
}

/** This week, last week and this month, Monday first, ending today. */
export function periods(today: number) {
  const monday = today - (weekday(today) + 6) % 7;
  const date = new Date(today * 86_400_000);
  const first = today - date.getUTCDate() + 1;
  return { week: [monday, today], last: [monday - 7, monday - 1], month: [first, today] } as Record<"week" | "last" | "month", [number, number]>;
}

/**
 * A period in the person's own words, grouped the same way every time:
 * what got done, day by day; what is still open; what got unblocked. Each
 * entry is said once, as it stood when the period ended: last week's recap
 * reads the same next month, whatever has happened to it since. `all` is every
 * line there is when `days` has been filtered down to some of them.
 */
export function recap(days: Map<number, Line[]>, [from, to]: [number, number], today: number, all = days) {
  const within = (pages: Map<number, Line[]>) =>
    [...pages].filter(([day, lines]) => day >= from && day <= to && lines.length).sort((a, b) => a[0] - b[0]);
  const shown = within(days);
  if (!shown.length) return "";
  const first = shown[0][0];
  const last = shown[shown.length - 1][0];
  const out: string[] = [first === last ? shortDate(first, true) : rangeLabel(first, last)];
  const final = new Map<string, Moment>();
  for (const [, lines] of within(all)) for (const line of lines) final.set(line.entry.id, line.moment);
  const ended = (state: State) => shown.map(([day, lines]) => [day, lines.filter(l => l.state === state && final.get(l.entry.id) === l.moment)] as const)
    .filter(([, lines]) => lines.length);
  const done = ended("done");
  if (done.length) {
    out.push("", "Done");
    for (const [day, lines] of done) {
      if (done.length > 1 || first !== last) out.push(shortDate(day));
      out.push(...lines.map(l => bullet(l.text)));
    }
  }
  for (const [state, title] of [["next", to >= today ? "Still open" : "Left open"], ["blocked", "Blocked"], ["resolved", "Resolved"]] as const) {
    const lines = ended(state).flatMap(([, l]) => l);
    if (lines.length) out.push("", title, ...lines.map(l => bullet(l.text)));
  }
  return out.join("\n");
}

/** Every day on record, oldest first, as plain text: what the export says. */
export function journalText(entries: Entry[]) {
  return [...pages(entries)].sort((a, b) => a[0] - b[0]).map(([day, lines]) =>
    [shortDate(day, true), ...lines.map(l => bullet(`${l.moment.time} ${labels[l.state].toLowerCase()}: ${l.text}`))].join("\n")
  ).join("\n\n");
}

/** Whether one copy of an entry is another with more having happened to it since. */
function continues(later: Entry, earlier: Entry) {
  return later.history.length > earlier.history.length &&
    earlier.history.every((m, i) => later.history[i].at === m.at && later.history[i].state === m.state);
}

/**
 * Restoring by adding: every backed-up entry this journal doesn't have, and
 * what has happened since to the ones it does (finished on the other laptop).
 * Nothing here is taken away, and wording stays as it is here.
 */
export function merge(mine: Entry[], theirs: Entry[]) {
  const backed = new Map(theirs.map(e => [e.id, e]));
  let updated = 0;
  const kept = mine.map(entry => {
    const other = backed.get(entry.id);
    backed.delete(entry.id);
    if (!other || !continues(other, entry)) return entry;
    updated++;
    return reword(other, current(entry).text);
  });
  return { entries: [...kept, ...backed.values()], added: backed.size, updated };
}
