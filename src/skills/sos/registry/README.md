# The /sos emergency contact registry

What `/sos` shows, one JSON file per jurisdiction: `national.json` (the whole
country), `ncr.json` (Metro Manila-wide lines) and `lgu/<PSGC>.json`, one per
city or municipality, holding its own lines and its barangays'. The shape is
`types.ts`; the rules are `validate()` in `registry.ts`, which `npm test` runs
on every entry. Every file is bundled with the page, so a local number works
offline as surely as a national one.

## What "verified" means here

Someone opened an **official source** and saw the number on it, on the
date in `checked`; `checkedBy` says who. `"assistant"` means an AI research
assistant read the page, and the site says "read". Only a maintainer who
looked themselves turns an entry into `"person"` ("confirmed"), with
`node scripts/sos-review.mjs confirm <id> --seen <date>`;
`node scripts/sos-review.mjs` lists what is still waiting. The source may be:

- the organisation's own website (a `.gov.ph` site, or the organisation's
  own domain for the Red Cross, utilities, NGOs), or
- its official page on a platform, when that is where it publishes its
  hotlines (an LGU's verified Facebook page, say), or
- the government's hotline directory, <https://ehotlines.e.gov.ph/>.

That is all it means. Nobody here has called the line. A page that loads is
not a line that answers, and the page says so.

Not sources: news articles, blogs, aggregators, search snippets, memory,
anything generated. A reputable news report may go in `also` as
corroboration, never as `source`.

## Adding or changing an entry

1. Find the number on an official source. Copy it exactly as written
   (`"(02) 8790-2300"`, `"0917 899 8727"`); the page turns it into a dialable
   link itself (`dial.ts`).
2. Fill in only what the source states: `hours` and `restrictions` stay out
   unless the source says them.
3. `kind` is the tier, what the line is for, not how important the
   organisation is. Customer service and trouble lines are `service`, never
   `emergency`.
   - `category` is what answers: `command` (911, a city's own hotline),
     `rescue` (DRRMO, coast guard), `police`, `fire`, `ambulance`, `hospital`,
     `health`, `barangay` (the hall), `tanod`, `welfare`, `crisis`, `travel`,
     `overseas`, `utility`, `warning`, `government`.
   - `line` is how it's answered, and every row says so: `dispatch` (takes
     emergency calls and sends help), `hotline` (staffed for a purpose) or
     `office` (an office's number: a trunk line and a local, a barangay hall).
     The `emergency` tier only holds dispatch lines; an office number of a
     rescue office is a help line, said so.
4. `status`:
   - `verified`: seen on the source on `checked`.
   - `conflict`: two official sources disagree. Keep both numbers, link the
     other source in `also`, and say what differs in `note`. It's shown with
     that note, never silently.
   - `unconfirmed`: couldn't be confirmed. Kept for whoever looks next;
     **never shown**.
5. If a place was looked into and nothing could be verified, add it to the
   file's `surveyed` list and say so in `gaps`. The page then tells visitors
   plainly instead of showing nothing.
6. Set `checkedBy` honestly: `"person"` only if you looked yourself.
7. `npm test`, then commit. A changed number is its own commit, with the
   source in the message, so it can be reviewed on its own.

## Keeping it honest

`.github/workflows/sos-sources.yml` runs `scripts/check-sos-sources.mjs`
every week: it reads each source and opens an issue when a number is no
longer on its page, a page can't be read, or an entry hasn't been checked in
six months. The report is kept in the run's own summary too; with Issues
turned off the run fails and says so, so that it is noticed. It never edits
anything. A person goes to the source, then updates the entry (and `checked`)
or leaves it.

Visitors report a wrong number by email, from "sources & privacy" on the page:
someone who noticed one shouldn't need an account anywhere to say so.

## Places

Coverage is a PSGC code: a barangay's lines apply in that barangay, a city's
in the city and its barangays, a region's in its cities, `"PH"` everywhere.
Regions and Metro Manila's cities are in `places/places.ts`. A barangay a
file's contacts need goes in that file's `places`, written exactly as the PSGC
names it (`npm test` checks the code, name and parent against
`places/areas/<city>.json`). A health center or station whose page names its
barangay belongs to that barangay.

Adding a city or municipality elsewhere is a new `lgu/<PSGC>.json` (its
`coverage` and `id` the PSGC code) plus its place in `places.ts`; the visitor's
location already resolves to towns nationwide (`places/areas`, from
`node scripts/sos-shapes.mjs`), so its numbers show up as soon as they exist.

Barangays only appear where the city publishes them on an official page as
text: Makati, Quezon City, San Juan, Marikina, Valenzuela and a few in
Muntinlupa so far. Where two official pages disagree (Quezon City's two
barangay directories often do), only a number both share, or the only usable
one, is kept; the rest are listed in `gaps`.

## Watching for new numbers

A file's `watch` lists the official directory pages its numbers came from.
The weekly check reads them and lists phone numbers on them that no entry
has, with the words before each, under "Numbers on watched pages". Those are
leads for a person: what a number is for has to be read, so nothing is ever
added automatically.

## Where numbers came from

Public datasets were looked at first. ehotlines.e.gov.ph (DICT) lists national
agencies only; data.gov.ph has no hotline dataset; DILG's barangay lists are
names, not numbers; OpenStreetMap has phone tags on few Metro Manila stations
(and is a lead at most, never a source); the community repositories on GitHub
copy the national list. BFP, PNP/NCRPO, DOH's facility registry and
e911.gov.ph sit behind bot checks, so stations and hospitals come from the
cities' own pages and the hospitals' own sites. Pages drawn by scripts
(Makati's) were read in a browser.
