import type { Place } from "../places/places";
import type { SituationId } from "../situations";

/**
 * The shape of the emergency contact registry: national.json, ncr.json, and
 * one file per local government in lgu/<PSGC>.json (the city or
 * municipality, and its barangays). Each maintained and reviewed on its own.
 * See src/skills/sos/registry/README.md for how an entry is verified.
 */

/**
 * - emergency: responders for danger to life or safety, now.
 * - crisis: crisis and mental health lines.
 * - support: government help and protection lines that aren't responders.
 * - service: utilities, roads, airports: their own trouble and help lines.
 * - information: warnings and bulletins (weather, earthquakes). Not for help.
 */
export type Kind = "emergency" | "crisis" | "support" | "service" | "information";

/**
 * - verified: read on an official source (the agency's own site, its official
 *   page, or the government's hotline directory) on `checked`, by whoever
 *   `checkedBy` says. Not a promise that the line answers: nobody here has
 *   called it.
 * - conflict: official sources disagree; shown with `note` saying how.
 * - unconfirmed: kept for maintainers, never shown.
 */
export type Status = "verified" | "conflict" | "unconfirmed";

/**
 * What kind of service answers, whatever the tier: what a person means by
 * "the police station" or "the barangay hall".
 */
export type Category =
  /** A central emergency number or command center: 911, a city's own hotline. */
  | "command"
  /** Disaster and rescue offices (DRRMO), the coast guard. */
  | "rescue"
  | "police"
  | "fire"
  | "ambulance"
  | "hospital"
  /** Health offices and centers, health lines. */
  | "health"
  | "barangay"
  /** Barangay peacekeepers (tanod). */
  | "tanod"
  /** Social welfare, women and children's protection. */
  | "welfare"
  | "crisis"
  /** Roads, traffic and transport. */
  | "travel"
  | "overseas"
  | "utility"
  /** Weather, earthquake and volcano bulletins. */
  | "warning"
  /** A local government's general line. */
  | "government";

/**
 * How the number is answered, said plainly on every row:
 * - dispatch: takes emergency calls and sends responders.
 * - hotline: a line staffed for a purpose (a crisis line, a help desk).
 * - office: an office's general number, which may only answer in office hours.
 */
export type Line = "dispatch" | "hotline" | "office";

export interface Channel {
  type: "phone" | "sms" | "web";
  /** As the source writes it: "911", "(02) 8790-2300", "0917 899 8727", or a URL. */
  value: string;
  /** "Globe/TM", "from abroad", "text only": what the source says about this one. */
  note?: string;
  /** When this number comes from a different official page than the contact's own source. */
  source?: string;
}

export interface Contact {
  id: string;
  org: string;
  service: string;
  kind: Kind;
  category: Category;
  line: Line;
  for: SituationId[];
  channels: Channel[];
  /** Where it applies: a PSGC code (places.ts, or the file's own `places`), or "PH" for nationwide. */
  coverage: string;
  /** Only as the source states it. */
  hours?: string;
  restrictions?: string;
  note?: string;
  source: string;
  /** Other official pages that agree (or, for a conflict, disagree). */
  also?: string[];
  /** When the number was last read on its source: YYYY-MM-DD. */
  checked: string;
  /**
   * Who read it: "person" (a maintainer looked, and said so with
   * scripts/sos-review.mjs) or "assistant" (an AI research assistant read the
   * page; awaiting a person). The page says which, and never claims more.
   */
  checkedBy: "person" | "assistant";
  status: Status;
}

export interface Gap {
  place: string;
  note: string;
}

/** An official page that lists numbers for an area: re-read every week for numbers the registry doesn't have yet. */
export interface Watch {
  place: string;
  url: string;
  what: string;
}

export interface Dataset {
  /** "national", "ncr", or the PSGC code of a local government */
  id: string;
  label: string;
  /** The area this file is responsible for. */
  coverage: string;
  /** When anything in the file last changed: YYYY-MM-DD. */
  updated: string;
  /** Places this file has been worked through for, contacts found or not. */
  surveyed: string[];
  /**
   * Places this file's contacts need that places.ts doesn't hold: its
   * barangays, written as the PSGC names them (a test checks each against
   * the outlines in places/areas).
   */
  places?: Place[];
  /** Official directory pages to keep watching for new or changed numbers. */
  watch?: Watch[];
  /** What was looked for and couldn't be verified, said plainly. */
  gaps: Gap[];
  contacts: Contact[];
}
