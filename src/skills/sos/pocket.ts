import { chain, describe, label, PH, placeOf } from "./places/places";
import { telHref } from "./dial";
import { contactById, CONTACTS, coverageOf, day, localTo, numberOf, order, updatedOn } from "./registry/registry";
import type { Category, Contact } from "./registry/types";

/**
 * The emergency card: the numbers worth having when there's no page to open.
 * Printed as a wallet card (Card.tsx) or downloaded as plain text. Never
 * holds a position or a message. Pure and tested.
 */

export interface CardLine {
  label: string;
  number: string;
  /** "local 4031", "Smart": what you need to dial it. */
  note?: string;
}

/** The nationwide side, in this order, each with the label a card has room for. */
const NATIONAL: [id: string, label: string][] = [
  ["emergency-911", "Police, fire, medical"],
  ["prc-143", "Red Cross"],
  ["bfp", "Fire (BFP)"],
  ["pcg", "Coast Guard"],
  ["ncmh", "Crisis line (NCMH)"],
  ["pnp-wcpc", "Women and children (PNP)"],
  ["bantay-bata", "Child helpline"],
  ["owwa-dmw", "OFW help (OWWA/DMW)"],
];

function firstPhone(contact: Contact): { number: string; note?: string } | null {
  const ch = contact.channels.find((c) => c.type === "phone");
  return ch ? { number: numberOf(contact, ch), note: ch.note } : null;
}

export function nationalLines(): CardLine[] {
  return NATIONAL.flatMap(([id, label]) => {
    const contact = contactById(id);
    const phone = contact && firstPhone(contact);
    return phone ? [{ label, ...phone }] : [];
  });
}

/** The local levels of a place: its barangay (if one) and its city or municipality, not its region. */
function locals(place: string): string[] {
  return chain(place)
    .filter((p) => p.level === "barangay" || p.level === "city" || p.level === "municipality")
    .map((p) => p.code);
}

/** What a city's responders are for, in the word someone looks for on a card. */
const CARD_WORDS: Partial<Record<Category, string>> = {
  command: "City hotline",
  rescue: "Rescue",
  ambulance: "Ambulance",
  police: "Police",
  fire: "Fire",
};

/** A card has room for a few words: the name of a hospital, a station or a barangay's line, and what the rest are for. */
function cardLabel(c: Contact): string {
  const org = c.org.split("(")[0].trim();
  if (c.category === "hospital" || /station/i.test(org) || placeOf(c.coverage)?.level === "barangay") return org;
  const word = c.line === "hotline" ? undefined : CARD_WORDS[c.category];
  return word ?? c.service.split(/[:(]/)[0].replace(/^The city's /, "").trim();
}

/**
 * The place's own lines, if any were verified: the card's second side.
 * Dispatch lines first (the barangay's before the city's), then the
 * barangay's own lines, then the city's help lines and office numbers
 * (marked as such); never more than the card holds.
 */
export function localLines(place: string | undefined): CardLine[] {
  if (!place || place === PH || coverageOf(place).kind !== "local") return [];
  const levels = locals(place);
  // dispatch lines, then the visitor's own barangay's, then the city's help lines, then its offices
  const own = levels.length > 1 ? levels[0] : undefined;
  const rank = (c: Contact) => (c.line === "dispatch" ? 0 : c.coverage === own ? 1 : c.line === "hotline" ? 2 : 3);
  const lines = localTo(place)
    .filter((c) => levels.includes(c.coverage) && (c.kind === "emergency" || c.kind === "support"))
    .sort((a, b) => rank(a) - rank(b))
    .flatMap((c) =>
      c.channels
        .filter((ch) => ch.type === "phone")
        .slice(0, c.line === "dispatch" ? 2 : 1)
        .map((ch) => ({ mine: c.coverage === own, line: { label: cardLabel(c), number: numberOf(c, ch), note: [c.line === "office" ? "office" : "", ch.note ?? ""].filter(Boolean).join(", ") || undefined } })),
    )
    // several offices behind one number are one line: the first, which matters most
    .filter((l, i, all) => all.findIndex((o) => telHref(o.line.number) === telHref(l.line.number)) === i);
  // a city's dispatch lines never crowd out the visitor's own barangay: it keeps two places
  const mine = lines.filter((l) => l.mine).slice(0, 2);
  const rest = lines.filter((l) => !l.mine).slice(0, CARD_ROOM - mine.length);
  return lines.filter((l) => mine.includes(l) || rest.includes(l)).map((l) => l.line);
}

/** Lines a card's local side has room for. */
const CARD_ROOM = 6;

/** What a card has room to say about a number: the extension to ask for, or that it's an office. */
export function brief(note: string | undefined): string | undefined {
  const local = note && /\blocal \d+/i.exec(note)?.[0].toLowerCase();
  return local || (note?.startsWith("office") ? "office" : undefined);
}

/** Whether a place has enough verified local numbers for a card of its own. */
export function hasLocalCard(place: string | undefined): boolean {
  return localLines(place).length > 0;
}

export function cardFooter(): string {
  return `Read from official sources, ${day(updatedOn())}. Numbers change: check aclt.dev/sos.`;
}

/** Everything as plain text: the card's lines, then every responder, crisis and help line, nationwide and local. */
export function pocketText(place: string | undefined): string {
  const row = (l: CardLine) => `  ${l.label}: ${l.number}${l.note ? ` (${l.note})` : ""}`;
  const lines = ["EMERGENCY NUMBERS, PHILIPPINES", "", "Anywhere in the country", ...nationalLines().map(row)];
  const local = localLines(place);
  if (place && place !== PH) {
    lines.push("", describe(place));
    if (local.length) lines.push(...local.map(row));
    else lines.push(`  No verified numbers for ${label(place)} yet: use the ones above.`);
  }
  const more = order(CONTACTS.filter((c) => c.coverage === PH && (c.kind === "emergency" || c.kind === "crisis" || c.kind === "support")));
  lines.push("", "All nationwide lines");
  for (const c of more) {
    lines.push(`  ${c.org}: ${c.service}`);
    for (const ch of c.channels.filter((ch) => ch.type !== "web")) lines.push(`    ${ch.type === "sms" ? "Text " : ""}${numberOf(c, ch)}${ch.note ? ` (${ch.note})` : ""}`);
  }
  lines.push("", cardFooter());
  return lines.join("\n");
}
