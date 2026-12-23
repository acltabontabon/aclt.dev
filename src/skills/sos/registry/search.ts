import { dialable, digits } from "../dial";
import { chain, knownPlaces, NCR, placeOf } from "../places/places";
import { urgent as urgentKind } from "../../urgent";
import { SITUATION_IDS, SITUATIONS, type SituationId } from "../situations";
import { applies, contactById, CONTACTS, essentials, KIND_ORDER, NATIONAL_EMERGENCY_ID, order } from "./registry";
import type { Category, Contact } from "./types";

/**
 * Searching the directory. What someone types is read as three things, in
 * plain English, Filipino or both at once:
 *
 *  - a place ("makati", "maynila", "brgy 649"): whose numbers;
 *  - a need ("atake sa puso", "baha", "brownout"): the situation it is;
 *  - a name or a number ("red cross", "143"): the lines that say so.
 *
 * Words count whole: "baha" is a flood, never Bahay Toro, and "er" is an
 * emergency room, never water. Only the last word may be unfinished, and a
 * word the directory doesn't know at all may be a slip or two from one it
 * does. Whatever sounds like an emergency gets 911 first. Pure and tested.
 */

/** What search ignores: words that carry no meaning of their own here. */
const FILLER = new Set(
  (
    "a an the in at on of for to from near nearby nearest closest around my our me i im we us is are am there theres has have had need needs want please call dial number numbers no contact phone telephone tel who whom what where when how do does can could will should and or with some someone somebody " +
    "ang ng nang mga sa si na nasa may mayroon meron po opo ko ako kami namin natin nila niya siya ba lang yung yong ano saan nasaan sino paano tawag tawagan numero kailangan ito dito doon"
  ).split(" "),
);

/** Asking for help without saying what kind. */
const ALARM = ["emergency", "emergencies", "help", "help me", "sos", "tulong", "tulungan", "saklolo", "hotline", "hotlines"];

/** What else a place is called, for the ones people rarely call by name. */
const ALIASES: [code: string, names: string[]][] = [
  [NCR, ["ncr", "metro manila", "manila metro"]],
  ["1380600000", ["maynila", "tondo", "sampaloc", "ermita", "malate", "quiapo", "binondo", "intramuros", "paco", "pandacan", "santa mesa", "sta mesa"]],
  ["1381300000", ["qc", "quezon", "cubao", "diliman"]],
  ["1381500000", ["bgc", "bonifacio global city", "global city"]],
  ["1380100000", ["kalookan"]],
  ["1380200000", ["laspinas"]],
];

/** What people call each kind of service: "presinto", "barangay hall", "health center". */
const CATEGORY_WORDS: Record<Category, string> = {
  command: "command center emergency hotline",
  rescue: "rescue drrmo cdrrmo mdrrmo disaster",
  police: "police station precinct presinto pulis pnp",
  fire: "fire station bumbero bfp",
  ambulance: "ambulance ambulansya",
  hospital: "hospital ospital emergency room er",
  health: "health center health office clinic",
  barangay: "barangay hall brgy",
  tanod: "tanod barangay peacekeeping",
  welfare: "social welfare women children",
  crisis: "crisis",
  travel: "road traffic",
  overseas: "abroad",
  utility: "utility",
  warning: "warning bulletin",
  government: "city hall municipal hall",
};

/** Agencies by the initials people know, where an entry spells them out. */
const INITIALS: [RegExp, string][] = [
  [/\bred cross\b/, "prc"],
  [/\bfire protection\b/, "bfp"],
  [/\bnational police\b/, "pnp"],
  [/\bcoast guard\b/, "pcg"],
  [/\bmental health\b/, "ncmh"],
  [/\bdepartment of health\b/, "doh"],
  [/\bsocial welfare and development\b/, "dswd"],
  [/\bcivil defense\b/, "ocd"],
  [/\bchildren protection center\b/, "wcpc vawc"],
  [/\bmigrant workers\b/, "dmw poea ofw"],
  [/\bforeign affairs\b/, "dfa embassy consulate"],
];

