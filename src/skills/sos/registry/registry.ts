import { SITUATION_IDS, type SituationId } from "../situations";
import { chain, isPlace, learn, PH, placeOf } from "../places/places";
import { isISODate } from "../../lib/days";
import { dialable, telHref } from "../dial";
import national from "./national.json";
import ncr from "./ncr.json";
import type { Category, Channel, Contact, Dataset, Kind, Line } from "./types";

/**
 * The emergency contact registry: curated, version-controlled, bundled with
 * the page so it works offline and never waits on anyone else's server.
 * national.json, ncr.json, and one file per local government
 * (lgu/<PSGC>.json: the city or municipality and its barangays), all in the
 * page: a local number must never depend on the network either.
 * Pure functions over the datasets; validate() is what the tests and the
 * source check hold every entry to.
 */

const LGUS = Object.values(import.meta.glob<Dataset>("./lgu/*.json", { eager: true, import: "default" })).sort((a, b) => a.id.localeCompare(b.id));

export const DATASETS: Dataset[] = [national as Dataset, ncr as Dataset, ...LGUS];

// the barangays a file names become places, here and in the prerendered page alike
learn(DATASETS.flatMap((d) => d.places ?? []));

/** Everything that may be shown. Unconfirmed entries never are. */
export const CONTACTS: Contact[] = DATASETS.flatMap((d) => d.contacts).filter((c) => c.status !== "unconfirmed");

/** Responders first, always: a location never puts a water utility above an ambulance. */
export const KIND_ORDER: Kind[] = ["emergency", "crisis", "support", "service", "information"];

export const NATIONAL_EMERGENCY_ID = "emergency-911";

const CATEGORIES: Category[] = ["command", "rescue", "police", "fire", "ambulance", "hospital", "health", "barangay", "tanod", "welfare", "crisis", "travel", "overseas", "utility", "warning", "government"];

const LINES: Line[] = ["dispatch", "hotline", "office"];

/** How a row says what answers, beside the number: never by colour alone. */
export const LINE_LABEL: Record<Line, string | null> = {
  dispatch: "dispatch",
  hotline: null,
  office: "office line",
};

/** A channel's number as the page says it: one anybody can dial by hand, with +63 on the lines meant for people abroad. */
export function numberOf(contact: Contact, channel: Channel): string {
  return channel.type === "web" ? channel.value : dialable(channel.value, contact.for.includes("overseas"));
}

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

const INDEX = new Map(CONTACTS.map((c, i) => [c.id, i]));

/**
 * Tier first; within a tier the most local line (barangay, city, region,
 * country), lines that answer before offices, a command center before
 * rescue, police, fire and the rest (CATEGORIES), then the registry's order.
 */
