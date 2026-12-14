import { SITUATION_IDS, SITUATIONS, type SituationId } from "../situations";
import { chain, PH, PLACES, placeOf } from "../places/places";
import { telHref } from "../dial";
import national from "./national.json";
import ncr from "./ncr.json";
import type { Contact, Dataset, Kind } from "./types";

/**
 * The emergency contact registry: curated, version-controlled, bundled with
 * the page so it works offline and never waits on anyone else's server.
 * Pure functions over the datasets; validate() is what the tests and the
 * source check hold every entry to.
 */

export const DATASETS: Dataset[] = [national as Dataset, ncr as Dataset];

/** Everything that may be shown. Unconfirmed entries never are. */
export const CONTACTS: Contact[] = DATASETS.flatMap((d) => d.contacts).filter((c) => c.status !== "unconfirmed");

/** Responders first, always: a location never puts a water utility above an ambulance. */
export const KIND_ORDER: Kind[] = ["emergency", "crisis", "support", "service", "information"];

/** What each tier is, said plainly (never by colour alone). */
export const KIND_LABEL: Record<Kind, string> = {
  emergency: "Emergency response",
  crisis: "Crisis support",
  support: "Help and assistance",
  service: "Service lines",
  information: "Information",
};

export const NATIONAL_EMERGENCY_ID = "emergency-911";

export function contactById(id: string): Contact | undefined {
  return CONTACTS.find((c) => c.id === id);
}

/** How specific a coverage code is: the country 0, a region 1, a city 2 … */
function depth(code: string): number {
  return chain(code).length - 1;
}

/** Contacts that apply to a place: its own, its region's, the country's. */
export function applies(contact: Contact, place: string | undefined): boolean {
  if (contact.coverage === PH) return true;
  return chain(place).some((p) => p.code === contact.coverage);
}

/** Tier first; within a tier the most local line, then the registry's own order. */
export function order(contacts: Contact[]): Contact[] {
  const index = new Map(CONTACTS.map((c, i) => [c.id, i]));
  return [...contacts].sort(
    (a, b) =>
      KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind) ||
      depth(b.coverage) - depth(a.coverage) ||
      (index.get(a.id) ?? 0) - (index.get(b.id) ?? 0),
  );
}

/** Contacts grouped by tier, in tier order, empty tiers left out. */
export function byKind(contacts: Contact[]): { kind: Kind; contacts: Contact[] }[] {
  return KIND_ORDER.map((kind) => ({ kind, contacts: contacts.filter((c) => c.kind === kind) })).filter((g) => g.contacts.length > 0);
}

export function forSituation(situation: SituationId, place: string | undefined, contacts: Contact[] = CONTACTS): Contact[] {
  return order(contacts.filter((c) => c.for.includes(situation) && applies(c, place)));
}

/** The contacts that belong to the place itself or its region, not the whole country. */
export function localTo(place: string | undefined, contacts: Contact[] = CONTACTS): Contact[] {
  if (!place || place === PH) return [];
  return order(contacts.filter((c) => c.coverage !== PH && applies(c, place)));
}

/**
 * The numbers worth seeing before choosing anything: local responders where
 * the visitor is, then national responders and crisis lines. Never utilities
 * or information lines because a city is known.
 */
export function essentials(place: string | undefined, contacts: Contact[] = CONTACTS): Contact[] {
  const local = localTo(place, contacts).filter((c) => c.kind === "emergency");
  const national = contacts.filter((c) => c.coverage === PH && (c.kind === "emergency" || c.kind === "crisis") && c.id !== NATIONAL_EMERGENCY_ID);
  return [...order(local), ...order(national)];
}

export type Coverage =
  /** Nationwide view: nothing local asked for. */
  | { kind: "national" }
  /** Numbers of the place's own were found on official sources. */
  | { kind: "local"; count: number }
  /** Nothing of the place's own could be verified (looked into or not): national lines apply. */
  | { kind: "none"; surveyed: boolean };

export function coverageOf(place: string | undefined, datasets: Dataset[] = DATASETS, contacts: Contact[] = CONTACTS): Coverage {
  if (!place || place === PH) return { kind: "national" };
  const own = contacts.filter((c) => c.coverage === place);
  if (own.length > 0) return { kind: "local", count: own.length };
  return { kind: "none", surveyed: datasets.some((d) => d.surveyed.includes(place)) };
}

// --- search --------------------------------------------------------------

export function normalise(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9+ ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Edit distance with transpositions (optimal string alignment), stopping early past `max`. */
export function distance(a: string, b: string, max = 2): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev2: number[] = [];
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, prev2[j - 2] + 1);
      row.push(v);
      if (v < best) best = v;
    }
    if (best > max) return max + 1;
    prev2 = prev;
    prev = row;
  }
  return prev[b.length];
}

