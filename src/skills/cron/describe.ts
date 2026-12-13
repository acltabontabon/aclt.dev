import { dayRule, MACROS, type Cron, type Field, type FieldName, type Item } from "./parse";

/** Plain English for a parsed expression. Describes what was written, from the items, not from the bit sets. */

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export function ordinal(n: number): string {
  const s = n % 100 >= 11 && n % 100 <= 13 ? "th" : n % 10 === 1 ? "st" : n % 10 === 2 ? "nd" : n % 10 === 3 ? "rd" : "th";
  return `${n}${s}`;
}

export function joinList(items: string[], word = "and"): string {
  if (items.length <= 1) return items[0] ?? "";
  return `${items.slice(0, -1).join(", ")} ${word} ${items[items.length - 1]}`;
}

const pad = (n: number) => String(n).padStart(2, "0");

function name(field: FieldName, v: number): string {
  if (field === "dow") return DAYS[v % 7];
  if (field === "month") return MONTHS[v - 1];
  if (field === "hour") return `${pad(v)}:00`;
  return String(v);
}

const isPlain = (f: Field) => f.items.every((i) => i.kind === "value");
const isAll = (f: Field) => f.items.length === 1 && f.items[0].kind === "all";

const UNIT: Partial<Record<FieldName, [string, string]>> = {
  second: ["second", "seconds"],
  minute: ["minute", "minutes"],
  hour: ["hour", "hours"],
  dom: ["day", "days"],
  month: ["month", "months"],
  dow: ["day of the week", "days of the week"],
};

/** One item, as a phrase: "every 15 minutes", "Monday through Friday", "the last day of the month". */
export function itemPhrase(field: FieldName, item: Item): string {
  const [one, many] = UNIT[field] ?? ["", ""];
  switch (item.kind) {
    case "all":
      return `every ${one}`;
    case "value":
      return name(field, item.value);
    case "range":
      return `${name(field, item.from)} through ${name(field, item.to)}`;
    case "step": {
      const every = item.step === 1 ? `every ${one}` : field === "dow" || field === "month" || field === "dom" ? `every ${ordinal(item.step)} ${one}` : `every ${item.step} ${many}`;
      if (item.star && field !== "dow") return every;
      return `${every} from ${name(field, item.from)} through ${name(field, item.to)}`;
    }
    case "last":
      return item.offset === 0 ? "the last day of the month" : `the last day of the month minus ${-item.offset}`;
    case "lastWeekday":
      return "the last weekday (Mon–Fri) of the month";
    case "nearestWeekday":
      return `the weekday nearest the ${ordinal(item.day)}`;
    case "lastOf":
      return `the last ${DAYS[item.weekday]} of the month`;
    case "nth":
      return `the ${ordinal(item.n)} ${DAYS[item.weekday]} of the month`;
  }
}

function fieldPhrase(f: Field): string {
  // steps over months and weekdays read better as the names they produce
  if ((f.name === "month" || f.name === "dow") && f.items.some((i) => i.kind === "step") && f.items.every((i) => ["value", "range", "step"].includes(i.kind))) {
    return joinList(f.values.map((v) => name(f.name, v)));
  }
  if (isPlain(f)) {
    const values = (f.items as { value: number }[]).map((i) => name(f.name, i.value));
    return joinList([...new Set(values)]);
  }
  return joinList(f.items.map((i) => itemPhrase(f.name, i)));
}