export function order(contacts: Contact[]): Contact[] {
  return [...contacts].sort(
    (a, b) =>
      KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind) ||
      depth(b.coverage) - depth(a.coverage) ||
      LINES.indexOf(a.line) - LINES.indexOf(b.line) ||
      CATEGORIES.indexOf(a.category) - CATEGORIES.indexOf(b.category) ||
      (INDEX.get(a.id) ?? 0) - (INDEX.get(b.id) ?? 0),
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

/** Stations a city lists one by one (police, fire, ambulance units): many of the same are for a situation's list, not the first screen. */
const STATIONS: Category[] = ["police", "fire", "ambulance"];

/** What a city's own responders are, when only their offices' numbers are published. */
const RESPONDERS: Category[] = ["command", "rescue", "police", "fire", "ambulance"];

/** Whether a city publishes a line that sends help: some only list their offices. */
export function dispatches(place: string | undefined, contacts: Contact[] = CONTACTS): boolean {
  const levels = place ? localLevels(place) : [];
  return contacts.some((c) => c.kind === "emergency" && levels.includes(c.coverage));
}

/**
 * The numbers worth seeing before choosing anything: local responders where
 * the visitor is (a city's command center and rescue; its police or fire
 * station when it lists just one) and their own barangay's lines, then
 * national responders and crisis lines. A city that publishes no dispatch
 * line has its responders' offices here instead, as the office lines they
 * are. Never utilities or information lines because a city is known.
 */
export function essentials(place: string | undefined, contacts: Contact[] = CONTACTS): Contact[] {
  const local = localTo(place, contacts);
  const many = (c: Contact) => STATIONS.includes(c.category) && local.filter((o) => o.coverage === c.coverage && o.category === c.category).length > 1;
  const barangay = (c: Contact) => placeOf(c.coverage)?.level === "barangay" && c.kind !== "service" && c.kind !== "information";
  const officesOnly = !dispatches(place, contacts);
  const office = (c: Contact) => officesOnly && c.kind === "support" && RESPONDERS.includes(c.category) && !many(c);
  const key = local.filter((c) => barangay(c) || office(c) || (c.kind === "emergency" && !many(c)));
  const national = contacts.filter((c) => c.coverage === PH && (c.kind === "emergency" || c.kind === "crisis") && c.id !== NATIONAL_EMERGENCY_ID);
  return [...order(key), ...order(national)];
}

export type Coverage =
  /** Nationwide view: nothing local asked for. */
  | { kind: "national" }
  /**
   * Local numbers were found on official sources: the place's own, or (`at`
   * a broader place) its city's when its barangay has none listed.
   */
  | { kind: "local"; count: number; at: string }
  /** Nothing local could be verified (looked into or not): regional and national lines apply. */
  | { kind: "none"; surveyed: boolean };

/** The place and the local levels above it, up to its city or municipality: where a "local number" can come from. */
function localLevels(place: string): string[] {
  const out: string[] = [];
  for (const p of chain(place)) {
    if (p.level === "region" || p.level === "country") break;
    out.push(p.code);
  }
  return out;
}

export function coverageOf(place: string | undefined, datasets: Dataset[] = DATASETS, contacts: Contact[] = CONTACTS): Coverage {
  if (!place || place === PH) return { kind: "national" };
  const levels = localLevels(place);
  for (const code of levels) {
    const own = contacts.filter((c) => c.coverage === code);
    if (own.length > 0) return { kind: "local", count: own.length, at: code };
  }
  const looked = levels.length ? levels : [place];
  return { kind: "none", surveyed: datasets.some((d) => d.surveyed.some((s) => looked.includes(s))) };
}

// --- freshness and provenance -----------------------------------------------

/** After this long, a check is old enough to say so. */
const STALE_DAYS = 180;

function daysSince(date: string, now: number): number {
  return Math.floor((now - Date.parse(`${date}T00:00:00+08:00`)) / 86_400_000);
}

export function isStale(date: string, now: number | null): boolean {
  return now !== null && daysSince(date, now) > STALE_DAYS;
}

/** The directory's own date: the newest change to any file. */
export function updatedOn(datasets: Dataset[] = DATASETS): string {
  return datasets.map((d) => d.updated).sort().at(-1) ?? "";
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

// The bundled directory stays fixed for the life of the page.
export const DIRECTORY_VERSION = directoryVersion();

/** "14 Dec 2026", the same on the server and in every browser. */
export function day(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${d} ${months[m - 1]} ${y}`;
}

// --- validation -----------------------------------------------------------

/**
 * Every rule an entry has to meet. Returns the problems, as sentences, so a
 * test (and the source check) can say exactly what's wrong.
 */
export function validate(datasets: Dataset[] = DATASETS, today = Date.now()): string[] {
  const problems: string[] = [];
  const ids = new Set<string>();
  for (const dataset of datasets) {
    const at = (what: string) => problems.push(`${dataset.id}: ${what}`);
    if (!isISODate(dataset.updated)) at(`updated "${dataset.updated}" is not a date`);
    if (dataset.coverage !== PH && !placeOf(dataset.coverage)) at(`coverage ${dataset.coverage} is not a known place`);
    for (const place of dataset.places ?? []) {
      if (!isPlace(place)) at(`place ${JSON.stringify(place)} is not a place (code, name, short, level, parent)`);
      else if (!placeOf(place.parent)) at(`place ${place.code}'s parent ${place.parent} is not a known place`);
      else if (dataset.coverage !== PH && !chain(place.code).some((p) => p.code === dataset.coverage)) at(`place ${place.code} is outside ${dataset.id}`);
    }
    for (const w of dataset.watch ?? []) {
      if (!/^https:\/\//.test(w.url)) at(`watched page ${w.url} must be an https URL`);
      if (!placeOf(w.place)) at(`watched page for ${w.place}, which is not a known place`);
    }
    for (const code of dataset.surveyed) if (!placeOf(code)) at(`surveyed ${code} is not a known place`);
    for (const gap of dataset.gaps) if (!placeOf(gap.place)) at(`gap for ${gap.place}, which is not a known place`);
    for (const c of dataset.contacts) {
      const is = (what: string) => at(`${c.id}: ${what}`);
      if (ids.has(c.id)) is("duplicate id");
      ids.add(c.id);
      if (!c.org || !c.service) is("needs an organisation and a service");
      if (!KIND_ORDER.includes(c.kind)) is(`unknown kind ${c.kind}`);
      if (!CATEGORIES.includes(c.category)) is(`unknown category ${c.category}`);
      if (!LINES.includes(c.line)) is(`unknown line ${c.line}`);
      // the emergency tier is for numbers that send help: an office's number is a help line, said so
      if (c.kind === "emergency" && c.line !== "dispatch") is("an emergency line must be a dispatch line; an office number belongs with the help lines");
      if (!["verified", "conflict", "unconfirmed"].includes(c.status)) is(`unknown status ${c.status}`);
      if (c.checkedBy !== "person" && c.checkedBy !== "assistant") is(`checkedBy must be "person" or "assistant"`);
      if (c.for.length === 0) is("isn't for any situation");
      for (const s of c.for) if (!SITUATION_IDS.includes(s)) is(`unknown situation ${s}`);
      if (c.coverage !== PH && !placeOf(c.coverage)) is(`coverage ${c.coverage} is not a known place`);
      // a file only holds its own area
      if (dataset.coverage !== PH && !chain(c.coverage).some((p) => p.code === dataset.coverage)) is(`coverage ${c.coverage} is outside ${dataset.id}`);
      if (!/^https:\/\//.test(c.source)) is("source must be an https URL");
      for (const url of c.also ?? []) if (!/^https:\/\//.test(url)) is(`also ${url} must be an https URL`);
      if (!isISODate(c.checked)) is(`checked "${c.checked}" is not a date`);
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
