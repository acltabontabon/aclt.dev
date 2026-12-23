import { useEffect, useMemo, useRef, useState } from "react";
import { site } from "@/site";
import type { SkillViewProps } from "../catalog";
import { download, useNow } from "../hooks";
import Card from "./Card";
import { useCopy } from "./copy";
import { telHref } from "./dial";
import { Icon } from "./icons";
import { EMPTY_DRAFT, accuracyWords, type ShareDraft } from "./message";
import { useOfflineCopy } from "./offline";
import { hasArea, learnAll, loadArea, placesIn } from "./places/areas";
import { describe, label, lguOf, NCR, pickable, placeOf, type Place } from "./places/places";
import { hasLocalCard, pocketText } from "./pocket";
import {
  byKind,
  confirmedByPeople,
  contactById,
  coverageOf,
  day,
  DIRECTORY_VERSION,
  dispatches,
  essentials,
  forSituation,
  NATIONAL_EMERGENCY_ID,
  updatedOn,
} from "./registry/registry";
import { placesMatching, search, SEARCH_LIMIT, situationsMatching } from "./registry/search";
import type { Kind } from "./registry/types";
import { Row } from "./Row";
import Share from "./Share";
import { SITUATION_IDS, SITUATIONS, situationOf, type SituationId } from "./situations";
import { isOwn, usePlace, type Asking, type PlaceState, type TimedFix } from "./usePlace";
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

