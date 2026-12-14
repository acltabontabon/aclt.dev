import { useEffect, useMemo, useState } from "react";
import { Head } from "vite-react-ssg";
import { useBlock } from "@/terminal/context";
import type { SkillViewProps } from "../catalog";
import { download, useNow } from "../hooks";
import Card from "./Card";
import { useCopy } from "./copy";
import { telHref } from "./dial";
import { Icon } from "./icons";
import { EMPTY_DRAFT, accuracyWords, type ShareDraft } from "./message";
import { useOfflineCopy } from "./offline";
import { hasArea, loadArea, placesIn } from "./places/areas";
import { describe, label, lguOf, NCR, pickable, placeOf, type Place } from "./places/places";
import { hasLocalCard, pocketText } from "./pocket";
import {
  byKind,
  confirmedByPeople,
  contactById,
  coverageOf,
  day,
  directoryVersion,
  essentials,
  forSituation,
  NATIONAL_EMERGENCY_ID,
  placesMatching,
  search,
  SEARCH_LIMIT,
  situationsMatching,
  updatedOn,
} from "./registry/registry";
import type { Kind } from "./registry/types";
import { Row } from "./Row";
import Share from "./Share";
import { SITUATION_IDS, SITUATIONS, situationOf, type SituationId } from "./situations";
import { usePlace, type Asking, type PlaceState, type TimedFix } from "./usePlace";
import x from "./sos.module.css";

/*
 * /sos: the numbers worth having in the Philippines, found in seconds.
 * One composition, three things in it: the emergency number, finding the
 * right service (where you are is the context), and sharing your location.
 *
 *   ▌911  emergency · police, fire, medical, rescue          [☎ call]  ⧉
 *   ◎ Makati, Metro Manila · change · share my location
 *   ⌕ ambulance, sunog, brownout…
 *   key  medical  fire  police  disasters  crisis  abuse  children  city …
 *   emergency ──────────────────────────────────────────────────────────
 *   ▪ Philippine Red Cross              143                       ☎ ⧉
 *   …
 *   ✓ saved offline · pocket card · .txt · sources & privacy
 *
 * No cooking line, no remarks: the terminal's act stays out of this one.
 * Everything that matters is in the prerendered page, call links included.
 */

type Filter = "key" | SituationId;

const EMERGENCY = contactById(NATIONAL_EMERGENCY_ID)!;
const NUMBER = EMERGENCY.channels.find((c) => c.type === "phone")!.value;
const HREF = telHref(NUMBER)!;

const TIER: Record<Kind, string> = {
  emergency: "emergency",
  crisis: "crisis support",
  support: "help lines",
  service: "service lines",
  information: "information",
};

function fromArgs(args: string[]): { filter: Filter; share: boolean } {
  const word = args[0]?.toLowerCase();
  if (word === "where" || word === "share") return { filter: "key", share: true };
  return { filter: (SITUATION_IDS as string[]).includes(word ?? "") ? (word as SituationId) : "key", share: false };
}

export default function SosView({ args }: SkillViewProps) {
  const { first } = useBlock();
  const Title = first ? "h1" : "h2";
  const now = useNow(30_000);
  const start = fromArgs(args);
  const [filter, setFilter] = useState<Filter>(start.filter);
  const [query, setQuery] = useState("");
  const [sharing, setSharing] = useState(start.share);
  const [draft, setDraft] = useState<ShareDraft>(EMPTY_DRAFT);
  const [choosing, setChoosing] = useState(false);
  const { place, asking, fix, choose, locateMe, forgetFix } = usePlace();

  return (
    <div className={x.sos}>
      <Head>
        <link rel="manifest" href="/sos.webmanifest" />
        <link rel="apple-touch-icon" href="/images/sos/icon-180.png" />
        {/* which directory this page holds: the offline copy compares it to offer a newer one */}
        <meta name="sos-directory" content={directoryVersion()} />
      </Head>
      <Title className="visually-hidden">Emergency numbers, Philippines</Title>

      <Strip />

      <Context
        place={place}
        asking={asking}
        fix={fix}
        choosing={choosing}
        onChoosing={setChoosing}
        onChoose={(code) => {
          choose(code);
          setChoosing(false);
        }}
        onLocate={() => {
          locateMe();
          setChoosing(false);
        }}
        onNationwide={() => {
          forgetFix();
          choose(undefined);
          setChoosing(false);
        }}
        sharing={sharing}
        onShare={() => setSharing((s) => !s)}
      />

      {sharing && <Share place={place} fix={fix} asking={asking} onLocate={locateMe} draft={draft} onDraft={setDraft} onClose={() => setSharing(false)} now={now} />}

      <Directory
        filter={filter}
        onFilter={setFilter}
        query={query}
        onQuery={setQuery}
        place={place}
        now={now}
        onPlace={(code) => {
          choose(code);
          setQuery("");
          setFilter("key");
        }}
      />

      <Utilities
        place={place.code}
        onClear={
          fix || draft.landmark || draft.happened || draft.edited !== null || query
            ? () => {
                forgetFix();
                setDraft(EMPTY_DRAFT);
                setQuery("");
                setSharing(false);
              }
            : undefined
        }
      />
    </div>
  );
}

