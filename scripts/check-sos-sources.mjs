/**
 * Checks the /sos emergency directory against its sources: does each official
 * page still publish the number we show? And discovery: does an official
 * directory page a file watches (its `watch` list) now publish numbers the
 * directory doesn't have? Run weekly by .github/workflows/sos-sources.yml,
 * which turns the report into an issue.
 *
 * It never edits the registry. A page that still shows a number doesn't
 * prove the line answers, and a page that no longer shows it may only have
 * been redesigned, so everything here is for a person to go and look at:
 * they update src/skills/sos/registry/**.json (and `checked`) in a reviewed
 * change, or leave it. A discovered number is only a lead, with the words
 * around it on the page: it is never added by this script, because what a
 * number is for has to be read by someone. Pages that refuse automated
 * requests are listed as unreachable, never as "changed".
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

/** Every registry file: national.json, ncr.json, lgu/<PSGC>.json. */
export function registryFiles(dir = DIR) {
  return fs
    .readdirSync(dir, { recursive: true })
    .map(String)
    .filter((file) => file.endsWith(".json"))
    .sort();
}

const datasets = registryFiles().map((file) => ({ file, data: JSON.parse(fs.readFileSync(path.join(DIR, file), "utf8")) }));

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

/** Page text without tags, for reading numbers with the words around them. */
function textOf(html) {
  return html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&[a-z#0-9]+;/gi, " ")
    .replace(/\s+/g, " ");
}

/**
 * Philippine phone numbers written on a page, with what precedes them:
 * mobiles (0917 …, +63 917 …) and landlines written with a separator
 * ((02) 8790-2300, 8-643-0000, 8352 5000). Bare runs of digits (dates, ids,
 * prices) are left alone; three- and four-digit hotlines are too, because
 * they can't be told from anything else without reading. Only numbers whose
 * digits `known` doesn't have, and whose label (the words just before them)
 * sounds like emergency or local help, are returned: a city directory's
 * accounting office is not a lead.
 */
const HELP = /emergenc|rescue|hotline|command|drrm|disaster|alert|police|pnp|fire|bfp|ambulance|ems\b|medical|hospital|health|clinic|barangay|brgy|tanod|bpso|bpat|vaw|women|children|child|welfare|social|crisis|traffic|evacuat|responder|saklolo|tulong|sagip|bantay/i;

export function candidates(html, known = new Set()) {
  const text = textOf(html);
  // a page may leave out the area code the directory has, or the other way round: still one number
  const local = (digits) => (/^2\d{8}$/.test(digits) ? digits.slice(1) : digits);
  const listed = new Set([...known].map(local));
  const out = new Map();
  const pattern = /(?:\+?63[\s-]?|0)9\d{2}[\s-]?\d{3}[\s-]?\d{4}|(?:\(?\+?63\s?2\)?|\(0?2\)|02)?[\s-]?\b[2-9](?:\d{3}[\s-]\d{4}|-\d{3}-\d{4})\b/g;
  for (const match of text.matchAll(pattern)) {
    const written = match[0].trim();
    const key = local(significant(written));
    if (key.length < 7 || listed.has(key) || out.has(key)) continue;
    const from = Math.max(0, match.index - 70);
    const before = text.slice(from, match.index).trim();
    // the label is what comes right before (or, in a table that puts the number first, right after)
    // …each only as far as the neighbouring number, so a row never borrows the next row's label
    const after = text.slice(match.index + match[0].length, match.index + match[0].length + 50).split(/\d/)[0];
    const label = before.split(/\d[\d\s().\-–/]*\d/).pop() ?? "";
    if (!HELP.test(label) && !HELP.test(after)) continue;
    // a cut-off first word says nothing
    out.set(key, { written, context: from > 0 ? before.replace(/^\S*\s/, "") : before });
  }
  return [...out.values()];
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
      // Many contacts share one directory. Parse each source just once.
      const numbers = (page.numbers ??= numbersOn(page.html));
      if (![...numbers].some((n) => n.length >= 3)) {
        unreachable.set(url, "no numbers in the page's HTML (probably drawn by a script); check it by eye");
        continue;
      }
      if (!published(channel.value, numbers)) missing.push({ contact, value: channel.value, url });
    }
  }

  const today = Date.now();
  const stale = contacts.filter((c) => (today - Date.parse(c.checked)) / 86_400_000 > STALE_DAYS);

  // discovery: numbers on watched pages that no entry has (shown or kept unconfirmed)
  const known = new Set(datasets.flatMap(({ data }) => data.contacts.flatMap((c) => c.channels.filter((ch) => ch.type !== "web").map((ch) => significant(ch.value)))));
  const watched = datasets.flatMap(({ file, data }) => (data.watch ?? []).map((w) => ({ ...w, file })));
  const discovered = [];
  for (let i = 0; i < watched.length; i += 4) {
    const batch = watched.slice(i, i + 4);
    const results = await Promise.all(batch.map((w) => (pages.has(w.url) ? pages.get(w.url) : fetchPage(w.url))));
    batch.forEach((w, j) => {
      const page = results[j];
      if (page.error) {
        unreachable.set(w.url, page.error);
        return;
      }
      const found = candidates(page.html, known);
      if (found.length) discovered.push({ watch: w, found });
    });
  }

  if (missing.length === 0 && stale.length === 0 && discovered.length === 0 && (unreachable.size === 0 || quiet)) {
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
  if (discovered.length) {
    out.push("### Numbers on watched pages that the directory doesn't have", "", "Leads, not entries: read the page, work out what each number is for, and add it (or a gap) by hand if it belongs. Nothing here is published.", "");
    for (const { watch, found } of discovered) {
      out.push(`- **${watch.what}** (\`${watch.file}\`) — ${watch.url}`);
      for (const f of found.slice(0, 25)) out.push(`  - [ ] \`${f.written}\` after “${f.context}”`);
      if (found.length > 25) out.push(`  - …and ${found.length - 25} more`);
    }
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
