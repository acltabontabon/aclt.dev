/**
 * Cron expressions in two dialects, parsed into sets of allowed values.
 *
 *  unix   — Vixie cron / cronie: minute hour day-of-month month day-of-week.
 *           Steps only on ranges or *, names allowed, 0 and 7 are Sunday,
 *           @yearly…@hourly and @reboot. When BOTH day fields are restricted
 *           (neither starts with "*"), a day matches if EITHER matches.
 *  spring — Spring's CronExpression (5.3+): second minute hour day-of-month
 *           month day-of-week. Adds "?" (day fields only), L, L-n, LW, nW in
 *           day-of-month, nL and n#k in day-of-week; "a/n" means a to the
 *           maximum step n. Every field must match, day fields included.
 *
 * One dialect is never read as the other: a 6-field expression is not Unix
 * cron, and Spring has no @reboot.
 */

export type Dialect = "unix" | "spring";
export type FieldName = "second" | "minute" | "hour" | "dom" | "month" | "dow";

export const DIALECT_LABEL: Record<Dialect, string> = { unix: "Unix (Vixie cron)", spring: "Spring CronExpression" };

export interface FieldSpec {
  name: FieldName;
  label: string;
  min: number;
  max: number;
}

export const SPECS: Record<FieldName, FieldSpec> = {
  second: { name: "second", label: "second", min: 0, max: 59 },
  minute: { name: "minute", label: "minute", min: 0, max: 59 },
  hour: { name: "hour", label: "hour", min: 0, max: 23 },
  dom: { name: "dom", label: "day of month", min: 1, max: 31 },
  month: { name: "month", label: "month", min: 1, max: 12 },
  dow: { name: "dow", label: "day of week", min: 0, max: 7 },
};

export const FIELD_ORDER: Record<Dialect, FieldName[]> = {
  unix: ["minute", "hour", "dom", "month", "dow"],
  spring: ["second", "minute", "hour", "dom", "month", "dow"],
};

const MONTH_NAMES = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
const DAY_NAMES = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];

/** One comma-separated piece of a field, kept for describing it in words. */
export type Item =
  | { kind: "all" }
  | { kind: "value"; value: number }
  | { kind: "range"; from: number; to: number }
  | { kind: "step"; from: number; to: number; step: number; star: boolean; open: boolean }
  | { kind: "last"; offset: number }
  | { kind: "lastWeekday" }
  | { kind: "nearestWeekday"; day: number }
  | { kind: "lastOf"; weekday: number }
  | { kind: "nth"; weekday: number; n: number };

export interface Field {
  name: FieldName;
  source: string;
  items: Item[];
  /** Plain values allowed (day of week normalised to 0 = Sunday … 6). */
  values: number[];
  /** Covers the whole range (*, ?, or a list that happens to). */
  all: boolean;
  /** Vixie's *_STAR flag: the field's first character is "*". */
  star: boolean;
}

export interface Cron {
  dialect: Dialect;
  source: string;
  /** The fields actually parsed: macros resolved. */
  expanded: string;
  macro?: string;
  fields: Record<FieldName, Field>;
}

export interface CronError {
  message: string;
  field?: FieldName;
  /** Index of the offending field among the fields typed. */
  index?: number;
  token?: string;
  /** A hint that switching dialect would help. */
  suggest?: Dialect;
}

export type ParseResult = { ok: true; cron: Cron } | { ok: false; error: CronError; reboot?: boolean };

export const MACROS: Record<string, { unix: string; spring: string; meaning: string }> = {
  "@yearly": { unix: "0 0 1 1 *", spring: "0 0 0 1 1 *", meaning: "once a year, at midnight on 1 January" },
  "@annually": { unix: "0 0 1 1 *", spring: "0 0 0 1 1 *", meaning: "once a year, at midnight on 1 January" },
  "@monthly": { unix: "0 0 1 * *", spring: "0 0 0 1 * *", meaning: "once a month, at midnight on the 1st" },
  "@weekly": { unix: "0 0 * * 0", spring: "0 0 0 * * 0", meaning: "once a week, at midnight between Saturday and Sunday" },
  "@daily": { unix: "0 0 * * *", spring: "0 0 0 * * *", meaning: "once a day, at midnight" },
  "@midnight": { unix: "0 0 * * *", spring: "0 0 0 * * *", meaning: "once a day, at midnight" },
  "@hourly": { unix: "0 * * * *", spring: "0 0 * * * *", meaning: "once an hour, at minute 0" },
};