function haystack(contact: Contact): string {
  const situations = SITUATIONS.filter((s) => contact.for.includes(s.id)).flatMap((s) => [s.label, s.who, ...s.words]);
  const places = chain(contact.coverage).map((p) => `${p.name} ${p.short}`);
  const numbers = contact.channels.filter((ch) => ch.type !== "web").map((ch) => ch.value.replace(/\D/g, ""));
  return normalise([contact.org, contact.service, contact.note ?? "", ...situations, ...places, ...numbers].join(" "));
}

const HAYSTACKS = new Map<string, string>();
function textOf(contact: Contact): string {
  let text = HAYSTACKS.get(contact.id);
  if (text === undefined) HAYSTACKS.set(contact.id, (text = haystack(contact)));
  return text;
}

let VOCABULARY: string[] | null = null;
/** Every word the directory knows, for spelling slips. */
function vocabulary(): string[] {
  if (!VOCABULARY) {
    const words = new Set<string>();
    for (const c of CONTACTS) for (const w of textOf(c).split(" ")) if (w.length >= 4 && !/\d/.test(w)) words.add(w);
    for (const s of SITUATIONS) for (const w of normalise(s.words.join(" ")).split(" ")) if (w.length >= 4) words.add(w);
    VOCABULARY = [...words];
  }
  return VOCABULARY;
}

/**
 * A typed word, as the directory knows it: itself if it appears anywhere, or
 * the nearest known word within a slip or two ("ambulanse" → ambulansya,
 * "earthqauke" → earthquake). Short words and numbers are never guessed.
 */
export function understood(word: string, known: (w: string) => boolean): string | null {
  if (known(word)) return word;
  // a real word the directory knows elsewhere ("flood") is never "corrected" into a lookalike here ("blood")
  if (vocabulary().includes(word)) return null;
  if (word.length < 5 || /\d/.test(word)) return null;
  const max = word.length >= 8 ? 2 : 1;
  let best: string | null = null;
  let bestD = max + 1;
  for (const candidate of vocabulary()) {
    if (!known(candidate)) continue;
    const d = distance(word, candidate, max);
    if (d < bestD) {
      bestD = d;
      best = candidate;
    }
  }
  return best;
}

/**
 * Every word typed must be found somewhere (as typed, or as the word it was
 * nearly): the organisation, the service, a situation it's for, its area, or
 * a number. Nothing is guessed beyond spelling: no match is no match.
 * What applies where the visitor is comes before other cities' lines, and
 * responders before routine lines.
 */
export function search(query: string, place?: string, contacts: Contact[] = CONTACTS): Contact[] {
  const typed = normalise(query).split(" ").filter((w) => w.length > 0);
  if (typed.length === 0) return [];
  const words: string[] = [];
  for (const w of typed) {
    const u = understood(w, (x) => contacts.some((c) => textOf(c).includes(x)));
    if (u === null) return [];
    words.push(u);
  }
  const scored = contacts
    .map((contact) => {
      const text = textOf(contact);
      const head = normalise(`${contact.org} ${contact.service}`);
      let score = 0;
      for (const word of words) {
        if (!text.includes(word)) return null;
        score += head.includes(word) ? 3 : 1;
      }
      return { contact, score };
    })
    .filter((x): x is { contact: Contact; score: number } => x !== null);
  const scores = new Map(scored.map((s) => [s.contact.id, s.score]));
  const elsewhere = (c: Contact) => (applies(c, place) ? 0 : 1);
  return order(scored.map((s) => s.contact)).sort(
    (a, b) =>
      elsewhere(a) - elsewhere(b) ||
      KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind) ||
      (scores.get(b.id) ?? 0) - (scores.get(a.id) ?? 0),
  );
}

/** Places a query names ("makati", "QC" aside), so search can offer to look there. */
export function placesMatching(query: string): string[] {
  const q = normalise(query);
  if (q.length < 3) return [];
  return PLACES.filter((p) => p.level === "city" || p.level === "municipality" || p.level === "region")
    .filter((p) => normalise(p.short).startsWith(q) || normalise(p.name).split(" ").some((w) => w.length > 3 && w.startsWith(q)))
    .map((p) => p.code);
}

/** Situations a query points to, for the search to offer. */
export function situationsMatching(query: string): SituationId[] {
  const typed = normalise(query).split(" ").filter(Boolean);
  if (typed.length === 0) return [];
  return SITUATIONS.filter((s) => {
    const text = normalise(`${s.label} ${s.who} ${s.words.join(" ")}`);
    return typed.every((w) => understood(w, (x) => text.includes(x)) !== null);
  }).map((s) => s.id);
}

