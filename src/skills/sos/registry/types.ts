import type { SituationId } from "../situations";

/**
 * The shape of the emergency contact registry (national.json, ncr.json …).
 * One file per area, each maintained and reviewed on its own. See
 * src/skills/sos/registry/README.md for how an entry is verified.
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
  for: SituationId[];
  channels: Channel[];
  /** A PSGC code from places.ts, or "PH" for nationwide. */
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

export interface Dataset {
  /** "national", "ncr" */
  id: string;
  label: string;
  /** The area this file is responsible for. */
  coverage: string;
  /** When anything in the file last changed: YYYY-MM-DD. */
  updated: string;
  /** Places this file has been worked through for, contacts found or not. */
  surveyed: string[];
  /** What was looked for and couldn't be verified, said plainly. */
  gaps: Gap[];
  contacts: Contact[];
}
