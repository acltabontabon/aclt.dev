/**
 * Pesos in and out: reading what people type ("45k", "₱45,000.50") and
 * writing amounts back the way a payslip would. No presentation beyond the
 * number itself; the jokes live in words.ts.
 */

/** Rounds to centavos, half away from zero, the way payroll does. */
export function r2(value: number): number {
  const sign = value < 0 ? -1 : 1;
  return (sign * Math.round(Math.abs(value) * 100 + 1e-7)) / 100;
}

/** The largest monthly amount the tool takes seriously. */
export const MAX_AMOUNT = 1_000_000_000;

export const MAX_AMOUNT_LENGTH = 64;

export type Parsed = { kind: "empty" } | { kind: "ok"; value: number } | { kind: "invalid"; reason: string };

/** "a month", "/mo", "per year": how often, when somebody types it after the amount. */
const PER_MONTH = /\s*(?:\/|\bper\b|\ba\b)?\s*\b(?:months?|mos?|monthly)\b\.?$/;
const PER_YEAR = /\s*(?:\/|\bper\b|\ba\b)?\s*\b(?:years?|yrs?|annum|annually|yearly)\b\.?$/;

/**
 * Reads an amount in pesos. Accepts thousands separators (commas, spaces,
 * apostrophes), a peso sign or "PHP", centavos, k/m suffixes and the period
 * the field already asks for ("45,000 a month"). Never guesses: anything else
 * is invalid, with the reason in plain words.
 */
export function parseAmount(text: string, period: "month" | "year" = "month"): Parsed {
  if (text.length > MAX_AMOUNT_LENGTH) return { kind: "invalid", reason: "That amount is too long." };
  let s = text.trim().toLowerCase().replace(/[\u00a0\u202f]/g, " ");
  if (!s) return { kind: "empty" };
  if ((period === "month" ? PER_YEAR : PER_MONTH).test(s))
    return { kind: "invalid", reason: period === "month" ? "That's by the year. This one takes a month's amount." : "That's by the month. This one takes a year's amount." };
  s = s.replace(period === "month" ? PER_MONTH : PER_YEAR, "").trim();
  s = s.replace(/^(₱|php|p)\s*/, "").replace(/\s*(php|pesos?)$/, "").trim();
  if (s.startsWith("-")) return { kind: "invalid", reason: "A negative salary is called a loan." };
  let scale = 1;
  const suffix = /([km])$/.exec(s);
  if (suffix) {
    scale = suffix[1] === "k" ? 1_000 : 1_000_000;
    s = s.slice(0, -1).trim();
  }
  // Validate grouping before stripping it so a decimal comma cannot inflate a pasted salary.
  if (/^[\d.,' ]+$/.test(s) && /[,' ]/.test(s) && !/^\d{1,3}([,' ])\d{3}(?:\1\d{3})*(?:\.\d*)?$/.test(s))
    return { kind: "invalid", reason: "Group thousands in threes and use a decimal point for centavos." };
  if (!/^\d+([,' ]\d+)*,?(\.\d*)?$|^\.\d+$/.test(s)) return { kind: "invalid", reason: "That isn't an amount I can read. Digits, please: 45000, 45,000 or 45k." };
  const value = Number(s.replace(/[,' ]/g, "")) * scale;
  if (!Number.isFinite(value)) return { kind: "invalid", reason: "That isn't an amount I can read." };
  if (value > MAX_AMOUNT * (period === "year" ? 12 : 1)) return { kind: "invalid", reason: period === "year" ? "Enter at most 12 billion a year." : "That's more than a billion a month. The tables weren't written for you." };
  return { kind: "ok", value: r2(value) };
}

const whole = new Intl.NumberFormat("en-PH", { maximumFractionDigits: 0 });
const cents = new Intl.NumberFormat("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** ₱45,000.00, the way a receipt says it. */
export function peso(value: number, opts: { cents?: boolean; sign?: boolean } = {}): string {
  const showCents = opts.cents ?? true;
  const abs = Math.abs(value);
  const body = showCents ? cents.format(r2(abs)) : whole.format(Math.round(abs));
  const sign = value < 0 ? "−" : opts.sign && value > 0 ? "+" : "";
  return `${sign}₱${body}`;
}

/** ₱45,000 for big numbers, ₱12.34 below a hundred: what reads best in a sentence. */
export function pesoSay(value: number): string {
  return peso(value, { cents: Math.abs(value) < 100 && Math.round(value) !== value });
}

// A salary edit formats dozens of figures with the same few precisions.
const formats = new Map([[0, whole]]);

/** A count in words people read at a glance: 1,234 or 2.5. */
export function count(value: number, digits = 0): string {
  let format = formats.get(digits);
  if (!format) {
    format = new Intl.NumberFormat("en-PH", { maximumFractionDigits: digits });
    formats.set(digits, format);
  }
  return format.format(value);
}

export function percent(value: number, digits = 1): string {
  const p = value * 100;
  const d = Math.abs(p) >= 100 ? 0 : digits;
  return `${count(p, d)}%`;
}

/** A share, always to one decimal, so a column of them lines up: 8.0%, 0.4%. */
export function share(value: number): string {
  return `${(Math.round(value * 1000) / 10).toFixed(1)}%`;
}

/** Writes a typed amount back with separators, keeping what's being typed (a trailing dot, centavos). */
export function tidyTyping(text: string): string {
  const m = /^\s*(₱|php)?\s*([\d,' ]*)(\.\d{0,2})?\s*([km])?\s*$/i.exec(text);
  if (!m || !m[2]) return text;
  const digits = m[2].replace(/[,' ]/g, "");
  if (!digits || digits.length > 10) return text;
  return `${whole.format(Number(digits))}${m[3] ?? ""}${m[4] ?? ""}`;
}

/** Working time, said in the largest unit that keeps it readable. */
export function duration(minutes: number, perDay: number): string {
  if (!Number.isFinite(minutes) || minutes < 0) return "—";
  if (minutes < 1) return `${count(Math.max(minutes * 60, 1))} second${minutes * 60 >= 1.5 ? "s" : ""}`;
  if (minutes < 90) return `${count(Math.round(minutes))} minute${Math.round(minutes) === 1 ? "" : "s"}`;
  const hours = minutes / 60;
  if (hours < perDay * 1.5) return `${count(hours, 1)} hours`;
  const days = hours / perDay;
  return `${count(days, days < 10 ? 1 : 0)} working days`;
}