/** Removes one pair of wrapping quotes or backticks and surrounding space. */
export function unquote(text: string): string {
  const t = text.trim();
  const m = /^(["'`“”‘’])([\s\S]*)(["'`“”‘’])$/.exec(t);
  return m && t.length >= 2 ? m[2].trim() : t;
}

export interface Detected {
  dialect?: Dialect;
  fields: number;
  reason: string;
}

/** Guesses the dialect from the number of fields. Says why, never guesses silently. */
export function detectDialect(text: string): Detected {
  const t = text.trim();
  if (t.startsWith("@")) return { dialect: "unix", fields: 0, reason: "a macro: both dialects accept it, Unix assumed" };
  const n = t.split(/\s+/).filter(Boolean).length;
  if (n === 5) return { dialect: "unix", fields: n, reason: "5 fields" };
  if (n === 6) return { dialect: "spring", fields: n, reason: "6 fields, the first is seconds" };
  return { fields: n, reason: `${n} field${n === 1 ? "" : "s"}` };
}

class FieldError extends Error {
  suggest?: Dialect;
  constructor(message: string, suggest?: Dialect) {
    super(message);
    this.suggest = suggest;
  }
}

function numberOrName(text: string, name: FieldName, dialect: Dialect): number {
  const upper = text.toUpperCase();
  if (/^\d+$/.test(text)) return Number(text);
  const list = name === "month" ? MONTH_NAMES : name === "dow" ? DAY_NAMES : undefined;
  if (list) {
    const index = list.indexOf(upper);
    // Spring numbers names like java.time: MON=1 … SUN=7, so SAT-SUN is a valid range there
    if (index >= 0) return name === "month" ? index + 1 : index === 0 && dialect === "spring" ? 7 : index;
    throw new FieldError(`"${text}" isn't a ${name === "month" ? "month" : "weekday"} name. Use three letters (${name === "month" ? "JAN…DEC" : "SUN…SAT"}) or a number.`);
  }
  if (upper === "?") {
    throw new FieldError(
      dialect === "spring" ? `"?" is only allowed in the day-of-month and day-of-week fields.` : `"?" is a Spring/Quartz placeholder. Unix cron doesn't accept it; use "*".`,
      dialect === "unix" ? "spring" : undefined,
    );
  }
  if (/[LW#]/i.test(text)) {
    throw new FieldError(`"${text}" uses L, W or #, which Unix cron doesn't support.`, "spring");
  }
  throw new FieldError(`"${text}" isn't a number.`);
}

function checkRange(value: number, spec: FieldSpec, token: string): number {
  if (value < spec.min || value > spec.max) {
    throw new FieldError(`${value} is out of range for ${spec.label} (${spec.min}–${spec.max}${spec.name === "dow" ? ", 0 and 7 are Sunday" : ""})${token !== String(value) ? ` in "${token}"` : ""}.`);
  }
  return value;
}

function expand(from: number, to: number, step: number): number[] {
  const out: number[] = [];
  for (let v = from; v <= to; v += step) out.push(v);
  return out;
}

function parseItem(token: string, spec: FieldSpec, dialect: Dialect): { item: Item; values: number[] } {
  const { name } = spec;
  const upper = token.toUpperCase();

  if (dialect === "spring" && name === "dom" && /[LW]/.test(upper)) {
    if (upper === "L") return { item: { kind: "last", offset: 0 }, values: [] };
    if (upper === "LW") return { item: { kind: "lastWeekday" }, values: [] };
    let m = /^L-(\d+)$/.exec(upper);
    if (m) {
      const offset = Number(m[1]);
      if (offset < 1 || offset > 30) throw new FieldError(`"${token}": the offset after "L-" must be 1–30.`);
      return { item: { kind: "last", offset: -offset }, values: [] };
    }
    m = /^(\d+)W$/.exec(upper);
    if (m) {
      const day = Number(m[1]);
      if (day < 1 || day > 31) throw new FieldError(`"${token}": the day before "W" must be 1–31.`);
      return { item: { kind: "nearestWeekday", day }, values: [] };
    }
    if (upper.startsWith("W")) throw new FieldError(`"${token}": W needs a day before it, like 15W.`);
    throw new FieldError(`"${token}" isn't valid. Day of month accepts L, L-n, LW or nW (like 15W).`);
  }

  if (dialect === "spring" && name === "dow" && /[L#]/.test(upper)) {
    const weekdayOf = (text: string): number => {
      if (text === "") throw new FieldError(`"${token}": a weekday is needed before ${upper.includes("#") ? "#" : "L"}.`);
      const v = numberOrName(text, "dow", dialect);
      checkRange(v, spec, token);
      return v % 7;
    };
    let m = /^(\w*)L$/.exec(upper);
    if (m) return { item: { kind: "lastOf", weekday: weekdayOf(m[1]) }, values: [] };
    m = /^(\w*)#(\d*)$/.exec(upper);
    if (m) {
      const weekday = weekdayOf(m[1]);
      if (m[2] === "") throw new FieldError(`"${token}": a number is needed after "#", like MON#2.`);
      const n = Number(m[2]);
      if (n < 1 || n > 5) throw new FieldError(`"${token}": the number after "#" must be 1–5.`);
      return { item: { kind: "nth", weekday, n }, values: [] };
    }
    throw new FieldError(`"${token}" isn't valid. Day of week accepts nL (last, like FRIL or 5L) and n#k (like MON#2).`);
  }

  if (dialect === "unix" && (/^(\d+L|[A-Z]{3}L|\w*#\w*|L(-\d+)?|LW|\d+W)$/.test(upper) || upper.includes("#"))) {
    throw new FieldError(`"${token}" uses L, W or #, which Unix cron doesn't support.`, "spring");
  }

  const [rangePart, stepPart, ...extra] = token.split("/");
  if (extra.length > 0) throw new FieldError(`"${token}" has more than one "/".`);
  let step: number | undefined;
  if (stepPart !== undefined) {
    if (!/^\d+$/.test(stepPart)) throw new FieldError(`"${token}": the step after "/" must be a whole number.`);
    step = Number(stepPart);
    if (!Number.isSafeInteger(step) || step > 2_147_483_647) throw new FieldError("That step exceeds the supported integer range.");
    if (step < 1) throw new FieldError(`"${token}": a step of 0 never moves. Use 1 or more.`);
  }

  const norm = (v: number) => (name === "dow" ? v % 7 : v);

  if (rangePart === "*" || (rangePart === "?" && dialect === "spring" && (name === "dom" || name === "dow") && token === "?")) {
    if (step === undefined) return { item: { kind: "all" }, values: expand(spec.min, name === "dow" ? 6 : spec.max, 1) };
    // "*" in day-of-week is 0–7 for Vixie, but Monday(1)–Sunday(7) for Spring (java.time)
    const from = name === "dow" && dialect === "spring" ? 1 : spec.min;
    const to = name === "dow" ? 7 : spec.max;
    return { item: { kind: "step", from, to, step, star: true, open: true }, values: expand(from, to, step).map(norm) };
  }
  if (rangePart === "?") {
    throw new FieldError(
      dialect === "spring" ? `"?" must stand alone, and only in the day-of-month or day-of-week field.` : `"?" is a Spring/Quartz placeholder. Unix cron doesn't accept it; use "*".`,
      dialect === "unix" ? "spring" : undefined,
    );
  }
  if (rangePart === "") throw new FieldError(`"${token}" is missing a value before "/".`);

  const dash = rangePart.indexOf("-");
  if (dash < 0) {
    const value = checkRange(numberOrName(rangePart, name, dialect), spec, token);
    if (step === undefined) return { item: { kind: "value", value }, values: [norm(value)] };
    if (dialect === "unix") {
      throw new FieldError(`"${token}": Unix cron only steps a range or "*". Write ${rangePart}-${name === "dow" ? 7 : spec.max}/${step}. (Spring reads ${token} that way.)`, "spring");
    }
    // Spring: "a/n" runs from a to the field's maximum
    const to = name === "dow" ? 7 : spec.max;
    return { item: { kind: "step", from: value, to, step, star: false, open: true }, values: expand(value, to, step).map(norm) };
  }

  const fromText = rangePart.slice(0, dash);
  const toText = rangePart.slice(dash + 1);
  if (fromText === "" || toText === "") throw new FieldError(`"${token}" is an incomplete range. Ranges look like 1-5.`);
  let from = checkRange(numberOrName(fromText, name, dialect), spec, token);
  const to = checkRange(numberOrName(toText, name, dialect), spec, token);
  // Spring maps SUN to 7; a range starting at Sunday starts at 0 instead
  if (dialect === "spring" && name === "dow" && from === 7 && to !== 7) from = 0;
  if (from > to) {
    throw new FieldError(`"${token}" runs backwards. Ranges go from low to high${name === "dow" ? "; split a wrap-around like FRI-MON into FRI-SAT,SUN-MON" : ""}.`);
  }
  const values = expand(from, to, step ?? 1).map(norm);
  if (step === undefined) return { item: { kind: "range", from, to }, values };
  return { item: { kind: "step", from, to, step, star: false, open: false }, values };
}

function parseField(source: string, spec: FieldSpec, dialect: Dialect): Field {
  if (source === "") throw new FieldError("is empty.");
  const pieces = source.split(",");
  const items: Item[] = [];
  const values = new Set<number>();
  for (const piece of pieces) {
    if (piece === "") throw new FieldError(`"${source}" has an empty item between commas.`);
    if (piece === "?" && pieces.length > 1) throw new FieldError(`"?" must stand alone.`);
    const parsed = parseItem(piece, spec, dialect);
    items.push(parsed.item);
    for (const v of parsed.values) values.add(v);
  }
  const sorted = [...values].sort((a, b) => a - b);
  const span = spec.name === "dow" ? 7 : spec.max - spec.min + 1;
  const hasSpecial = items.some((i) => i.kind === "last" || i.kind === "lastWeekday" || i.kind === "nearestWeekday" || i.kind === "lastOf" || i.kind === "nth");
  return { name: spec.name, source, items, values: sorted, all: !hasSpecial && sorted.length === span, star: source.startsWith("*") };
}

/** Parses an expression in the given dialect. Errors say which field and what was wrong. */
export function parseCron(input: string, dialect: Dialect): ParseResult {
  const text = unquote(input).replace(/\s+/g, " ").trim();
  if (text === "") return { ok: false, error: { message: "The expression is empty." } };

  let expanded = text;
  let macro: string | undefined;
  if (text.startsWith("@")) {
    const word = text.toLowerCase();
    if (word === "@reboot") {
      return {
        ok: false,
        reboot: true,
        error:
          dialect === "unix"
            ? { message: "@reboot runs once when the cron daemon starts, not on a schedule, so there are no next runs to list." }
            : { message: "Spring has no @reboot. Use an ApplicationReadyEvent listener instead.", suggest: "unix" },
      };
    }
    const m = MACROS[word];
    if (!m) return { ok: false, error: { message: `"${text}" isn't a macro I know. Try @yearly, @monthly, @weekly, @daily or @hourly.` } };
    macro = word;
    expanded = m[dialect];
  }

  const parts = expanded.split(" ");
  const order = FIELD_ORDER[dialect];
  if (parts.length !== order.length) {
    const n = parts.length;
    if (dialect === "unix" && n === 6) {
      return {
        ok: false,
        error: {
          message: "Unix cron has 5 fields; this has 6. With a leading seconds field this is Spring syntax. In a crontab, the sixth word would be the command.",
          suggest: "spring",
        },
      };
    }
    if (dialect === "spring" && n === 5) {
      return { ok: false, error: { message: "Spring needs 6 fields, starting with seconds; this has 5. As Unix cron it would be valid. Or put 0 in front for Spring.", suggest: "unix" } };
    }
    if (n === 7) {
      return { ok: false, error: { message: "7 fields looks like Quartz with a year at the end. Neither Unix cron nor Spring accepts a year field; drop it." } };
    }
    return { ok: false, error: { message: `${DIALECT_LABEL[dialect]} needs ${order.length} fields (${order.map((f) => SPECS[f].label).join(", ")}); this has ${n}.` } };
  }

  const fields = {} as Record<FieldName, Field>;
  for (let i = 0; i < order.length; i++) {
    const name = order[i];
    try {
      fields[name] = parseField(parts[i], SPECS[name], dialect);
    } catch (e) {
      const err = e instanceof FieldError ? e : new FieldError(String(e));
      return { ok: false, error: { message: err.message, field: name, index: i, token: parts[i], suggest: err.suggest } };
    }
  }
  if (dialect === "unix") {
    fields.second = { name: "second", source: "0", items: [{ kind: "value", value: 0 }], values: [0], all: false, star: false };
  }
  return { ok: true, cron: { dialect, source: text, expanded, macro, fields } };
}

/** Vixie's rule: either day field starting with "*" means both must match; otherwise either may. */
export function dayRule(cron: Cron): "and" | "or" {
  if (cron.dialect === "spring") return "and";
  return cron.fields.dom.star || cron.fields.dow.star ? "and" : "or";
}

/** Vixie's "wildcard job": the minute or hour field starts with "*". These follow the clock through DST changes. */
export function isWildcardJob(cron: Cron): boolean {
  return cron.fields.minute.star || cron.fields.hour.star;
}