export function normalise(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

const split = (text: string) => normalise(text).split(" ").filter(Boolean);
/** The words that say something: "hindi ako makahinga" and "hindi makahinga" are the same. */
const meaningful = (text: string) => split(text).filter((w) => !FILLER.has(w));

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

// --- what the directory knows ------------------------------------------------------

interface Entry {
  /** The words of its name and service. */
  head: Set<string>;
  /** Those, its note, and what its kind of service is called. */
  text: Set<string>;
  /** Its numbers, digits only, as written and as dialled. */
  numbers: string[];
}

const ENTRIES = new WeakMap<Contact, Entry>();
function entryOf(contact: Contact): Entry {
  let entry = ENTRIES.get(contact);
  if (!entry) {
    const name = normalise(`${contact.org} ${contact.service}`);
    const head = new Set([...name.split(" "), ...INITIALS.flatMap(([re, also]) => (re.test(name) ? also.split(" ") : []))]);
    const numbers = contact.channels.filter((ch) => ch.type !== "web").flatMap((ch) => [ch.value, dialable(ch.value)].map((n) => digits(n).replace("+", "")));
    entry = { head, text: new Set([...head, ...split(contact.note ?? ""), ...CATEGORY_WORDS[contact.category].split(" ")]), numbers };
    ENTRIES.set(contact, entry);
  }
  return entry;
}

/** A phrase that means something, and what. */
interface Phrase {
  words: string[];
  needs: SituationId[];
  /** Situations an agency's name belongs to: only used when no line is listed under that name. */
  agencies: SituationId[];
  places: string[];
  alarm: boolean;
}

interface Lexicon {
  /** By first word, longest first. */
  phrases: Map<string, Phrase[]>;
  /** Every word any entry, phrase or place uses. */
  words: Set<string>;
  /** Of those, the ones worth correcting a slip towards. */
  long: string[];
}

let LEXICON: { places: number; lexicon: Lexicon } | null = null;

/** The words the directory knows, worked out again when more places have been learned. */
function lexicon(): Lexicon {
  const places = knownPlaces();
  if (LEXICON?.places === places.length) return LEXICON.lexicon;
  const all = new Map<string, Phrase>();
  const phrase = (text: string): Phrase | null => {
    const words = meaningful(text);
    if (words.length === 0) return null;
    const key = words.join(" ");
    let found = all.get(key);
    if (!found) all.set(key, (found = { words, needs: [], agencies: [], places: [], alarm: false }));
    return found;
  };
  for (const s of SITUATIONS) {
    for (const text of s.words) phrase(text)?.needs.push(s.id);
    for (const text of s.agencies) phrase(text)?.agencies.push(s.id);
  }
  for (const text of ALARM) phrase(text)!.alarm = true;
  const aliases = new Map(ALIASES);
  for (const p of places) {
    if (p.level === "country") continue;
    const names = p.level === "barangay" ? [p.short, `brgy ${p.short.replace(/^barangay\s+/i, "")}`, `barangay ${p.short.replace(/^barangay\s+/i, "")}`] : [p.short, p.name, ...(p.level === "city" ? [`${p.short.replace(/ city$/i, "")} city`] : [])];
    for (const name of new Set([...names, ...(aliases.get(p.code) ?? [])])) {
      const found = phrase(name);
      if (found && !found.places.includes(p.code)) found.places.push(p.code);
    }
  }
  const phrases = new Map<string, Phrase[]>();
  const words = new Set<string>(FILLER);
  for (const p of all.values()) {
    phrases.set(p.words[0], [...(phrases.get(p.words[0]) ?? []), p]);
    for (const w of p.words) words.add(w);
  }
  for (const list of phrases.values()) list.sort((a, b) => b.words.length - a.words.length);
  for (const c of CONTACTS) for (const w of entryOf(c).text) words.add(w);
  const made = { phrases, words, long: [...words].filter((w) => w.length >= 4 && !/\d/.test(w)) };
  LEXICON = { places: places.length, lexicon: made };
  return made;
}

/** The nearest word the directory knows, within a slip or two ("ambulanse", "earthqauke"). Short words and numbers are never guessed. */
function spelled(word: string, known: Lexicon): string | null {
  if (word.length < 5 || /\d/.test(word)) return null;
  let max = word.length >= 8 ? 2 : 1;
  let best: string | null = null;
  for (const candidate of known.long) {
    const d = distance(word, candidate, max);
    if (d > max) continue;
    best = candidate;
    if (d === 1) break;
    max = d - 1;
  }
  return best;
}

// --- reading a search ----------------------------------------------------------------

interface Token {
  word: string;
  /** Possibly unfinished: it may be the beginning of a longer word. */
  open: boolean;
}

interface Reading {
  /** What was typed, as the directory spells it, without the little words. */
  tokens: Token[];
  places: string[];
  needs: SituationId[];
  agencies: SituationId[];
  alarm: boolean;
  /** What is neither a place nor a need. */
  rest: Token[];
  /** Phrases that were understood cover everything typed. */
  whole: boolean;
}

const fits = (token: Token, word: string) => token.word === word || (token.open && token.word.length >= 3 && word.startsWith(token.word));
const has = (words: Set<string>, token: Token) => words.has(token.word) || (token.open && [...words].some((w) => fits(token, w)));

function read(query: string): Reading {
  const known = lexicon();
  const typed = split(query);
  const tokens: Token[] = typed
    .map((word, i) => {
      if (known.words.has(word) || /^\d+$/.test(word)) return { word, open: false };
      if (i === typed.length - 1 && known.long.some((w) => w.startsWith(word))) return { word, open: true };
      return { word: spelled(word, known) ?? word, open: false };
    })
    .filter((t) => !FILLER.has(t.word));
  const reading: Reading = { tokens, places: [], needs: [], agencies: [], alarm: false, rest: [], whole: tokens.length > 0 };
  for (let i = 0; i < tokens.length; ) {
    const starts = tokens[i].open ? [...known.phrases.entries()].filter(([w]) => fits(tokens[i], w)).flatMap(([, list]) => list.filter((p) => p.words.length === 1)) : (known.phrases.get(tokens[i].word) ?? []);
    const found = starts.filter((p) => i + p.words.length <= tokens.length && p.words.every((w, k) => fits(tokens[i + k], w)));
    const longest = Math.max(0, ...found.map((p) => p.words.length));
    const best = found.filter((p) => p.words.length === longest);
    if (best.length === 0) {
      reading.rest.push(tokens[i]);
      reading.whole = false;
      i++;
      continue;
    }
    // an unfinished word is a city before it's anything else ("mak" is on its way to Makati, not to makausap)
    const cities = tokens[i].open ? best.flatMap((p) => p.places).filter((code) => placeOf(code)?.parent === NCR) : [];
    if (cities.length > 0) {
      reading.places.push(...cities);
      i += longest;
      continue;
    }
    // the same words as a need and as a name ("central", "bata"): the need is what someone in trouble means
    const needs = best.flatMap((p) => p.needs);
    const agencies = best.flatMap((p) => p.agencies);
    reading.needs.push(...needs);
    reading.agencies.push(...agencies);
    if (best.some((p) => p.alarm)) reading.alarm = true;
    if (needs.length === 0 && agencies.length === 0) reading.places.push(...best.flatMap((p) => p.places));
    i += longest;
  }
  // nothing but little words ("number", "hotline please") is asking for the numbers themselves
  if (typed.length > 0 && tokens.length === 0) reading.alarm = true;
  reading.needs = [...new Set(reading.needs)];
  reading.agencies = [...new Set(reading.agencies)];
  reading.places = narrowed([...new Set(reading.places)]);
  return reading;
}

/** Of several places named, the ones inside another that was ("poblacion makati" is Makati's). */
function narrowed(places: string[]): string[] {
  const inner = places.filter((code) => chain(code).some((p, i) => i > 0 && places.includes(p.code)));
  return inner.length > 0 ? inner : places;
}

/** How many search results are shown at once: the rest are said, and a word more narrows them. */
export const SEARCH_LIMIT = 40;

export interface Found {
  /** What serves the place searched for (or where the visitor is), and nationwide lines. 911 first in an emergency. */
  here: Contact[];
  /** The same in other cities. */
  elsewhere: Contact[];
  /** The place typed, if it was one. */
  place: string | undefined;
}

const NOTHING: Found = { here: [], elsewhere: [], place: undefined };

/**
 * The lines a search means, for someone at `place`. No match is no match:
 * nothing is guessed beyond spelling, and the page says so.
 */
export function search(query: string, place?: string, contacts: Contact[] = CONTACTS): Found {
  if (split(query).length === 0) return NOTHING;
  const { tokens: said, places, agencies, rest, ...reading } = read(query);
  let { needs, alarm } = reading;
  // a number, however it's spaced: "8887 1798", "0917-899", "143"
  const number = /^[\d\s()+-]+$/.test(query.trim()) ? digits(query).replace("+", "") : "";
  const byNumber = (c: Contact) => entryOf(c).numbers.some((n) => (number.length >= 5 ? n.includes(number) : n === number));

  const named = number ? contacts.filter(byNumber) : said.length > 0 ? contacts.filter((c) => said.every((t) => has(entryOf(c).head, t))) : [];
  if (needs.length === 0 && agencies.length === 0 && named.length === 0 && !number) {
    // the terminal's own list of what trouble sounds like, however it's put ("I want to end it all")
    const kind = urgentKind(query.toLowerCase().replace(/['’]/g, "").replace(/[^a-z0-9]+/g, " ").trim());
    if (kind === null) alarm = true;
    else if (kind && (SITUATION_IDS as string[]).includes(kind)) needs = [kind as SituationId];
  }
  // "barangay 649" when no barangay of that name is known: somebody else's hall would be the wrong answer
  if (rest.length > 0 && places.length === 0 && named.length === 0 && !alarm && needs.every((n) => n === "local") && /\b(brgy|bgy|barangay) /.test(normalise(query))) return NOTHING;
  // an agency's name is a need only when nothing is listed under it
  const meant = needs.length > 0 ? needs : named.length === 0 ? agencies : [];
  const typed = places.length === 1 ? places[0] : undefined;
  const scope = typed ?? place;
  const inside = (c: Contact) => places.some((code) => chain(c.coverage).some((p) => p.code === code));
  const serves = (c: Contact) => places.length === 0 || inside(c) || places.some((code) => applies(c, code));

  let meaning: Contact[] = [];
  if (number) meaning = [];
  else if (meant.length > 0) meaning = contacts.filter((c) => c.for.some((s) => meant.includes(s)) && serves(c));
  else if (alarm) meaning = essentials(scope, contacts);
  else if (places.length > 0) meaning = contacts.filter((c) => inside(c) && rest.every((t) => has(entryOf(c).text, t)));
  else if (named.length === 0) meaning = contacts.filter((c) => said.every((t) => has(entryOf(c).text, t)));

  const urgent = alarm || SITUATIONS.some((s) => s.urgent && needs.includes(s.id));
  const names = new Set(named.map((c) => c.id));
  const score = (c: Contact) => said.reduce((sum, t) => sum + (has(entryOf(c).head, t) ? 2 : has(entryOf(c).text, t) ? 1 : 0), names.has(c.id) ? 100 : 0);
  const scores = new Map([...new Set([...named, ...meaning])].map((c) => [c, score(c)]));
  const near = (c: Contact) => (applies(c, scope) ? chain(c.coverage).length : 0);
  const sorted = order([...scores.keys()]).sort((a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind) || Number(names.has(b.id)) - Number(names.has(a.id)) || near(b) - near(a) || scores.get(b)! - scores.get(a)!);
  const isHere = (c: Contact) => applies(c, scope) || (typed !== undefined && inside(c));
  const here = sorted.filter((c) => c.id !== NATIONAL_EMERGENCY_ID && isHere(c));
  const nationwide = contacts.find((c) => c.id === NATIONAL_EMERGENCY_ID) ?? contactById(NATIONAL_EMERGENCY_ID)!;
  if (urgent || sorted.includes(nationwide)) here.unshift(nationwide);
  return { here, elsewhere: sorted.filter((c) => c.id !== NATIONAL_EMERGENCY_ID && !isHere(c)), place: typed };
}

/**
 * Places a search names or is on its way to ("makati", "mak", "bel-air"), so
 * it can offer to look there: Metro Manila's cities first (the ones with
 * numbers of their own), then other towns, then barangays. Never for a word
 * that means trouble: "baha" isn't Bahay Toro.
 */
export function placesMatching(query: string): string[] {
  const q = normalise(query).replace(/^(brgy|bgy|barangay) (?=\D)/, "");
  if (q.length < 3 && !/^qc$/.test(q)) return [];
  const { tokens, places, needs, agencies, alarm, whole } = read(query);
  const starting =
    whole && !tokens.some((t) => t.open) && (needs.length > 0 || agencies.length > 0 || alarm)
      ? []
      : knownPlaces().filter((p) => p.level !== "country" && (normalise(p.short).startsWith(q) || (p.level !== "barangay" && split(p.name).some((w) => w.length > 3 && w.startsWith(q)))));
  const rank = (code: string) => {
    const p = placeOf(code)!;
    return p.parent === NCR ? 0 : p.level === "barangay" ? 2 : 1;
  };
  return [...new Set([...places, ...starting.map((p) => p.code)])].sort((a, b) => rank(a) - rank(b));
}

/** Situations a search points to, for the filters to light up. */
export function situationsMatching(query: string): SituationId[] {
  const { needs, agencies } = read(query);
  return SITUATIONS.filter((s) => needs.includes(s.id) || agencies.includes(s.id)).map((s) => s.id);
}
