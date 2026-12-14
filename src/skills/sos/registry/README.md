# The /sos emergency contact registry

What `/sos` shows, one JSON file per area: `national.json` (the whole country)
and `ncr.json` (Metro Manila). The shape is `types.ts`; the rules are
`validate()` in `registry.ts`, which `npm test` runs on every entry.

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
3. `kind` is what the line is for, not how important the organisation is.
   Customer service and trouble lines are `service`, never `emergency`.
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
six months. It never edits anything. A person goes to the source, then
updates the entry (and `checked`) or leaves it.

## Places

Coverage is a PSGC code (`places/places.ts`): a city's lines apply in that
city, a region's in its cities, `"PH"` everywhere. Adding a province or a
barangay is adding places and an area file; nothing about matching changes.
Barangay hotlines aren't listed yet: there are about 1,700 in Metro Manila
alone and few publish a number on an official page.
