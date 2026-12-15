/**
 * Looks for Philippine holiday proclamations the dataset doesn't have yet:
 * next year's annual proclamation, and the separate Eid'l Fitr / Eid'l Adha
 * proclamations still marked "pending" in src/skills/holidays/ph.json.
 *
 * It never edits the dataset. Proclamations are short but their wording
 * varies, and a wrong holiday in a vacation planner is worse than a late one,
 * so it only reports what a person should go and read. Run by
 * .github/workflows/holidays.yml, which turns the report into an issue.
 *
 *   node scripts/check-holidays.mjs          # prints a Markdown report, exits 0
 *   node scripts/check-holidays.mjs --quiet  # prints nothing when all is well
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const data = JSON.parse(fs.readFileSync(path.join(ROOT, "src/skills/holidays/ph.json"), "utf8"));
const quiet = process.argv.includes("--quiet");

const now = new Date();
const year = now.getUTCFullYear();
const wanted = [];

// The annual proclamation usually comes out between August and November.
const next = year + 1;
if (!data.years[String(next)] && now.getUTCMonth() >= 6) wanted.push({ what: `the annual proclamation for ${next}`, words: [`for the year ${next}`, `year ${next}`] });
for (const h of data.holidays) {
  if (h.status !== "pending") continue;
  const name = h.name.toLowerCase().includes("fitr") ? "Fitr" : h.name.toLowerCase().includes("adha") ? "Adha" : h.name;
  wanted.push({ what: `${h.name} ${h.year}`, words: [`eid'l ${name.toLowerCase()}`, `eidul ${name.toLowerCase()}`, `eid al-${name.toLowerCase()}`], year: h.year });
}

if (wanted.length === 0) {
  if (!quiet) console.log("The holiday dataset is complete for now.");
  process.exit(0);
}

// Places that list new proclamations. Either may refuse automated requests;
// that is reported, not treated as "nothing new".
const SOURCES = [
  { name: "Official Gazette", url: `https://www.officialgazette.gov.ph/section/laws/executive-issuances/proclamations/` },
  { name: "Lawphil (unofficial mirror)", url: `https://lawphil.net/executive/proc/proc${year}/proc${year}.html` },
];

const found = [];
const failed = [];
for (const source of SOURCES) {
  try {
    const response = await fetch(source.url, { headers: { "user-agent": "holiday-dataset-check (static site maintenance)" }, signal: AbortSignal.timeout(20_000) });
    if (!response.ok) {
      failed.push(`${source.name}: HTTP ${response.status}`);
      continue;
    }
    const text = (await response.text()).replace(/<[^>]+>/g, " ").replace(/&[a-z#0-9]+;/gi, " ").replace(/\s+/g, " ").toLowerCase();
    for (const item of wanted) {
      // the year must sit close to the name: an index page lists many years
      const near = (word) => {
        for (let at = text.indexOf(word); at >= 0; at = text.indexOf(word, at + 1)) {
          if (!item.year || text.slice(Math.max(0, at - 160), at + 160).includes(String(item.year))) return true;
        }
        return false;
      };
      const hit = item.words.find(near);
      if (hit) found.push(`- **${item.what}**: "${hit}" appears on [${source.name}](${source.url}).`);
    }
  } catch (error) {
    failed.push(`${source.name}: ${error.name === "TimeoutError" ? "timed out" : error.message}`);
  }
}

if (quiet && found.length === 0) process.exit(0);

console.log(`## Holiday dataset check

Still missing from \`src/skills/holidays/ph.json\`:
${wanted.map((w) => `- ${w.what}`).join("\n")}

${found.length > 0 ? `Possible matches to read and verify:\n${[...new Set(found)].join("\n")}` : "No matches found on the sources that answered."}
${failed.length > 0 ? `\nSources that couldn't be checked automatically:\n${failed.map((f) => `- ${f}`).join("\n")}` : ""}

To update: read the signed proclamation in the Official Gazette, add or change the entries in \`ph.json\` (date, name, type, status "confirmed", source, url), set \`years.<year>.verified\` and the dataset \`version\` to today, run \`npm test\`, and deploy. Never add a date that isn't in a proclamation. Classify each day from the signed PDF, not a mirror: Lawphil's transcription of Proclamation No. 1427 (s. 2026) drops the "Additional Special (Non-Working) Days" heading, so four days off read as if they were the special working day.`);