/** The emergency number: number, purpose and call action as one line. */
function Strip() {
  const [state, copy] = useCopy();
  return (
    <section className={x.strip} aria-label="National emergency hotline">
      <a className={x.stripNumber} href={HREF} aria-label={`Call ${NUMBER}, national emergency hotline`}>
        {NUMBER}
      </a>
      <p className={x.stripText}>
        <span className={x.stripTitle}>Emergency</span>
        <span className={x.stripFor}>police · fire · medical · rescue · {EMERGENCY.restrictions?.toLowerCase() ?? "nationwide"}</span>
      </p>
      <span className={x.stripActions}>
        <a className={x.call} href={HREF}>
          <Icon name="phone" className={x.inline} />
          call
        </a>
        <button type="button" className={x.act} onClick={() => copy(NUMBER)} aria-label={`Copy ${NUMBER}`}>
          <Icon name={state === "copied" ? "check" : "copy"} />
          {state !== "idle" && (
            <span className={x.toast} role="status">
              {state === "copied" ? "copied" : "couldn't copy"}
            </span>
          )}
        </button>
      </span>
    </section>
  );
}

// --- where -----------------------------------------------------------------------

function how(place: PlaceState, fix: TimedFix | null): string | null {
  if (place.source === "detected") return fix ? accuracyWords(fix.accuracy).replace("within about ", "±") : "located";
  if (place.source === "approximate") return "approximate";
  if (place.source === "remembered") return "remembered";
  return null;
}

/** The place as the context line says it: "Makati", "Bel-Air, Makati", "Cebu City, Cebu". */
function placeName(code: string | undefined): string {
  const place = placeOf(code);
  if (!place) return "Nationwide";
  if (place.level === "region" || place.parent === NCR) return place.short;
  return describe(code);
}

function said(asking: Asking, place: PlaceState): string | null {
  switch (asking.kind) {
    case "asking":
      return asking.slow ? "Still finding you. Near a window is faster, or pick your city." : "Finding you…";
    case "denied":
      return "Location is off for this page. Pick your city instead.";
    case "timeout":
    case "unavailable":
      return "Your location isn't available right now. Pick your city, or try again.";
    case "unsupported":
      return "This browser can't share a location. Pick your city instead.";
    case "unplaced":
      return "Got your position, but couldn't place it offline. Pick your city.";
    case "rough":
      return "Your location is too rough to tell the city. Pick it instead.";
    case "located": {
      const l = asking.located;
      if (l.kind === "abroad") return "You seem to be outside the Philippines: 911 here won't reach local services there. See Abroad.";
      if (l.kind === "country") return "Couldn't place you in a city. Showing nationwide numbers.";
      if (place.between.length) return null;
      if (!place.others.length || place.source !== "approximate") return null;
      return `Could also be ${place.others.map((c) => label(c)).join(" or ")}.`;
    }
    default:
      return null;
  }
}

