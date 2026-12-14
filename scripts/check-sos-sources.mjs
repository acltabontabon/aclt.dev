/**
 * Checks the /sos emergency directory against its sources: does each official
 * page still publish the number we show? Run weekly by
 * .github/workflows/sos-sources.yml, which turns the report into an issue.
 *
 * It never edits the registry. A page that still shows a number doesn't
 * prove the line answers, and a page that no longer shows it may only have
 * been redesigned, so everything here is for a person to go and look at:
 * they update src/skills/sos/registry/*.json (and `checked`) in a reviewed
 * change, or leave it. Pages that refuse automated requests are listed as
 * unreachable, never as "changed".
 *
 *   node scripts/check-sos-sources.mjs          # prints a Markdown report
 *   node scripts/check-sos-sources.mjs --quiet  # prints nothing when all is well
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const DIR = path.join(ROOT, "src/skills/sos/registry");
const quiet = process.argv.includes("--quiet");
const STALE_DAYS = 180;

const datasets = fs
  .readdirSync(DIR)
  .filter((file) => file.endsWith(".json"))
  .map((file) => ({ file, data: JSON.parse(fs.readFileSync(path.join(DIR, file), "utf8")) }));

const contacts = datasets.flatMap(({ file, data }) => data.contacts.filter((c) => c.status !== "unconfirmed").map((c) => ({ ...c, file })));

/** The part of a number that survives every way of writing it: no 0 or +63 in front. */
export function significant(written) {
  let d = written.replace(/\D/g, "");
  if (d.startsWith("63") && d.length >= 11) d = d.slice(2);
  else if (d.startsWith("0") && d.length >= 10) d = d.slice(1);
  return d;
}

/**
 * Every number-looking run on a page, as digits. A run can hold several
 * numbers ("0917-867-2263 / 7758-5746", or lines run together once the tags
 * are gone); published() looks inside runs, so that's fine.
 */
export function numbersOn(html) {
  const text = html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/&[a-z#0-9]+;/gi, " ");
  const found = new Set();
  for (const match of text.matchAll(/\+?\d[\d\s().\-–/]*\d|\d/g)) {
    found.add(match[0].replace(/\D/g, ""));
    // and each piece on its own, so a short code can match exactly
    for (const part of match[0].split(/[/–]|\s{2,}/)) {
      const d = part.replace(/\D/g, "");
      if (d) found.add(d);
    }
  }
  // tel: links say it plainly
  for (const match of html.matchAll(/tel:([+\d\-().\s]+)/gi)) found.add(match[1].replace(/\D/g, ""));
  return found;
}

export function published(written, numbers) {
  const want = significant(written);
  for (const run of numbers) {
    // short codes (911, 1553, 1-35000) must stand alone: "911" inside a longer number proves nothing
    if (want.length <= 6) {
      if (significant(run) === want) return true;
      continue;
    }
    // longer numbers: anywhere in a run, however it was written around them
    if (run.includes(want)) return true;
  }
  return false;
}

async function fetchPage(url) {
  try {
    const response = await fetch(url, {
      headers: { "user-agent": "aclt.dev emergency directory check (static site maintenance)", accept: "text/html,*/*" },
      redirect: "follow",
      signal: AbortSignal.timeout(25_000),
    });
    if (!response.ok) return { error: `HTTP ${response.status}` };
    return { html: await response.text() };
  } catch (error) {
    return { error: error.name === "TimeoutError" ? "timed out" : String(error.message ?? error) };
  }
}

async function main() {
  const sources = [...new Set(contacts.flatMap((c) => [c.source, ...c.channels.map((ch) => ch.source).filter(Boolean)]))];
  const pages = new Map();
  // a few at a time: these are small government sites
  for (let i = 0; i < sources.length; i += 4) {
    const batch = sources.slice(i, i + 4);
    const results = await Promise.all(batch.map(fetchPage));
    batch.forEach((url, j) => pages.set(url, results[j]));
  }

  const missing = [];
  const unreachable = new Map();
  for (const contact of contacts) {
    for (const channel of contact.channels) {
      if (channel.type === "web") continue;
      const url = channel.source ?? contact.source;
      const page = pages.get(url);
      if (page.error) {
        unreachable.set(url, page.error);
        continue;
      }
      if (/\.(png|jpe?g|webp|pdf)$/i.test(url)) {
        // a hotline card or a PDF: a person has to read it
        unreachable.set(url, "an image or document; check it by eye");
        continue;
      }
      const numbers = numbersOn(page.html);
      if (![...numbers].some((n) => n.length >= 3)) {
        unreachable.set(url, "no numbers in the page's HTML (probably drawn by a script); check it by eye");
        continue;
      }
      if (!published(channel.value, numbers)) missing.push({ contact, value: channel.value, url });
    }
  }

  const today = Date.now();
  const stale = contacts.filter((c) => (today - Date.parse(c.checked)) / 86_400_000 > STALE_DAYS);

  if (missing.length === 0 && stale.length === 0 && (unreachable.size === 0 || quiet)) {
    if (!quiet) console.log("Every number was found on its source, and nothing is overdue for a check.");
    return;
  }

  const out = ["The weekly check of the /sos emergency directory found things for a person to look at. Nothing has been changed.", ""];
  if (missing.length) {
    out.push("### Numbers no longer found on their source", "", "The page loaded but the number wasn't on it. It may have changed, moved to another page, or only be written differently. Check the official source; if it changed, correct the registry and set `checked` to the day you saw it.", "");
    for (const { contact, value, url } of missing) out.push(`- [ ] **${contact.org}**, ${contact.service}: \`${value}\` (\`${contact.file}\` → \`${contact.id}\`) — ${url}`);
    out.push("");
  }
  if (stale.length) {
    out.push(`### Not checked in over ${STALE_DAYS} days`, "", "The page says how old each check is; a fresh look keeps it honest.", "");
    for (const c of stale) out.push(`- [ ] **${c.org}**, ${c.service}: last checked ${c.checked} (\`${c.file}\` → \`${c.id}\`)`);
    out.push("");
  }
  if (unreachable.size) {
    out.push("### Sources to check by eye", "", "Not a sign that anything changed: some government sites refuse automated requests or are briefly down, and images can't be read here.", "");
    for (const [url, error] of unreachable) out.push(`- ${url}: ${error}`);
    out.push("");
  }
  out.push("Verification rules: `src/skills/sos/registry/README.md`.");
  console.log(out.join("\n"));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
