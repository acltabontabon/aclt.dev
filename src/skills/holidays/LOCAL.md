# Local days off and the disruption radar

How to keep `local.json` (local special non-working days, read by /escape
once a visitor names a workplace) and `../escape/disruptions.json` (the
disruption radar) honest. Both are read by hand from official sources and
committed; nothing fetches or scrapes them at build time, and no schedule
updates them. `local.test.ts` and `../escape/disruptions.test.ts` check
their shape.

## What counts

A local day counts only when a **statute or a presidential proclamation
declares a special non-working day (or holiday) for a territory**, and only
in that territory as written:

- A province's day is not a highly urbanized city's day unless the text
  names the city (Angeles is not Pampanga; Bacolod is not Negros
  Occidental; Mandaue and Lapu-Lapu are not "the Province of Cebu with its
  component cities"). Component cities and towns do get their province's
  days.
- A statute's day recurs (`"rule": { "annual": "MM-DD" }`) from when it
  took effect (`from`) until it was repealed or amended (`to`, or drop it
  and record the history in `rejected`).
- A proclamation is for its year only (`"rule": { "date": "YYYY-MM-DD" }`).
  It is never copied forward: next year waits for next year's
  proclamation, even when one has come every year so far.
- A proclamation that restates or moves a recurring day for its year gets
  `"supersedes": "<recurring id>"`; that year, only its date counts.
- Special **working** days, government-only work suspensions
  (`government-only`) and class suspensions (`class-suspension`) are
  recorded so the page can say why they don't count; they never make a day
  off.
- Festivals, foundation days and anniversaries without a non-working
  declaration are not entries. Put them in `rejected` with the reason, so
  nobody adds them later by mistake.

## Sources

Read the legal text itself: LawPhil
(<https://lawphil.net/executive/proc/proc.html>, the per-year proclamation
indexes, and <https://lawphil.net/statutes/repacts/ra.html>), the Official
Gazette, PCO or the LGU's own site. News reports and blogs are leads, never
sources. Quote the operative sentence (`quote`, short, verbatim), link the
page (`url`), and set `signed` and `verified` (the day you read it).

## Adding things

- **A workplace**: add it to `places` (`id` in kebab case, `name` as said
  in a sentence, `area`, `aliases` people type, and the PSGC `psgc` when
  /sos knows the place so its remembered place can be offered). If a
  province's days don't reach it, say so in `note`. A workplace with no
  entries is still covered: it says it has none.
- **A recurring local holiday**: one entry with `annual`, the statute as
  `authority`, and `places` listing every workplace its text covers.
- **A year's proclamation**: one entry per date with `date`; add
  `supersedes` if it restates a statute's day. Bump `version` to the day you
  checked.
- **A correction**: fix the entry and its `verified` date. A repealed
  statute leaves `holidays` and goes to `rejected` with what replaced it.

## The disruption radar (`../escape/disruptions.json`)

Only events an official source (the operator, the agency, the LGU, or the
event's own organiser for a race) has dated. `published` is when they said
it, if they did; `start`/`end` are when it happens; times are Manila time.
`workplaces` are ids from `local.json` (the commute), `destinations` ids from
`../escape/weather/destinations.json` (the trip).

- **Confirmed** events count until their `end`, then stop by themselves.
- **Expected** events have happened on these dates every year (Holy Week
  rail maintenance, the Traslacion) and are said as "expected, not
  announced yet"; replace one with a confirmed entry once the operator
  posts the schedule.
- **Cancelled**: set `status` to `cancelled` and keep the entry; it stops
  counting at once. A moved event is a new entry with the new dates; cancel
  the old one.
- A disruption is never a day off and never a work suspension.
- Last year's closures are never carried over.

`links` are the agencies whose own pages carry live advisories (MMDA, the
rail operators, the LGUs). Only LRT-1 (LRMC) and LRT-2 (LRTA) can be read by
a browser (their WordPress APIs answer any origin): `../escape/rail.ts`
asks them when a visitor presses the button, never otherwise. MMDA, PIA,
DOTr and DPWH sit behind bot challenges and are linked, never fetched;
MRT-3 has no feed. When adding a source, check its terms, robots.txt and
CORS first, and never route around a block.