function Context({
  place,
  asking,
  fix,
  choosing,
  onChoosing,
  onChoose,
  onLocate,
  onNationwide,
  sharing,
  onShare,
}: {
  place: PlaceState;
  asking: Asking;
  fix: TimedFix | null;
  choosing: boolean;
  onChoosing: (c: boolean) => void;
  onChoose: (code: string) => void;
  onLocate: () => void;
  onNationwide: () => void;
  sharing: boolean;
  onShare: () => void;
}) {
  const detail = how(place, fix);
  const note = said(asking, place);
  const lgu = lguOf(place.code);
  // a city with barangay outlines, and no barangay yet: one quiet word to add it
  const barangayToo = lgu && lgu.code === place.code && hasArea(lgu.code) && place.between.length === 0;
  return (
    <section className={x.context} aria-label="Where you are">
      <p className={x.where}>
        <Icon name="pin" className={x.pin} />
        <span className={x.placeName} title={place.code ? describe(place.code) : undefined}>
          {placeName(place.code)}
        </span>
        {detail && <span className={x.quiet}>{detail}</span>}
        {barangayToo && (
          <>
            <span className={x.sep} aria-hidden="true">
              ·
            </span>
            <button type="button" className={x.link} aria-expanded={choosing} onClick={() => onChoosing(!choosing)}>
              barangay
            </button>
          </>
        )}
        <span className={x.sep} aria-hidden="true">
          ·
        </span>
        <button type="button" className={x.link} aria-expanded={choosing} onClick={() => onChoosing(!choosing)}>
          change
        </button>
        <span className={x.sep} aria-hidden="true">
          ·
        </span>
        <button type="button" className={x.link} aria-expanded={sharing} onClick={onShare} aria-label="Share my location">
          <Icon name="share" className={x.inline} />
          share
        </button>
      </p>
      {note && (
        <p className={x.quiet} role="status">
          {note}
        </p>
      )}
      {place.between.length > 0 && (
        <p className={x.quiet} role="status">
          On the edge of {place.between.length === 2 ? "two barangays" : "a few barangays"}. Yours?{" "}
          {place.between.map((code, i) => (
            <span key={code}>
              {i > 0 && (
                <span className={x.sep} aria-hidden="true">
                  {" · "}
                </span>
              )}
              <button type="button" className={x.link} onClick={() => onChoose(code)}>
                {label(code)}
              </button>
            </span>
          ))}
        </p>
      )}
      {choosing && (
        <div className={x.chooser}>
          <p className={x.chooserTop}>
            <button type="button" className={x.link} onClick={onLocate} disabled={asking.kind === "asking"}>
              <Icon name="pin" className={x.inline} />
              {asking.kind === "asking" ? "locating…" : fix ? "locate me again" : "use my location"}
            </button>
            <button type="button" className={x.link} onClick={onNationwide} aria-pressed={!place.code}>
              nationwide
            </button>
          </p>
          {lgu && hasArea(lgu.code) && <Barangays city={lgu} current={place.code} onChoose={onChoose} />}
          <p className={x.chooserLabel}>Metro Manila</p>
          <ul className={x.cities}>
            {pickable()
              .filter((p) => p.parent === NCR)
              .map((p) => (
                <li key={p.code}>
                  <button type="button" className={x.city} aria-pressed={place.code === p.code} onClick={() => onChoose(p.code)}>
                    {p.short}
                  </button>
                </li>
              ))}
          </ul>
          <p className={x.quiet}>Elsewhere, your location says where you are; local numbers are Metro Manila only, for now, so the nationwide ones apply.</p>
        </div>
      )}
    </section>
  );
}

/**
 * The barangays of the visitor's city, to pick from: from the city's own
 * outlines file (fetched once, kept offline after), typed to narrow. The
 * names are the PSGC's.
 */
function Barangays({ city, current, onChoose }: { city: Place; current: string | undefined; onChoose: (code: string) => void }) {
  const [list, setList] = useState<Place[] | null | "failed">(null);
  const [typed, setTyped] = useState("");
  useEffect(() => {
    let live = true;
    loadArea(city.code).then((area) => live && setList(area ? placesIn(area) : "failed"));
    return () => {
      live = false;
    };
  }, [city.code]);
  const q = typed.trim().toLowerCase().replace(/^(brgy|barangay)\.?\s*/, "");
  const shown = Array.isArray(list) ? list.filter((p) => !q || p.short.toLowerCase().includes(q)).sort((a, b) => a.short.localeCompare(b.short, undefined, { numeric: true })) : [];
  const many = shown.length > 30;
  return (
    <>
      <p className={x.chooserLabel}>Barangay in {city.short}</p>
      {list === null && <p className={x.quiet}>Loading {city.short}&rsquo;s barangays…</p>}
      {list === "failed" && <p className={x.quiet}>{city.short}&rsquo;s barangays can&rsquo;t be loaded right now; its city numbers still apply.</p>}
      {Array.isArray(list) && (
        <>
          <label className={x.bgyFind}>
            <span className="visually-hidden">Find your barangay</span>
            <input type="search" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={`${list.length} barangays: type yours`} autoComplete="off" spellCheck={false} />
          </label>
          <ul className={x.cities}>
            {shown.slice(0, many ? 24 : 30).map((p) => (
              <li key={p.code}>
                <button type="button" className={x.city} aria-pressed={current === p.code} onClick={() => onChoose(p.code)}>
                  {p.short}
                </button>
              </li>
            ))}
          </ul>
          {many && <p className={x.quiet}>{shown.length - 24} more: type to narrow it down.</p>}
          {shown.length === 0 && <p className={x.quiet}>No barangay in {city.short} by that name.</p>}
        </>
      )}
    </>
  );
}