// --- freshness and provenance -----------------------------------------------

/** After this long, a check is old enough to say so. */
export const STALE_DAYS = 180;

export function daysSince(date: string, now: number): number {
  return Math.floor((now - Date.parse(`${date}T00:00:00+08:00`)) / 86_400_000);
}

export function isStale(date: string, now: number | null): boolean {
  return now !== null && daysSince(date, now) > STALE_DAYS;
}

/** The directory's own date: the newest change to any file. */
export function updatedOn(datasets: Dataset[] = DATASETS): string {
  return datasets.map((d) => d.updated).sort().at(-1) ?? "";
}

/** The oldest check among what is shown: how old the directory's weakest link is. */
export function oldestCheck(contacts: Contact[] = CONTACTS): string {
  return contacts.map((c) => c.checked).sort()[0] ?? "";
}

/** How many of the numbers shown a person has confirmed on their source. */
export function confirmedByPeople(contacts: Contact[] = CONTACTS): { confirmed: number; total: number } {
  return { confirmed: contacts.filter((c) => c.checkedBy === "person").length, total: contacts.length };
}

/** A short fingerprint of the directory: the offline copy's version. */
export function directoryVersion(datasets: Dataset[] = DATASETS): string {
  const text = JSON.stringify(datasets);
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

/** "14 Dec 2026", the same on the server and in every browser. */
export function day(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${d} ${months[m - 1]} ${y}`;
}

// --- validation -----------------------------------------------------------

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Every rule an entry has to meet. Returns the problems, as sentences, so a
 * test (and the source check) can say exactly what's wrong.
 */
export function validate(datasets: Dataset[] = DATASETS, today = Date.now()): string[] {
  const problems: string[] = [];
  const ids = new Set<string>();
  for (const dataset of datasets) {
    const at = (what: string) => problems.push(`${dataset.id}: ${what}`);
    if (!DATE.test(dataset.updated)) at(`updated "${dataset.updated}" is not a date`);
    if (dataset.coverage !== PH && !placeOf(dataset.coverage)) at(`coverage ${dataset.coverage} is not a known place`);
    for (const code of dataset.surveyed) if (!placeOf(code)) at(`surveyed ${code} is not a known place`);
    for (const gap of dataset.gaps) if (!placeOf(gap.place)) at(`gap for ${gap.place}, which is not a known place`);
    for (const c of dataset.contacts) {
      const is = (what: string) => at(`${c.id}: ${what}`);
      if (ids.has(c.id)) is("duplicate id");
      ids.add(c.id);
      if (!c.org || !c.service) is("needs an organisation and a service");
      if (!KIND_ORDER.includes(c.kind)) is(`unknown kind ${c.kind}`);
      if (!["verified", "conflict", "unconfirmed"].includes(c.status)) is(`unknown status ${c.status}`);
      if (c.checkedBy !== "person" && c.checkedBy !== "assistant") is(`checkedBy must be "person" or "assistant"`);
      if (c.for.length === 0) is("isn't for any situation");
      for (const s of c.for) if (!SITUATION_IDS.includes(s)) is(`unknown situation ${s}`);
      if (c.coverage !== PH && !placeOf(c.coverage)) is(`coverage ${c.coverage} is not a known place`);
      // a file only holds its own area
      if (dataset.coverage !== PH && !chain(c.coverage).some((p) => p.code === dataset.coverage)) is(`coverage ${c.coverage} is outside ${dataset.id}`);
      if (!/^https:\/\//.test(c.source)) is("source must be an https URL");
      for (const url of c.also ?? []) if (!/^https:\/\//.test(url)) is(`also ${url} must be an https URL`);
      if (!DATE.test(c.checked) || Number.isNaN(Date.parse(c.checked))) is(`checked "${c.checked}" is not a date`);
      else if (Date.parse(c.checked) > today + 86_400_000) is("checked in the future");
      if (c.status === "conflict" && !c.note) is("a conflict must say what the sources disagree about");
      if (c.channels.length === 0) is("has no way to reach it");
      for (const ch of c.channels) {
        if (ch.type === "web" && !/^https:\/\//.test(ch.value)) is(`web channel ${ch.value} must be https`);
        if (ch.source && !/^https:\/\//.test(ch.source)) is(`source for ${ch.value} must be an https URL`);
        if ((ch.type === "phone" || ch.type === "sms") && !telHref(ch.value)) is(`${ch.value} is not a number a phone can dial`);
      }
      if (c.kind === "emergency" && !c.channels.some((ch) => ch.type === "phone")) is("an emergency line needs a phone number");
    }
  }
  return problems;
}
