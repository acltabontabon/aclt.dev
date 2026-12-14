/**
 * How /about says what the public record holds: names, dates and ages, and
 * which languages are worth naming. Pure, so it is tested; the words a verb
 * becomes are here too, so the page never improvises one.
 */
import { SMALL_LANGUAGE, type LanguageShare, type LatelyKind } from "@/github/footprint";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/** Dates are said in Philippine time, like the dial. */
const OFFSET = 8 * HOUR;

/** "12 Dec", or "12 Dec 2025" when it isn't this year. Deterministic: no clock. */
export function dateOf(at: string, year?: number): string {
  const d = new Date(Date.parse(at) + OFFSET);
  const date = d.toLocaleString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
  return year !== undefined && d.getUTCFullYear() !== year ? `${date} ${d.getUTCFullYear()}` : date;
}

/** "15 Dec 2025". */
export function fullDate(at: string): string {
  const d = new Date(Date.parse(at) + OFFSET);
  return `${d.toLocaleString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })} ${d.getUTCFullYear()}`;
}

/** How long ago, as briefly as a ledger can say it: "2h", "3d", "5w", "4mo", "1y". Never negative. */
export function ago(at: string, now: number): string {
  const ms = Math.max(0, now - Date.parse(at));
  if (ms < HOUR) return "<1h";
  if (ms < DAY) return `${Math.floor(ms / HOUR)}h`;
  if (ms < 14 * DAY) return `${Math.floor(ms / DAY)}d`;
  if (ms < 60 * DAY) return `${Math.floor(ms / (7 * DAY))}w`;
  if (ms < 365 * DAY) return `${Math.floor(ms / (30.44 * DAY))}mo`;
  return `${Math.floor(ms / (365.25 * DAY))}y`;
}

/** The same, said in words for a screen reader or a tooltip. */
export function agoInWords(at: string, now: number): string {
  const short = ago(at, now);
  if (short === "<1h") return "less than an hour ago";
  const n = parseInt(short, 10);
  const unit = short.replace(/^\d+/, "");
  const word = { h: "hour", d: "day", w: "week", mo: "month", y: "year" }[unit] ?? unit;
  return `${n} ${word}${n === 1 ? "" : "s"} ago`;
}

export const VERBS: Record<LatelyKind, string> = {
  released: "Released",
  previewed: "Previewed",
  created: "Created",
  updated: "Updated",
  contributed: "Contributed",
};

export interface Named {
  name: string;
  /** /contraband's page for it, when it has one. */
  slug?: string;
  /** It isn't mine: someone else's repository. */
  theirs: boolean;
}

/**
 * What a repository is called on this site: its /contraband title when it
 * is there, "aclt.dev" for this site's own, otherwise its GitHub name
 * ("owner/name" when the owner isn't me).
 */
export function nameOf(repo: string, login: string, siteRepo: string, project: (repo: string) => { slug: string; title: string } | undefined): Named {
  const found = project(repo);
  if (found) return { name: found.title, slug: found.slug, theirs: false };
  if (repo.toLowerCase() === siteRepo.toLowerCase()) return { name: "aclt.dev", theirs: false };
  const [owner, name] = repo.split("/");
  return owner.toLowerCase() === login.toLowerCase() ? { name, theirs: false } : { name: repo, theirs: true };
}

export interface Spoken {
  shown: LanguageShare[];
  /** Pooled: everything under SMALL_LANGUAGE, or past `most`. */
  other?: { share: number; names: string[] };
}

/** The languages worth a row of their own, and the rest pooled into one. */
export function languagesToSay(all: LanguageShare[], most = 5): Spoken {
  const shown = all.filter((l) => l.share >= SMALL_LANGUAGE).slice(0, most);
  const rest = all.filter((l) => !shown.includes(l));
  const share = rest.reduce((sum, l) => sum + l.share, 0);
  return { shown, other: rest.length ? { share, names: rest.map((l) => l.name) } : undefined };
}

/** A share as a whole percentage, never "0%" for something that is there. */
export function percent(share: number): string {
  const p = Math.round(share * 100);
  return share > 0 && p === 0 ? "<1%" : `${p}%`;
}

/** "2,130". */
export const count = (n: number) => n.toLocaleString("en-US");