// --- find ------------------------------------------------------------------------

function Directory({
  filter,
  onFilter,
  query,
  onQuery,
  place,
  now,
  onPlace,
}: {
  filter: Filter;
  onFilter: (f: Filter) => void;
  query: string;
  onQuery: (q: string) => void;
  place: PlaceState;
  now: number | null;
  onPlace: (code: string) => void;
}) {
  const searching = query.trim().length > 0;
  const matched = useMemo(() => (searching ? situationsMatching(query) : []), [query, searching]);
  const places = useMemo(() => (searching ? placesMatching(query).filter((c) => c !== place.code).slice(0, 3) : []), [query, searching, place.code]);
  const contacts = useMemo(() => {
    if (searching) return search(query, place.code);
    // 911 is the strip right above; the key numbers are the rest
    if (filter === "key") return essentials(place.code);
    return forSituation(filter, place.code);
  }, [searching, query, filter, place.code]);
  const coverage = coverageOf(place.code);
  const localName = place.code ? label(place.code) : undefined;
  const missingLocal = place.code && coverage.kind !== "local" && placeOf(place.code)?.level !== "region";
  // a barangay with nothing of its own listed: its city's numbers lead instead, said once
  const broader = coverage.kind === "local" && coverage.at !== place.code ? label(coverage.at) : undefined;
  // responders lead from the city; a barangay's own lines (its hall, its health center) follow with the help lines
  const lgu = lguOf(place.code);
  const firstName = coverage.kind === "local" && lgu ? label(lgu.code) : undefined;
  const ownBarangay = coverage.kind === "local" && coverage.at !== lgu?.code ? label(coverage.at) : undefined;
  const situation = !searching && filter !== "key" ? situationOf(filter) : undefined;
  const shown = searching ? contacts.slice(0, SEARCH_LIMIT) : contacts;

  return (
    <section className={x.find} aria-label="Find a service">
      <label className={x.search}>
        <Icon name="search" className={x.searchIcon} />
        <span className="visually-hidden">Search</span>
        <input
          type="search"
          value={query}
          onChange={(e) => onQuery(e.target.value)}
          placeholder="ambulance, sunog, brownout, Makati…"
          enterKeyHint="search"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
        />
        {searching && (
          <button type="button" className={x.act} onClick={() => onQuery("")} aria-label="Clear search">
            <Icon name="close" />
          </button>
        )}
      </label>

      <nav className={x.filters} aria-label="Situations">
        <ul>
          <li>
            <button type="button" className={x.filter} aria-pressed={!searching && filter === "key"} onClick={() => (onQuery(""), onFilter("key"))}>
              key
            </button>
          </li>
          {SITUATIONS.map((s) => (
            <li key={s.id}>
              <button
                type="button"
                className={x.filter}
                data-urgent={s.urgent || undefined}
                data-match={matched.includes(s.id) || undefined}
                aria-pressed={!searching && filter === s.id}
                onClick={() => (onQuery(""), onFilter(s.id))}
              >
                <Icon name={s.id} className={x.filterIcon} />
                {s.short.toLowerCase()}
              </button>
            </li>
          ))}
        </ul>
      </nav>

      <div aria-live="polite" className={x.listHead}>
        {places.length > 0 && (
          <p className={x.placeHits}>
            {places.map((code) => (
              <button key={code} type="button" className={x.link} onClick={() => onPlace(code)}>
                <Icon name="pin" className={x.inline} />
                show numbers for {placeOf(code)?.short}
              </button>
            ))}
          </p>
        )}
        {searching ? (
          <p className={x.quiet}>
            {contacts.length
              ? contacts.length > shown.length
                ? `${shown.length} of ${contacts.length} for “${query.trim()}”, nearest first: add a word or a place to narrow it.`
                : `${contacts.length} for “${query.trim()}”`
              : places.length
                ? `No service is named “${query.trim()}”; pick the place above for its numbers.`
                : `Nothing for “${query.trim()}”. If anyone is in danger, call ${NUMBER}.`}
          </p>
        ) : situation ? (
          <p className={x.quiet}>{situation.who}</p>
        ) : (
          <p className={x.quiet}>
            Responders and crisis lines{firstName ? `, ${firstName}’s first` : ""}
            {ownBarangay ? `, ${ownBarangay}’s below` : ""}. Pick a situation or search for more.
          </p>
        )}
        {broader && !searching && (
          <p className={x.quiet}>
            Nothing listed for {localName} itself yet; {broader}&rsquo;s numbers apply.
          </p>
        )}
        {missingLocal && !searching && <p className={x.quiet}>No verified numbers for {localName} yet. Nationwide services below.</p>}
        {situation?.id === "overseas" && <p className={x.quiet}>In another country, call that country&rsquo;s emergency number first.</p>}
      </div>

      {byKind(shown).map(({ kind, contacts: list }) => (
        <section key={kind} className={x.tier} data-kind={kind} aria-label={TIER[kind]}>
          <h3 className={x.tierLabel}>{TIER[kind]}</h3>
          <ul className={x.rows}>
            {list.map((c) => (
              <Row key={c.id} contact={c} now={now} />
            ))}
          </ul>
        </section>
      ))}
    </section>
  );
}

