import { dayOf, fromDay, monthOf, shortDate, todayLocal, weekday, yearOf } from "../lib/days";

export const kinds = ["done", "next", "blocked"] as const;
export type Kind = typeof kinds[number];
export const labels = { done: "Done", next: "Next", blocked: "Blocked", resolved: "Resolved", dismissed: "Dismissed" };
export type State = keyof typeof labels;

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
export interface Row {
  entry: Entry;
  moment: Moment;
  index: number;
}

export function record(state: State, text: string, now = new Date()): Moment {
  return { state, text: text.trim(), at: now.getTime(), day: todayLocal(now), time: now.toTimeString().slice(0, 5) };
}

export function current(entry: Entry) {
  return entry.history[entry.history.length - 1];
}

export function move(entry: Entry, state: State, now = new Date()): Entry {
  const last = current(entry);
  if (state === last.state && last.day === todayLocal(now)) return entry;
  return { ...entry, history: [...entry.history, record(state, last.text, now)] };
}

export function timeline(entries: Entry[]): Row[] {
  return entries.flatMap(entry => entry.history.map((moment, index) => ({ entry, moment, index })))
    .sort((a, b) => b.moment.at - a.moment.at || b.index - a.index);
}

export function previousWorkday(today: number) {
  let previous = today - 1;
  while ([0, 6].includes(weekday(previous))) previous--;
  return previous;
}

export function journal(rows: Row[], today: number) {
  const before = rows.filter(r => r.moment.day < today);
  const previous = previousWorkday(today);
  // Include any intervening weekend work. Fall back to an actual recorded date after a gap.
  const last = before.reduce((day, r) => Math.max(day, r.moment.day), -Infinity);
  const start = Math.min(previous, last);
  const latest = rows.filter(r => r.moment === current(r.entry));
  const active = (state: State) => latest.filter(r => r.moment.state === state);
  const done = active("done");
  return {
    previous, last,
    past: done.filter(r => r.moment.day >= start && r.moment.day < today),
    done: done.filter(r => r.moment.day === today),
    next: active("next").filter(r => r.moment.day === today),
    carry: active("next").filter(r => r.moment.day !== today),
    blocked: active("blocked"),
    resolved: active("resolved").filter(r => r.moment.day === today),
  };
}

export function byDay(rows: Row[]) {
  const groups = new Map<number, Row[]>();
  for (const row of rows) {
    const day = row.moment.day;
    if (!groups.has(day)) groups.set(day, []);
    groups.get(day)!.push(row);
  }
  return groups;
}

export function standup(day: ReturnType<typeof journal>) {
  const groups: { title: string; rows: Row[] }[] = [];
  for (const [date, rows] of Array.from(byDay(day.past)).reverse()) {
    groups.push({ title: shortDate(date, true), rows });
  }
  return [...groups,
    { title: "Today — completed", rows: day.done },
    { title: "Today — planned", rows: day.next },
    { title: "Blockers", rows: day.blocked },
    { title: "Resolved blockers", rows: day.resolved },
  ].filter(group => group.rows.length);
}

function bullet(text: string) {
  return "- " + text.replaceAll("\n", "\n  ");
}

export function summary(groups: ReturnType<typeof standup>, excluded: Set<string>) {
  return groups.map(({ title, rows }) => {
    const lines = rows.filter(r => !excluded.has(r.entry.id)).map(r => bullet(r.moment.text));
    return lines.length ? [title + ":", ...lines].join("\n") : "";
  }).filter(Boolean).join("\n\n");
}

export function recap(rows: Row[]) {
  return Array.from(byDay(rows), ([day, group]) =>
    [shortDate(day, true), ...group.map(({ moment: m }) => bullet(labels[m.state] + " · " + m.text))].join("\n")
  ).join("\n\n");
}

export function periods(today: number) {
  const monday = today - (weekday(today) + 6) % 7;
  return {
    week: [monday, today], last: [monday - 7, monday - 1],
    month: [dayOf(yearOf(today), monthOf(today), 1), today],
  };
}

export function search(rows: Row[], query: string, state: string, [from, to]: number[]) {
  const words = query.trim().toLowerCase().split(/\s+/);
  return rows.filter(({ moment: m }) => m.day >= from && m.day <= to && (!state || m.state === state)
    && words.every(word => m.text.toLowerCase().includes(word)));
}

export function tickets(entries: Entry[]) {
  const counts = new Map<string, number>();
  // A tie goes to the most recently used reference.
  for (const entry of [...entries].sort((a, b) => current(b).at - current(a).at)) {
    const matches = current(entry).text.toUpperCase().match(/\b[A-Z][A-Z0-9]{1,14}-\d{1,12}\b/g);
    for (const ticket of new Set(matches)) counts.set(ticket, (counts.get(ticket) ?? 0) + 1);
  }
  return [...counts].sort((a, b) => b[1] - a[1]).map(([key]) => key);
}

export function daysRecorded(rows: Row[]) {
  return [...new Set(rows.map(r => fromDay(r.moment.day)))].sort().reverse();
}
