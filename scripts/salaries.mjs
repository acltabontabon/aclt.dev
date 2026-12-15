// Refreshes /underpaid's salary data from each market's official source.
//
//   node scripts/salaries.mjs               every market with an adapter
//   node scripts/salaries.mjs US GB         only these ("rates" for the exchange rates and PPPs)
//   node scripts/salaries.mjs --check       read and compare, write nothing; prints a Markdown
//                                           report of what changed or failed (CI turns it into an issue)
//   node scripts/salaries.mjs --accept-loss write even when occupations or records would disappear
//
// Each market has an adapter in scripts/underpaid/<market>.mjs exporting
// `collect({ retrieved })`, which returns `{ sources, records }` read from
// the source's own downloads or API (never scraped, never guessed). The
// result is validated (scripts/underpaid/schema.mjs) and compared with the
// file already committed: a market that fails to read, fails validation, or
// would lose what it had keeps its previous data, and the run says why.
// See scripts/underpaid/README.md.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { MARKETS, problems } from "./underpaid/schema.mjs";
import { collectRates } from "./underpaid/rates.mjs";
import { OCCUPATIONS } from "../src/skills/underpaid/occupations.ts";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const DATA = path.join(ROOT, "src/skills/underpaid/data");
const args = process.argv.slice(2);
const check = args.includes("--check");
const acceptLoss = args.includes("--accept-loss");
const wanted = args.filter((a) => !a.startsWith("--"));
const occupations = new Set(OCCUPATIONS.map((o) => o.id));
const retrieved = new Date().toISOString().slice(0, 10);

const report = [];

/** What identifies a record across runs (values may change; the record is the same). */
const keyOf = (r) => [r.occupation, r.area.code, r.industry?.code ?? "", r.definition, r.per].join("|");

/** A stable, readable file: sources first, records sorted so a diff shows what moved. */
function serialise(data) {
  const records = [...data.records].sort((a, b) => keyOf(a).localeCompare(keyOf(b)));
  return JSON.stringify({ ...data, records }, null, 1) + "\n";
}

for (const id of Object.keys(MARKETS)) {
  if (wanted.length && !wanted.includes(id)) continue;
  const adapter = path.join(ROOT, "scripts/underpaid", `${id.toLowerCase()}.mjs`);
  if (!fs.existsSync(adapter)) continue;
  const file = path.join(DATA, `${id.toLowerCase()}.json`);
  const previous = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : null;
  let next;
  try {
    const { collect } = await import(adapter);
    const { sources, records } = await collect({ retrieved });
    next = { market: id, currency: MARKETS[id], sources, records };
  } catch (error) {
    report.push(`- **${id}**: could not be read (${error.message}). Kept the data from ${previous?.sources.map((s) => s.retrieved).join(", ") ?? "nowhere: there is none yet"}.`);
    continue;
  }
  const found = problems(next, { occupations });
  if (found.length) {
    report.push(`- **${id}**: the new data fails validation; kept the previous data.\n${found.slice(0, 20).map((p) => `  - ${p}`).join("\n")}`);
    continue;
  }
  // When a source still publishes the same period, a re-read must not change the
  // data at all, except for when it was read.
  if (previous) {
    const before = new Set(previous.records.map(keyOf));
    const after = new Set(next.records.map(keyOf));
    const lost = [...before].filter((k) => !after.has(k));
    const lostOccupations = [...new Set(previous.records.map((r) => r.occupation))].filter((o) => !next.records.some((r) => r.occupation === o));
    if ((lostOccupations.length || lost.length > before.size * 0.1) && !acceptLoss) {
      report.push(
        `- **${id}**: would lose ${lost.length} of ${before.size} records${lostOccupations.length ? ` and every record for ${lostOccupations.join(", ")}` : ""}; kept the previous data. Run with --accept-loss after checking the source.`,
      );
      continue;
    }
    const strip = (d) => serialise({ ...d, sources: d.sources.map((s) => ({ ...s, retrieved: "" })) });
    if (strip(previous) === strip(next)) {
      if (!check) report.push(`- ${id}: unchanged (${next.sources.map((s) => s.period).join(", ")}).`);
      continue;
    }
    const periods = (d) => d.sources.map((s) => `${s.title} ${s.period}`).join("; ");
    report.push(
      `- **${id}**: changed. ${periods(previous) === periods(next) ? "Same periods: " + periods(next) : `${periods(previous)} → ${periods(next)}`}. ${next.records.length} records (was ${previous.records.length}).`,
    );
  } else report.push(`- **${id}**: new, ${next.records.length} records.`);
  if (!check) fs.writeFileSync(file, serialise(next));
}

// Exchange rates and PPPs: one file, every market, kept when the World Bank can't be read.
if (!wanted.length || wanted.includes("rates")) {
  const file = path.join(DATA, "rates.json");
  const previous = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : null;
  try {
    const next = await collectRates({ retrieved });
    const lost = previous
      ? Object.entries(JSON.parse(previous).fx).flatMap(([c, years]) => Object.keys(years).filter((y) => !next.fx[c]?.[y]).map((y) => `${c} ${y}`))
      : [];
    if (lost.length && !acceptLoss) report.push(`- **rates**: would lose ${lost.join(", ")}; kept the previous rates.`);
    else {
      const text = JSON.stringify(next, null, 1) + "\n";
      const same = (t) => t.replace(/"retrieved": "[^"]*"/g, "").replace(/"updated": "[^"]*"/g, "");
      if (previous && same(previous) === same(text)) {
        if (!check) report.push("- rates: unchanged.");
      } else {
        report.push(`- **rates**: ${previous ? "changed" : "new"} (World Bank, updated ${next.sources.map((s) => s.updated).join(", ")}).`);
        if (!check) fs.writeFileSync(file, text);
      }
    }
  } catch (error) {
    report.push(`- **rates**: could not be read (${error.message}); kept the previous rates.`);
  }
}

if (check) {
  if (report.length) console.log(`Salary data for /underpaid: something to review.\n\n${report.join("\n")}\n\nRun \`node scripts/salaries.mjs\` locally, read the diff against the sources, and commit.`);
} else console.log(report.join("\n") || "Nothing to do.");