// --- keep, check, report --------------------------------------------------------------

function Utilities({ place, onClear }: { place: string | undefined; onClear?: () => void }) {
  const { offline, online, updated } = useOfflineCopy();
  const [info, setInfo] = useState(false);
  const [cardPlace, setCardPlace] = useState<string | undefined>(undefined);
  const { confirmed, total } = confirmedByPeople();
  const local = hasLocalCard(place);
  const print = (withPlace: boolean) => {
    setCardPlace(withPlace ? place : undefined);
    window.setTimeout(() => window.print(), 60);
  };
  const saved =
    offline.kind === "saved"
      ? "saved offline"
      : offline.kind === "saving"
        ? "saving offline…"
        : offline.kind === "failed" || offline.kind === "unsupported"
          ? "can't save offline here"
          : offline.kind === "dev"
            ? "offline copy on the live site"
            : null;
  return (
    <footer className={x.utilities}>
      {!online && <p className={x.offlineNow}>Offline: this is the copy saved on this device, updated {day(updatedOn())}. Calls still need a signal.</p>}
      {updated && (
        <p className={x.offlineNow}>
          A newer directory is ready.{" "}
          <button type="button" className={x.link} onClick={() => window.location.reload()}>
            load it
          </button>
        </p>
      )}
      <p className={x.tools}>
        {saved && (
          <span className={offline.kind === "saved" ? x.ok : undefined}>
            {offline.kind === "saved" && <Icon name="check" className={x.inline} />}
            {saved}
          </span>
        )}
        <button type="button" className={x.link} onClick={() => print(false)}>
          pocket card
        </button>
        {local && (
          <button type="button" className={x.link} onClick={() => print(true)}>
            card with {label(place)}
          </button>
        )}
        <button type="button" className={x.link} onClick={() => download("emergency-numbers-ph.txt", pocketText(place))}>
          .txt
        </button>
        <button type="button" className={x.link} aria-expanded={info} onClick={() => setInfo((i) => !i)}>
          sources &amp; privacy
        </button>
        {onClear && (
          <button type="button" className={x.link} onClick={onClear}>
            clear
          </button>
        )}
      </p>
      {info && (
        <div className={x.info}>
          <p>
            An independent directory, not a government or emergency service. Every number is from an official source (the agency&rsquo;s own site or page, or{" "}
            <a href="https://ehotlines.e.gov.ph/" target="_blank" rel="noopener noreferrer">
              ehotlines.e.gov.ph
            </a>
            ), shown under each entry with the day it was read. {confirmed === total ? "A person has confirmed each one." : `${total - confirmed} of ${total} were read by an AI research assistant and await a person's check.`} Updated {day(updatedOn())}. A listed number can&rsquo;t promise someone answers.
          </p>
          <p>
            Your location is worked out on this device and never stored or sent; your message stays here until you copy or send it. Opening a map sends Google the coordinates. Only the place you pick is remembered. <a href="/privacy">What&rsquo;s kept</a>
          </p>
          <p>
            Wrong or missing number?{" "}
            <a href="https://github.com/acltabontabon/acltabontabon.github.io/issues/new?template=sos-correction.yml" target="_blank" rel="noopener noreferrer">
              Report it
            </a>{" "}
            with an official source. Outlines: NAMRIA and PSA via OCHA (CC BY-IGO).
          </p>
          {offline.kind === "saved" && <p>Saved offline on this device; browsers may clear it when space runs low.</p>}
        </div>
      )}
      <Card place={cardPlace} />
    </footer>
  );
}
