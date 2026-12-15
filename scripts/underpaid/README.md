# /underpaid's salary data

Published pay statistics for **The Loyalty Tax** (`src/skills/underpaid/`), one
file per market in `src/skills/underpaid/data/<market>.json`, plus the World
Bank's exchange rates and purchasing power parities in `data/rates.json`. The
files are committed and bundled with the page: browsers never ask a salary
provider anything, and a visitor's salary never leaves their tab.

## The rules

- **Official sources only**, read from their own downloads or APIs, on terms
  that allow reuse with attribution. Each source's licence, the attribution it
  asks for, and where the data was read are stored with it and shown on the page.
- **Never scrape, spoof or get around a block.** A site that refuses automated
  clients (a bot check, a 403) is reported, not bypassed. If a market can't be
  read that way, it is entered by a person from the publisher's own tables (see
  "By hand" below) or left out.
- **Never invent a figure.** Only measures a source publishes are stored. No
  interpolated percentiles, no ranges around a lone average, no seniority made by
  multiplying, no gaps filled from another table, no AI-written numbers.
- **Say how good the match is.** Every record names the source's own occupation
  code and title and whether it is the occupation (`exact`), a wider group that
  contains it (`broader`) or the closest published category (`related`), with a
  sentence saying why when it isn't exact.
- **A smaller trustworthy dataset beats a large questionable one.** An occupation
  with no credible code in a market is left out of that market.

## Files

| File | What it does |
|---|---|
| `schema.mjs` | The shape of a market file (zod), and `problems()`: ids resolve, currencies match, percentiles in order, nothing listed twice, values plausible for their unit and currency. |
| `<market>.mjs` | One adapter per market: `collect({ retrieved })` returns `{ sources, records }`, read from the source at run time. Its mapping table (occupation → the source's code, match, note) is at the top. |
| `rates.mjs` | World Bank `PA.NUS.FCRF` (official exchange rate, annual average) and `PA.NUS.PRVT.PP` (PPP, private consumption). |
| `xlsx.mjs` | Just enough zip/xlsx/CSV reading for statistical tables, and `download()`, which sends an honest, anonymous user agent. |
| `../salaries.mjs` | The runner: validates, compares with the committed file, writes. |

| Market | Source | Licence |
|---|---|---|
| US | BLS Occupational Employment and Wage Statistics (API) | Public domain |
| GB | ONS Annual Survey of Hours and Earnings, Table 14 | Open Government Licence v3.0 |
| SG | MOM Occupational Wages, via data.gov.sg | Singapore Open Data Licence v1.0 |
| AU | ABS Employee Earnings and Hours | CC BY 4.0 |
| CA | ESDC Job Bank Wages (LFS rows only), via open.canada.ca | Open Government Licence – Canada |
| JP | MHLW Basic Survey on Wage Structure, via e-Stat | Government of Japan Standard Terms of Use 2.0 (CC BY 4.0 compatible) |
| PH | PSA Occupational Wages Survey 2024, transcribed by hand (`ph-ows-2024.json`): psa.gov.ph refuses automated clients | CC BY 4.0 (PSA terms of use) |

## Refreshing

```bash
node scripts/salaries.mjs GB        # one market
node scripts/salaries.mjs rates     # exchange rates and PPPs
node scripts/salaries.mjs --check   # read everything, write nothing, report what changed
```

Run one market at a time and read the diff against the source before
committing. **US**: one run spends about 21 of the roughly 25 queries a day the
BLS API allows without a key; don't loop it. **GB**: ONS rate-limits bursts; a
429 just keeps the previous data. A market that fails to read, fails
validation, or would lose occupations or more than a tenth of its records keeps
its previous file (`--accept-loss` overrides that after a person has checked).

`.github/workflows/salaries.yml` runs `--check` monthly and opens an issue when
a source publishes something new or stops answering. It never commits data.

Editions: each adapter finds the newest edition itself where the publisher
lists them (ONS, ABS, Job Bank, e-Stat) or pins it in a constant at the top
(`YEAR` for BLS, `EDITION` for MOM, which replaces datasets in place).
Re-check the mappings when a classification changes (SOC, ANZSCO → OSCA, NOC,
SSOC): the adapters throw when a mapped code disappears or is retitled.

## Adding an occupation

1. Add it to `src/skills/underpaid/occupations.ts`: an id, a plain name, its
   ISCO-08 unit group, the words people search for it by, and any narrower
   names (`approximate`) that should find it with a note.
2. Add a row to each adapter whose source has a credible code for it, with the
   match and a note. Skip markets that don't.
3. Run those markets, read the diff, run `npm test`.

## Adding a market

1. Add it to `MARKETS` in `schema.mjs`, `PLAUSIBLE_YEAR`, `rates.mjs`'s `ISO3`,
   and `MARKETS` in `src/skills/underpaid/data.ts` (name, currency sign, whether
   people there say pay by the month or the year).
2. Write `scripts/underpaid/<market>.mjs`. The first definition a source lists
   is its benchmark: make it the one closest to a full-time gross salary.
   A figure that is only part of pay (Japan's annual bonus) is
   `includes: "bonus-only"` and is shown on top of the benchmark, never as one.
3. `node scripts/salaries.mjs <MARKET>`, then `npm test`.

## By hand

A source that can only be read by a person (a PDF, a page behind a bot check)
can still be used: transcribe the publisher's own table, exactly as published,
into a file beside its adapter, with the table's URL, and have a person check
it. The adapter then reads that file and maps it, and the same schema and
tests apply. Never transcribe from news articles, salary sites or memory.

The Philippines works this way. PSA publishes occupations only within
industries, so `ph.mjs` marks one industry per occupation as its `benchmark`
only where that industry's activity is the occupation's own (nurses in human
health, software developers in computer programming); the page says so, and
occupations without one are shown by industry only. The next OWS (2026 data)
should be out around late 2027: read the new "SE CV" and statistical-table
workbooks the same way and update `ph-ows-2024.json` (renamed for its year).