/** "At 09:00", "Every 15 minutes, between 09:00 and 17:59", … */
function timePhrase(cron: Cron): string {
  const { second: sec, minute: min, hour: hr } = cron.fields;
  const secZero = sec.values.length === 1 && sec.values[0] === 0 && isPlain(sec);
  const secSingle = isPlain(sec) && sec.values.length === 1;

  if (isPlain(min) && isPlain(hr) && (secZero || secSingle) && min.values.length * hr.values.length <= 6) {
    const times: string[] = [];
    for (const h of hr.values) for (const m of min.values) times.push(`${pad(h)}:${pad(m)}${secZero ? "" : `:${pad(sec.values[0])}`}`);
    return `At ${joinList(times)}`;
  }

  const parts: string[] = [];
  if (!secZero) {
    if (isAll(sec)) parts.push("every second");
    else parts.push(isPlain(sec) ? `at second ${fieldPhrase(sec)}${isAll(min) ? " of every minute" : ""}` : fieldPhrase(sec));
  }
  if (isAll(min)) {
    if (secZero) parts.push("every minute");
  } else if (isPlain(min)) {
    parts.push(`at minute${min.values.length > 1 ? "s" : ""} ${fieldPhrase(min)}`);
  } else {
    parts.push(min.items.length === 1 && min.items[0].kind === "range" ? `every minute from minute ${fieldPhrase(min)}` : `minutes: ${fieldPhrase(min)}`.replace(/^minutes: (every)/, "$1"));
  }
  if (isAll(hr)) {
    if (!isAll(min) && isPlain(min)) parts.push("of every hour");
  } else if (hr.items.length === 1 && hr.items[0].kind === "range") {
    parts.push(`between ${pad(hr.items[0].from)}:00 and ${pad(hr.items[0].to)}:59`);
  } else if (isPlain(hr)) {
    parts.push(hr.values.length === 1 ? `during the ${pad(hr.values[0])}:00 hour` : `during the hours starting ${fieldPhrase(hr)}`);
  } else {
    parts.push(hr.items.every((i) => i.kind === "step") ? fieldPhrase(hr) : `hours: ${fieldPhrase(hr)}`);
  }
  const text = parts.join(", ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function domPhrase(f: Field): string | undefined {
  if (isAll(f) || f.source === "?") return undefined;
  if (isPlain(f)) return `on day${f.values.length > 1 ? "s" : ""} ${fieldPhrase(f)} of the month`;
  const phrases = f.items.map((i) =>
    i.kind === "value"
      ? `day ${i.value}`
      : i.kind === "range"
        ? `days ${i.from} through ${i.to}`
        : i.kind === "step"
          ? `every ${i.step === 1 ? "" : `${ordinal(i.step)} `}day of the month from the ${ordinal(i.from)}${i.open ? "" : ` through the ${ordinal(i.to)}`}`
          : itemPhrase("dom", i),
  );
  return `on ${joinList(phrases)}`;
}

function dowPhrase(f: Field): string | undefined {
  if (isAll(f) || f.source === "?") return undefined;
  if (f.items.length === 1 && f.items[0].kind === "range" && f.items[0].from === 1 && f.items[0].to === 5) return "on weekdays (Monday through Friday)";
  return `on ${fieldPhrase(f)}`;
}

function monthPhrase(f: Field): string | undefined {
  if (isAll(f)) return undefined;
  return `in ${fieldPhrase(f)}`;
}

export interface Description {
  /** One sentence. */
  summary: string;
  /** How the two day fields combine, when that is worth saying. */
  dayNote?: string;
}

export function describe(cron: Cron): Description {
  const { dom, dow, month } = cron.fields;
  const time = timePhrase(cron);
  const d = domPhrase(dom);
  const w = dowPhrase(dow);
  const m = monthPhrase(month);
  const rule = dayRule(cron);
  let days: string | undefined;
  let dayNote: string | undefined;
  if (d && w) {
    if (rule === "or") {
      days = `${d}, or ${w}`;
      dayNote =
        "Unix cron runs on a day that matches EITHER day field when both are restricted. People expect AND here more often than not; Spring would require both.";
    } else {
      days = `${d}, if it is also ${w.replace(/^on /, "")}`;
      dayNote =
        cron.dialect === "spring"
          ? "Spring requires both day fields to match."
          : `Both day fields must match, because ${dom.star ? "day of month" : "day of week"} starts with "*". Vixie cron only uses OR when neither field starts with "*".`;
    }
  } else {
    days = d ?? w;
  }
  const pieces = [time, days, m].filter(Boolean);
  let summary = pieces.join(", ") + ".";
  if (cron.macro) summary = `${MACROS[cron.macro].meaning.charAt(0).toUpperCase()}${MACROS[cron.macro].meaning.slice(1)}. (${cron.macro} = ${cron.expanded})`;
  return { summary, dayNote };
}

/** A line per field for the breakdown table. */
export function fieldMeaning(f: Field): string {
  if (isAll(f) || f.source === "?") return f.source === "?" ? "no specific value (any)" : "any";
  if (f.name === "dom") return domPhrase(f)!.replace(/^on /, "");
  if (f.name === "dow") return dowPhrase(f)!.replace(/^on /, "");
  if (f.name === "hour" && isPlain(f)) return f.values.map((h) => pad(h)).join(", ");
  return fieldPhrase(f);
}