/** Where a wrong number is reported: plain mail, because someone who noticed one shouldn't need an account anywhere to say so. */
const CORRECTION = `mailto:${site.email}?subject=${encodeURIComponent("/sos: a number to check")}&body=${encodeURIComponent(
  "Which service or number?\n\n\nWhat's wrong, or missing?\n\n\nWhere the right one is published (an official page):\n",
)}`;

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
  // the page's <h1> is SkillHeading's ("No Joke"); a second one here made two on /sos
  const Title = "h2";
  const now = useNow(30_000);
  const start = fromArgs(args);
  const [filter, setFilter] = useState<Filter>(start.filter);
  const [query, setQuery] = useState("");
  const [sharing, setSharing] = useState(start.share);
  const [draft, setDraft] = useState<ShareDraft>(EMPTY_DRAFT);
  const [choosing, setChoosing] = useState(false);
  const { place, asking, fix, choose, locateMe, forgetFix } = usePlace();
  // what was pressed to pick a place is gone once it's picked: the keyboard goes to "change", beside its name
  const change = useRef<HTMLButtonElement>(null);
  const pick = (code: string | undefined) => {
    choose(code);
    setChoosing(false);
    change.current?.focus({ preventScroll: true });
  };

  return (
    <div className={x.sos}>
      <link rel="manifest" href="/sos.webmanifest" />
      <link rel="apple-touch-icon" href="/images/sos/icon-180.png" />
      {/* which directory this page holds: the offline copy compares it to offer a newer one */}
      <meta name="sos-directory" content={DIRECTORY_VERSION} />
      <Title className="visually-hidden">Emergency numbers, Philippines</Title>

      <Strip />

      <Context
        place={place}
        asking={asking}
        fix={fix}
        choosing={choosing}
        change={change}
        onChoosing={setChoosing}
        onChoose={pick}
        onLocate={() => {
          locateMe();
          setChoosing(false);
          change.current?.focus({ preventScroll: true });
        }}
        onNationwide={() => {
          forgetFix();
          pick(undefined);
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
        onPickCity={() => {
          setChoosing(true);
          change.current?.focus();
        }}
        onPlace={(code) => {
          pick(code);
          setQuery("");
          setFilter("key");
        }}
      />

      <Utilities
        place={place.code}
        typed={Boolean(draft.landmark || draft.happened || draft.edited !== null)}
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
  if (place.source === "confirmed") return fix ? accuracyWords(fix.accuracy).replace("within about ", "±") : null;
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
  // a place they chose stays when the location has nothing better to say
  const still = isOwn(place) && place.source !== "confirmed" ? `Still showing ${placeName(place.code)}.` : null;
  switch (asking.kind) {
    case "asking":
      return asking.slow ? "Still finding you. Near a window is faster, or pick your city." : "Finding you…";
    case "denied":
      return `Location is off for this page. ${still ?? "Pick your city instead."}`;
    case "timeout":
    case "unavailable":
      return `Your location isn't available right now. ${still ?? "Pick your city, or try again."}`;
    case "unsupported":
      return `This browser can't share a location. ${still ?? "Pick your city instead."}`;
    case "unplaced":
      return `Got your position, but couldn't place it offline. ${still ?? "Pick your city."}`;
    case "rough":
      return `Your location is too rough to tell the city. ${still ?? "Pick it instead."}`;
    case "located": {
      const l = asking.located;
      if (l.kind === "abroad") return "You seem to be outside the Philippines: 911 here won't reach local services there. Pick “abroad” below for help overseas.";
      if (still) return `Your location couldn't say more. ${still}`;
      if (!place.code) return "Couldn't place you in a city. Showing nationwide numbers.";
      return null;
    }
    default:
      return null;
  }
}

/** The places a position could be in, one tap from being right. */
function maybe(place: PlaceState): { lead: string; codes: string[]; say: (code: string) => string } | null {
  if (place.between.length > 0) {
    // barangays of two cities say which is whose
    const say = (code: string) => (place.others.length > 0 ? `${label(code)}, ${lguOf(code)?.short}` : label(code));
    return { lead: `On the edge of ${place.between.length === 2 ? "two barangays" : "a few barangays"}. Yours?`, codes: place.between, say };
  }
  if (place.source !== "approximate" || place.others.length === 0) return null;
  // in no town's outline: the province is what's known, and the towns are what's near
  return { lead: lguOf(place.code) ? "Could also be" : "Your town?", codes: place.others, say: label };
}

function Context({
  place,
  asking,
  fix,
  choosing,
  change,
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
  change: React.RefObject<HTMLButtonElement | null>;
  onChoosing: (c: boolean) => void;
  onChoose: (code: string) => void;
  onLocate: () => void;
  onNationwide: () => void;
  sharing: boolean;
  onShare: () => void;
}) {
  const detail = how(place, fix);
  // the open "share" panel says how finding them is going; saying it twice helps nobody
  const note = sharing && !["idle", "located", "rough", "unplaced"].includes(asking.kind) ? null : said(asking, place);
  const near = maybe(place);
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
              + barangay
            </button>
          </>
        )}
        <span className={x.sep} aria-hidden="true">
          ·
        </span>
        <button ref={change} type="button" className={x.link} aria-expanded={choosing} onClick={() => onChoosing(!choosing)}>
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
      {near && (
        <p className={x.quiet} role="status">
          {near.lead}{" "}
          {near.codes.map((code, i) => (
            <span key={code}>
              {i > 0 && (
                <span className={x.sep} aria-hidden="true">
                  {" · "}
                </span>
              )}
              <button type="button" className={x.link} onClick={() => onChoose(code)}>
                {near.say(code)}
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
  onPickCity,
  onPlace,
}: {
  filter: Filter;
  onFilter: (f: Filter) => void;
  query: string;
  onQuery: (q: string) => void;
  place: PlaceState;
  now: number | null;
  onPickCity: () => void;
  onPlace: (code: string) => void;
}) {
  const searching = query.trim().length > 0;
  // every barangay and town by name, once someone starts typing: their names are kept offline with the outlines anyway
  const [names, setNames] = useState(0);
  useEffect(() => {
    if (!searching || names > 0) return;
    let live = true;
    learnAll().then((learned) => live && learned && setNames(1));
    return () => {
      live = false;
    };
  }, [searching, names]);
  // other cities' lines are for whoever asks for them: someone in trouble mustn't call one by mistake
  const [everywhere, setEverywhere] = useState(false);
  const matched = useMemo(() => (searching ? situationsMatching(query) : []), [query, searching]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const places = useMemo(() => (searching ? placesMatching(query).filter((c) => c !== place.code).slice(0, 4) : []), [query, searching, place.code, names]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const found = useMemo(() => (searching ? search(query, place.code) : null), [query, searching, place.code, names]);
  const contacts = useMemo(() => {
    if (found) return found.here.length === 0 || everywhere ? [...found.here, ...found.elsewhere] : found.here;
    // 911 is the strip right above; the key numbers are the rest
    if (filter === "key") return essentials(place.code);
    return forSituation(filter, place.code);
  }, [found, everywhere, filter, place.code]);
  const others = found && found.here.length > 0 ? found.elsewhere.length : 0;
  const coverage = coverageOf(place.code);
  const localName = place.code ? label(place.code) : undefined;
  const missingLocal = place.code && coverage.kind !== "local" && placeOf(place.code)?.level !== "region";
  // a barangay with nothing of its own listed: its city's numbers lead instead, said once
  const broader = coverage.kind === "local" && coverage.at !== place.code ? label(coverage.at) : undefined;
  // responders lead from the city; a barangay's own lines (its hall, its health center) follow with the help lines
  const lgu = lguOf(place.code);
  const firstName = coverage.kind === "local" && lgu && dispatches(lgu.code) ? label(lgu.code) : undefined;
  // a city that only publishes its offices' numbers: said, because an office may not pick up at night
  const officesOf = coverage.kind === "local" && lgu && !firstName ? label(lgu.code) : undefined;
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
          onChange={(e) => {
            onQuery(e.target.value);
            setEverywhere(false);
          }}
          placeholder="ambulance, sunog, Makati…"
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
                show numbers for {lguOf(code) ? placeName(code) : placeOf(code)?.short}
              </button>
            ))}
          </p>
        )}
        {searching ? (
          <p className={x.quiet}>
            {contacts.length
              ? contacts.length > shown.length
                ? `${shown.length} of ${contacts.length} for “${query.trim()}”: add a word or a place to narrow it.`
                : `${contacts.length} for “${query.trim()}”${found?.place ? "" : place.code ? ` where you are` : " nationwide"}.`
              : places.length
                ? `No service is named “${query.trim()}”; pick the place above for its numbers.`
                : `Nothing for “${query.trim()}”. If anyone is in danger, call ${NUMBER}.`}
            {others > 0 && !everywhere && (
              <>
                {" "}
                {!place.code && !found?.place && (
                  <>
                    <button type="button" className={x.link} onClick={onPickCity}>
                      Pick your city
                    </button>{" "}
                    for its own, or{" "}
                  </>
                )}
                <button type="button" className={x.link} onClick={() => setEverywhere(true)}>
                  {place.code || found?.place ? `${others} more in other cities` : `see all ${others + (found?.here.length ?? 0)}`}
                </button>
              </>
            )}
          </p>
        ) : situation ? (
          <p className={x.quiet}>{situation.who}</p>
        ) : (
          <p className={x.quiet}>
            {officesOf ? `${officesOf} publishes office lines only: in an emergency, call ${NUMBER}` : `Responders and crisis lines${firstName ? `, ${firstName}’s first` : ""}`}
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

function Utilities({ place, typed, onClear }: { place: string | undefined; typed: boolean; onClear?: () => void }) {
  const about = useRef<HTMLButtonElement>(null);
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
          {typed && " Copy your message first: loading clears it."}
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
        <button ref={about} type="button" className={x.link} aria-expanded={info} onClick={() => setInfo((i) => !i)}>
          sources &amp; privacy
        </button>
        {onClear && (
          <button
            type="button"
            className={x.link}
            onClick={() => {
              onClear();
              about.current?.focus({ preventScroll: true });
            }}
          >
            clear my details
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
            <a href={CORRECTION}>Email it</a>, with a link to an official source. Outlines: NAMRIA and PSA via OCHA (CC BY-IGO).
          </p>
          {offline.kind === "saved" && <p>Saved offline on this device; browsers may clear it when space runs low.</p>}
        </div>
      )}
      <Card place={cardPlace} />
    </footer>
  );
}
